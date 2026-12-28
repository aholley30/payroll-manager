import type {
  PayrollCategory,
  PayrollEntry,
  PayrollTotals,
} from '@/contracts/payroll'

const maximumSafeCents = BigInt(Number.MAX_SAFE_INTEGER)

function toSafeCents(cents: bigint): number {
  if (cents < -maximumSafeCents || cents > maximumSafeCents) {
    throw new RangeError('Payroll amount exceeds supported limits.')
  }
  return Number(cents)
}

function isNonemptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function isNonnegativeSafeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function validatePayrollEntry(entry: unknown): asserts entry is PayrollEntry {
  if (!isRecord(entry)) {
    throw new TypeError('Invalid payroll entry.')
  }
  if (!isNonemptyString(entry.id) || !isNonemptyString(entry.name)) {
    throw new TypeError('A payroll entry requires an ID and name.')
  }
  if (entry.category !== 'employee' && entry.category !== 'contractor') {
    throw new TypeError('Invalid payroll category.')
  }
  if (!Array.isArray(entry.rateHours) || entry.rateHours.length !== 3) {
    throw new TypeError('A payroll entry requires three rate and hour slots.')
  }
  for (const slot of entry.rateHours) {
    if (!isRecord(slot) || !isNonnegativeSafeInteger(slot.rateCents)
      || !isNonnegativeSafeInteger(slot.hoursHundredths)) {
      throw new TypeError('Pay rates and hours must be nonnegative safe integers.')
    }
  }
  if (!isNonnegativeSafeInteger(entry.fixedPayCents)
    || !isNonnegativeSafeInteger(entry.bonusCents)
    || !isNonnegativeSafeInteger(entry.deductionCents)) {
    throw new TypeError('Fixed pay, bonus and deductions must be nonnegative safe integers.')
  }
  if (typeof entry.notes !== 'string') {
    throw new TypeError('Payroll notes must be text.')
  }
}

/**
 * All inputs are scaled integers. Accumulate hourly pay in hundredths of a
 * cent, round their sum half-up to the nearest cent, then apply fixed amounts.
 * BigInt preserves exact arithmetic even when an intermediate product
 * exceeds Number.MAX_SAFE_INTEGER.
 *
 * Negative net pay is retained so an excessive deduction is visible.
 */
export function calculateCheckCents(entry: PayrollEntry): number {
  validatePayrollEntry(entry)
  const hourlyHundredthCents = entry.rateHours.reduce(
    (sum, slot) => sum + BigInt(slot.rateCents) * BigInt(slot.hoursHundredths),
    0n,
  )
  const hourlyCents = (hourlyHundredthCents + 50n) / 100n
  return toSafeCents(
    hourlyCents + BigInt(entry.fixedPayCents) + BigInt(entry.bonusCents)
    - BigInt(entry.deductionCents),
  )
}

/** Category and grand totals sum the already-rounded individual checks. */
export function calculatePayrollTotals(entries: readonly PayrollEntry[]): PayrollTotals {
  let employeeCents = 0n
  let contractorCents = 0n
  for (const entry of entries) {
    const checkCents = BigInt(calculateCheckCents(entry))
    if (entry.category === 'employee') {
      employeeCents += checkCents
    } else {
      contractorCents += checkCents
    }
  }
  return {
    employeeCents: toSafeCents(employeeCents),
    contractorCents: toSafeCents(contractorCents),
    totalCents: toSafeCents(employeeCents + contractorCents),
  }
}

export function createPayrollEntry(
  id: string,
  name: string,
  category: PayrollCategory,
): PayrollEntry {
  const entry: PayrollEntry = {
    id,
    name: name.trim(),
    category,
    rateHours: [
      { rateCents: 0, hoursHundredths: 0 },
      { rateCents: 0, hoursHundredths: 0 },
      { rateCents: 0, hoursHundredths: 0 },
    ],
    fixedPayCents: 0,
    bonusCents: 0,
    deductionCents: 0,
    notes: '',
  }
  validatePayrollEntry(entry)
  return entry
}
