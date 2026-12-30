import { describe, expect, it } from 'vitest'
import { getImportBlockers, type ImportReadiness } from '@/components/payroll/importReadiness'

const ready: ImportReadiness = {
  dateError: '',
  workbookError: '',
  unresolved: 0,
  hasSummary: true,
  warningsNeedAcknowledgment: false,
  disabled: false,
}

describe('import readiness', () => {
  it('explains a missing start date even after all workers and warnings are reviewed', () => {
    expect(getImportBlockers({ ...ready, dateError: 'Choose a pay period start date.' }))
      .toEqual(['Choose a pay period start date.'])
  })

  it('reports a missing date and workbook together', () => {
    expect(getImportBlockers({
      ...ready, dateError: 'Choose a pay period start date.', workbookError: 'Choose an Excel workbook.', hasSummary: false,
    })).toEqual(['Choose a pay period start date.', 'Choose an Excel workbook.'])
  })

  it('reports an invalid or duplicate date using the actual validation error', () => {
    expect(getImportBlockers({ ...ready, dateError: 'A payroll already exists for this period.' }))
      .toEqual(['A payroll already exists for this period.'])
  })

  it('identifies the remaining review requirements in order', () => {
    expect(getImportBlockers({ ...ready, unresolved: 2, hasSummary: false }))
      .toEqual(['Review 2 highlighted workers.'])
    expect(getImportBlockers({ ...ready, warningsNeedAcknowledgment: true }))
      .toEqual(['Acknowledge the import warnings below the payroll totals.'])
  })

  it('explains invalid totals and a blocked save', () => {
    expect(getImportBlockers({ ...ready, hasSummary: false, disabled: true })).toEqual([
      'The payroll total is invalid or exceeds supported limits. Review the amounts.',
      'Finish or retry saving the existing payroll before importing.',
    ])
  })

  it('allows import when all blockers are cleared', () => {
    expect(getImportBlockers(ready)).toEqual([])
  })
})
