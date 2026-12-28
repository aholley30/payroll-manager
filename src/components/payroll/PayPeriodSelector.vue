<script setup lang="ts">
import { computed, useId } from 'vue'
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import Select from '@/components/ui/select/Select.vue'
import type { DateOnly } from '@/contracts/payroll'
import { endDateFor } from '@/services/payPeriod'
import { formatDateRange } from '@/components/payroll/format'

const props = defineProps<{
  selectedStartDate: DateOnly
  savedDates: DateOnly[]
  busy: boolean
}>()
const emit = defineEmits<{
  select: [startDate: DateOnly]
  navigate: [direction: -1 | 1]
}>()

const savedPeriodsId = useId()
const sortedDates = computed(() => [...props.savedDates].sort().reverse())
const savedPeriodOptions = computed(() => sortedDates.value.map(date => ({
  value: date,
  label: formatDateRange(date, endDateFor(date)),
})))
const latest = computed(() => sortedDates.value[0])
const isSaved = computed(() => props.savedDates.includes(props.selectedStartDate))
const status = computed(() => !isSaved.value
  ? 'No payroll created for this period'
  : latest.value === props.selectedStartDate ? 'Latest saved payroll' : 'Previous payroll')

function selectFirstStartDate(event: Event) {
  const input = event.target as HTMLInputElement
  if (input.value && input.validity.valid) {
    emit('select', input.value)
  }
}
</script>

<template>
  <section
    aria-label="Pay period"
    class="space-y-4 rounded-lg border bg-card p-4 text-card-foreground sm:p-5"
  >
    <div class="flex items-center gap-3">
      <Button
        type="button"
        variant="outline"
        size="icon"
        :disabled="busy"
        aria-label="Previous pay period"
        @click="$emit('navigate', -1)"
      >
        <ChevronLeft
          class="size-5"
          aria-hidden="true"
        />
      </Button>
      <div class="min-w-0 flex-1 text-center">
        <p class="text-sm text-muted-foreground">
          Pay period
        </p>
        <h2 class="mt-1 text-lg font-semibold sm:text-xl">
          {{ formatDateRange(selectedStartDate, endDateFor(selectedStartDate)) }}
        </h2>
        <p class="mt-1 text-sm text-muted-foreground">
          {{ status }}
        </p>
      </div>
      <Button
        type="button"
        variant="outline"
        size="icon"
        :disabled="busy"
        aria-label="Next pay period"
        @click="$emit('navigate', 1)"
      >
        <ChevronRight
          class="size-5"
          aria-hidden="true"
        />
      </Button>
    </div>
    <div class="flex flex-wrap items-end justify-center gap-3 border-t pt-4">
      <div
        v-if="sortedDates.length"
        class="flex w-full min-w-0 max-w-sm flex-col gap-1.5 text-sm font-medium"
      >
        <label :for="savedPeriodsId">Saved pay periods</label>
        <Select
          :id="savedPeriodsId"
          :model-value="isSaved ? selectedStartDate : ''"
          :options="savedPeriodOptions"
          :disabled="busy"
          placeholder="Select saved period"
          @update:model-value="$emit('select', $event)"
        />
      </div>
      <label
        v-if="!latest"
        class="flex min-w-44 flex-1 flex-col gap-1.5 text-sm font-medium"
      >
        First pay period start date
        <input
          :value="selectedStartDate"
          :disabled="busy"
          type="date"
          max="9999-12-18"
          min="0001-01-01"
          class="min-h-11 w-full rounded-md border bg-background px-3 py-2 text-base text-foreground disabled:opacity-50"
          @change="selectFirstStartDate"
        >
      </label>
      <Button
        v-if="latest && selectedStartDate !== latest"
        variant="outline"
        type="button"
        :disabled="busy"
        @click="$emit('select', latest)"
      >
        Go to latest payroll
      </Button>
    </div>
  </section>
</template>
