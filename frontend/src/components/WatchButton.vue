<script setup lang="ts">
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useCollaborationStore } from '../stores/collaboration'
import BaseIcon from './BaseIcon.vue'
const props = defineProps<{
    bookingKey: string
    watching?: boolean
    folderFollowing?: boolean
    disabled?: boolean
  }>(),
  store = useCollaborationStore(),
  { t } = useI18n()
watch(
  () => [props.bookingKey, props.watching] as const,
  ([key, value]) => {
    if (value !== undefined) store.seed(key, value)
  },
  { immediate: true },
)
const selected = computed(() => store.watched[props.bookingKey] ?? props.watching ?? false)
</script>
<template>
  <span class="watch-button-wrap">
    <button
      type="button"
      class="button watch-button"
      :aria-pressed="selected"
      :disabled="disabled || store.pending.includes(bookingKey)"
      @click.stop="store.toggle(bookingKey, selected)"
    >
      {{ t(selected ? 'collabUi.unwatch' : 'collabUi.watch') }}
    </button>
    <span v-if="folderFollowing" class="watch-folder-context" :title="t('followUi.folderFollowing')">
      <BaseIcon name="folder" />
      {{ t('followUi.folderFollowing') }}
    </span>
  </span>
</template>
