<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useBookingsStore } from '../stores/bookings'
import BookingWorkspace from '../components/BookingWorkspace.vue'
import { useTasksStore } from '../stores/tasks'
import TaskList from '../components/TaskList.vue'
import MyBookings from '../components/MyBookings.vue'
import CollaborationList from '../components/CollaborationList.vue'
import { useCollaborationStore } from '../stores/collaboration'
import CreateBookingDialog from '../components/CreateBookingDialog.vue'
import BaseIcon from '../components/BaseIcon.vue'
import { useAuthStore } from '../stores/auth'
const { t, locale } = useI18n(),
  store = useBookingsStore(),
  tasks = useTasksStore(),
  collaboration = useCollaborationStore(),
  auth = useAuthStore()
const initialKey = store.homeKey || undefined
const workspace = ref<InstanceType<typeof BookingWorkspace> | null>(null)
const creating = ref(false)
const inbox = ref<HTMLElement | null>(null)
const dateLabel = computed(() => new Intl.DateTimeFormat(locale.value, {
  dateStyle: 'full',
  timeZone: auth.timezone,
}).format(new Date()))
const workQueue = computed(() => [
  { tab: 'tasks', icon: 'clock', label: 'taskUi.dueReminders', count: tasks.dueCount },
  { tab: 'assignments', icon: 'users', label: 'collabUi.assignedToYou', count: collaboration.assignedCount },
] as const)
async function openQueue(tab: 'tasks' | 'assignments') {
  tasks.rightTab = tab
  await nextTick()
  inbox.value?.focus()
}
function openCreated(key: string) {
  creating.value = false
  open(key)
}
function open(key: string) {
  void workspace.value?.open(key)
  workspace.value?.focus()
}
watch(
  () => tasks.openBookingRequest,
  async (request) => {
    if (!request) return
    await nextTick()
    if (!request.key) {
      tasks.rightTab = 'tasks'
      tasks.openBookingRequest = null
      return
    }
    if (await workspace.value?.open(request.key)) {
      if (request.note) workspace.value?.focusNote()
      if (tasks.openBookingRequest?.seq === request.seq) tasks.openBookingRequest = null
    }
  },
  { immediate: true },
)
</script>
<template>
  <section class="home-view">
    <header class="home-heading workspace-hero">
      <div class="workspace-hero-copy">
        <p class="workspace-hero-date"><BaseIcon name="calendar" />{{ dateLabel }}</p>
        <h1>{{ t('pages.homeTitle') }}</h1>
        <p>{{ t('bookingUi.homeIntro') }}</p>
        <button type="button" class="button primary create-booking-trigger" @click="creating = true">
          <BaseIcon name="plus" />{{ t('createBookingUi.add') }}
        </button>
      </div>
      <div class="workspace-queue">
        <button
          v-for="shortcut in workQueue"
          :key="shortcut.tab"
          type="button"
          class="queue-shortcut"
          :class="{ urgent: shortcut.tab === 'tasks' && shortcut.count > 0 }"
          @click="openQueue(shortcut.tab)"
        >
          <BaseIcon :name="shortcut.icon" />
          <strong>{{ shortcut.count }}</strong>
          <span>{{ t(shortcut.label) }}</span>
        </button>
      </div>
    </header>
    <div class="booking-workspace-grid">
      <BookingWorkspace ref="workspace" :initial-key="initialKey" />
      <div ref="inbox" class="workspace-inbox" tabindex="-1">
        <MyBookings
          :show-tasks="tasks.rightTab !== 'bookings'"
          @open="open"
          @select-bookings="tasks.rightTab = 'bookings'"
        >
          <template #tabs>
            <button
              type="button"
              class="mine-tab task-tab"
              :class="{ due: tasks.dueCount > 0 }"
              :aria-pressed="tasks.rightTab === 'tasks'"
              @click="tasks.rightTab = 'tasks'"
            >
              {{ t('taskUi.tab', { count: tasks.dueCount }) }}
            </button>
            <button
              v-for="tab in ['assignments', 'watching'] as const"
              :key="tab"
              type="button"
              class="mine-tab"
              :aria-pressed="tasks.rightTab === tab"
              @click="tasks.rightTab = tab"
            >
              {{ t(tab === 'assignments' ? 'collabUi.assignedTab' : 'collabUi.watching') }}
              <span v-if="tab === 'assignments'">{{ collaboration.assignedCount }}</span>
            </button>
          </template>
          <template #tasks>
            <TaskList v-if="tasks.rightTab === 'tasks'" />
            <CollaborationList
              v-else
              :mode="tasks.rightTab === 'assignments' ? 'assignments' : 'watching'"
            />
          </template>
        </MyBookings>
      </div>
    </div>
    <CreateBookingDialog v-if="creating" @close="creating = false" @open="openCreated" />
  </section>
</template>
