// Display only. All persisted values and calculations use scaled integers.
const wholeNumbers = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const dates = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

export function formatCents(cents: number): string {
  const amount = BigInt(cents)
  const unsigned = amount < 0n ? -amount : amount
  return `${amount < 0n ? '-' : ''}$${wholeNumbers.format(unsigned / 100n)}.${String(unsigned % 100n).padStart(2, '0')}`
}

export function formatDate(date: string): string {
  return dates.format(new Date(`${date}T12:00:00Z`))
}

export function formatDateRange(start: string, end: string): string {
  return `${formatDate(start)} – ${formatDate(end)}`
}

export function formatHundredths(value: number): string {
  const amount = BigInt(value)
  return `${amount / 100n}.${String(amount % 100n).padStart(2, '0')}`
}

/** Allow unsigned decimal editing, including an empty or incomplete value. */
export function isUnsignedDecimalInput(text: string): boolean {
  return /^\d*(?:\.\d*)?$/.test(text)
}

/** Parse decimal text without floating point arithmetic or silent rounding. */
export function parseHundredths(text: string): number | null {
  const trimmed = text.trim()
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(trimmed)) return null
  const [whole = '', fraction = ''] = trimmed.split('.')
  const scaled = BigInt(whole || '0') * 100n + BigInt(fraction.padEnd(2, '0'))
  return scaled <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(scaled) : null
}
