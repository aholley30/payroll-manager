<script setup lang="ts">
import { Moon, Sun, Wallet } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { useTheme } from '@/composables/useTheme'
import PayrollView from '@/views/PayrollView.vue'

const { preference, toggle, persistenceError } = useTheme()
</script>

<template>
  <header class="border-b bg-card text-card-foreground">
    <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
      <div class="flex items-center gap-3 font-semibold">
        <Wallet
          class="size-6 text-muted-foreground"
          aria-hidden="true"
        />
        Payroll Manager
      </div>
      <div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          :aria-label="preference === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'"
          :title="preference === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'"
          @click="toggle"
        >
          <Sun
            v-if="preference === 'dark'"
            class="size-5"
            aria-hidden="true"
          />
          <Moon
            v-else
            class="size-5"
            aria-hidden="true"
          />
        </Button>
        <p
          v-if="persistenceError"
          role="status"
          class="text-sm text-destructive"
        >
          Appearance preference could not be saved on this device.
        </p>
      </div>
    </div>
  </header>
  <main class="mx-auto max-w-6xl px-6 py-8">
    <PayrollView />
  </main>
</template>
