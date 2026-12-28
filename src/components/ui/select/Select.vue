<script setup lang="ts">
import { Check, ChevronDown, ChevronUp } from '@lucide/vue'
import {
  SelectContent,
  SelectIcon,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectPortal,
  SelectRoot,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectTrigger,
  SelectValue,
  SelectViewport,
} from 'reka-ui'

defineProps<{
  id: string
  modelValue: string
  options: { value: string; label: string }[]
  placeholder: string
  disabled?: boolean
}>()

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
</script>

<template>
  <SelectRoot
    :model-value="modelValue"
    :disabled="disabled"
    @update:model-value="typeof $event === 'string' && emit('update:modelValue', $event)"
  >
    <SelectTrigger
      :id="id"
      class="flex min-h-11 w-full min-w-0 cursor-pointer items-center justify-between gap-3 rounded-md border border-input bg-background px-3 py-2 text-left text-base font-normal text-foreground shadow-xs hover:bg-accent/50 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <SelectValue
        :placeholder="placeholder"
        class="min-w-0 truncate data-[placeholder]:text-muted-foreground"
      />
      <SelectIcon as-child>
        <ChevronDown
          class="size-4 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
      </SelectIcon>
    </SelectTrigger>
    <SelectPortal>
      <SelectContent
        position="popper"
        align="start"
        :side-offset="6"
        :collision-padding="12"
        class="z-50 flex max-h-[min(20rem,var(--reka-select-content-available-height))] w-[var(--reka-select-trigger-width)] flex-col overflow-hidden rounded-md border bg-card text-card-foreground shadow-lg"
      >
        <SelectScrollUpButton class="flex h-7 items-center justify-center">
          <ChevronUp
            class="size-4"
            aria-hidden="true"
          />
        </SelectScrollUpButton>
        <SelectViewport class="p-1">
          <SelectItem
            v-for="option in options"
            :key="option.value"
            :value="option.value"
            class="relative flex min-h-11 cursor-pointer items-center rounded-sm py-2 pr-9 pl-3 text-base outline-none select-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground"
          >
            <SelectItemText>{{ option.label }}</SelectItemText>
            <SelectItemIndicator class="absolute right-3 flex items-center justify-center">
              <Check
                class="size-4"
                aria-hidden="true"
              />
            </SelectItemIndicator>
          </SelectItem>
        </SelectViewport>
        <SelectScrollDownButton class="flex h-7 items-center justify-center">
          <ChevronDown
            class="size-4"
            aria-hidden="true"
          />
        </SelectScrollDownButton>
      </SelectContent>
    </SelectPortal>
  </SelectRoot>
</template>
