<script setup lang="ts">
import { ref } from 'vue'
import { ChevronDown, Download } from '@lucide/vue'
import {
  DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal,
  DropdownMenuRoot, DropdownMenuTrigger,
} from 'reka-ui'
import type { PayPeriod } from '@/contracts/payroll'
import type { ReportFormat } from '@/contracts/report'
import { Button } from '@/components/ui/button'
import { exportPayroll } from '@/services/exportPayroll'
import { saveLocalFile } from '@/repositories/localFileRepository'

const props = defineProps<{ period: PayPeriod | null; disabled: boolean }>()
const working = ref(false)
const message = ref('')
const failed = ref(false)

async function exportReport(format: ReportFormat) {
  if (!props.period || props.disabled || working.value) return
  const period = props.period
  working.value = true
  failed.value = false
  message.value = ''
  try {
    const file = await exportPayroll(period, format)
    const result = await saveLocalFile(file)
    message.value = result === 'saved' ? `Saved ${file.filename}`
      : result === 'download-started' ? `Download requested: ${file.filename}` : 'Export cancelled.'
  } catch {
    failed.value = true
    message.value = 'Could not export this payroll. Check the filename and available disk space, then try again.'
  } finally {
    working.value = false
  }
}
</script>

<template>
  <div class="space-y-1 text-right">
    <DropdownMenuRoot>
      <DropdownMenuTrigger as-child>
        <Button
          type="button"
          variant="outline"
          :disabled="disabled || !period || working"
        >
          <Download
            class="size-4"
            aria-hidden="true"
          />
          {{ working ? 'Exporting…' : 'Export' }}
          <ChevronDown
            class="size-4"
            aria-hidden="true"
          />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuPortal>
        <DropdownMenuContent
          align="end"
          :side-offset="6"
          class="z-50 min-w-44 rounded-md border bg-card p-1 text-card-foreground shadow-lg"
        >
          <DropdownMenuItem
            class="flex min-h-11 cursor-pointer items-center rounded-sm px-3 text-base outline-none data-[highlighted]:bg-accent"
            @select="exportReport('xlsx')"
          >
            Excel (.xlsx)
          </DropdownMenuItem>
          <DropdownMenuItem
            class="flex min-h-11 cursor-pointer items-center rounded-sm px-3 text-base outline-none data-[highlighted]:bg-accent"
            @select="exportReport('pdf')"
          >
            PDF (.pdf)
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenuRoot>
    <p
      v-if="message"
      :role="failed ? 'alert' : 'status'"
      class="max-w-xs break-words text-sm"
      :class="failed ? 'text-destructive' : 'text-muted-foreground'"
    >
      {{ message }}
    </p>
  </div>
</template>
