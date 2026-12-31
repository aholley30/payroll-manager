import type { PayrollCategory, PayrollEntry, PayrollTotals } from '@/contracts/payroll'

export interface ImportCell {
  value: unknown
  formula?: string
}

export interface ImportSheet {
  sheet: string
  cells: ImportCell[][]
}

export interface ImportRow {
  sourceRow: number
  entry: PayrollEntry
  reportedCheckCents: number | null
  /** Recoverable source issues; these values can be corrected in the preview. */
  inputWarnings: string[]
  /** Each nonzero rate paired with exactly one hour needs explicit classification. */
  oneHourSlots: number[]
  /** Preserve the original combined-column text until the user interprets it. */
  adjustmentNeedsReview: boolean
}

export interface ImportDraft {
  rows: ImportRow[]
  reportedTotals: Record<keyof PayrollTotals, number | null>
  warnings: string[]
}

export interface ImportRowDecision {
  fixedPaySlots: number[]
  /** Undefined until the user confirms an ambiguous note/deduction. */
  adjustment?: { deductionCents: number; notes: string }
}

export const IMPORT_CATEGORY_NAMES: Record<PayrollCategory, string> = {
  employee: 'Employees',
  contractor: '1099 Contractors',
}
