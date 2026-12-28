import Database from '@tauri-apps/plugin-sql'
import type { DateOnly, PayPeriod, PayrollRepository } from '@/contracts/payroll'
import { endDateFor, validatePayPeriod, validatePayrollHistory } from '@/services/payPeriod'

const databaseUrl = 'sqlite:payroll-manager.db'

/** Only the SQLite operations and value types needed by this repository. */
export interface PayrollSqlDatabase {
  select(query: string, bindValues?: string[]): Promise<unknown>
  execute(query: string, bindValues?: string[]): Promise<{ rowsAffected: number }>
}

function readStartDate(value: unknown): DateOnly {
  if (typeof value !== 'object' || value === null || !('start_date' in value) ||
      typeof value.start_date !== 'string') {
    throw new Error('Saved payroll date is invalid.')
  }
  // Validate the persisted date, including the supported range for a full period.
  endDateFor(value.start_date)
  return value.start_date
}

function readPeriod(row: unknown, startDate: DateOnly): PayPeriod {
  try {
    if (readStartDate(row) !== startDate || typeof row !== 'object' || row === null ||
        !('entries_json' in row) || typeof row.entries_json !== 'string') {
      throw new Error('Invalid payroll row.')
    }

    const entries: unknown = JSON.parse(row.entries_json)
    const period: unknown = { startDate, endDate: endDateFor(startDate), entries }
    validatePayPeriod(period)
    return period
  } catch {
    // JSON parse/validation errors may include sensitive input. Do not expose it.
    throw new Error('Saved payroll data is invalid. No changes were made.')
  }
}

export function createPayrollRepository(database: PayrollSqlDatabase): PayrollRepository {
  return {
    async listStartDates() {
      const rows = await database.select('SELECT start_date FROM pay_periods ORDER BY start_date')
      if (!Array.isArray(rows)) throw new Error('Unable to read saved payroll dates.')
      return rows.map(readStartDate)
    },

    async get(startDate) {
      endDateFor(startDate)
      const rows = await database.select(
        'SELECT start_date, entries_json FROM pay_periods WHERE start_date = $1',
        [startDate],
      )
      if (!Array.isArray(rows) || rows.length > 1) {
        throw new Error('Unable to read the requested payroll.')
      }
      return rows.length === 0 ? null : readPeriod(rows[0], startDate)
    },

    async snapshotAll() {
      const rows = await database.select('SELECT start_date, entries_json FROM pay_periods ORDER BY start_date')
      if (!Array.isArray(rows)) throw new Error('Unable to read payroll history.')
      const periods = rows.map(row => readPeriod(row, readStartDate(row)))
      validatePayrollHistory(periods)
      return periods
    },

    async replaceAll(periods) {
      validatePayrollHistory(periods)
      // A trigger executes the full replacement in ONE atomic SQLite statement.
      // Separate BEGIN/DELETE/INSERT/COMMIT calls are unsafe with a connection pool.
      const payload = JSON.stringify(periods.map(period => ({
        startDate: period.startDate, entriesJson: JSON.stringify(period.entries),
      })))
      await database.execute('INSERT INTO payroll_restore_requests (payload) VALUES ($1)', [payload])
    },

    async create(period) {
      validatePayPeriod(period)
      // A single INSERT is atomic. A conflict cannot overwrite a previous payroll.
      const result = await database.execute(
        'INSERT INTO pay_periods (start_date, entries_json) VALUES ($1, $2) ON CONFLICT(start_date) DO NOTHING',
        [period.startDate, JSON.stringify(period.entries)],
      )
      if (result.rowsAffected !== 1) {
        throw new Error('A payroll already exists for this start date.')
      }
    },

    async save(period) {
      validatePayPeriod(period)
      // Replace one whole snapshot atomically; never insert when saving.
      const result = await database.execute(
        'UPDATE pay_periods SET entries_json = $1 WHERE start_date = $2',
        [JSON.stringify(period.entries), period.startDate],
      )
      if (result.rowsAffected !== 1) {
        throw new Error('The selected payroll no longer exists.')
      }
    },
  }
}

/** The native SQL plugin applies registered migrations before resolving load(). */
export async function openPayrollRepository(): Promise<PayrollRepository> {
  const database = await Database.load(databaseUrl)
  return createPayrollRepository(database)
}
