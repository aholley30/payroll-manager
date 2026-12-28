import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import PayrollScreen from '@/views/PayrollScreen.vue'
import type { PayPeriod } from '@/contracts/payroll'

const startDate = '2026-12-05'
const period: PayPeriod = {
  startDate,
  endDate: '2026-12-18',
  entries: [],
}

function renderScreen(selectedPeriod: PayPeriod | null, savedDates: string[] = []) {
  return renderToString(h(PayrollScreen, {
    selectedStartDate: startDate,
    period: selectedPeriod,
    savedDates,
    saveStatus: selectedPeriod ? 'saved' : 'idle',
    error: null,
    busy: false,
  }))
}

describe('payroll export visibility', () => {
  it('hides export during initial setup', async () => {
    const html = await renderScreen(null)
    expect(html).toContain('Set up your first payroll')
    expect(html).not.toMatch(/>\s*Export\s*</)
  })

  it('shows export for a saved payroll', async () => {
    const html = await renderScreen(period, [startDate])
    expect(html).toMatch(/>\s*Export\s*</)
  })
})
