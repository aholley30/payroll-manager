import { isTauri } from '@tauri-apps/api/core'
import { save } from '@tauri-apps/plugin-dialog'
import { writeFile } from '@tauri-apps/plugin-fs'
import type { FileSaveResult, LocalFile } from '@/contracts/report'

export async function saveLocalFile(file: LocalFile): Promise<FileSaveResult> {
  if (!isTauri()) {
    // Browser development preview only. Download is requested, not confirmed.
    const url = URL.createObjectURL(new Blob([new Uint8Array(file.bytes)], { type: file.mimeType }))
    const link = document.createElement('a')
    link.href = url
    link.download = file.filename
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    return 'download-started'
  }

  const extension = file.filename.split('.').at(-1)!
  const path = await save({
    title: 'Save file', defaultPath: file.filename,
    filters: [{ name: extension.toUpperCase(), extensions: [extension] }],
  })
  if (path === null) return 'cancelled'
  // Do not silently change the selected path or overwrite a different file type.
  if (!path.toLowerCase().endsWith(`.${extension}`)) {
    throw new Error('Choose a filename with the correct extension.')
  }
  await writeFile(path, file.bytes)
  return 'saved'
}
