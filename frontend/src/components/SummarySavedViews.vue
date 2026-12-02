<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { api } from '../api/client'
import { useRequest } from '../composables/useRequest'
import { useViewRefresh } from '../composables/useViewRefresh'
import { timeouts } from '../config/timeouts'
import { useAuthStore } from '../stores/auth'
import type { SavedBookingView } from '../types/api.generated'
import BaseIcon from './BaseIcon.vue'
import RequestStatus from './RequestStatus.vue'

const props = defineProps<{
  query: Record<string, string>
  disabled?: boolean
}>()
const emit = defineEmits<{ apply: [query: Record<string, string>] }>()
const { t } = useI18n()
const auth = useAuthStore()
const fieldId = useId()
const views = ref<SavedBookingView[]>([])
const loaded = ref(false)
const selectedId = ref('')
const editing = ref<{ id: string; query: Record<string, string> } | null>(null)
const name = ref('')
const confirming = ref('')
const nameField = ref<HTMLInputElement | null>(null)
const saveTrigger = ref<HTMLButtonElement | null>(null)
const viewPicker = ref<HTMLSelectElement | null>(null)
const deleteTrigger = ref<HTMLButtonElement | null>(null)
const keepView = ref<HTMLButtonElement | null>(null)
const selected = computed(() => views.value.find((view) => view.id === selectedId.value))
const toDelete = computed(() => views.value.find((view) => view.id === confirming.value))
const limit = 10
const atLimit = computed(() => views.value.length >= limit)
const endpoint = '/profile/booking-views'

const listing = useRequest(
  async ({ signal, timeoutMs }) => {
    const { data } = await api.get<SavedBookingView[]>(endpoint, { signal, timeout: timeoutMs })
    if (!Array.isArray(data)) throw new Error('Invalid saved views response')
    return data
  },
  { timeoutMs: timeouts.list, retry: true },
)
type Change = { id: string; data?: { name: string; query: Record<string, string> } }
const mutation = useRequest(
  async ({ signal, timeoutMs }, change: Change) => {
    const { data } = await api.request<SavedBookingView[]>({
      url: `${endpoint}/${change.id}`,
      method: change.data ? 'PUT' : 'DELETE',
      data: change.data,
      signal,
      timeout: timeoutMs,
    })
    if (!Array.isArray(data)) throw new Error('Invalid saved views response')
    return data
  },
  { timeoutMs: timeouts.task },
)
const busy = computed(() => mutation.pending.value)

function replaceViews(list: SavedBookingView[]) {
  views.value = list
  loaded.value = true
  if (selectedId.value && !selected.value) selectedId.value = ''
}
async function load() {
  if (!auth.user || busy.value) return
  const epoch = auth.epoch
  const result = await listing.run()
  if (result && epoch === auth.epoch) replaceViews(result)
}
async function startSaving() {
  if (props.disabled || busy.value || atLimit.value || !loaded.value) return
  name.value = ''
  confirming.value = ''
  mutation.error.value = null
  mutation.state.value = 'idle'
  editing.value = { id: crypto.randomUUID(), query: { ...props.query } }
  await nextTick()
  nameField.value?.focus()
}
function cancelSaving() {
  editing.value = null
  saveTrigger.value?.focus()
  if (mutation.error.value) void load()
}
function applyView() {
  if (!selected.value) return
  const query: Record<string, string> = {}
  for (const [field, value] of Object.entries(selected.value.query))
    if (typeof value === 'string') query[field] = value
  emit('apply', query)
}
async function change(payload: Change) {
  if (busy.value) return false
  listing.cancel()
  const epoch = auth.epoch
  const result = await mutation.run(payload)
  if (!result || epoch !== auth.epoch) return false
  replaceViews(result)
  return true
}
async function save() {
  const view = editing.value
  const label = name.value.trim()
  if (!view || !label) return
  if (await change({ id: view.id, data: { name: label, query: view.query } })) {
    selectedId.value = view.id
    editing.value = null
    await nextTick()
    viewPicker.value?.focus()
  }
}
async function startDeleting() {
  if (!selected.value || busy.value) return
  mutation.error.value = null
  mutation.state.value = 'idle'
  confirming.value = selected.value.id
  await nextTick()
  keepView.value?.focus()
}
async function cancelDeleting() {
  confirming.value = ''
  await nextTick()
  deleteTrigger.value?.focus()
}
async function remove() {
  const view = toDelete.value
  if (!view || !(await change({ id: view.id }))) return
  confirming.value = ''
  await nextTick()
  const nextControl = views.value.length ? viewPicker.value : saveTrigger.value
  nextControl?.focus()
}

watch(() => [auth.epoch, auth.user?.id] as const, () => {
  listing.cancel()
  mutation.cancel()
  listing.data.value = undefined
  mutation.data.value = undefined
  listing.error.value = null
  listing.state.value = 'idle'
  loaded.value = false
  views.value = []
  selectedId.value = ''
  editing.value = null
  confirming.value = ''
  void load()
}, { immediate: true })
useViewRefresh(load)
</script>

<template>
  <section class="saved-views" :aria-label="t('savedQueueUi.title')">
    <div class="saved-views-actions">
      <div class="saved-views-picker">
        <label :for="fieldId">{{ t('savedQueueUi.title') }}</label>
        <select
          :id="fieldId"
          ref="viewPicker"
          v-model="selectedId"
          :disabled="!views.length || busy || !!editing"
          @change="confirming = ''"
        >
          <option disabled value="">
            {{ t(loaded && !views.length ? 'savedQueueUi.empty' : 'savedQueueUi.choose') }}
          </option>
          <option v-for="view in views" :key="view.id" :value="view.id">{{ view.name }}</option>
        </select>
      </div>
      <button
        v-if="views.length"
        type="button"
        class="button"
        :disabled="!selected || busy || !!editing"
        @click="applyView"
      >
        {{ t('savedQueueUi.apply') }}
      </button>
      <button
        ref="saveTrigger"
        type="button"
        class="button saved-views-trigger"
        :disabled="disabled || busy || atLimit || !loaded || !!editing"
        :aria-expanded="!!editing"
        @click="startSaving"
      >
        <BaseIcon name="plus" />{{ t('savedQueueUi.saveCurrent') }}
      </button>
      <button
        v-if="selected && !editing"
        ref="deleteTrigger"
        type="button"
        class="text-button saved-views-delete"
        :disabled="busy || !!toDelete"
        @click="startDeleting"
      >
        {{ t('savedQueueUi.delete') }}
      </button>
    </div>
    <RequestStatus
      v-if="!loaded || listing.error.value"
      :state="listing.state.value"
      :error="listing.error.value"
      @retry="load"
    />
    <p v-if="atLimit" class="saved-views-limit">{{ t('savedQueueUi.limit', { count: limit }) }}</p>
    <form v-if="editing" class="saved-views-form" @submit.prevent="save">
      <label>
        {{ t('savedQueueUi.name') }}
        <input ref="nameField" v-model="name" required maxlength="60" :disabled="busy" />
      </label>
      <button type="submit" class="button primary" :disabled="busy || !name.trim()">
        {{ t('savedQueueUi.save') }}
      </button>
      <button type="button" class="button" :disabled="busy" @click="cancelSaving">
        {{ t('common.cancel') }}
      </button>
    </form>
    <div v-if="toDelete" class="saved-views-confirm">
      <p>{{ t('savedQueueUi.confirmDelete', { name: toDelete.name }) }}</p>
      <button type="button" class="button danger" :disabled="busy" @click="remove">
        {{ t('savedQueueUi.confirm') }}
      </button>
      <button ref="keepView" type="button" class="button" :disabled="busy" @click="cancelDeleting">
        {{ t('common.cancel') }}
      </button>
    </div>
    <RequestStatus
      v-if="editing || toDelete"
      :state="mutation.state.value"
      :error="mutation.error.value"
    />
  </section>
</template>

<style scoped>
.saved-views {
  display: grid;
  gap: .625rem;
  min-width: 0;
  padding-block: .875rem;
  border-block: 1px solid var(--line);
}
.saved-views-actions, .saved-views-form, .saved-views-confirm {
  display: flex;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: .5rem;
}
.saved-views-picker, .saved-views-form label {
  display: grid;
  gap: .375rem;
  flex: 1 1 12rem;
  max-width: 22rem;
  min-width: 0;
  color: var(--muted);
  font-size: .875rem;
  font-weight: 700;
}
.saved-views select, .saved-views input {
  width: 100%;
  min-width: 0;
  min-height: 2.625rem;
  padding: .5rem .625rem;
  border: 1px solid var(--line);
  border-radius: .625rem;
  background: var(--surface);
  color: var(--ink);
  font: inherit;
}
.saved-views-trigger .icon { width: 1rem; height: 1rem; }
.saved-views-delete { min-height: 2.625rem; color: var(--danger); }
.saved-views-limit, .saved-views-confirm p {
  margin: 0;
  color: var(--muted);
  font-size: .875rem;
  overflow-wrap: anywhere;
}
.saved-views-confirm { align-items: center; }
.saved-views-confirm p { flex: 1 1 12rem; }
@media (max-width: 640px) {
  .saved-views-picker, .saved-views-form label { flex-basis: 100%; max-width: none; }
  .saved-views select, .saved-views input { font-size: 1rem; }
  .saved-views button { min-height: 2.75rem; }
}
</style>
