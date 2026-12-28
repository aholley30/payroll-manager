import { describe, expect, it } from 'vitest'
import { formatCents, formatHundredths, isUnsignedDecimalInput, parseHundredths } from '@/components/payroll/format'

describe('payroll display input', () => {
  it('parses cents or hundredths exactly', () => {
    expect(parseHundredths('1.01')).toBe(101)
    expect(parseHundredths(' 18.5 ')).toBe(1850)
    expect(parseHundredths('.25')).toBe(25)
    expect(parseHundredths('0')).toBe(0)
  })

  it('accepts unsigned decimal editing but rejects signs and other characters', () => {
    for (const value of ['', '.', '10.', '12.50', '.25']) {
      expect(isUnsignedDecimalInput(value)).toBe(true)
    }
    for (const value of ['-10', '−10', '+10', '1e2', '1.2.3', '$5', 'abc']) {
      expect(isUnsignedDecimalInput(value)).toBe(false)
    }
  })

  it('rejects empty, negative, imprecise and unsafe inputs', () => {
    for (const value of ['', '-1', '1.001', '1e2', 'foo', '90071992547409.92']) {
      expect(parseHundredths(value)).toBeNull()
    }
  })

  it('displays signed cents and exact large values', () => {
    expect(formatCents(-201)).toBe('-$2.01')
    expect(formatCents(Number.MAX_SAFE_INTEGER)).toBe('$90,071,992,547,409.91')
    expect(formatHundredths(120)).toBe('1.20')
  })
})
