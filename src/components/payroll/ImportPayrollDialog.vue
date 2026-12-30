<script setup lang="ts">
import { computed, ref, shallowRef, useId, watch } from 'vue'
import {
  DialogClose, DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogRoot, DialogTitle,
} from 'reka-ui'
import type { DateOnly, PayrollEntry } from '@/contracts/payroll'
import type { ImportDraft, ImportSheet } from '@/contracts/payrollImport'
import { IMPORT_CATEGORY_NAMES } from '@/contracts/payrollImport'
import { choosePayrollWorkbook } from '@/repositories/importFileRepository'
import { readPayrollWorkbook } from '@/services/readPayrollWorkbook'
import { parsePayrollSheet, reconcileImport, validateImportDate } from '@/services/payrollImport'
import { formatCents, formatDateRange } from '@/services/payrollFormat'
import { Button } from '@/components/ui/button'
import Select from '@/components/ui/select/Select.vue'
import ImportReviewRow from '@/components/payroll/ImportReviewRow.vue'

const props = defineProps<{
  open: boolean
  native: boolean
  disabled: boolean
  savedDates: DateOnly[]
  importPeriod: (date: DateOnly, entries: PayrollEntry[]) => Promise<void>
}>()
const emit = defineEmits<{ 'update:open': [value: boolean]; 'restore-focus': [event: Event] }>()
const sheets = shallowRef<ImportSheet[]>([])
const selectedSheet = ref('')
const draftVersion = ref(0)
const draft = shallowRef<ImportDraft | null>(null)
const date = ref('')
const working = ref(false)
const error = ref('')
const resolved = shallowRef<Record<number, PayrollEntry | null>>({})
const acknowledged = ref(false)
const id = useId()

const categories = ['employee', 'contractor'] as const
const sheetOptions = computed(() => sheets.value.map(sheet => ({ value: sheet.sheet, label: sheet.sheet })))
const entries = computed(() => draft.value?.rows.map(row => resolved.value[row.sourceRow] ?? row.entry) ?? [])
const unresolved = computed(() => draft.value?.rows.filter(row => !resolved.value[row.sourceRow]).length ?? 0)
const dateError = computed(() => {
  if (!date.value) return ''
  try {
    validateImportDate(date.value, props.savedDates)
    return ''
  } catch (reason) {
    return reason instanceof Error ? reason.message : 'Choose a valid pay-period date.'
  }
})
const range = computed(() => date.value && !dateError.value
  ? formatDateRange(date.value, validateImportDate(date.value, props.savedDates)) : '')
const summary = computed(() => {
  if (!draft.value || unresolved.value) return null
  try {
    return reconcileImport(draft.value, entries.value)
  } catch {
    return null
  }
})
const ready = computed(() => Boolean(summary.value && range.value && !working.value && !props.disabled
  && (!summary.value.warnings.length || acknowledged.value)))

watch([entries, date], () => { acknowledged.value = false }, { flush: 'sync' })

function resetWorkbook() {
  sheets.value = []
  selectedSheet.value = ''
  draft.value = null
  resolved.value = {}
  acknowledged.value = false
  error.value = ''
}

function closeDialog(value: boolean) {
  if (!value && working.value) return
  emit('update:open', value)
  if (!value) {
    resetWorkbook()
    date.value = ''
  }
}

function chooseSheet(name: string) {
  draftVersion.value++
  selectedSheet.value = name
  draft.value = null
  resolved.value = {}
  acknowledged.value = false
  error.value = ''
  const sheet = sheets.value.find(candidate => candidate.sheet === name)
  if (!sheet) return
  try {
    draft.value = parsePayrollSheet(sheet)
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : 'The worksheet could not be imported.'
  }
}

async function loadWorkbook(load: () => Promise<ImportSheet[] | null>) {
  if (working.value || props.disabled) return
  working.value = true
  error.value = ''
  try {
    const loaded = await load()
    if (!loaded) return
    resetWorkbook()
    sheets.value = loaded
    if (loaded.length === 1) chooseSheet(loaded[0]!.sheet)
  } catch (reason) {
    resetWorkbook()
    error.value = reason instanceof Error ? reason.message : 'Unable to open that workbook.'
  } finally {
    working.value = false
  }
}

function pickLocalFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) void loadWorkbook(() => readPayrollWorkbook(file))
}

function resolveRow(row: number, entry: PayrollEntry | null) {
  resolved.value = { ...resolved.value, [row]: entry }
}

async function save() {
  if (!ready.value) return
  working.value = true
  error.value = ''
  try {
    await props.importPeriod(date.value, entries.value)
    working.value = false
    closeDialog(false)
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : 'Could not import payroll. Try again.'
  } finally {
    working.value = false
  }
}
</script>

<template>
  <DialogRoot
    :open="open"
    @update:open="closeDialog"
  >
    <DialogPortal>
      <DialogOverlay class="fixed inset-0 z-40 bg-black/55" />
      <DialogContent
        class="fixed top-1/2 left-1/2 z-50 max-h-[90vh] w-[min(94vw,52rem)] -translate-x-1/2 -translate-y-1/2 space-y-5 overflow-auto rounded-lg border bg-card p-6 text-card-foreground shadow-xl"
        @close-auto-focus="emit('restore-focus', $event)"
      >
        <DialogTitle class="text-xl font-semibold">
          Import existing payroll
        </DialogTitle>
        <DialogDescription class="text-muted-foreground">
          Choose an Excel workbook and review the workers and amounts before saving a new pay period. Existing payrolls will not be overwritten.
        </DialogDescription>
        <section class="space-y-3 rounded-md border p-4">
          <h3 class="font-semibold">
            Pay period and workbook
          </h3>
          <label
            :for="`${id}-date`"
            class="block text-sm font-medium"
          >Pay period start date</label>
          <input
            :id="`${id}-date`"
            v-model="date"
            type="date"
            min="0001-01-01"
            max="9999-12-18"
            :disabled="working || disabled"
            class="min-h-11 w-full rounded-md border bg-background px-3 text-base sm:max-w-xs"
          >
          <p
            v-if="dateError"
            role="alert"
            class="text-sm text-destructive"
          >
            {{ dateError }}
          </p>
          <p
            v-else-if="range"
            role="status"
            class="font-semibold"
          >
            {{ range }}
          </p>
          <div>
            <Button
              v-if="native"
              type="button"
              variant="outline"
              :disabled="working || disabled"
              @click="loadWorkbook(choosePayrollWorkbook)"
            >
              {{ sheets.length ? 'Choose another Excel file' : 'Choose Excel file' }}
            </Button>
            <label
              v-else
              class="block space-y-1 text-sm font-medium"
            >
              Choose Excel file
              <input
                type="file"
                accept=".xlsx"
                :disabled="working || disabled"
                class="block w-full rounded-md border bg-background p-2"
                @change="pickLocalFile"
              >
            </label>
          </div>
          <div v-if="sheets.length > 1">
            <label
              :for="`${id}-sheet`"
              class="mb-1 block text-sm font-medium"
            >Worksheet</label>
            <Select
              :id="`${id}-sheet`"
              :model-value="selectedSheet"
              :options="sheetOptions"
              placeholder="Select payroll worksheet"
              :disabled="working || disabled"
              @update:model-value="chooseSheet"
            />
          </div>
          <p
            v-else-if="selectedSheet"
            class="text-sm text-muted-foreground"
          >
            Worksheet: {{ selectedSheet }}
          </p>
        </section>

        <template v-if="draft">
          <p
            v-if="unresolved"
            role="status"
            class="rounded-md border border-input bg-muted p-3 font-medium"
          >
            Review {{ unresolved }} {{ unresolved === 1 ? 'worker' : 'workers' }} before importing.
          </p>
          <p class="text-sm text-muted-foreground">
            Expand a worker to review or correct their pay details. Warnings do not prevent importing once reviewed.
          </p>
          <section
            v-for="category in categories"
            :key="`${draftVersion}-${category}`"
            class="space-y-2"
          >
            <h3 class="text-lg font-semibold">
              {{ IMPORT_CATEGORY_NAMES[category] }} ({{ draft.rows.filter(row => row.entry.category === category).length }})
            </h3>
            <ImportReviewRow
              v-for="row in draft.rows.filter(item => item.entry.category === category)"
              :key="row.sourceRow"
              :row="row"
              :disabled="working || disabled"
              @resolve="resolveRow"
            />
          </section>
          <section
            v-if="summary"
            class="space-y-2 rounded-lg border bg-muted/30 p-4"
          >
            <div class="flex justify-between gap-2">
              <span>Employees</span>
              <span class="tabular-nums">{{ formatCents(summary.totals.employeeCents) }}</span>
            </div>
            <div class="flex justify-between gap-2">
              <span>1099 Contractors</span>
              <span class="tabular-nums">{{ formatCents(summary.totals.contractorCents) }}</span>
            </div>
            <div class="flex justify-between gap-2 border-t pt-2 text-lg font-semibold">
              <span>Total payroll</span>
              <span class="tabular-nums">{{ formatCents(summary.totals.totalCents) }}</span>
            </div>
          </section>
          <p
            v-else-if="!unresolved"
            role="alert"
            class="text-destructive"
          >
            The payroll total is invalid or exceeds supported limits. Review the amounts.
          </p>
          <section
            v-if="summary?.warnings.length"
            class="space-y-3 rounded-md border border-amber-400/70 bg-amber-50/50 p-4 dark:border-amber-600/70 dark:bg-amber-950/20"
          >
            <h3 class="font-semibold">
              Review {{ summary.warnings.length }} {{ summary.warnings.length === 1 ? 'warning' : 'warnings' }}
            </h3>
            <ul class="list-disc space-y-1 pl-5 text-sm">
              <li
                v-for="(warning, index) in summary.warnings"
                :key="index"
              >
                {{ warning }}
              </li>
            </ul>
            <label class="flex items-start gap-3 font-medium">
              <input
                v-model="acknowledged"
                type="checkbox"
                :disabled="working || disabled"
                class="mt-1 size-5 shrink-0"
              >
              I reviewed these warnings and want to import the calculated amounts shown.
            </label>
          </section>
        </template>
        <p
          v-if="error"
          role="alert"
          class="rounded-md border border-destructive/60 p-3 text-sm text-destructive"
        >
          {{ error }} Verify the workbook and choose it again if needed.
        </p>
        <p
          v-if="working"
          role="status"
          class="text-sm text-muted-foreground"
        >
          Working… Please wait.
        </p>
        <div class="sticky bottom-0 space-y-2 border-t bg-card py-3">
          <p
            v-if="range"
            class="text-right text-sm font-medium"
          >
            Import into {{ range }}
          </p>
          <div class="flex flex-wrap justify-end gap-2">
            <DialogClose as-child>
              <Button
                type="button"
                variant="outline"
                :disabled="working"
              >
                Cancel
              </Button>
            </DialogClose>
            <Button
              type="button"
              :disabled="!ready"
              @click="save"
            >
              {{ draft ? `Import ${draft.rows.length} workers` : 'Import payroll' }}
            </Button>
          </div>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
