<script setup lang="ts">
import { Wallet } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { themePreferences } from '@/contracts/theme'
import { useTheme } from '@/composables/useTheme'
import PayrollView from '@/views/PayrollView.vue'

const { preference, setPreference, persistenceError } = useTheme()
</script>

<template>
  <header class="border-b bg-card text-card-foreground">
    <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
      <div class="flex items-center gap-3 font-semibold">
        <div class="rounded-lg bg-primary p-2 text-primary-foreground">
          <Wallet
            class="size-5"
            aria-hidden="true"
          />
        </div>
        Payroll Manager
      </div>
      <div>
        <div
          class="flex items-center gap-1"
          role="group"
          aria-label="Appearance"
        >
          <span class="mr-2 text-sm text-muted-foreground">Theme</span>
          <Button
            v-for="option in themePreferences"
            :key="option"
            type="button"
            :variant="preference === option ? 'default' : 'ghost'"
            :aria-pressed="preference === option"
            class="capitalize"
            @click="setPreference(option)"
          >
            {{ option }}
          </Button>
        </div>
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
