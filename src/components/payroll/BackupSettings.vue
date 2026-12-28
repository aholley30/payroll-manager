<script setup lang="ts">
import { ref, shallowRef } from 'vue'
import { Settings } from '@lucide/vue'
import {
  DialogClose, DialogContent, DialogDescription, DialogOverlay,
  DialogPortal, DialogRoot, DialogTitle, DialogTrigger,
} from 'reka-ui'
import type { BackupSaveOutcome, PayrollBackup, SaveBackupFile, SaveSafetyBackup } from '@/contracts/backup'
import { Button } from '@/components/ui/button'
import ConfirmDialog from '@/components/ui/alert-dialog/ConfirmDialog.vue'
import { chooseBackupFile, lastBackupDate, rememberBackupDate, saveSafetyBackup } from '@/repositories/backupFileRepository'
import { saveLocalFile } from '@/repositories/localFileRepository'

const props = defineProps<{
  disabled: boolean
  createBackup: (save: SaveBackupFile) => Promise<BackupSaveOutcome>
  restoreBackup: (backup: PayrollBackup, saveSafety: SaveSafetyBackup) => Promise<string>
}>()
const emit = defineEmits<{ 'open-import': [] }>()
const open = ref(false)
const working = ref(false)
const message = ref('')
const failed = ref(false)
const lastBackup = ref(lastBackupDate())
const candidate = shallowRef<PayrollBackup | null>(null)
const safetyPath = ref('')

function closeSettings(value: boolean) {
  if (!value && working.value) return
  open.value = value
  if (!value) candidate.value = null
}

function openImport() {
  closeSettings(false)
  emit('open-import')
}

function startOperation() {
  working.value = true
  failed.value = false
  message.value = ''
  safetyPath.value = ''
}

async function backUp() {
  if (props.disabled || working.value) return
  startOperation()
  try {
    const { result, createdAt } = await props.createBackup(saveLocalFile)
    if (result === 'saved') {
      lastBackup.value = createdAt
      rememberBackupDate(createdAt)
      message.value = 'Backup saved successfully.'
    } else {
      message.value = 'Backup cancelled.'
    }
  } catch {
    failed.value = true
    message.value = 'Could not save a backup. Check that payroll is saved and the selected location is writable.'
  } finally {
    working.value = false
  }
}

async function pickBackup() {
  if (props.disabled || working.value) return
  startOperation()
  candidate.value = null
  try {
    candidate.value = await chooseBackupFile()
    if (!candidate.value) message.value = 'Restore cancelled.'
  } catch {
    failed.value = true
    message.value = 'Could not read a valid, supported payroll backup. Your payroll has not been changed.'
  } finally {
    working.value = false
  }
}

async function restore() {
  if (props.disabled || working.value || !candidate.value) return
  startOperation()
  try {
    safetyPath.value = await props.restoreBackup(candidate.value, saveSafetyBackup)
    candidate.value = null
    message.value = 'Backup restored successfully.'
  } catch {
    failed.value = true
    message.value = 'Restore could not be completed. Check that payroll is saved and enough disk space is available.'
  } finally {
    working.value = false
  }
}
</script>

<template>
  <DialogRoot
    :open="open"
    @update:open="closeSettings"
  >
    <DialogTrigger as-child>
      <Button
        id="payroll-settings-trigger"
        type="button"
        variant="outline"
        :disabled="disabled"
      >
        <Settings
          class="size-4"
          aria-hidden="true"
        />
        Settings
      </Button>
    </DialogTrigger>
    <DialogPortal>
      <DialogOverlay class="fixed inset-0 z-40 bg-black/55" />
      <DialogContent class="fixed top-1/2 left-1/2 z-50 max-h-[90vh] w-[min(92vw,34rem)] -translate-x-1/2 -translate-y-1/2 space-y-5 overflow-auto rounded-lg border bg-card p-6 text-card-foreground shadow-xl">
        <DialogTitle class="text-xl font-semibold">
          Settings
        </DialogTitle>
        <DialogDescription class="text-muted-foreground">
          Import, back up, or restore your payroll records.
        </DialogDescription>

        <section class="space-y-3 rounded-md border p-4">
          <h3 class="font-semibold">
            Import existing payroll
          </h3>
          <p class="text-sm text-muted-foreground">
            Add a new pay period from an Excel workbook without changing saved periods.
          </p>
          <Button
            type="button"
            variant="outline"
            :disabled="disabled || working"
            @click="openImport"
          >
            Import from Excel
          </Button>
        </section>

        <section class="space-y-3 rounded-md border p-4">
          <h3 class="font-semibold">
            Back up payroll
          </h3>
          <p class="text-sm text-muted-foreground">
            Save a copy of all pay periods. Keep it somewhere separate from this computer, such as a secure external drive. Backup files contain private payroll data.
          </p>
          <p class="text-sm">
            Last backup: {{ lastBackup ? new Date(lastBackup).toLocaleString() : 'No backup recorded' }}
          </p>
          <Button
            type="button"
            :disabled="disabled || working"
            @click="backUp"
          >
            Save backup
          </Button>
        </section>

        <section class="space-y-3 rounded-md border p-4">
          <h3 class="font-semibold">
            Restore payroll
          </h3>
          <p class="text-sm text-muted-foreground">
            Replace all saved payrolls with records from a backup file. A separate safety copy of your current records is saved first.
          </p>
          <Button
            type="button"
            variant="outline"
            :disabled="disabled || working"
            @click="pickBackup"
          >
            Choose backup file
          </Button>
          <div
            v-if="candidate"
            class="space-y-3 rounded-md bg-muted p-3"
          >
            <p class="text-sm">
              Backup from {{ new Date(candidate.createdAt).toLocaleString() }} · {{ candidate.periods.length }} pay periods
            </p>
            <ConfirmDialog
              title="Replace all saved payrolls?"
              :description="`This will replace your entire payroll history with ${candidate.periods.length} pay periods from the selected backup. Your current records will be saved in a safety backup before replacement.`"
              confirm-label="Restore backup"
              destructive
              :disabled="disabled || working"
              @confirm="restore"
            >
              <Button
                type="button"
                variant="destructive"
                :disabled="disabled || working"
              >
                Restore backup
              </Button>
            </ConfirmDialog>
          </div>
        </section>

        <p
          v-if="working"
          role="status"
          class="text-sm text-muted-foreground"
        >
          Working… Please wait.
        </p>
        <p
          v-if="message"
          :role="failed ? 'alert' : 'status'"
          class="text-sm"
          :class="failed ? 'text-destructive' : 'text-foreground'"
        >
          {{ message }}
        </p>
        <p
          v-if="safetyPath"
          class="break-all text-sm text-muted-foreground"
        >
          Safety copy: {{ safetyPath }}
        </p>
        <div class="flex justify-end">
          <DialogClose as-child>
            <Button
              type="button"
              variant="outline"
              :disabled="working"
            >
              Done
            </Button>
          </DialogClose>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
