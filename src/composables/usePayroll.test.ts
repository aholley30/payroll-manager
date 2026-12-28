import { describe, expect, it, vi } from 'vitest'
import type { PayrollBackup } from '@/contracts/backup'
import type { LocalFile } from '@/contracts/report'
import { parseBackup } from '@/services/payrollBackup'
import type { PayPeriod, PayrollRepository } from '@/contracts/payroll'
import { createMemoryPayrollRepository } from '@/repositories/memoryPayrollRepository'
import { createPayrollEntry } from '@/services/payroll'
import { endDateFor } from '@/services/payPeriod'
import { usePayroll } from '@/composables/usePayroll'

function sample(startDate = '2026-12-05'): PayPeriod {
  const entry = createPayrollEntry('example-id', 'Example Worker', 'employee')
  entry.rateHours[0] = { rateCents: 2000, hoursHundredths: 8000 }
  entry.fixedPayCents = 5000
  entry.bonusCents = 500
  entry.deductionCents = 1000
  entry.notes = 'One-time adjustment'
  return { startDate, endDate: endDateFor(startDate), entries: [entry] }
}

function deferred() {
  let resolve!: () => void
  let reject!: (reason: Error) => void
  const promise = new Promise<void>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}

describe('payroll workspace', () => {
  it('opens the latest saved period, not today; navigation does not create records', async () => {
    const repository = createMemoryPayrollRepository([sample('2026-11-21'), sample()])
    const payroll = usePayroll(async () => repository, '2027-04-08')
    await payroll.initialize()
    expect(payroll.selectedStartDate.value).toBe('2026-12-05')
    await payroll.navigate(1)
    expect(payroll.selectedStartDate.value).toBe('2026-12-19')
    expect(payroll.period.value).toBeNull()
    expect(await repository.listStartDates()).toEqual(['2026-11-21', '2026-12-05'])
    await payroll.selectPeriod('2026-12-10')
    expect(payroll.selectedStartDate.value).toBe('2026-12-05')
  })

  it('creates an independent period carrying forward rates and fixed pay while resetting hours and one-time items', async () => {
    const repository = createMemoryPayrollRepository([sample()])
    const payroll = usePayroll(async () => repository)
    await payroll.initialize()
    await payroll.navigate(1)
    await payroll.createPeriod()
    const saved = await repository.get('2026-12-19')
    expect(saved?.entries[0]).toMatchObject({
      name: 'Example Worker', fixedPayCents: 5000, bonusCents: 0, deductionCents: 0, notes: '',
      rateHours: [{rateCents: 2000, hoursHundredths: 0}, {rateCents: 0, hoursHundredths: 0}, {rateCents: 0, hoursHundredths: 0}],
    })
    await payroll.createPeriod()
    expect(await repository.listStartDates()).toEqual(['2026-12-05', '2026-12-19'])
    payroll.deleteEntry('example-id')
    await vi.waitFor(() => expect(payroll.saveStatus.value).toBe('saved'))
    expect((await repository.get('2026-12-19'))?.entries).toEqual([])
    expect((await repository.get('2026-12-05'))?.entries[0]).toMatchObject(sample().entries[0]!)
  })

  it('allows setting an arbitrary first period, then anchors subsequent jumps', async () => {
    const repository = createMemoryPayrollRepository()
    const payroll = usePayroll(async () => repository, '2026-12-27')
    await payroll.initialize()
    expect(payroll.period.value).toBeNull()
    await payroll.selectPeriod('2026-12-05')
    await payroll.createPeriod()
    await payroll.selectPeriod('2026-12-23')
    expect(payroll.selectedStartDate.value).toBe('2026-12-19')
  })

  it('serializes rapid edits and keeps navigation waiting for the newest save', async () => {
    const memory = createMemoryPayrollRepository([sample()])
    const gate = deferred()
    let saves = 0
    const repository: PayrollRepository = {
      ...memory,
      async save(value) {
        saves++
        if (saves === 1) await gate.promise
        await memory.save(value)
      },
    }
    const payroll = usePayroll(async () => repository)
    await payroll.initialize()
    const worker = payroll.period.value!.entries[0]!
    payroll.updateEntry({ ...worker, notes: 'initial edit' })
    await vi.waitFor(() => expect(saves).toBe(1))
    payroll.updateEntry({ ...worker, notes: 'latest edit' })
    const navigation = payroll.navigate(1)
    expect(payroll.busy.value).toBe(true)
    expect(saves).toBe(1)
    expect(payroll.warnBeforeClose()).toBe(true)
    gate.resolve()
    await navigation
    expect(saves).toBe(2)
    expect((await memory.get('2026-12-05'))?.entries[0]?.notes).toBe('latest edit')
    expect(payroll.selectedStartDate.value).toBe('2026-12-19')
  })

  it('retains latest unsaved edits on failure, blocks navigation, and retries explicitly', async () => {
    const memory = createMemoryPayrollRepository([sample()])
    const gate = deferred()
    let fail = true
    const repository: PayrollRepository = {
      ...memory,
      async save(value) {
        if (fail) await gate.promise
        await memory.save(value)
      },
    }
    const payroll = usePayroll(async () => repository)
    await payroll.initialize()
    const worker = payroll.period.value!.entries[0]!
    payroll.updateEntry({ ...worker, notes: 'first unsaved' })
    await Promise.resolve()
    payroll.updateEntry({ ...worker, notes: 'last unsaved' })
    gate.reject(new Error('disk unavailable'))
    await vi.waitFor(() => expect(payroll.saveStatus.value).toBe('error'))
    await payroll.navigate(1)
    expect(payroll.selectedStartDate.value).toBe('2026-12-05')
    expect(payroll.period.value?.entries[0]?.notes).toBe('last unsaved')
    expect(payroll.warnBeforeClose()).toBe(true)
    fail = false
    await payroll.retrySave()
    expect(payroll.saveStatus.value).toBe('saved')
    expect((await memory.get('2026-12-05'))?.entries[0]?.notes).toBe('last unsaved')
    expect(payroll.warnBeforeClose()).toBe(false)
  })

  it('opens saved changes in a new workspace session', async () => {
    const repository = createMemoryPayrollRepository()
    const first = usePayroll(async () => repository, '2026-12-05', () => 'added-worker')
    await first.initialize()
    await first.createPeriod()
    first.addEntry('Fictional Worker', 'contractor')
    await vi.waitFor(() => expect(first.saveStatus.value).toBe('saved'))
    const restarted = usePayroll(async () => repository, '2027-01-01')
    await restarted.initialize()
    expect(restarted.period.value?.entries[0]?.name).toBe('Fictional Worker')
  })

  it('lets the user retry a failed startup without creating a temporary payroll', async () => {
    const repository = createMemoryPayrollRepository()
    const load = vi.fn().mockRejectedValueOnce(new Error('cannot open')).mockResolvedValueOnce(repository)
    const payroll = usePayroll(load, '2026-12-05')
    await payroll.initialize()
    expect(payroll.saveStatus.value).toBe('error')
    await payroll.retrySave()
    expect(payroll.saveStatus.value).toBe('idle')
    expect(await repository.listStartDates()).toEqual([])
  })
  it('flushes pending edits before saving a consistent backup and blocks edits during the file operation', async () => {
    const memory = createMemoryPayrollRepository([sample()])
    const gate = deferred()
    const repository: PayrollRepository = { ...memory, async save(value) {
      await gate.promise
      await memory.save(value)
    } }
    const payroll = usePayroll(async () => repository)
    await payroll.initialize()
    payroll.updateEntry({ ...payroll.period.value!.entries[0]!, notes: 'Newest note' })
    const save = vi.fn(async (file: LocalFile) => {
      expect(parseBackup(new TextDecoder().decode(file.bytes)).periods[0]?.entries[0]?.notes).toBe('Newest note')
      return 'saved' as const
    })
    const backup = payroll.createBackup(save)
    expect(payroll.busy.value).toBe(true)
    expect(save).not.toHaveBeenCalled()
    payroll.deleteEntry('example-id')
    gate.resolve()
    expect((await backup).result).toBe('saved')
    expect(payroll.period.value?.entries).toHaveLength(1)
    expect(payroll.busy.value).toBe(false)
  })

  it('refreshes the selected period after an atomic restore', async () => {
    const original = sample()
    const repository = createMemoryPayrollRepository([original])
    const payroll = usePayroll(async () => repository)
    await payroll.initialize()
    const restored: PayrollBackup = {
      application: 'payroll-manager', version: 1, createdAt: '2026-12-28T12:00:00.000Z',
      periods: [sample('2026-12-19'), sample('2026-12-05')],
    }
    const safety = vi.fn(async (file: LocalFile) => {
      expect(parseBackup(new TextDecoder().decode(file.bytes)).periods).toEqual([original])
      return 'safety.json'
    })
    expect(await payroll.restoreBackup(restored, safety)).toBe('safety.json')
    expect(payroll.savedDates.value).toEqual(['2026-12-05', '2026-12-19'])
    expect(payroll.period.value?.startDate).toBe('2026-12-19')
    expect(payroll.saveStatus.value).toBe('saved')
  })

  it('leaves the workspace unchanged when a restore safety copy fails', async () => {
    const original = sample()
    const repository = createMemoryPayrollRepository([original])
    const payroll = usePayroll(async () => repository)
    await payroll.initialize()
    const replacement: PayrollBackup = {
      application: 'payroll-manager', version: 1, createdAt: '2026-12-28T12:00:00.000Z',
      periods: [],
    }
    await expect(payroll.restoreBackup(replacement, async () => {
      throw new Error('No disk space')
    })).rejects.toThrow()
    expect(payroll.period.value).toEqual(original)
    expect(await repository.snapshotAll()).toEqual([original])
    expect(payroll.busy.value).toBe(false)
  })

})

describe('payroll import persistence', () => {
  it('creates the initial imported period atomically at the explicitly chosen date, retaining fixed pay next period', async () => {
    const memory = createMemoryPayrollRepository()
    const payroll = usePayroll(async () => memory, '2026-12-28', () => 'imported-id')
    await payroll.initialize()
    const entries = sample().entries
    await payroll.importPeriod('2026-12-05', entries)
    expect(payroll.selectedStartDate.value).toBe('2026-12-05')
    expect(payroll.saveStatus.value).toBe('saved')
    expect((await memory.get('2026-12-05'))?.entries[0]).toEqual({ ...entries[0], id: 'imported-id' })
    await payroll.navigate(1)
    await payroll.createPeriod()
    expect((await memory.get('2026-12-19'))?.entries[0]).toMatchObject({
      fixedPayCents: 5000, bonusCents: 0, deductionCents: 0, notes: '',
      rateHours: [{ rateCents: 2000, hoursHundredths: 0 }, { rateCents: 0, hoursHundredths: 0 }, { rateCents: 0, hoursHundredths: 0 }],
    })
  })

  it('supports an explicit blank first-payroll start date', async () => {
    const memory = createMemoryPayrollRepository()
    const payroll = usePayroll(async () => memory, '2026-12-28')
    await payroll.initialize()
    await payroll.createPeriod('2026-12-05')
    expect(payroll.selectedStartDate.value).toBe('2026-12-05')
    expect(await memory.get('2026-12-05')).toEqual({ startDate: '2026-12-05', endDate: '2026-12-18', entries: [] })
    expect(await memory.get('2026-12-28')).toBeNull()
  })

  it('imports a historical gap without altering existing records, rejecting duplicates and off-cycle dates', async () => {
    const original = sample('2026-12-19')
    const memory = createMemoryPayrollRepository([original])
    const payroll = usePayroll(async () => memory, '2026-12-28', () => 'fresh-id')
    await payroll.initialize()
    await expect(payroll.importPeriod('2026-12-20', sample().entries)).rejects.toThrow('two-week schedule')
    await expect(payroll.importPeriod('2026-12-19', sample().entries)).rejects.toThrow('already exists')
    expect(await memory.snapshotAll()).toEqual([original])
    await payroll.importPeriod('2026-12-05', sample().entries)
    expect(payroll.selectedStartDate.value).toBe('2026-12-05')
    expect(await memory.get('2026-12-19')).toEqual(original)
    expect(await memory.listStartDates()).toEqual(['2026-12-05', '2026-12-19'])
  })

  it('does not create a blank initial period when persistence fails', async () => {
    const memory = createMemoryPayrollRepository()
    const repository = { ...memory, create: vi.fn().mockRejectedValue(new Error('disk full')) }
    const payroll = usePayroll(async () => repository, '2026-12-28')
    await payroll.initialize()
    await expect(payroll.importPeriod('2026-12-05', sample().entries)).rejects.toThrow('Could not save')
    expect(await memory.listStartDates()).toEqual([])
    expect(payroll.period.value).toBeNull()
    expect(payroll.selectedStartDate.value).toBe('2026-12-28')
    expect(payroll.busy.value).toBe(false)
  })

  it('waits for pending edits before writing the new period and prevents additional edits while busy', async () => {
    const memory = createMemoryPayrollRepository([sample()])
    const gate = deferred()
    const repository: PayrollRepository = { ...memory, async save(value) {
      await gate.promise
      await memory.save(value)
    } }
    const payroll = usePayroll(async () => repository)
    await payroll.initialize()
    payroll.updateEntry({ ...payroll.period.value!.entries[0]!, notes: 'Latest saved edit' })
    const importing = payroll.importPeriod('2026-12-19', sample().entries)
    expect(payroll.busy.value).toBe(true)
    expect(await memory.get('2026-12-19')).toBeNull()
    payroll.deleteEntry('example-id')
    gate.resolve()
    await importing
    expect((await memory.get('2026-12-05'))?.entries[0]?.notes).toBe('Latest saved edit')
    expect((await memory.get('2026-12-19'))?.entries).toHaveLength(1)
  })

  it('blocks import when earlier autosave fails, preserving unsaved edits', async () => {
    const memory = createMemoryPayrollRepository([sample()])
    const repository: PayrollRepository = { ...memory, save: vi.fn().mockRejectedValue(new Error('disk full')) }
    const payroll = usePayroll(async () => repository)
    await payroll.initialize()
    payroll.updateEntry({ ...payroll.period.value!.entries[0]!, notes: 'Not yet saved' })
    await expect(payroll.importPeriod('2026-12-19', sample().entries)).rejects.toThrow('Save your current payroll')
    expect(payroll.period.value?.entries[0]?.notes).toBe('Not yet saved')
    expect(payroll.saveStatus.value).toBe('error')
    expect(await memory.listStartDates()).toEqual(['2026-12-05'])
  })
})
