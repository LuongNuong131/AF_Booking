<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import SummaryBookings from './SummaryBookings.vue'
import SummaryFolders from './SummaryFolders.vue'
import CreateBookingDialog from '../components/CreateBookingDialog.vue'
import BaseIcon from '../components/BaseIcon.vue'
import { readSummaryQuery, summaryQuery } from '../utils/summaryFilters'
const route = useRoute(),
  router = useRouter(),
  { t } = useI18n()
const mode = computed(() => (route.query.view === 'folders' ? 'folders' : 'bookings'))
const creating = ref(false)
function openCreated(key: string) {
  creating.value = false
  void router.push({ name: 'booking', params: { key } })
}
function change(value: 'bookings' | 'folders') {
  if (value === mode.value) return
  const query = summaryQuery(readSummaryQuery(route.query).filters, 1)
  if (value === 'folders') query.view = 'folders'
  void router.push({ name: 'summary', query })
}
</script>
<template>
  <component :is="mode === 'folders' ? SummaryFolders : SummaryBookings">
    <template #default="{ refresh }">
      <header class="page-heading summary-heading">
        <div>
          <h1>{{ t('pages.summaryTitle') }}</h1>
          <p>{{ t(mode === 'folders' ? 'folderUi.summaryDescription' : 'bookingUi.summaryIntro') }}</p>
        </div>
        <button type="button" class="button primary create-booking-trigger" @click="creating = true">
          <BaseIcon name="plus" />{{ t('createBookingUi.add') }}
        </button>
      </header>
      <div class="summary-toolbar">
        <div class="summary-mode-nav" role="group" :aria-label="t('folderUi.summaryMode')">
          <button
            v-for="value in ['bookings', 'folders'] as const"
            :key="value"
            type="button"
            class="button"
            :class="{ selected: mode === value }"
            :aria-pressed="mode === value"
            @click="change(value)"
          >
            <BaseIcon :name="value === 'bookings' ? 'grid' : 'folder'" />
            {{ t(`folderUi.${value}`) }}
          </button>
        </div>
        <div class="summary-toolbar-actions">
          <RouterLink class="button" :to="{ name: 'note-search' }">
            <BaseIcon name="search" />{{ t('opsUi.noteSearch') }}
          </RouterLink>
          <button type="button" class="button" @click="refresh()">
            <BaseIcon name="refresh" />{{ t('bookingUi.refresh') }}
          </button>
        </div>
      </div>
    </template>
  </component>
  <CreateBookingDialog v-if="creating" @close="creating = false" @open="openCreated" />
</template>
