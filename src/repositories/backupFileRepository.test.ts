import { beforeEach, describe, expect, it, vi } from 'vitest'
import { win32 } from 'node:path'
import { open } from '@tauri-apps/plugin-dialog'
import { BaseDirectory, mkdir, readTextFile, writeFile } from '@tauri-apps/plugin-fs'
import { chooseBackupFile, saveSafetyBackup } from '@/repositories/backupFileRepository'
import { createBackupFile } from '@/services/payrollBackup'

vi.mock('@tauri-apps/plugin-dialog', () => ({ open: vi.fn() }))
vi.mock('@tauri-apps/plugin-fs', () => ({
  BaseDirectory: { AppLocalData: 1 },
  mkdir: vi.fn(), readTextFile: vi.fn(), writeFile: vi.fn(),
}))
vi.mock('@tauri-apps/api/path', () => ({
  appLocalDataDir: vi.fn(async () => 'C:\\Users\\Example User\\AppData\\Local\\com.holley.payrollmanager'),
  join: vi.fn(async (...parts: string[]) => win32.join(...parts)),
}))

const file = createBackupFile([], '2026-12-28T12:00:00.000Z', true)
beforeEach(() => vi.clearAllMocks())

describe('native backup files', () => {
  it('reads a selected Windows path without changing it and validates the contents', async () => {
    const path = 'D:\\My Payroll Backups\\previous.json'
    vi.mocked(open).mockResolvedValue(path)
    vi.mocked(readTextFile).mockResolvedValue(new TextDecoder().decode(file.bytes))
    expect((await chooseBackupFile())?.periods).toEqual([])
    expect(readTextFile).toHaveBeenCalledWith(path)
  })

  it('does not read when the native open dialog is cancelled', async () => {
    vi.mocked(open).mockResolvedValue(null)
    expect(await chooseBackupFile()).toBeNull()
    expect(readTextFile).not.toHaveBeenCalled()
  })

  it('creates a unique safety copy under app-local backups and never overwrites an existing file', async () => {
    const first = await saveSafetyBackup(file)
    const second = await saveSafetyBackup(file)
    expect(first).not.toBe(second)
    expect(first).toContain('AppData\\Local\\com.holley.payrollmanager\\backups\\')
    expect(mkdir).toHaveBeenCalledWith('backups', { baseDir: BaseDirectory.AppLocalData, recursive: true })
    expect(writeFile).toHaveBeenCalledWith(expect.stringContaining('backups\\Payroll_safety_backup_'), file.bytes, {
      baseDir: BaseDirectory.AppLocalData, createNew: true,
    })
  })
})
