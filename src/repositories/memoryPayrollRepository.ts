import type { DateOnly, PayPeriod, PayrollRepository } from '@/contracts/payroll'
import { validatePayPeriod, validatePayrollHistory } from '@/services/payPeriod'

/** Used by tests and the explicitly labeled frontend-only development preview. */
export function createMemoryPayrollRepository(
  initial: readonly PayPeriod[] = [],
): PayrollRepository {
  const periods = new Map<DateOnly, PayPeriod>()
  for (const period of initial) {
    validatePayPeriod(period)
    if (periods.has(period.startDate)) throw new Error('Duplicate pay period')
    periods.set(period.startDate, structuredClone(period))
  }

  return {
    async listStartDates() {
      return [...periods.keys()].sort()
    },
    async get(startDate) {
      const found = periods.get(startDate)
      return found ? structuredClone(found) : null
    },
    async snapshotAll() {
      const snapshot = [...periods.values()].sort((a, b) => a.startDate.localeCompare(b.startDate))
      validatePayrollHistory(snapshot)
      return structuredClone(snapshot)
    },

    async replaceAll(replacement) {
      validatePayrollHistory(replacement)
      const snapshot = structuredClone(replacement)
      periods.clear()
      for (const period of snapshot) periods.set(period.startDate, period)
    },

    async create(period) {
      validatePayPeriod(period)
      if (periods.has(period.startDate)) throw new Error('Pay period already exists')
      periods.set(period.startDate, structuredClone(period))
    },
    async save(period) {
      validatePayPeriod(period)
      if (!periods.has(period.startDate)) throw new Error('Pay period does not exist')
      periods.set(period.startDate, structuredClone(period))
    },
  }
}
