import type { PayPeriod } from '@/contracts/payroll'
import type { FileSaveResult, LocalFile } from '@/contracts/report'

export interface PayrollBackup {
  application: 'payroll-manager'
  version: 1
  createdAt: string
  periods: PayPeriod[]
}

export interface BackupSaveOutcome {
  result: FileSaveResult
  createdAt: string
}

export type SaveBackupFile = (file: LocalFile) => Promise<FileSaveResult>
export type SaveSafetyBackup = (file: LocalFile) => Promise<string>
