import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { PayPeriod, PayrollEntry, PayrollRepository } from '@/contracts/payroll'
import { createPayrollRepository } from '@/repositories/payrollRepository'

// The recommended Node 22+ and CI include SQLite. The app's frontend still
// supports Node 20, where the native SQLite test module is not available.
const sqlite = await import('node:sqlite').catch((error: unknown) => {
  if (error instanceof Error && 'code' in error && error.code === 'ERR_UNKNOWN_BUILTIN_MODULE') {
    return undefined
  }
  throw error
})

const migration = readFileSync(
  new URL('../../src-tauri/migrations/001_create_pay_periods.sql', import.meta.url),
  'utf8',
)

const restoreMigration = readFileSync(
  new URL('../../src-tauri/migrations/002_atomic_restore.sql', import.meta.url),
  'utf8',
)

// Node SQLite exposes $1, $2 as named parameters; the Tauri SQL plugin
// binds the same placeholders from an array. Both run the same SQL.
function bindings(values: string[]) {
  return Object.fromEntries(values.map((value, index) => [`$${index + 1}`, value]))
}

function repositoryFor(database: DatabaseSync): PayrollRepository {
  return createPayrollRepository({
    select: async (query, values = []) => database.prepare(query).all(bindings(values)),
    execute: async (query, values = []) => ({
      rowsAffected: Number(database.prepare(query).run(bindings(values)).changes),
    }),
  })
}

function entry(): PayrollEntry {
  return {
    id: 'fictional-person-1',
    name: "Example O'Person",
    category: 'employee',
    rateHours: [
      { rateCents: 1400, hoursHundredths: 1800 },
      { rateCents: 1800, hoursHundredths: 325 },
      { rateCents: 0, hoursHundredths: 0 },
    ],
    fixedPayCents: 10000,
    bonusCents: 2500,
    deductionCents: 5000,
    notes: 'Example note only',
  }
}

function firstPeriod(): PayPeriod {
  return { startDate: '2026-12-05', endDate: '2026-12-18', entries: [entry()] }
}

function nextPeriod(): PayPeriod {
  return { startDate: '2026-12-19', endDate: '2027-01-01', entries: [entry()] }
}

describe.skipIf(!sqlite)('payroll SQLite repository (real database)', () => {
  let database: DatabaseSync
  let repository: PayrollRepository

  beforeEach(() => {
    if (!sqlite) throw new Error('Node SQLite is not available.')
    database = new sqlite.DatabaseSync(':memory:')
    database.exec(migration)
    database.exec(restoreMigration)
    repository = repositoryFor(database)
  })

  afterEach(() => database.close())

  it('returns an empty history and null for an unsaved period', async () => {
    expect(await repository.listStartDates()).toEqual([])
    expect(await repository.get('2026-12-05')).toBeNull()
  })

  it('round trips complete snapshots and returns dates in chronological order', async () => {
    const first = firstPeriod()
    const next = nextPeriod()
    await repository.create(next)
    await repository.create(first)
    expect(await repository.listStartDates()).toEqual([first.startDate, next.startDate])
    expect(await repository.get(first.startDate)).toEqual(first)
    expect(await repository.get(next.startDate)).toEqual(next)
  })

  it('isolates later additions, edits and deletions from prior periods', async () => {
    const first = firstPeriod()
    const next = nextPeriod()
    await repository.create(first)
    await repository.create(next)

    const modified = { ...next, entries: [{ ...entry(), bonusCents: 6000 }] }
    await repository.save(modified)
    expect(await repository.get(next.startDate)).toEqual(modified)
    expect(await repository.get(first.startDate)).toEqual(first)

    await repository.save({ ...modified, entries: [] })
    expect(await repository.get(next.startDate)).toEqual({ ...modified, entries: [] })
    expect(await repository.get(first.startDate)).toEqual(first)
  })

  it('rejects duplicate creation without overwriting the original snapshot', async () => {
    const first = firstPeriod()
    await repository.create(first)
    await expect(repository.create({ ...first, entries: [] })).rejects.toThrow(/already exists/)
    expect(await repository.get(first.startDate)).toEqual(first)
  })

  it('rejects saving an unsaved period without inserting a row', async () => {
    await expect(repository.save(firstPeriod())).rejects.toThrow(/no longer exists/)
    expect(await repository.listStartDates()).toEqual([])
  })

  it('validates a period before writes and preserves the last valid saved data', async () => {
    const original = firstPeriod()
    await repository.create(original)
    await expect(repository.save({ ...original, endDate: '2026-12-19' })).rejects.toThrow()
    await expect(repository.save({
      ...original,
      entries: [{ ...entry(), deductionCents: -1 }],
    })).rejects.toThrow()
    await expect(repository.create({
      ...nextPeriod(),
      entries: [entry(), entry()],
    })).rejects.toThrow()
    expect(await repository.get(original.startDate)).toEqual(original)
    expect(await repository.get(nextPeriod().startDate)).toBeNull()
  })

  it('rejects malformed or domain-invalid persisted data instead of returning an empty payroll', async () => {
    database.prepare('INSERT INTO pay_periods (start_date, entries_json) VALUES (?, ?)')
      .run('2026-12-05', '[invalid')
    await expect(repository.get('2026-12-05')).rejects.toThrow(/Saved payroll data is invalid/)

    database.prepare('UPDATE pay_periods SET entries_json = ? WHERE start_date = ?')
      .run(JSON.stringify([{ ...entry(), rateHours: [] }]), '2026-12-05')
    await expect(repository.get('2026-12-05')).rejects.toThrow(/Saved payroll data is invalid/)
    expect(await repository.listStartDates()).toEqual(['2026-12-05'])
  })

  it('rejects invalid persisted dates rather than hiding them', async () => {
    database.prepare('INSERT INTO pay_periods (start_date, entries_json) VALUES (?, ?)')
      .run('2026-02-31', '[]')
    await expect(repository.listStartDates()).rejects.toThrow()
  })

  it('takes a consistent snapshot and atomically replaces all periods', async () => {
    const first = firstPeriod()
    const next = nextPeriod()
    await repository.create(next)
    await repository.create(first)
    expect(await repository.snapshotAll()).toEqual([first, next])
    await repository.replaceAll([{ ...next, entries: [] }])
    expect(await repository.snapshotAll()).toEqual([{ ...next, entries: [] }])
    expect(database.prepare('SELECT COUNT(*) AS count FROM payroll_restore_requests').get()?.count).toBe(0)
    await repository.replaceAll([])
    expect(await repository.snapshotAll()).toEqual([])
  })

  it('rolls back a restore if an insertion fails after the deletion', async () => {
    const first = firstPeriod()
    await repository.create(first)
    // Force a database error inside the restoration trigger, past JS validation.
    database.exec(`CREATE TRIGGER reject_example_period BEFORE INSERT ON pay_periods
      WHEN NEW.start_date = '2026-12-19' BEGIN SELECT RAISE(ABORT, 'test failure'); END;`)
    await expect(repository.replaceAll([nextPeriod()])).rejects.toThrow('test failure')
    expect(await repository.snapshotAll()).toEqual([first])
    expect(database.prepare('SELECT COUNT(*) AS count FROM payroll_restore_requests').get()?.count).toBe(0)
  })

  it('rejects malformed or duplicate histories without changing saved data', async () => {
    const first = firstPeriod()
    await repository.create(first)
    await expect(repository.replaceAll([nextPeriod(), nextPeriod()])).rejects.toThrow()
    expect(() => database.prepare('INSERT INTO payroll_restore_requests (payload) VALUES (?)')
      .run('{}')).toThrow()
    expect(await repository.snapshotAll()).toEqual([first])
  })

  it('keeps committed snapshots when a file-backed database closes and reopens', async () => {
    if (!sqlite) throw new Error('Node SQLite is not available.')
    const directory = mkdtempSync(join(tmpdir(), 'payroll-repo-test-'))
    const path = join(directory, 'test.db')
    try {
      const original = firstPeriod()
      const writer = new sqlite.DatabaseSync(path)
      try {
        writer.exec(migration)
        await repositoryFor(writer).create(original)
        await repositoryFor(writer).save({ ...original, entries: [] })
      } finally {
        writer.close()
      }

      const reader = new sqlite.DatabaseSync(path)
      try {
        expect(await repositoryFor(reader).get(original.startDate)).toEqual({
          ...original,
          entries: [],
        })
      } finally {
        reader.close()
      }
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })
})
