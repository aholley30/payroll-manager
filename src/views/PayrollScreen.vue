<script setup lang="ts">
import { computed } from 'vue'
import { ArrowRight, CalendarPlus } from '@lucide/vue'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from 'reka-ui'
import type { DateOnly, PayPeriod, PayrollCategory, PayrollEntry, PayrollSaveStatus } from '@/contracts/payroll'
import { calculatePayrollTotals } from '@/services/payroll'
import { Button } from '@/components/ui/button'
import ConfirmDialog from '@/components/ui/alert-dialog/ConfirmDialog.vue'
import FirstPayrollSetup from '@/components/payroll/FirstPayrollSetup.vue'
import ExportMenu from '@/components/payroll/ExportMenu.vue'
import PayPeriodSelector from '@/components/payroll/PayPeriodSelector.vue'
import PayrollPersonnelList from '@/components/payroll/PayrollPersonnelList.vue'
import { formatCents } from '@/services/payrollFormat'

const props = defineProps<{
  selectedStartDate: DateOnly
  period: PayPeriod | null
  savedDates: DateOnly[]
  saveStatus: PayrollSaveStatus
  error: string | null
  busy: boolean
}>()

defineEmits<{
  'select-period': [startDate: DateOnly]
  navigate: [direction: -1 | 1]
  'create-period': [startDate?: DateOnly]
  'add-entry': [name: string, category: PayrollCategory]
  'update-entry': [entry: PayrollEntry]
  'delete-entry': [id: string]
  'retry-save': []
}>()

const categories = [
  { value: 'employee', label: 'Employees' },
  { value: 'contractor', label: '1099 Contractors' },
] as const

const totals = computed(() => calculatePayrollTotals(props.period?.entries ?? []))
const latest = computed(() => [...props.savedDates].sort().at(-1))
const hasEarlier = computed(() => props.savedDates.some(date => date < props.selectedStartDate))
const saveMessage = computed(() => {
  if (props.saveStatus === 'saving') return 'Saving payroll…'
  if (props.saveStatus === 'saved') return 'All changes saved'
  if (props.saveStatus === 'error') return 'Payroll could not be saved'
  return ''
})
</script>

<template>
  <div class="space-y-5 sm:space-y-6">
    <div class="flex items-center justify-between gap-4">
      <h1
        id="payroll-heading"
        tabindex="-1"
        class="text-[28px] font-semibold tracking-tight"
      >
        Payroll
      </h1>
      <div class="flex flex-wrap items-start justify-end gap-2">
        <ExportMenu
          v-if="period"
          :period="period"
          :disabled="busy || saveStatus !== 'saved'"
        />
        <slot name="settings" />
      </div>
    </div>

    <PayPeriodSelector
      v-if="savedDates.length"
      :selected-start-date="selectedStartDate"
      :saved-dates="savedDates"
      :busy="busy"
      @select="$emit('select-period', $event)"
      @navigate="$emit('navigate', $event)"
    />

    <div
      v-if="error || saveStatus === 'error'"
      role="alert"
      class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/60 bg-card p-4"
    >
      <div>
        <p class="font-semibold text-destructive">
          Payroll needs attention
        </p>
        <p class="mt-1 text-sm">
          {{ error || 'Your last change could not be saved. Try again.' }}
        </p>
      </div>
      <Button
        v-if="saveStatus === 'error'"
        type="button"
        :disabled="busy"
        variant="outline"
        @click="$emit('retry-save')"
      >
        Retry
      </Button>
    </div>

    <template v-if="period">
      <section
        aria-label="Payroll totals"
        class="grid rounded-lg border bg-card text-card-foreground sm:grid-cols-3"
      >
        <div class="space-y-1 border-b p-5 sm:col-span-1 sm:border-r sm:border-b-0">
          <p class="text-sm text-muted-foreground">
            Total payroll
          </p>
          <p
            class="break-words text-[32px] leading-tight font-semibold tracking-tight tabular-nums"
            :class="{ 'text-destructive': totals.totalCents < 0 }"
          >
            {{ formatCents(totals.totalCents) }}
          </p>
        </div>
        <div
          v-for="group in categories"
          :key="group.value"
          class="space-y-1 border-b p-5 last:border-b-0 sm:border-r sm:border-b-0 sm:last:border-r-0"
        >
          <p class="text-sm text-muted-foreground">
            {{ group.label }}
          </p>
          <p class="break-words text-xl font-semibold tabular-nums">
            {{ formatCents(group.value === 'employee' ? totals.employeeCents : totals.contractorCents) }}
          </p>
        </div>
      </section>

      <TabsRoot default-value="employee">
        <TabsList
          aria-label="Personnel categories"
          class="grid w-full grid-cols-2 gap-1 rounded-lg bg-muted p-1"
        >
          <TabsTrigger
            v-for="group in categories"
            :key="group.value"
            :value="group.value"
            class="min-h-14 cursor-pointer rounded-md px-2 py-2 text-center text-lg font-semibold text-muted-foreground transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground focus-visible:outline-offset-[-3px]"
          >
            {{ group.label }}
          </TabsTrigger>
        </TabsList>
        <TabsContent
          v-for="group in categories"
          :key="group.value"
          :value="group.value"
          class="mt-3"
        >
          <PayrollPersonnelList
            :key="`${period.startDate}-${group.value}`"
            :category="group.value"
            :entries="period.entries"
            :subtotal-cents="group.value === 'employee' ? totals.employeeCents : totals.contractorCents"
            :disabled="busy"
            @add="(name, category) => $emit('add-entry', name, category)"
            @update="$emit('update-entry', $event)"
            @remove="$emit('delete-entry', $event)"
          />
        </TabsContent>
      </TabsRoot>

      <p
        role="status"
        aria-live="polite"
        class="text-right text-sm text-muted-foreground"
      >
        {{ saveMessage }}
      </p>
      <div
        v-if="latest === selectedStartDate"
        class="border-t pt-4"
      >
        <Button
          type="button"
          class="w-full sm:w-auto"
          :disabled="busy"
          @click="$emit('navigate', 1)"
        >
          Start next payroll
          <ArrowRight
            class="size-4"
            aria-hidden="true"
          />
        </Button>
      </div>
    </template>

    <FirstPayrollSetup
      v-else-if="!savedDates.length && !busy && saveStatus !== 'error'"
      :busy="busy"
      @create="$emit('create-period', $event)"
    >
      <slot name="first-import" />
    </FirstPayrollSetup>
    <section
      v-else-if="!busy && saveStatus !== 'error'"
      class="space-y-3 rounded-lg border bg-card px-6 py-12 text-center text-card-foreground"
    >
      <CalendarPlus
        class="mx-auto size-9 text-muted-foreground"
        aria-hidden="true"
      />
      <h2 class="text-xl font-semibold">
        No payroll for this period
      </h2>
      <p class="mx-auto max-w-lg text-muted-foreground">
        Create a payroll when you're ready. Other pay periods will remain unchanged.
      </p>
      <ConfirmDialog
        title="Create payroll?"
        :description="hasEarlier
          ? 'Names, categories, pay rates, and fixed pay will carry forward from the most recent earlier payroll. Hours worked, bonuses, deductions, and notes will be cleared.'
          : 'This will create an empty payroll for the selected period. Existing pay periods will remain unchanged.'"
        confirm-label="Create payroll"
        :disabled="busy"
        @confirm="$emit('create-period')"
      >
        <Button
          type="button"
          :disabled="busy"
        >
          Create payroll
        </Button>
      </ConfirmDialog>
    </section>
    <p
      v-else-if="busy"
      role="status"
      class="rounded-lg border bg-card p-6 text-center text-muted-foreground"
    >
      Loading payroll…
    </p>
  </div>
</template>
