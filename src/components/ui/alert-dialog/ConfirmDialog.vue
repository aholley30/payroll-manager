<script setup lang="ts">
import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogOverlay,
  AlertDialogPortal,
  AlertDialogRoot,
  AlertDialogTitle,
  AlertDialogTrigger,
} from 'reka-ui'
import { Button } from '@/components/ui/button'

withDefaults(defineProps<{
  title: string
  description: string
  confirmLabel: string
  destructive?: boolean
  disabled?: boolean
}>(), { destructive: false, disabled: false })

defineEmits<{ confirm: [] }>()
</script>

<template>
  <AlertDialogRoot>
    <AlertDialogTrigger as-child>
      <slot />
    </AlertDialogTrigger>
    <AlertDialogPortal>
      <AlertDialogOverlay class="fixed inset-0 z-40 bg-black/55" />
      <AlertDialogContent class="fixed top-1/2 left-1/2 z-50 w-[min(92vw,30rem)] -translate-x-1/2 -translate-y-1/2 space-y-4 rounded-lg border bg-card p-6 text-card-foreground shadow-xl">
        <AlertDialogTitle class="text-xl font-semibold">
          {{ title }}
        </AlertDialogTitle>
        <AlertDialogDescription class="leading-relaxed text-muted-foreground">
          {{ description }}
        </AlertDialogDescription>
        <div class="flex flex-wrap justify-end gap-2 pt-2">
          <AlertDialogCancel as-child>
            <Button
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
          </AlertDialogCancel>
          <AlertDialogAction as-child>
            <Button
              type="button"
              :variant="destructive ? 'destructive' : 'default'"
              :disabled="disabled"
              @click="$emit('confirm')"
            >
              {{ confirmLabel }}
            </Button>
          </AlertDialogAction>
        </div>
      </AlertDialogContent>
    </AlertDialogPortal>
  </AlertDialogRoot>
</template>
