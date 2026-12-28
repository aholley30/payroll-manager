<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from 'vue'
import { isTauri } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import type { UnlistenFn } from '@tauri-apps/api/event'
import { openPayrollRepository } from '@/repositories/payrollRepository'
import { createMemoryPayrollRepository } from '@/repositories/memoryPayrollRepository'
import { usePayroll } from '@/composables/usePayroll'
import { Button } from '@/components/ui/button'
import ImportPayrollDialog from '@/components/payroll/ImportPayrollDialog.vue'
import BackupSettings from '@/components/payroll/BackupSettings.vue'
import PayrollScreen from '@/views/PayrollScreen.vue'

const native = isTauri()
const preview = import.meta.env.DEV && !native
const payroll = usePayroll(preview ? async () => createMemoryPayrollRepository() : openPayrollRepository)
const { selectedStartDate, period, savedDates, saveStatus, error, busy } = payroll

const importOpen = ref(false)
let importTrigger: HTMLElement | null = null

async function openImport() {
  importTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null
  // Let the Settings dialog close before opening the import dialog.
  await nextTick()
  importOpen.value = true
}

function restoreImportFocus(event: Event) {
  event.preventDefault()
  void nextTick(() => {
    const target = importTrigger?.isConnected ? importTrigger
      : document.getElementById('payroll-settings-trigger') ?? document.getElementById('payroll-heading')
    target?.focus()
  })
}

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
        @open-import="openImport"
      />
      <Button
        v-else-if="preview && savedDates.length"
        type="button"
        variant="outline"
        :disabled="busy || saveStatus === 'error'"
        @click="openImport"
      >
        Import from Excel
      </Button>
    </template>
    <template #first-import>
      <Button
        v-if="native || preview"
        type="button"
        variant="outline"
        :disabled="busy"
        @click="openImport"
      >
        Import existing payroll
      </Button>
    </template>
  </PayrollScreen>
  <ImportPayrollDialog
    v-model:open="importOpen"
    :native="native"
    :disabled="busy || saveStatus === 'error'"
    :saved-dates="savedDates"
    :import-period="payroll.importPeriod"
    @restore-focus="restoreImportFocus"
  />
</template>
