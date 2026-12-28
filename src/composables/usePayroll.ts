import { computed, ref, shallowRef } from 'vue'
import type {
  DateOnly,
  PayPeriod,
  PayrollCategory,
  PayrollEntry,
  PayrollRepository,
  PayrollSaveStatus,
} from '@/contracts/payroll'
import type { PayrollBackup, SaveBackupFile, SaveSafetyBackup } from '@/contracts/backup'
import { backupPayroll, restorePayroll } from '@/services/payrollBackup'
import { createPayrollEntry } from '@/services/payroll'
import { createImportedPeriod, validateImportDate } from '@/services/payrollImport'
import { copyPayrollPeriod, endDateFor, shiftDate, validatePayPeriod } from '@/services/payPeriod'

type RepositoryLoader = () => Promise<PayrollRepository>

function localToday(): DateOnly {
  const today = new Date()
  return [
    String(today.getFullYear()).padStart(4, '0'),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-')
}

/** Return the 14-day period containing a date, anchored to a saved period. */
function anchoredStart(date: DateOnly, anchor: DateOnly | undefined): DateOnly {
  shiftDate(date, 0) // reject malformed calendar dates before any arithmetic
  if (!anchor) return date
  const days = (Date.parse(date) - Date.parse(anchor)) / 86_400_000
  return shiftDate(anchor, Math.floor(days / 14) * 14)
}

export function usePayroll(
  openRepository: RepositoryLoader,
  initialDate: DateOnly = localToday(),
  newId: () => string = () => crypto.randomUUID(),
) {
  const selectedStartDate = ref(initialDate)
  const period = shallowRef<PayPeriod | null>(null)
  const savedDates = ref<DateOnly[]>([])
  const saveStatus = ref<PayrollSaveStatus>('idle')
  const error = ref<string | null>(null)
  const busy = ref(true)
  const hasUnsavedChanges = computed(() =>
    saveStatus.value === 'saving' || saveStatus.value === 'error' && period.value !== null,
  )

  let repository: PayrollRepository | null = null
  let pending: PayPeriod | null = null
  let saveTask: Promise<boolean> | null = null
  let initialized = false

  async function initialize() {
    if (initialized || repository) return
    busy.value = true
    error.value = null
    try {
      const opened = await openRepository()
      const dates = (await opened.listStartDates()).sort()
      const selected = dates.at(-1) ?? initialDate
      const loaded = await opened.get(selected)
      if (dates.length && !loaded) throw new Error('Saved payroll is missing')
      repository = opened
      savedDates.value = dates
      selectedStartDate.value = selected
      period.value = loaded
      saveStatus.value = loaded ? 'saved' : 'idle'
      error.value = null
      initialized = true
    } catch {
      saveStatus.value = 'error'
      error.value = 'Could not open your local payroll records. Try again before entering payroll.'
    } finally {
      busy.value = false
    }
  }

  /** At most one SQLite write at a time. Replace queued, not in-flight, snapshots. */
  function startSaving(): Promise<boolean> {
    if (saveTask) return saveTask
    const target = repository
    if (!target || !pending) return Promise.resolve(target !== null)
    saveStatus.value = 'saving'
    error.value = null

    saveTask = Promise.resolve().then(async () => {
      while (pending) {
        const snapshot = pending
        pending = null
        try {
          await target.save(snapshot)
        } catch {
          // Keep the newest unsaved snapshot if edits arrived during the failure.
          pending ??= snapshot
          saveStatus.value = 'error'
          error.value = 'Could not save payroll. Your changes are still here. Retry before leaving this period.'
          return false
        }
      }
      saveStatus.value = 'saved'
      error.value = null
      return true
    }).finally(() => {
      saveTask = null
      if (pending && saveStatus.value !== 'error') void startSaving()
    })
    return saveTask
  }

  function editEntries(transform: (entries: PayrollEntry[]) => PayrollEntry[]) {
    const current = period.value
    if (!repository || !current || busy.value) return
    try {
      const next = { ...current, entries: transform([...current.entries]) }
      validatePayPeriod(next)
      // A non-reactive, isolated snapshot is safe to queue while later edits continue.
      const snapshot: unknown = JSON.parse(JSON.stringify(next))
      validatePayPeriod(snapshot)
      period.value = snapshot
      pending = snapshot
      if (saveStatus.value !== 'error') void startSaving()
    } catch {
      error.value = 'That change is not valid. Review the name and payment values and try again.'
    }
  }

  function addEntry(name: string, category: PayrollCategory) {
    editEntries(entries => [...entries, createPayrollEntry(newId(), name, category)])
  }

  function updateEntry(replacement: PayrollEntry) {
    editEntries(entries => {
      if (!entries.some(entry => entry.id === replacement.id)) return entries
      return entries.map(entry => entry.id === replacement.id ? replacement : entry)
    })
  }

  function deleteEntry(id: string) {
    editEntries(entries => entries.filter(entry => entry.id !== id))
  }

  async function retrySave() {
    if (!initialized) {
      if (!busy.value) await initialize()
      return
    }
    if (!busy.value && pending) await startSaving()
  }

  async function finishSaving(): Promise<boolean> {
    // Never navigate away from a failed save. The user must explicitly retry.
    while (saveTask || pending) {
      if (saveStatus.value === 'error') return false
      if (!await startSaving()) return false
    }
    return true
  }

  async function selectPeriod(date: DateOnly) {
    if (!repository || busy.value) return
    let selected: DateOnly
    try {
      selected = savedDates.value.includes(date) ? date : anchoredStart(date, savedDates.value.at(-1))
      endDateFor(selected)
    } catch {
      error.value = 'Choose a valid calendar date.'
      return
    }
    if (selected === selectedStartDate.value) return
    busy.value = true
    try {
      if (!await finishSaving()) return
      const loaded = await repository.get(selected)
      if (savedDates.value.includes(selected) && !loaded) throw new Error('Saved payroll is missing')
      selectedStartDate.value = selected
      period.value = loaded
      saveStatus.value = loaded ? 'saved' : 'idle'
      error.value = null
    } catch {
      error.value = 'Could not open that pay period. The previous period is still displayed.'
    } finally {
      busy.value = false
    }
  }

  function navigate(direction: -1 | 1) {
    try {
      return selectPeriod(shiftDate(selectedStartDate.value, direction * 14))
    } catch {
      error.value = 'No valid pay period in that direction.'
      return Promise.resolve()
    }
  }

  async function createPeriod(start = selectedStartDate.value) {
    if (!repository || busy.value || period.value) return
    busy.value = true
    try {
      if (!await finishSaving()) return
      const dates = (await repository.listStartDates()).sort()
      if (dates.includes(start)) {
        // A separate process may already have created it; never overwrite it.
        const existing = await repository.get(start)
        if (!existing) throw new Error('Saved payroll is missing')
        savedDates.value = dates
        period.value = existing
      } else {
        validateImportDate(start, dates)
        const previousStart = dates.filter(date => date < start).at(-1)
        const previous = previousStart ? await repository.get(previousStart) : null
        if (previousStart && !previous) throw new Error('Previous payroll is missing')
        const next = copyPayrollPeriod(start, previous)
        await repository.create(next)
        savedDates.value = [...dates, start].sort()
        period.value = next
      }
      selectedStartDate.value = start
      saveStatus.value = 'saved'
      error.value = null
    } catch {
      error.value = 'Could not create this payroll. Your existing pay periods are unchanged. Try again.'
    } finally {
      busy.value = false
    }
  }

  async function importPeriod(startDate: DateOnly, entries: PayrollEntry[]) {
    if (!repository || busy.value) throw new Error('Payroll is busy. Try again.')
    busy.value = true
    try {
      if (!await finishSaving()) throw new Error('Save your current payroll before importing.')
      let dates: DateOnly[]
      try {
        dates = (await repository.listStartDates()).sort()
      } catch {
        throw new Error('Could not read your saved payroll dates. Nothing was imported.')
      }
      // Validate against fresh saved dates, not just the preview's dates.
      const imported = createImportedPeriod(startDate, entries, dates, newId)
      try {
        await repository.create(imported)
      } catch {
        throw new Error('Could not save the imported payroll. Your previous records are unchanged.')
      }
      savedDates.value = [...dates, startDate].sort()
      selectedStartDate.value = startDate
      period.value = imported
      saveStatus.value = 'saved'
      error.value = null
    } finally {
      busy.value = false
    }
  }

  async function createBackup(save: SaveBackupFile) {
    if (!repository || busy.value) throw new Error('Payroll is busy.')
    busy.value = true
    try {
      if (!await finishSaving()) throw new Error('Save payroll before backing up.')
      return await backupPayroll(repository, save)
    } finally {
      busy.value = false
    }
  }

  async function restoreBackup(backup: PayrollBackup, saveSafety: SaveSafetyBackup) {
    if (!repository || busy.value) throw new Error('Payroll is busy.')
    busy.value = true
    try {
      if (!await finishSaving()) throw new Error('Save payroll before restoring.')
      const restored = structuredClone(backup)
      const safetyPath = await restorePayroll(repository, restored, saveSafety)
      const periods = restored.periods.sort((a, b) => a.startDate.localeCompare(b.startDate))
      const latest = periods.at(-1) ?? null
      savedDates.value = periods.map(value => value.startDate)
      selectedStartDate.value = latest?.startDate ?? initialDate
      period.value = latest
      saveStatus.value = latest ? 'saved' : 'idle'
      error.value = null
      return safetyPath
    } finally {
      busy.value = false
    }
  }

  function warnBeforeClose() {
    if (busy.value) {
      error.value = 'Please wait for the payroll operation to finish before closing.'
      return true
    }
    if (hasUnsavedChanges.value) {
      if (saveStatus.value === 'saving') error.value = 'Please wait for payroll to finish saving before closing.'
      return true
    }
    return false
  }

  return {
    selectedStartDate, period, savedDates, saveStatus, error, busy,
    hasUnsavedChanges, initialize, selectPeriod, navigate, createPeriod,
    addEntry, updateEntry, deleteEntry, retrySave, warnBeforeClose, createBackup, restoreBackup, importPeriod,
  }
}
