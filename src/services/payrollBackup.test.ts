import { describe, expect, it, vi } from 'vitest'
import type { PayPeriod } from '@/contracts/payroll'
import type { PayrollBackup } from '@/contracts/backup'
import { createMemoryPayrollRepository } from '@/repositories/memoryPayrollRepository'
import { createPayrollEntry } from '@/services/payroll'
import { endDateFor } from '@/services/payPeriod'
import { backupPayroll, createBackupFile, parseBackup, restorePayroll } from '@/services/payrollBackup'

const createdAt = '2026-12-28T12:00:00.000Z'
function sample(startDate: string): PayPeriod {
  const entry = createPayrollEntry('example', 'Example Worker', 'employee')
  entry.rateHours[0] = { rateCents: 2000, hoursHundredths: 8000 }
  entry.deductionCents = 123
  entry.notes = 'Fictional note'
  return { startDate, endDate: endDateFor(startDate), entries: [entry] }
}

function backup(periods: PayPeriod[]): PayrollBackup {
  return { application: 'payroll-manager', version: 1, createdAt, periods }
}

describe('payroll backup files', () => {
  it('round-trips every period and uses a versioned format', () => {
    const periods = [sample('2026-12-05'), sample('2026-12-19')]
    const file = createBackupFile(periods, createdAt)
    expect(file.filename).toBe('Payroll_backup_2026-12-28T12-00-00-000Z.json')
    expect(parseBackup(new TextDecoder().decode(file.bytes))).toEqual(backup(periods))
    expect(parseBackup(new TextDecoder().decode(createBackupFile([], createdAt).bytes))).toEqual(backup([]))
  })

  it.each([
    'invalid JSON',
    JSON.stringify({ ...backup([]), version: 2 }),
    JSON.stringify({ ...backup([]), application: 'different-app' }),
    JSON.stringify({ ...backup([]), createdAt: 'yesterday' }),
    JSON.stringify({ ...backup([]), periods: null }),
    JSON.stringify(backup([sample('2026-12-05'), sample('2026-12-05')])),
    JSON.stringify(backup([sample('2026-12-05'), sample('2026-12-06')])),
    JSON.stringify(backup([{ ...sample('2026-12-05'), endDate: '2026-12-07' }])),
    JSON.stringify(backup([{ ...sample('2026-12-05'), entries: [{ ...sample('2026-12-05').entries[0]!, deductionCents: -1 }] }])),
  ])('rejects unsupported or malformed backup data', raw => {
    expect(() => parseBackup(raw)).toThrow('not a valid, supported payroll backup')
  })

  it('exports all records and reports cancelled save without reporting success', async () => {
    const periods = [sample('2026-12-05'), sample('2026-12-19')]
    const repo = createMemoryPayrollRepository(periods)
    const save = vi.fn(async (file: ReturnType<typeof createBackupFile>) => {
      expect(parseBackup(new TextDecoder().decode(file.bytes)).periods).toEqual(periods)
      return 'cancelled' as const
    })
    expect((await backupPayroll(repo, save)).result).toBe('cancelled')
    expect(await repo.snapshotAll()).toEqual(periods)
  })

  it('saves current history before replacing it, including a restore of empty history', async () => {
    const original = [sample('2026-12-05')]
    const repo = createMemoryPayrollRepository(original)
    const saveSafety = vi.fn(async (file: ReturnType<typeof createBackupFile>) => {
      expect(await repo.snapshotAll()).toEqual(original)
      expect(file.filename).toContain('safety_backup')
      expect(parseBackup(new TextDecoder().decode(file.bytes)).periods).toEqual(original)
      return 'safety.json'
    })
    expect(await restorePayroll(repo, backup([]), saveSafety)).toBe('safety.json')
    expect(await repo.snapshotAll()).toEqual([])
  })

  it('never replaces history if the safety copy cannot be written', async () => {
    const original = [sample('2026-12-05')]
    const repo = createMemoryPayrollRepository(original)
    await expect(restorePayroll(repo, backup([sample('2026-12-19')]), async () => {
      throw new Error('Disk full')
    })).rejects.toThrow('Disk full')
    expect(await repo.snapshotAll()).toEqual(original)
  })
})
