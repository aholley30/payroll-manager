import { beforeEach, describe, expect, it, vi } from 'vitest'
import { saveLocalFile } from '@/repositories/localFileRepository'
import type { LocalFile } from '@/contracts/report'
import { save } from '@tauri-apps/plugin-dialog'
import { writeFile } from '@tauri-apps/plugin-fs'

vi.mock('@tauri-apps/api/core', () => ({ isTauri: () => true }))
vi.mock('@tauri-apps/plugin-dialog', () => ({ save: vi.fn() }))
vi.mock('@tauri-apps/plugin-fs', () => ({ writeFile: vi.fn() }))

const file: LocalFile = {
  filename: 'Payroll_2026-12-05_to_2026-12-18.pdf',
  mimeType: 'application/pdf',
  bytes: new Uint8Array([1, 2, 3]),
}

beforeEach(() => vi.resetAllMocks())

describe('native file export', () => {
  it('writes the exact Windows path selected by the user, including spaces and a case-insensitive extension', async () => {
    const path = 'C:\\Users\\Example\\My Documents\\payroll.PDF'
    vi.mocked(save).mockResolvedValue(path)
    await expect(saveLocalFile(file)).resolves.toBe('saved')
    expect(writeFile).toHaveBeenCalledWith(path, file.bytes)
  })

  it('does not write if the dialog is cancelled', async () => {
    vi.mocked(save).mockResolvedValue(null)
    await expect(saveLocalFile(file)).resolves.toBe('cancelled')
    expect(writeFile).not.toHaveBeenCalled()
  })

  it('does not write to a different file type', async () => {
    vi.mocked(save).mockResolvedValue('C:\\payroll.db')
    await expect(saveLocalFile(file)).rejects.toThrow()
    expect(writeFile).not.toHaveBeenCalled()
  })

  it('propagates write errors rather than reporting success', async () => {
    vi.mocked(save).mockResolvedValue('C:\\payroll.pdf')
    vi.mocked(writeFile).mockRejectedValue(new Error('disk full'))
    await expect(saveLocalFile(file)).rejects.toThrow('disk full')
  })
})
