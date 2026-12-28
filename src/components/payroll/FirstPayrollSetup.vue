<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { CalendarPlus } from '@lucide/vue'
import { endDateFor } from '@/services/payPeriod'
import { formatDateRange } from '@/services/payrollFormat'
import { Button } from '@/components/ui/button'
import ConfirmDialog from '@/components/ui/alert-dialog/ConfirmDialog.vue'

defineProps<{ busy: boolean }>()
defineEmits<{ create: [start: string] }>()

const date = ref('')
const dateId = useId()
const range = computed(() => {
  try {
    return date.value ? formatDateRange(date.value, endDateFor(date.value)) : ''
  } catch {
    return ''
  }
})
</script>

<template>
  <section class="space-y-5 rounded-lg border bg-card px-6 py-10 text-center text-card-foreground">
    <CalendarPlus
      class="mx-auto size-9 text-muted-foreground"
      aria-hidden="true"
    />
    <h2 class="text-xl font-semibold">
      Set up your first payroll
    </h2>
    <p class="mx-auto max-w-lg text-muted-foreground">
      Choose the first day of your two-week pay period, or import your existing Excel workbook.
    </p>
    <div class="mx-auto max-w-sm space-y-2 text-left">
      <label
        :for="dateId"
        class="text-sm font-medium"
      >First pay period start date</label>
      <input
        :id="dateId"
        v-model="date"
        type="date"
        min="0001-01-01"
        max="9999-12-18"
        :disabled="busy"
        class="min-h-11 w-full rounded-md border bg-background px-3 text-base"
      >
      <p
        v-if="range"
        role="status"
        class="text-base font-semibold"
      >
        {{ range }}
      </p>
      <p
        v-else-if="date"
        role="alert"
        class="text-sm text-destructive"
      >
        Choose a valid start date.
      </p>
    </div>
    <div class="flex flex-wrap justify-center gap-3">
      <ConfirmDialog
        title="Start your first payroll?"
        :description="`Create an empty payroll for ${range}. Future pay periods will follow this two-week schedule.`"
        confirm-label="Start payroll"
        :disabled="busy || !range"
        @confirm="$emit('create', date)"
      >
        <Button
          type="button"
          :disabled="busy || !range"
        >
          Start first payroll
        </Button>
      </ConfirmDialog>
      <slot />
    </div>
  </section>
</template>
