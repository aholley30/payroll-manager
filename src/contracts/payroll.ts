/** Dates are local calendar dates in ISO YYYY-MM-DD format, not timestamps. */
export type DateOnly = string

export type PayrollCategory = 'employee' | 'contractor'

export interface RateHours {
  /** Hourly rate, in whole US cents. */
  rateCents: number
  /** Hours worked, in hundredths of an hour. */
  hoursHundredths: number
}

export interface PayrollEntry {
  id: string
  name: string
  category: PayrollCategory
  rateHours: [RateHours, RateHours, RateHours]
  fixedPayCents: number
  bonusCents: number
  deductionCents: number
  notes: string
}

/** An independent saved 14-day payroll snapshot. */
export interface PayPeriod {
  startDate: DateOnly
  endDate: DateOnly
  entries: PayrollEntry[]
}

export interface PayrollTotals {
  employeeCents: number
  contractorCents: number
  totalCents: number
}

/**
 * A create must fail if that start date already exists; a save must fail if it
 * does not exist. Each write replaces only one whole snapshot atomically.
 */
export interface PayrollRepository {
  listStartDates(): Promise<DateOnly[]>
  get(startDate: DateOnly): Promise<PayPeriod | null>
  create(period: PayPeriod): Promise<void>
  save(period: PayPeriod): Promise<void>
  /** Read all saved periods from a single consistent database snapshot. */
  snapshotAll(): Promise<PayPeriod[]>
  /** Replace the entire history atomically, or leave it unchanged on failure. */
  replaceAll(periods: PayPeriod[]): Promise<void>
}

export type PayrollSaveStatus = 'idle' | 'saving' | 'saved' | 'error'
