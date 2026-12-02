<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { api } from '../api/client'
import { useRequest } from '../composables/useRequest'
import { useViewRefresh } from '../composables/useViewRefresh'
import { timeouts } from '../config/timeouts'
import { useAuthStore } from '../stores/auth'
import { useCollaborationStore } from '../stores/collaboration'
import type { AgentSummary } from '../types/api.generated'
import BaseIcon from './BaseIcon.vue'
import FolderFollowButton from './FolderFollowButton.vue'
import RequestStatus from './RequestStatus.vue'
import UserAvatar from './UserAvatar.vue'
import WatchButton from './WatchButton.vue'

const props = defineProps<{
  scope: 'booking' | 'folder'
  targetKey: string
  watching?: boolean
  folderFollowing?: boolean
}>()
const { t } = useI18n()
const auth = useAuthStore()
const collaboration = useCollaborationStore()
const expanded = ref(false)
const previewSize = 4
const title = computed(() => t(`followUi.${props.scope}Followers`))
const request = useRequest(
  async ({ signal, timeoutMs }) => {
    const collection = props.scope === 'booking' ? 'bookings' : 'folders'
    const { data } = await api.get<AgentSummary[]>(`/${collection}/${props.targetKey}/followers`, {
      signal,
      timeout: timeoutMs,
    })
    if (!Array.isArray(data)) throw new Error('Invalid followers response')
    return data
  },
  { timeoutMs: timeouts.list, retry: true },
)
const followers = computed(() => request.data.value ?? [])
const visible = computed(() => expanded.value ? followers.value : followers.value.slice(0, previewSize))
function load() {
  if (auth.user) void request.run()
}
watch(() => [props.scope, props.targetKey, auth.epoch] as const, () => {
  request.cancel()
  request.data.value = undefined
  expanded.value = false
  load()
}, { immediate: true })
watch(() => collaboration.followChange, (change) => {
  if (change?.scope === props.scope && change.key === props.targetKey) load()
}, { flush: 'sync' })
useViewRefresh(load)
</script>

<template>
  <section class="follow-panel" :aria-label="title">
    <header class="follow-panel-header">
      <span class="follow-panel-icon"><BaseIcon :name="scope === 'booking' ? 'users' : 'folder'" /></span>
      <h3>{{ title }}</h3>
      <span v-if="request.data.value" class="follow-total">{{ followers.length }}</span>
      <WatchButton
        v-if="scope === 'booking'"
        :booking-key="targetKey"
        :watching="watching"
        :folder-following="folderFollowing"
      />
      <FolderFollowButton v-else :folder-key="targetKey" />
    </header>
    <p v-if="scope === 'folder'" class="follow-scope">{{ t('followUi.hint') }}</p>
    <RequestStatus
      v-if="!request.data.value || request.error.value"
      :state="request.state.value"
      :error="request.error.value"
      @retry="load"
    />
    <p v-if="request.data.value && !followers.length" class="follow-empty">
      {{ t('followUi.noFollowers') }}
    </p>
    <ul v-if="visible.length" class="follower-list" :aria-label="title">
      <li v-for="person in visible" :key="person.id" :data-tone="person.id % 3">
        <UserAvatar :name="person.full_name" small />
        <span>{{ person.full_name }}</span>
        <small v-if="person.id === auth.user?.id">{{ t('followUi.you') }}</small>
      </li>
    </ul>
    <button
      v-if="followers.length > previewSize"
      type="button"
      class="text-button follow-expand"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      {{ expanded ? t('followUi.showLess') : t('followUi.showMore', { count: followers.length - previewSize }) }}
    </button>
  </section>
</template>

<style scoped>
.follow-panel {
  min-width: 0;
  padding: 1rem;
  border: 1px solid var(--line);
  border-radius: 1rem;
  background: var(--surface);
}
.follow-panel-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: .5rem;
}
.follow-panel-header h3 {
  flex: 1 1 7rem;
  min-width: 0;
  margin: 0;
  font-size: .875rem;
  line-height: 1.4;
}
.follow-panel-icon {
  display: grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  border-radius: .625rem;
  background: var(--primary-soft);
  color: var(--primary);
}
.follow-panel-icon .icon { width: 1.125rem; height: 1.125rem; }
.follow-total {
  padding: .1875rem .5rem;
  border-radius: 1rem;
  background: var(--surface-soft);
  color: var(--muted);
  font-size: .8125rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.follow-panel-header :deep(.button) {
  min-height: 2.375rem;
  padding: .375rem .625rem;
  font-size: .8125rem;
}
.follow-panel-header :deep(.button[aria-pressed='true']) {
  border-color: color-mix(in srgb, var(--primary) 30%, var(--line));
  background: var(--primary-soft);
  color: var(--primary);
}
.follow-empty { margin: .75rem 0 0; color: var(--muted); font-size: .875rem; }
.follow-scope { margin: .5rem 0 0; color: var(--muted); font-size: .8125rem; line-height: 1.55; }
.follower-list {
  display: flex;
  flex-wrap: wrap;
  gap: .375rem;
  padding: 0;
  margin: .75rem 0 0;
  list-style: none;
}
.follower-list li {
  display: flex;
  align-items: center;
  gap: .375rem;
  min-width: 0;
  max-width: 100%;
  padding: .25rem .625rem .25rem .25rem;
  border: 1px solid var(--line);
  border-radius: 1rem;
  background: var(--surface-soft);
  font-size: .875rem;
  font-weight: 650;
  line-height: 1.25;
  overflow-wrap: anywhere;
}
.follower-list .user-avatar.small {
  flex: none;
  width: 1.5rem;
  height: 1.5rem;
  font-size: .625rem;
  color: var(--primary);
  background: var(--primary-soft);
}
.follower-list [data-tone='1'] .user-avatar { color: var(--success); background: color-mix(in srgb, var(--success) 16%, var(--surface)); }
.follower-list [data-tone='2'] .user-avatar { color: var(--ink); background: var(--accent-soft); }
.follower-list small { flex: none; color: var(--muted); font-size: .75rem; }
.follow-expand { margin-top: .5rem; min-height: 2rem; }
@media (max-width: 640px) {
  .follow-panel-header :deep(.button) { min-height: 2.75rem; }
}
</style>
