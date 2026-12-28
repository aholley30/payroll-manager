import type { DateOnly, PayPeriod, PayrollEntry, RateHours } from '@/contracts/payroll'
import { calculatePayrollTotals, validatePayrollEntry } from '@/services/payroll'

const dateOnlyFormat = /^\d{4}-\d{2}-\d{2}$/

function parseDateOnly(date: unknown): Date {
  if (typeof date !== 'string' || !dateOnlyFormat.test(date) || date.startsWith('0000-')) {
    throw new TypeError('Expected an ISO calendar date (YYYY-MM-DD).')
  }
  const parsed = new Date(`${date}T00:00:00.000Z`)
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new TypeError('Invalid calendar date.')
  }
  return parsed
}

/** UTC arithmetic avoids DST and local timezone shifts for date-only values. */
export function shiftDate(date: DateOnly, days: number): DateOnly {
  const parsed = parseDateOnly(date)
  if (!Number.isSafeInteger(days)) {
    throw new TypeError('Calendar day offset must be a safe integer.')
  }
  parsed.setUTCDate(parsed.getUTCDate() + days)
  if (!Number.isFinite(parsed.getTime()) || parsed.getUTCFullYear() < 1
    || parsed.getUTCFullYear() > 9999) {
    throw new RangeError('Calendar date exceeds supported limits.')
  }
  return parsed.toISOString().slice(0, 10)
}

/** A biweekly period includes the start date and the following 13 days. */
export function endDateFor(startDate: DateOnly): DateOnly {
  return shiftDate(startDate, 13)
}

export function validatePayPeriod(period: unknown): asserts period is PayPeriod {
  if (typeof period !== 'object' || period === null || Array.isArray(period)) {
    throw new TypeError('Invalid pay period.')
  }
  const { startDate, endDate, entries } = period as Record<string, unknown>
  if (typeof startDate !== 'string' || typeof endDate !== 'string'
    || endDate !== endDateFor(startDate)) {
    throw new TypeError('A payroll period must be exactly 14 days inclusive.')
  }
  if (!Array.isArray(entries)) {
    throw new TypeError('Pay period entries must be a list.')
  }
  const ids = new Set<string>()
  for (const entry of entries) {
    validatePayrollEntry(entry)
    if (ids.has(entry.id)) {
      throw new TypeError('Payroll entry IDs must be unique within a period.')
    }
    ids.add(entry.id)
  }
  // Prevent persistence of snapshots with unrepresentable check or total amounts.
  calculatePayrollTotals(entries)
}

function copyEntry(entry: PayrollEntry): PayrollEntry {
  const copyRateHours = (slot: RateHours): RateHours => ({
    rateCents: slot.rateCents,
    hoursHundredths: 0,
  })
  const [first, second, third] = entry.rateHours
  return {
    id: entry.id,
    name: entry.name,
    category: entry.category,
    rateHours: [copyRateHours(first), copyRateHours(second), copyRateHours(third)],
    fixedPayCents: entry.fixedPayCents,
    bonusCents: 0,
    deductionCents: 0,
    notes: '',
  }
}

export function copyPayrollPeriod(startDate: DateOnly, previous: PayPeriod | null): PayPeriod {
  const endDate = endDateFor(startDate)
  if (previous !== null) {
    validatePayPeriod(previous)
    if (previous.startDate >= startDate) {
      throw new RangeError('The copied payroll must be from an earlier pay period.')
    }
  }
  const period: PayPeriod = {
    startDate,
    endDate,
    entries: previous === null ? [] : previous.entries.map(copyEntry),
  }
  validatePayPeriod(period)
  return period
}

/** The workspace navigates one biweekly schedule, including gaps in saved history. */
export function validatePayrollHistory(periods: unknown): asserts periods is PayPeriod[] {
  if (!Array.isArray(periods)) throw new TypeError('Expected a list of pay periods.')
  for (const period of periods) validatePayPeriod(period)
  const dates = periods.map(period => period.startDate).sort()
  const first = dates[0]
  if (!first) return
  if (new Set(dates).size !== dates.length || dates.some(date =>
    (Date.parse(date) - Date.parse(first)) % (14 * 86_400_000) !== 0,
  )) {
    throw new TypeError('Payroll history must contain unique periods on the same biweekly schedule.')
  }
}
