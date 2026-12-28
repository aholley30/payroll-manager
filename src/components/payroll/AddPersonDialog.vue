<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { DialogClose, DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogRoot, DialogTitle, DialogTrigger } from 'reka-ui'
import { Plus } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import type { PayrollCategory } from '@/contracts/payroll'

const props = withDefaults(defineProps<{
  category: PayrollCategory
  disabled?: boolean
}>(), { disabled: false })
const emit = defineEmits<{ add: [name: string, category: PayrollCategory] }>()
const open = ref(false)
const name = ref('')
const id = useId()
const person = computed(() => props.category === 'employee' ? 'employee' : 'contractor')

function onOpen(value: boolean) {
  open.value = value
  if (value) name.value = ''
}

function add() {
  const trimmed = name.value.trim()
  if (!trimmed || props.disabled) return
  emit('add', trimmed, props.category)
  open.value = false
}
</script>

<template>
  <DialogRoot
    :open="open"
    @update:open="onOpen"
  >
    <DialogTrigger as-child>
      <Button
        variant="outline"
        type="button"
        class="w-full"
        :disabled="disabled"
      >
        <Plus
          class="size-4"
          aria-hidden="true"
        />
        Add {{ person }}
      </Button>
    </DialogTrigger>
    <DialogPortal>
      <DialogOverlay class="fixed inset-0 z-40 bg-black/55" />
      <DialogContent class="fixed top-1/2 left-1/2 z-50 w-[min(92vw,30rem)] -translate-x-1/2 -translate-y-1/2 space-y-4 rounded-lg border bg-card p-6 text-card-foreground shadow-xl">
        <DialogTitle class="text-xl font-semibold">
          Add {{ person }}
        </DialogTitle>
        <DialogDescription class="text-muted-foreground">
          Add a person to the selected payroll period.
        </DialogDescription>
        <form
          class="space-y-4"
          @submit.prevent="add"
        >
          <div class="space-y-1.5">
            <label
              :for="id"
              class="block text-sm font-medium"
            >Full name</label>
            <input
              :id="id"
              v-model="name"
              required
              autocomplete="off"
              class="min-h-11 w-full rounded-md border bg-background px-3 text-base"
            >
          </div>
          <div class="flex justify-end gap-2">
            <DialogClose as-child>
              <Button
                variant="outline"
                type="button"
              >
                Cancel
              </Button>
            </DialogClose>
            <Button
              type="submit"
              :disabled="!name.trim() || disabled"
            >
              Add {{ person }}
            </Button>
          </div>
        </form>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
