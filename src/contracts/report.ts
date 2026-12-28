export type ReportFormat = 'xlsx' | 'pdf'

export interface LocalFile {
  filename: string
  mimeType: string
  bytes: Uint8Array
}

export type FileSaveResult = 'saved' | 'cancelled' | 'download-started'
