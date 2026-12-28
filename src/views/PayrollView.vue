<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import { isTauri } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import type { UnlistenFn } from '@tauri-apps/api/event'
import { openPayrollRepository } from '@/repositories/payrollRepository'
import { createMemoryPayrollRepository } from '@/repositories/memoryPayrollRepository'
import { usePayroll } from '@/composables/usePayroll'
import BackupSettings from '@/components/payroll/BackupSettings.vue'
import PayrollScreen from '@/views/PayrollScreen.vue'

const native = isTauri()
const preview = import.meta.env.DEV && !native
const payroll = usePayroll(preview ? async () => createMemoryPayrollRepository() : openPayrollRepository)
const { selectedStartDate, period, savedDates, saveStatus, error, busy } = payroll

let unlistenClose: UnlistenFn | undefined
let unmounted = false

function beforeUnload(event: BeforeUnloadEvent) {
  if (payroll.warnBeforeClose()) {
    event.preventDefault()
    event.returnValue = ''
  }
}

onMounted(async () => {
  if (native) {
    try {
      const unlisten = await getCurrentWindow().onCloseRequested(event => {
        if (payroll.warnBeforeClose()) event.preventDefault()
      })
      if (unmounted) unlisten()
      else unlistenClose = unlisten
    } catch {
      // Browser fallback also covers regular frontend navigation.
      window.addEventListener('beforeunload', beforeUnload)
    }
  } else {
    window.addEventListener('beforeunload', beforeUnload)
  }
  await payroll.initialize()
})

onUnmounted(() => {
  unmounted = true
  unlistenClose?.()
  window.removeEventListener('beforeunload', beforeUnload)
})
</script>

<template>
  <p
    v-if="preview"
    role="status"
    class="mb-4 rounded-md border border-border bg-muted p-3 text-sm text-muted-foreground"
  >
    Development preview only. Entries are not saved after reload. Use fictional data.
  </p>
  <PayrollScreen
    :selected-start-date="selectedStartDate"
    :period="period"
    :saved-dates="savedDates"
    :save-status="saveStatus"
    :error="error"
    :busy="busy"
    @select-period="payroll.selectPeriod"
    @navigate="payroll.navigate"
    @create-period="payroll.createPeriod"
    @add-entry="payroll.addEntry"
    @update-entry="payroll.updateEntry"
    @delete-entry="payroll.deleteEntry"
    @retry-save="payroll.retrySave"
  >
    <template #settings>
      <BackupSettings
        v-if="native"
        :disabled="busy || saveStatus === 'error'"
        :create-backup="payroll.createBackup"
        :restore-backup="payroll.restoreBackup"
      />
    </template>
  </PayrollScreen>
</template>
