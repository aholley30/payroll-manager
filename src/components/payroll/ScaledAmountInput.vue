<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { formatHundredths, isUnsignedDecimalInput, parseHundredths } from '@/services/payrollFormat'

const props = withDefaults(defineProps<{
  label: string
  value: number
  disabled?: boolean
  currency?: boolean
  deduction?: boolean
}>(), { disabled: false, currency: false, deduction: false })
const emit = defineEmits<{ change: [value: number]; validity: [valid: boolean] }>()

const id = useId()
const focused = ref(false)
const text = ref(formatHundredths(props.value))
const invalid = computed(() => parseHundredths(text.value) === null)
watch(invalid, (value) => emit('validity', !value), { immediate: true })

watch(() => props.value, (value) => {
  if (!focused.value) text.value = formatHundredths(value)
})

function update(event: Event) {
  const input = event.target as HTMLInputElement
  if (!isUnsignedDecimalInput(input.value)) {
    input.value = text.value
    return
  }
  text.value = input.value
  const parsed = parseHundredths(text.value)
  if (parsed !== null) emit('change', parsed)
}

function finish() {
  focused.value = false
  if (!invalid.value) text.value = formatHundredths(props.value)
}
</script>

<template>
  <div class="min-w-0 space-y-1.5">
    <label
      :for="id"
      class="block text-sm font-medium"
    >{{ label }}</label>
    <div
      class="flex items-center rounded-md border bg-background focus-within:ring-2 focus-within:ring-ring"
      :class="{ 'border-destructive': invalid }"
    >
      <span
        v-if="currency"
        class="shrink-0 whitespace-nowrap pl-3 text-muted-foreground"
        aria-hidden="true"
      >{{ deduction ? '$ −' : '$' }}</span>
      <input
        :id="id"
        :value="text"
        type="text"
        inputmode="decimal"
        autocomplete="off"
        :disabled="disabled"
        :aria-invalid="invalid"
        :aria-describedby="invalid ? `${id}-error` : undefined"
        class="min-h-11 min-w-0 flex-1 rounded-md bg-transparent px-3 text-base tabular-nums outline-none disabled:opacity-50"
        @focus="focused = true"
        @input="update"
        @blur="finish"
      >
    </div>
    <p
      v-if="invalid"
      :id="`${id}-error`"
      class="text-sm text-destructive"
      role="alert"
    >
      Enter a nonnegative amount with up to 2 decimal places. Last valid value retained.
    </p>
  </div>
</template>
