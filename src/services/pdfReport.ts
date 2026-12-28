import pdfMake from 'pdfmake/build/pdfmake'
import fonts from 'pdfmake/build/vfs_fonts'
import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces'
import type { LocalFile } from '@/contracts/report'
import { reportColumns, type PayrollReport, type ReportRow } from '@/services/payrollReport'
import { formatCents, formatHundredths } from '@/services/payrollFormat'

function rowValues(row: ReportRow): TableCell[] {
  return [
    row.name,
    ...row.rateHours.flatMap(slot => [formatCents(slot.rateCents), formatHundredths(slot.hoursHundredths)]),
    formatCents(row.fixedPayCents), formatCents(row.bonusCents), formatCents(-row.deductionCents),
    formatCents(row.checkCents), row.notes,
  ].map((text, index) => ({ text, alignment: index === 0 || index === 11 ? 'left' : 'right' }))
}

function totalRow(label: string, cents: number): TableCell[] {
  return [
    { text: label, colSpan: 10, bold: true, fillColor: '#e2e8f0' },
    ...Array.from({ length: 9 }, () => ''),
    { text: formatCents(cents), bold: true, alignment: 'right', fillColor: '#e2e8f0' },
    { text: '', fillColor: '#e2e8f0' },
  ]
}

export function createPdfDefinition(report: PayrollReport): TDocumentDefinitions {
  const content: Content[] = [
    { text: 'Payroll', fontSize: 20, bold: true },
    { text: report.dateRange, margin: [0, 2, 0, 12], fontSize: 12 },
  ]
  for (const group of report.groups) {
    content.push({
      margin: [0, 0, 0, 12],
      layout: 'lightHorizontalLines',
      table: {
        headerRows: 2,
        widths: [90, 42, 35, 42, 35, 42, 35, 53, 48, 52, 62, '*'],
        body: [
          [{ text: group.label, colSpan: 12, bold: true, fontSize: 12 }, ...Array.from({ length: 11 }, () => '')],
          reportColumns.map(text => ({ text, bold: true, fillColor: '#e2e8f0' })),
          ...group.rows.map(rowValues),
          totalRow(`${group.label} subtotal`, group.subtotalCents),
        ],
      },
    })
  }
  content.push({
    text: `Grand total: ${formatCents(report.totalCents)}`,
    bold: true, fontSize: 14, alignment: 'right',
  })
  return {
    pageSize: 'LETTER', pageOrientation: 'landscape', pageMargins: [24, 24, 24, 32],
    defaultStyle: { font: 'Roboto', fontSize: 9 },
    content,
    footer: (current, count) => ({
      text: `Page ${current} of ${count}`,
      alignment: 'right', margin: [24, 6, 24, 0], fontSize: 9,
    }),
  }
}

export async function createPdfReport(report: PayrollReport): Promise<LocalFile> {
  // Fonts are bundled, not fetched. Refuse all PDF library URL requests.
  pdfMake.addVirtualFileSystem(fonts)
  pdfMake.setUrlAccessPolicy(() => false)
  const buffer = await pdfMake.createPdf(createPdfDefinition(report)).getBuffer()
  return {
    filename: `${report.filenameStem}.pdf`, mimeType: 'application/pdf', bytes: new Uint8Array(buffer),
  }
}
