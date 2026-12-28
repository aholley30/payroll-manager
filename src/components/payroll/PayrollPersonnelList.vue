<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { PayrollCategory, PayrollEntry } from '@/contracts/payroll'
import AddPersonDialog from '@/components/payroll/AddPersonDialog.vue'
import PayrollEntryRow from '@/components/payroll/PayrollEntryRow.vue'
import { formatCents } from '@/components/payroll/format'

const props = defineProps<{
  category: PayrollCategory
  entries: PayrollEntry[]
  subtotalCents: number
  disabled: boolean
}>()
defineEmits<{
  add: [name: string, category: PayrollCategory]
  update: [entry: PayrollEntry]
  remove: [id: string]
}>()
const openId = ref<string | null>(null)
const people = computed(() => props.entries.filter(entry => entry.category === props.category))
watch(people, (next, previous) => {
  const added = next.find(entry => !previous.some(old => old.id === entry.id))
  if (added) openId.value = added.id
  else if (!next.some(entry => entry.id === openId.value)) openId.value = null
})
</script>

<template>
  <div class="overflow-hidden rounded-lg border bg-card text-card-foreground">
    <div class="flex items-center justify-between gap-3 border-b bg-muted px-4 py-3 text-sm font-medium text-muted-foreground">
      <span>Name</span>
      <span class="pr-8">Check amount</span>
    </div>
    <div
      v-if="!people.length"
      class="px-4 py-8 text-center text-muted-foreground"
    >
      No {{ category === 'employee' ? 'employees' : 'contractors' }} in this pay period.
    </div>
    <div
      v-else
      class="divide-y divide-border"
    >
      <PayrollEntryRow
        v-for="entry in people"
        :key="entry.id"
        :entry="entry"
        :open="openId === entry.id"
        :disabled="disabled"
        @update:open="openId = $event ? entry.id : null"
        @update="$emit('update', $event)"
        @remove="$emit('remove', $event)"
      />
    </div>
    <div class="border-t p-4">
      <AddPersonDialog
        :category="category"
        :disabled="disabled"
        @add="(name, group) => $emit('add', name, group)"
      />
    </div>
    <div class="flex items-center justify-between gap-3 border-t bg-muted px-4 py-4 font-semibold">
      <span>Subtotal</span>
      <span
        class="tabular-nums"
        :class="{ 'text-destructive': subtotalCents < 0 }"
      >{{ formatCents(subtotalCents) }}</span>
    </div>
  </div>
  <p class="mt-2 text-sm text-muted-foreground">
    {{ people.length }} {{ category === 'employee' ? (people.length === 1 ? 'employee' : 'employees') : (people.length === 1 ? 'contractor' : 'contractors') }} in this pay period
  </p>
</template>
