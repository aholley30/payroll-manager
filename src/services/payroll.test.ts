import { describe, expect, it } from 'vitest'
import type { PayrollEntry } from '@/contracts/payroll'
import {
  calculateCheckCents,
  calculatePayrollTotals,
  createPayrollEntry,
  validatePayrollEntry,
} from '@/services/payroll'

const entry = (overrides: Partial<PayrollEntry> = {}): PayrollEntry => ({
  ...createPayrollEntry('person-1', 'Example Worker', 'employee'),
  ...overrides,
})

describe('calculateCheckCents', () => {
  it('handles an empty pay entry', () => {
    expect(calculateCheckCents(entry())).toBe(0)
  })

  it('combines three hourly rates, fixed pay, bonus and deduction', () => {
    expect(calculateCheckCents(entry({
      rateHours: [
        { rateCents: 2000, hoursHundredths: 5925 },
        { rateCents: 2500, hoursHundredths: 250 },
        { rateCents: 3200, hoursHundredths: 125 },
      ],
      fixedPayCents: 12500,
      bonusCents: 4500,
      deductionCents: 1000,
    }))).toBe(144750)
  })

  it('supports fixed salary and deduction-only negative net pay', () => {
    expect(calculateCheckCents(entry({ fixedPayCents: 250000 }))).toBe(250000)
    expect(calculateCheckCents(entry({ deductionCents: 1525 }))).toBe(-1525)
  })

  it('rounds summed hourly products half-up, not each individual slot', () => {
    expect(calculateCheckCents(entry({
      rateHours: [
        { rateCents: 1, hoursHundredths: 25 },
        { rateCents: 1, hoursHundredths: 25 },
        { rateCents: 0, hoursHundredths: 0 },
      ],
    }))).toBe(1)
    expect(calculateCheckCents(entry({
      rateHours: [
        { rateCents: 1, hoursHundredths: 24 },
        { rateCents: 1, hoursHundredths: 25 },
        { rateCents: 0, hoursHundredths: 0 },
      ],
    }))).toBe(0)
  })

  it('rounds hourly pay before applying whole-cent deductions', () => {
    expect(calculateCheckCents(entry({
      rateHours: [
        { rateCents: 1, hoursHundredths: 50 },
        { rateCents: 0, hoursHundredths: 0 },
        { rateCents: 0, hoursHundredths: 0 },
      ],
      deductionCents: 2,
    }))).toBe(-1)
  })

  it('keeps large intermediate products exact and rejects unsafe results', () => {
    const maximum = Number.MAX_SAFE_INTEGER
    expect(calculateCheckCents(entry({
      rateHours: [
        { rateCents: maximum, hoursHundredths: 100 },
        { rateCents: 0, hoursHundredths: 0 },
        { rateCents: 0, hoursHundredths: 0 },
      ],
    }))).toBe(maximum)
    expect(calculateCheckCents(entry({
      rateHours: [
        { rateCents: maximum, hoursHundredths: 3 },
        { rateCents: 0, hoursHundredths: 0 },
        { rateCents: 0, hoursHundredths: 0 },
      ],
    }))).toBe(270215977642230)
    expect(() => calculateCheckCents(entry({ fixedPayCents: maximum, bonusCents: 1 })))
      .toThrow(RangeError)
  })

  it.each([-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
    'rejects invalid monetary inputs: %s',
    (value) => {
      expect(() => calculateCheckCents(entry({ bonusCents: value }))).toThrow()
      expect(() => calculateCheckCents(entry({
        rateHours: [
          { rateCents: value, hoursHundredths: 50 },
          { rateCents: 0, hoursHundredths: 0 },
          { rateCents: 0, hoursHundredths: 0 },
        ],
      }))).toThrow()
      expect(() => calculateCheckCents(entry({
        rateHours: [
          { rateCents: 1000, hoursHundredths: value },
          { rateCents: 0, hoursHundredths: 0 },
          { rateCents: 0, hoursHundredths: 0 },
        ],
      }))).toThrow()
    },
  )
})

describe('calculatePayrollTotals', () => {
  it('returns zero category and grand totals for an empty list', () => {
    expect(calculatePayrollTotals([])).toEqual({
      employeeCents: 0,
      contractorCents: 0,
      totalCents: 0,
    })
  })

  it('sums rounded checks independently and includes negative net pay', () => {
    const rates: PayrollEntry['rateHours'] = [
      { rateCents: 1, hoursHundredths: 50 },
      { rateCents: 0, hoursHundredths: 0 },
      { rateCents: 0, hoursHundredths: 0 },
    ]
    expect(calculatePayrollTotals([
      entry({ rateHours: rates }),
      entry({ id: 'person-2', rateHours: rates }),
      entry({ id: 'person-3', deductionCents: 1 }),
      entry({ id: 'person-4', category: 'contractor', fixedPayCents: 600 }),
      entry({ id: 'person-5', category: 'contractor', deductionCents: 70 }),
    ])).toEqual({
      employeeCents: 1,
      contractorCents: 530,
      totalCents: 531,
    })
  })

  it('rejects overflow of category subtotals or grand total', () => {
    const maximum = Number.MAX_SAFE_INTEGER
    expect(() => calculatePayrollTotals([
      entry({ fixedPayCents: maximum }),
      entry({ id: 'person-2', fixedPayCents: 1 }),
      entry({ id: 'person-3', category: 'contractor', deductionCents: 2 }),
    ])).toThrow(RangeError)
    expect(() => calculatePayrollTotals([
      entry({ fixedPayCents: maximum }),
      entry({ id: 'person-2', category: 'contractor', fixedPayCents: 1 }),
    ])).toThrow(RangeError)
  })
})

describe('entry validation and creation', () => {
  it('initializes independent zeroed rate slots and trims a new name', () => {
    const first = createPayrollEntry('example-id', '  Example Person  ', 'contractor')
    const second = createPayrollEntry('example-id-2', 'Another Person', 'employee')
    expect(first).toEqual({
      id: 'example-id',
      name: 'Example Person',
      category: 'contractor',
      rateHours: [
        { rateCents: 0, hoursHundredths: 0 },
        { rateCents: 0, hoursHundredths: 0 },
        { rateCents: 0, hoursHundredths: 0 },
      ],
      fixedPayCents: 0,
      bonusCents: 0,
      deductionCents: 0,
      notes: '',
    })
    first.rateHours[0].rateCents = 20
    expect(first.rateHours[1].rateCents).toBe(0)
    expect(second.rateHours[0].rateCents).toBe(0)
  })

  it.each([
    null,
    [],
    {},
    { ...entry(), id: ' ' },
    { ...entry(), name: '' },
    { ...entry(), category: 'unknown' },
    { ...entry(), rateHours: [] },
    { ...entry(), rateHours: Array(3) },
    { ...entry(), rateHours: [null, null, null] },
    { ...entry(), fixedPayCents: '500' },
    { ...entry(), deductionCents: -1 },
    { ...entry(), notes: 10 },
  ])('rejects malformed entries', (invalid) => {
    expect(() => validatePayrollEntry(invalid)).toThrow(TypeError)
  })

  it('rejects blank new entry names', () => {
    expect(() => createPayrollEntry('example-id', '   ', 'employee')).toThrow(TypeError)
  })
})
