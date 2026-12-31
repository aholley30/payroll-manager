<script setup lang="ts">
import { computed, ref, shallowRef, useId, watch } from 'vue'
import type { ImportRow } from '@/contracts/payrollImport'
import type { PayrollEntry } from '@/contracts/payroll'
import { resolveImportRow } from '@/services/payrollImport'
import { formatCents, parseHundredths } from '@/services/payrollFormat'
import { Button } from '@/components/ui/button'
import Select from '@/components/ui/select/Select.vue'
import PayrollEntryRow from '@/components/payroll/PayrollEntryRow.vue'

const props = defineProps<{ row: ImportRow; disabled: boolean }>()
const emit = defineEmits<{ resolve: [row: number, entry: PayrollEntry | null] }>()
const needsReview = props.row.oneHourSlots.length > 0 || props.row.adjustmentNeedsReview
const reviewed = shallowRef<PayrollEntry | null>(needsReview ? null : resolveImportRow(props.row, { fixedPaySlots: [] }))
const choices = ref<Record<number, string>>({})
const deduction = ref('')
const notes = ref(props.row.entry.notes)
const expanded = ref(false)
const editorValid = ref(true)
const error = ref('')
const id = useId()
const deductionCents = computed(() => parseHundredths(deduction.value))
const ready = computed(() => props.row.oneHourSlots.every(slot => ['fixed', 'hourly'].includes(choices.value[slot] ?? ''))
  && (!props.row.adjustmentNeedsReview || deductionCents.value !== null))

watch([reviewed, editorValid], ([entry, valid]) => emit('resolve', props.row.sourceRow, valid ? entry : null), { immediate: true })

function confirmRow() {
  if (!ready.value || props.disabled) return
  try {
    reviewed.value = resolveImportRow(props.row, {
      fixedPaySlots: props.row.oneHourSlots.filter(slot => choices.value[slot] === 'fixed'),
      adjustment: props.row.adjustmentNeedsReview && deductionCents.value !== null
        ? { deductionCents: deductionCents.value, notes: notes.value } : undefined,
    })
    error.value = ''
  } catch {
    error.value = 'These values are invalid. Review the payment amount and deduction.'
  }
}

function reviewAgain() {
  reviewed.value = null
  editorValid.value = true
  expanded.value = false
}
</script>

<template>
  <div
    class="overflow-hidden rounded-md border"
    :class="{ 'border-destructive/70 ring-1 ring-destructive/20': !reviewed || !editorValid }"
  >
    <p
      v-if="!reviewed || !editorValid"
      class="border-b border-destructive/30 bg-destructive/5 px-4 py-2 text-sm font-semibold text-destructive"
    >
      Review required
    </p>
    <div
      v-if="row.inputWarnings.length"
      class="space-y-1 border-b bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100"
    >
      <p class="font-medium">
        Review imported values
      </p>
      <ul class="list-disc space-y-1 pl-5">
        <li
          v-for="warning in row.inputWarnings"
          :key="warning"
        >
          {{ warning }}
        </li>
      </ul>
    </div>
    <div
      v-if="!reviewed"
      class="space-y-3 bg-muted/40 p-4"
    >
      <p class="font-semibold">
        {{ row.entry.name }} <span class="text-sm font-normal text-muted-foreground">(row {{ row.sourceRow }})</span>
      </p>
      <div
        v-for="slot in row.oneHourSlots"
        :key="slot"
        class="space-y-1.5"
      >
        <label
          :for="`${id}-slot-${slot}`"
          class="block text-sm font-medium"
        >
          Pay rate {{ slot + 1 }}: {{ formatCents(row.entry.rateHours[slot]!.rateCents) }} × 1 hour
        </label>
        <Select
          :id="`${id}-slot-${slot}`"
          :model-value="choices[slot] ?? ''"
          placeholder="Is this fixed pay or hours worked?"
          :options="[{ value: 'fixed', label: 'Fixed pay (carry forward)' }, { value: 'hourly', label: 'One hour worked (reset next payroll)' }]"
          :disabled="disabled"
          @update:model-value="choices[slot] = $event"
        />
      </div>
      <div
        v-if="row.adjustmentNeedsReview"
        class="space-y-2"
      >
        <p class="text-sm">
          Original notes/deductions: {{ row.entry.notes }}
        </p>
        <label
          :for="`${id}-deduction`"
          class="block text-sm font-medium"
        >Deduction amount (enter 0 if this is only a note)</label>
        <input
          :id="`${id}-deduction`"
          v-model="deduction"
          inputmode="decimal"
          type="text"
          placeholder="0.00"
          :disabled="disabled"
          class="min-h-11 w-full rounded-md border bg-background px-3"
        >
        <label
          :for="`${id}-notes`"
          class="block text-sm font-medium"
        >Notes to keep</label>
        <textarea
          :id="`${id}-notes`"
          v-model="notes"
          rows="2"
          :disabled="disabled"
          class="w-full rounded-md border bg-background p-2"
        />
      </div>
      <p
        v-if="error"
        role="alert"
        class="text-sm text-destructive"
      >
        {{ error }}
      </p>
      <Button
        type="button"
        :disabled="disabled || !ready"
        @click="confirmRow"
      >
        Confirm worker
      </Button>
    </div>
    <template v-else>
      <PayrollEntryRow
        :entry="reviewed"
        :open="expanded"
        :disabled="disabled"
        :deletable="false"
        @update:open="expanded = $event"
        @update="reviewed = $event"
        @validity="editorValid = $event"
      />
      <div class="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2 text-sm text-muted-foreground">
        <span>Row {{ row.sourceRow }} · Workbook check: {{ row.reportedCheckCents === null ? 'Unavailable' : formatCents(row.reportedCheckCents) }}</span>
        <Button
          v-if="needsReview"
          type="button"
          variant="ghost"
          :disabled="disabled"
          @click="reviewAgain"
        >
          Reset to workbook values
        </Button>
      </div>
    </template>
  </div>
</template>
