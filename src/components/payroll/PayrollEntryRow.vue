<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { ChevronDown, Trash2 } from '@lucide/vue'
import { CollapsibleContent, CollapsibleRoot, CollapsibleTrigger } from 'reka-ui'
import type { PayrollEntry, RateHours } from '@/contracts/payroll'
import { calculateCheckCents } from '@/services/payroll'
import { Button } from '@/components/ui/button'
import ConfirmDialog from '@/components/ui/alert-dialog/ConfirmDialog.vue'
import ScaledAmountInput from '@/components/payroll/ScaledAmountInput.vue'
import { formatCents } from '@/services/payrollFormat'

const props = withDefaults(defineProps<{
  entry: PayrollEntry
  open: boolean
  disabled: boolean
  deletable?: boolean
}>(), { deletable: true })
const emit = defineEmits<{
  update: [entry: PayrollEntry]
  remove: [id: string]
  'update:open': [value: boolean]
  validity: [valid: boolean]
}>()

const name = ref(props.entry.name)
const nameFocused = ref(false)
const updateError = ref('')
const nameId = useId()
const notesId = useId()
const invalidName = computed(() => !name.value.trim())
const amount = computed(() => calculateCheckCents(props.entry))
const invalidAmounts = ref<Record<string, boolean>>({})
const valid = computed(() => !invalidName.value && !updateError.value && !Object.values(invalidAmounts.value).some(Boolean))
watch(valid, value => emit('validity', value), { immediate: true })

function setAmountValidity(field: string, isValid: boolean) {
  invalidAmounts.value[field] = !isValid
}

watch(() => props.entry.name, (value) => {
  if (!nameFocused.value) name.value = value
})

function update(patch: Partial<PayrollEntry>) {
  const candidate = { ...props.entry, ...patch }
  try {
    calculateCheckCents(candidate)
    updateError.value = ''
    emit('update', candidate)
  } catch {
    updateError.value = 'This value is too large or invalid. The last valid payroll amount is unchanged.'
  }
}

function updateRate(index: number, field: keyof RateHours, value: number) {
  const rateHours: PayrollEntry['rateHours'] = [
    { ...props.entry.rateHours[0] },
    { ...props.entry.rateHours[1] },
    { ...props.entry.rateHours[2] },
  ]
  const rate = rateHours[index]
  if (!rate) return
  rate[field] = value
  update({ rateHours })
}

function updateName(event: Event) {
  name.value = (event.target as HTMLInputElement).value
  if (name.value.trim()) update({ name: name.value.trim() })
}

function finishName() {
  nameFocused.value = false
  if (!invalidName.value) name.value = props.entry.name
}
</script>

<template>
  <CollapsibleRoot
    :open="open"
    @update:open="$emit('update:open', $event)"
  >
    <CollapsibleTrigger as-child>
      <button
        type="button"
        class="flex min-h-16 w-full cursor-pointer items-center gap-3 px-4 py-3 text-left hover:bg-muted/70 focus-visible:outline-offset-[-2px]"
      >
        <span class="min-w-0 flex-1 break-words text-base font-medium">
          {{ entry.name }}
        </span>
        <span
          class="shrink-0 font-medium tabular-nums"
          :class="{ 'text-destructive': amount < 0 }"
        >
          {{ formatCents(amount) }}
        </span>
        <ChevronDown
          class="size-5 shrink-0 text-muted-foreground transition-transform"
          :class="{ 'rotate-180': open }"
          aria-hidden="true"
        />
      </button>
    </CollapsibleTrigger>
    <CollapsibleContent class="space-y-5 border-t bg-muted/30 p-4 sm:p-5">
      <div class="space-y-1.5">
        <label
          :for="nameId"
          class="block text-sm font-medium"
        >Full name</label>
        <input
          :id="nameId"
          :value="name"
          :disabled="disabled"
          :aria-invalid="invalidName"
          :aria-describedby="invalidName ? `${nameId}-error` : undefined"
          autocomplete="off"
          class="min-h-11 w-full rounded-md border bg-background px-3 text-base disabled:opacity-50"
          :class="{ 'border-destructive': invalidName }"
          @focus="nameFocused = true"
          @blur="finishName"
          @input="updateName"
        >
        <p
          v-if="invalidName"
          :id="`${nameId}-error`"
          class="text-sm text-destructive"
          role="alert"
        >
          Enter a name. Last valid name retained.
        </p>
      </div>
      <div class="space-y-3">
        <div
          v-for="(rate, index) in entry.rateHours"
          :key="index"
          class="grid grid-cols-2 gap-3"
        >
          <ScaledAmountInput
            :label="`Pay rate ${index + 1}`"
            :value="rate.rateCents"
            :disabled="disabled"
            currency
            @change="updateRate(index, 'rateCents', $event)"
            @validity="setAmountValidity(`rate-${index}`, $event)"
          />
          <ScaledAmountInput
            :label="`Hours ${index + 1}`"
            :value="rate.hoursHundredths"
            :disabled="disabled"
            @change="updateRate(index, 'hoursHundredths', $event)"
            @validity="setAmountValidity(`hours-${index}`, $event)"
          />
        </div>
      </div>
      <div class="grid gap-3 sm:grid-cols-3">
        <ScaledAmountInput
          label="Fixed pay"
          :value="entry.fixedPayCents"
          :disabled="disabled"
          currency
          @change="update({ fixedPayCents: $event })"
          @validity="setAmountValidity('fixedPayCents', $event)"
        />
        <ScaledAmountInput
          label="Bonus"
          :value="entry.bonusCents"
          :disabled="disabled"
          currency
          @change="update({ bonusCents: $event })"
          @validity="setAmountValidity('bonusCents', $event)"
        />
        <ScaledAmountInput
          label="Deduction"
          :value="entry.deductionCents"
          :disabled="disabled"
          currency
          deduction
          @change="update({ deductionCents: $event })"
          @validity="setAmountValidity('deductionCents', $event)"
        />
      </div>
      <div class="space-y-1.5">
        <label
          :for="notesId"
          class="block text-sm font-medium"
        >Notes</label>
        <textarea
          :id="notesId"
          :value="entry.notes"
          :disabled="disabled"
          rows="2"
          class="w-full rounded-md border bg-background px-3 py-2 text-base disabled:opacity-50"
          @input="update({ notes: ($event.target as HTMLTextAreaElement).value })"
        />
      </div>
      <p
        v-if="updateError"
        role="alert"
        class="text-sm text-destructive"
      >
        {{ updateError }}
      </p>
      <p
        v-if="amount < 0"
        role="alert"
        class="text-sm text-destructive"
      >
        Deductions exceed gross pay. Review these amounts before exporting payroll.
      </p>
      <div class="flex items-center justify-between gap-3 border-t pt-4">
        <span class="font-medium">Check amount</span>
        <span
          class="text-xl font-semibold tabular-nums"
          :class="{ 'text-destructive': amount < 0 }"
        >{{ formatCents(amount) }}</span>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <ConfirmDialog
          v-if="deletable"
          title="Delete row?"
          :description="`Are you sure you want to remove ${entry.name} from this payroll? Their payment will be removed from the selected period's total. Other pay periods will not be affected.`"
          confirm-label="Delete row"
          destructive
          :disabled="disabled"
          @confirm="$emit('remove', entry.id)"
        >
          <Button
            type="button"
            variant="ghost"
            class="bg-destructive/10 text-destructive hover:bg-destructive/20 hover:text-destructive"
            :disabled="disabled"
          >
            <Trash2
              class="size-4"
              aria-hidden="true"
            />
            Delete row
          </Button>
        </ConfirmDialog>
        <Button
          type="button"
          :disabled="disabled || !deletable && !valid"
          @click="$emit('update:open', false)"
        >
          Done
        </Button>
      </div>
    </CollapsibleContent>
  </CollapsibleRoot>
</template>
