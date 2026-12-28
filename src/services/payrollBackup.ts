import type { PayrollBackup, BackupSaveOutcome, SaveBackupFile, SaveSafetyBackup } from '@/contracts/backup'
import type { PayPeriod, PayrollRepository } from '@/contracts/payroll'
import type { LocalFile } from '@/contracts/report'
import { validatePayrollHistory } from '@/services/payPeriod'

export function validateBackup(value: unknown): asserts value is PayrollBackup {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError('Invalid payroll backup.')
  }
  const { application, version, createdAt, periods } = value as Record<string, unknown>
  if (application !== 'payroll-manager' || version !== 1) {
    throw new TypeError('Unsupported payroll backup version.')
  }
  if (typeof createdAt !== 'string' || !Number.isFinite(Date.parse(createdAt))
      || new Date(createdAt).toISOString() !== createdAt) {
    throw new TypeError('Invalid backup creation date.')
  }
  validatePayrollHistory(periods)
}

export function parseBackup(text: string): PayrollBackup {
  try {
    const value: unknown = JSON.parse(text)
    validateBackup(value)
    return value
  } catch {
    throw new Error('This file is not a valid, supported payroll backup.')
  }
}

export function createBackupFile(periods: PayPeriod[], createdAt: string, safety = false): LocalFile {
  const backup: PayrollBackup = { application: 'payroll-manager', version: 1, createdAt, periods }
  validateBackup(backup)
  return {
    filename: `Payroll_${safety ? 'safety_backup' : 'backup'}_${createdAt.replace(/[:.]/g, '-')}.json`,
    mimeType: 'application/json',
    bytes: new TextEncoder().encode(JSON.stringify(backup, null, 2)),
  }
}

export async function backupPayroll(
  repository: PayrollRepository, save: SaveBackupFile,
): Promise<BackupSaveOutcome> {
  const periods = await repository.snapshotAll()
  const createdAt = new Date().toISOString()
  const result = await save(createBackupFile(periods, createdAt))
  return { result, createdAt }
}

export async function restorePayroll(
  repository: PayrollRepository, backup: PayrollBackup, saveSafety: SaveSafetyBackup,
): Promise<string> {
  // Validate before any file or database operation; isolate from caller mutations.
  validateBackup(backup)
  const periods = structuredClone(backup.periods)
  const current = await repository.snapshotAll()
  // Restoring must not proceed until a separate safety copy has been saved.
  const safetyPath = await saveSafety(createBackupFile(current, new Date().toISOString(), true))
  await repository.replaceAll(periods)
  return safetyPath
}
