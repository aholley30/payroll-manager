import { describe, expect, it } from 'vitest'
import type { PayPeriod } from '@/contracts/payroll'
import { copyPayrollPeriod, endDateFor, shiftDate, validatePayPeriod } from '@/services/payPeriod'
import { createPayrollEntry } from '@/services/payroll'

const previous = (): PayPeriod => ({
  startDate: '2024-02-20',
  endDate: '2024-03-04',
  entries: [
    {
      ...createPayrollEntry('person-1', 'Example Person', 'employee'),
      rateHours: [
        { rateCents: 1500, hoursHundredths: 5925 },
        { rateCents: 2000, hoursHundredths: 525 },
        { rateCents: 2500, hoursHundredths: 150 },
      ],
      fixedPayCents: 20000,
      bonusCents: 3000,
      deductionCents: 400,
      notes: 'Example note',
    },
    createPayrollEntry('person-2', 'Another Person', 'contractor'),
  ],
})

describe('date-only payroll arithmetic', () => {
  it('makes 14 days inclusive across month and year boundaries', () => {
    expect(endDateFor('2024-02-20')).toBe('2024-03-04')
    expect(endDateFor('2025-12-25')).toBe('2026-01-07')
  })

  it('navigates backwards and forwards across leap days and DST changes', () => {
    expect(shiftDate('2024-03-04', -14)).toBe('2024-02-19')
    expect(shiftDate('2024-02-28', 1)).toBe('2024-02-29')
    expect(shiftDate('2026-03-07', 2)).toBe('2026-03-09')
    expect(shiftDate('2026-10-31', 2)).toBe('2026-11-02')
    expect(shiftDate('2026-11-02', -2)).toBe('2026-10-31')
  })

  it.each([
    '2025-02-29',
    '2026-02-30',
    '2026-04-31',
    '2026-13-01',
    '2026-01-00',
    '2026-2-01',
    '2026-02-1',
    ' 2026-02-01',
    '2026-02-01T00:00:00Z',
    '0000-01-01',
  ])('rejects invalid or noncanonical dates (%s)', (date) => {
    expect(() => endDateFor(date)).toThrow(TypeError)
  })

  it('rejects non-integer offsets and supported-year overflow', () => {
    expect(() => shiftDate('2026-01-01', 0.5)).toThrow(TypeError)
    expect(() => shiftDate('2026-01-01', Infinity)).toThrow(TypeError)
    expect(() => shiftDate('9999-12-31', 1)).toThrow(RangeError)
    expect(() => shiftDate('0001-01-01', -1)).toThrow(RangeError)
  })
})

describe('pay period validation', () => {
  it('accepts a canonical valid period', () => {
    expect(() => validatePayPeriod(previous())).not.toThrow()
  })

  it('rejects non-biweekly ranges and malformed entries', () => {
    expect(() => validatePayPeriod({ ...previous(), endDate: '2024-03-05' })).toThrow()
    expect(() => validatePayPeriod({ ...previous(), endDate: '2024-02-20' })).toThrow()
    expect(() => validatePayPeriod({ ...previous(), entries: [null] })).toThrow()
    expect(() => validatePayPeriod({ ...previous(), entries: 'not a list' })).toThrow()
    expect(() => validatePayPeriod(null)).toThrow()
  })

  it('rejects duplicate entry IDs within a period regardless of category', () => {
    expect(() => validatePayPeriod({
      ...previous(),
      entries: [
        createPayrollEntry('same-id', 'Example Employee', 'employee'),
        createPayrollEntry('same-id', 'Example Contractor', 'contractor'),
      ],
    })).toThrow('unique')
  })

  it('rejects unsafe check and total amounts before persistence', () => {
    const maximum = Number.MAX_SAFE_INTEGER
    const first = {
      ...createPayrollEntry('person-1', 'Example Person', 'employee'),
      fixedPayCents: maximum,
    }
    expect(() => validatePayPeriod({
      ...previous(),
      entries: [{ ...first, bonusCents: 1 }],
    })).toThrow(RangeError)
    expect(() => validatePayPeriod({
      ...previous(),
      entries: [
        first,
        { ...createPayrollEntry('person-2', 'Another Person', 'employee'), fixedPayCents: 1 },
      ],
    })).toThrow(RangeError)
  })
})

describe('copyPayrollPeriod', () => {
  it('starts a first period with no entries', () => {
    expect(copyPayrollPeriod('2026-12-23', null)).toEqual({
      startDate: '2026-12-23',
      endDate: '2027-01-05',
      entries: [],
    })
  })

  it('carries names, categories, rates and fixed pay; clears all hours and one-time fields', () => {
    const prior = previous()
    const newPeriod = copyPayrollPeriod('2024-03-05', prior)
    expect(newPeriod).toEqual({
      startDate: '2024-03-05',
      endDate: '2024-03-18',
      entries: prior.entries.map((entry) => ({
        ...entry,
        rateHours: entry.rateHours.map(slot => ({ ...slot, hoursHundredths: 0 })),
        bonusCents: 0,
        deductionCents: 0,
        notes: '',
      })),
    })
    expect(prior.entries[0]?.rateHours[0].hoursHundredths).toBe(5925)
    expect(prior.entries[0]?.bonusCents).toBe(3000)
    expect(prior.entries[0]?.deductionCents).toBe(400)
    expect(prior.entries[0]?.notes).toBe('Example note')
  })

  it('keeps entries and nested rate-hour slots isolated across periods', () => {
    const prior = previous()
    const copied = copyPayrollPeriod('2024-03-05', prior)
    const original = structuredClone(prior)
    const firstCopied = copied.entries[0]
    if (firstCopied === undefined) throw new Error('Missing test fixture.')
    firstCopied.name = 'Changed Name'
    firstCopied.rateHours[0].rateCents = 9999
    firstCopied.rateHours[1].hoursHundredths = 1200
    copied.entries.splice(1, 1)
    expect(prior).toEqual(original)
  })

  it('does not copy a period at or after the new start date', () => {
    expect(() => copyPayrollPeriod('2024-02-20', previous())).toThrow(RangeError)
    expect(() => copyPayrollPeriod('2024-02-06', previous())).toThrow(RangeError)
  })
})
