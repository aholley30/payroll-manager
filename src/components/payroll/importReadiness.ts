export interface ImportReadiness {
  dateError: string
  workbookError: string
  unresolved: number
  hasSummary: boolean
  warningsNeedAcknowledgment: boolean
  disabled: boolean
}

/** The same blockers drive the explanatory footer and whether import is enabled. */
export function getImportBlockers(state: ImportReadiness): string[] {
  const blockers: string[] = []
  if (state.dateError) blockers.push(state.dateError)
  if (state.workbookError) {
    blockers.push(state.workbookError)
  } else if (state.unresolved) {
    const workers = state.unresolved === 1 ? 'worker' : 'workers'
    blockers.push(`Review ${state.unresolved} highlighted ${workers}.`)
  } else if (!state.hasSummary) {
    blockers.push('The payroll total is invalid or exceeds supported limits. Review the amounts.')
  } else if (state.warningsNeedAcknowledgment) {
    blockers.push('Acknowledge the import warnings below the payroll totals.')
  }
  if (state.disabled) blockers.push('Finish or retry saving the existing payroll before importing.')
  return blockers
}
