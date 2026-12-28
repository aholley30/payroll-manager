import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { open } from '@tauri-apps/plugin-dialog'
import { readFile, stat } from '@tauri-apps/plugin-fs'
import { choosePayrollWorkbook } from '@/repositories/importFileRepository'
import { maximumWorkbookBytes } from '@/services/readPayrollWorkbook'

vi.mock('@tauri-apps/plugin-dialog', () => ({ open: vi.fn() }))
vi.mock('@tauri-apps/plugin-fs', () => ({ stat: vi.fn(), readFile: vi.fn() }))

const path = 'D:\\My Payroll Files\\old payroll.XLSX'
const bytes = new Uint8Array(readFileSync(new URL('../../tests/fixtures/legacy-payroll.xlsx', import.meta.url)))
const info = (size: number, isFile = true) => ({ size, isFile } as Awaited<ReturnType<typeof stat>>)

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(open).mockResolvedValue(path)
  vi.mocked(stat).mockResolvedValue(info(bytes.length))
  vi.mocked(readFile).mockResolvedValue(bytes)
})

describe('native Excel file selection', () => {
  it('opens and parses the exact chosen Windows path', async () => {
    expect((await choosePayrollWorkbook())?.[0]?.sheet).toBe('Payroll')
    expect(stat).toHaveBeenCalledWith(path)
    expect(readFile).toHaveBeenCalledWith(path)
  })

  it('does not read anything when cancelled', async () => {
    vi.mocked(open).mockResolvedValue(null)
    expect(await choosePayrollWorkbook()).toBeNull()
    expect(stat).not.toHaveBeenCalled()
    expect(readFile).not.toHaveBeenCalled()
  })

  it('rejects an oversized file before reading', async () => {
    vi.mocked(stat).mockResolvedValue(info(maximumWorkbookBytes + 1))
    await expect(choosePayrollWorkbook()).rejects.toThrow('smaller than 5 MB')
    expect(readFile).not.toHaveBeenCalled()
  })

  it('rejects incorrect extensions and file errors', async () => {
    vi.mocked(open).mockResolvedValue('D:\\payroll.pdf')
    await expect(choosePayrollWorkbook()).rejects.toThrow('.xlsx')
    expect(stat).not.toHaveBeenCalled()
    vi.mocked(open).mockResolvedValue(path)
    vi.mocked(readFile).mockRejectedValue(new Error('permission denied'))
    await expect(choosePayrollWorkbook()).rejects.toThrow('Could not read')
  })
})
