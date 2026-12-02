<script setup lang="ts">
import { computed, onMounted, onScopeDispose, reactive, ref, useId, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { useDebounceFn } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import { api } from '../api/client'
import { useAuthStore } from '../stores/auth'
import { useBookingsStore } from '../stores/bookings'
import { useRequest } from '../composables/useRequest'
import { useViewRefresh } from '../composables/useViewRefresh'
import { patchBooking, useBookingRows } from '../composables/useBookingRows'
import {
  emptyFilters,
  readSummaryQuery,
  summaryParams,
  summaryQuery,
  summaryValidation,
  zonedToday,
  type SummaryFilters,
} from '../utils/summaryFilters'
import { timeouts } from '../config/timeouts'
import type { AgentSummary, BookingItem } from '../types/api.generated'
import BookingTable from '../components/BookingTable.vue'
import PageControls from '../components/PageControls.vue'
import RequestStatus from '../components/RequestStatus.vue'
import BaseIcon from '../components/BaseIcon.vue'
import StationField from '../components/StationField.vue'
import SummarySavedViews from '../components/SummarySavedViews.vue'
const { t } = useI18n(),
  route = useRoute(),
  router = useRouter(),
  auth = useAuthStore(),
  store = useBookingsStore()
const applied = computed(() => readSummaryQuery(route.query))
const filters = reactive({ ...applied.value.filters })
const page = computed(() => applied.value.page)
const appliedQuery = computed(() => summaryQuery(applied.value.filters, 1))
const queryKey = computed(() => JSON.stringify(summaryQuery(applied.value.filters, page.value)))
const validation = computed(() => summaryValidation(filters))
const draftValid = computed(() => !validation.value && (!filters.station_code || /^[A-Z]{3}$/.test(filters.station_code)))
const draft = computed(() => readSummaryQuery(summaryQuery(filters, 1)).filters)
const dirty = computed(() => JSON.stringify(summaryQuery(draft.value, 1)) !== JSON.stringify(appliedQuery.value))
const quickViews = [
  { name: 'all', icon: 'grid' },
  { name: 'stale', icon: 'clock' },
  { name: 'mine', icon: 'user' },
  { name: 'missingInvoice', icon: 'check' },
] as const
type QuickView = (typeof quickViews)[number]['name']
function preset(view: QuickView, scope: SummaryFilters): SummaryFilters {
  const next = { ...emptyFilters(), station_code: scope.station_code, period: scope.period }
  if (view === 'stale') {
    next.stale = 'true'
    next.sort = 'updated_at_asc'
  } else if (view === 'mine' && auth.user) {
    next.agent_id = String(auth.user.id)
    next.is_done = 'false'
  } else if (view === 'missingInvoice') {
    next.is_done = 'true'
    next.invoice_state = 'unknown'
  }
  return next
}
const activeView = computed(() => quickViews.find(({ name }) =>
  (name !== 'mine' || auth.user) &&
  JSON.stringify(summaryQuery(preset(name, applied.value.filters), 1)) === JSON.stringify(appliedQuery.value),
)?.name)
const activeFilterCount = computed(() => Object.entries(appliedQuery.value).filter(([key]) => key !== 'q' && key !== 'sort').length)
const filtersExpanded = ref(!activeView.value && activeFilterCount.value > 0)
const searchInput = ref<HTMLInputElement | null>(null)
const sortField = useId()
const rows = ref<BookingItem[]>([]),
  total = ref(0),
  refreshing = ref(false)
let routeEpoch = 0,
  disposed = false
const params = computed(() => summaryParams(applied.value.filters, page.value, auth.timezone))
const request = useRequest(
  (ctx, force: boolean = false) => store.list(ctx, '/bookings', params.value, force),
  { timeoutMs: timeouts.list, retry: true },
)
const statusRequest = useRequest((ctx) => store.catalogue(ctx), {
  timeoutMs: timeouts.list,
  retry: true,
})
const agentQuery = ref('')
const agentRequest = useRequest(
  async ({ signal, timeoutMs }, q = '') =>
    (
      await api.get<AgentSummary[]>('/users/lookup', {
        params: { q, limit: 50 },
        signal,
        timeout: timeoutMs,
      })
    ).data,
  { timeoutMs: timeouts.list, retry: true },
)
const agentOptions = computed(() => {
  const entries = new Map(
    (agentRequest.data.value ?? []).map((agent) => [String(agent.id), agent]),
  )
  for (const row of rows.value)
    if (row.last_agent) entries.set(String(row.last_agent.id), row.last_agent)
  if (auth.user)
    entries.set(String(auth.user.id), {
      id: auth.user.id,
      full_name: auth.user.full_name,
    })
  return [...entries.values()].sort((a, b) => a.full_name.localeCompare(b.full_name))
})
const chipLabels = {
  q: 'bookingUi.searchBookings',
  invoice_state: 'invoiceUi.filter',
  invoice: 'invoice_label',
  status_code: 'bookingUi.status',
  agent_id: 'bookingUi.lastAgent',
  station_code: 'bookingUi.station',
  supplier_type: 'bookingUi.type',
  period: 'bookingUi.period',
  supplier: 'bookingUi.supplier',
  date_from: 'bookingUi.dateFrom',
  date_to: 'bookingUi.dateTo',
  is_done: 'bookingUi.completion',
  stale: 'bookingUi.stale',
} satisfies Record<Exclude<keyof SummaryFilters, 'sort'>, string>
type ChipField = keyof typeof chipLabels
const invoiceLabels: Record<string, string> = {
  has_invoice: 'invoiceUi.has', no_invoice: 'invoice_state_none', unknown: 'invoiceUi.notDeclared',
}
const chips = computed(() => {
  const f = applied.value.filters
  const values: Partial<Record<ChipField, string>> = {
    status_code: store.statuses.find(({ code }) => code === f.status_code)?.label,
    agent_id: agentOptions.value.find(({ id }) => String(id) === f.agent_id)?.full_name ?? t('bookingUi.agentId', { id: f.agent_id }),
    invoice_state: invoiceLabels[f.invoice_state] ? t(invoiceLabels[f.invoice_state]!) : undefined,
    supplier_type: f.supplier_type ? t(`supplier_types.${f.supplier_type}`) : undefined,
    is_done: t(f.is_done === 'true' ? 'status_labels.done' : 'bookingUi.openBookings'),
    stale: t(f.stale === 'true' ? 'bookingUi.staleOnly' : 'bookingUi.recentOnly'),
  }
  return (Object.keys(chipLabels) as ChipField[])
    .filter((key) => f[key])
    .map((key) => ({ key, text: `${t(chipLabels[key])} · ${values[key] ?? f[key]}` }))
})
function showingBookings() {
  return route.name === 'summary' && route.query.view !== 'folders'
}
function syncDraft(next: SummaryFilters) {
  const { q, supplier } = filters
  Object.assign(filters, next)
  // Keep the separator and caret when a paused search serializes a trimmed URL.
  if (q.trim() === next.q) filters.q = q
  if (supplier.trim() === next.supplier) filters.supplier = supplier
}
async function load(force: boolean = false) {
  if (disposed || !showingBookings()) return
  if (summaryValidation(applied.value.filters)) {
    request.cancel()
    return
  }
  const key = queryKey.value
  const stamp = live.version()
  const result = await request.run(force)
  if (!result || disposed || !showingBookings() || key !== queryKey.value) return
  rows.value = result.items
  total.value = result.total
  live.replay(stamp)
  if (page.value > 1 && !rows.value.length && total.value <= (page.value - 1) * 20)
    await updateQuery(applied.value.filters, Math.max(1, Math.ceil(total.value / 20)), true)
}
async function updateQuery(next: SummaryFilters, nextPage = 1, replace = false) {
  routeEpoch++
  const query = summaryQuery(next, nextPage)
  if (JSON.stringify(query) === queryKey.value) {
    syncDraft(next)
    if (request.state.value === 'idle') void load()
    return
  }
  request.cancel()
  const target = { name: 'summary', query }
  await (replace ? router.replace(target) : router.push(target))
}
const commitDebounced = useDebounceFn((ticket: number) => {
  if (!disposed && showingBookings() && ticket === routeEpoch && draftValid.value)
    return updateQuery(draft.value, dirty.value ? 1 : page.value, true)
}, timeouts.searchDebounce)
function changed() {
  if (dirty.value || !draftValid.value) request.cancel()
  routeEpoch++
  void commitDebounced(routeEpoch)
}
function clearFilters() {
  return updateQuery(emptyFilters())
}
function chooseView(view: QuickView) {
  return updateQuery(preset(view, draft.value))
}
function sortChanged() {
  if (draftValid.value) return updateQuery(draft.value)
}
function applySavedView(query: Record<string, string>) {
  const saved = readSummaryQuery(query).filters
  if (!summaryValidation(saved)) return updateQuery(saved)
}
async function removeChip(key: ChipField, event: MouseEvent) {
  const hasFocus = event.currentTarget === document.activeElement
  await updateQuery({ ...applied.value.filters, [key]: '' })
  if (hasFocus) searchInput.value?.focus()
}
function today() {
  const day = zonedToday(auth.timezone)
  filters.date_from = day
  filters.date_to = day
  changed()
}
function changePage(value: number) {
  if (!dirty.value && draftValid.value) return updateQuery(applied.value.filters, value)
}
const searchAgents = useDebounceFn(() => {
  if (!disposed) return agentRequest.run(agentQuery.value)
}, timeouts.searchDebounce)
function findAgents() {
  agentRequest.cancel()
  void searchAgents()
}
function matchesDynamic(item: BookingItem) {
  const f = applied.value.filters,
    p = params.value
  return (
    (!f.status_code || item.last_status?.code === f.status_code) &&
    (!f.agent_id || item.last_agent?.id === Number(f.agent_id)) &&
    (!f.invoice_state || item.invoice_state === f.invoice_state) &&
    (!f.supplier_type || item.supplier_type === f.supplier_type) &&
    (!f.is_done || item.is_done === (f.is_done === 'true')) &&
    (!f.stale || item.is_stale === (f.stale === 'true')) &&
    (!p.date_from || item.updated_at >= p.date_from) &&
    (!p.date_to || item.updated_at <= p.date_to)
  )
}
function sortRows() {
  const direction = applied.value.filters.sort === 'updated_at_asc' ? 1 : -1
  rows.value.sort((a, b) => direction * (Date.parse(a.updated_at) - Date.parse(b.updated_at)))
}
const live = useBookingRows(
  (event) => {
    if (!showingBookings()) return false
    const index = rows.value.findIndex((row) => row.booking_key === event.booking_key)
    if (index < 0 || rows.value[index]!.version >= event.version) return false
    const patched = patchBooking(rows.value[index]!, event, store.statuses)
    if (!matchesDynamic(patched)) {
      rows.value = rows.value.filter((row) => row.booking_key !== event.booking_key)
      total.value = Math.max(0, total.value - 1)
      refreshing.value = true
      return false
    }
    rows.value[index] = patched
    sortRows()
    return true
  },
  (item) => {
    if (!showingBookings()) return
    const index = rows.value.findIndex((row) => row.booking_key === item.booking_key)
    if (index < 0 || rows.value[index]!.version > item.version) return
    if (matchesDynamic(item)) {
      rows.value[index] = item
      sortRows()
    } else {
      rows.value = rows.value.filter((row) => row.booking_key !== item.booking_key)
      total.value = Math.max(0, total.value - 1)
      refreshing.value = true
    }
  },
)
watch(
  queryKey,
  () => {
    routeEpoch++
    if (!showingBookings()) return
    syncDraft(applied.value.filters)
    rows.value = []
    total.value = 0
    refreshing.value = false
    void load()
  },
)
watch(
  () => [
    rows.value
      .map((row) => `${row.booking_key}:${row.version}:${row.last_note_preview}`)
      .join('|'),
    total.value,
  ],
  () => {
    if (request.state.value === 'success' && !disposed && showingBookings() && !summaryValidation(applied.value.filters))
      store.rememberList('/bookings', params.value, {
        items: rows.value,
        total: total.value,
        page: page.value,
        size: Number(params.value.size ?? 20),
      })
  },
  { flush: 'post' },
)
useViewRefresh(() => load(true))
onBeforeRouteLeave(() => {
  routeEpoch++
  request.cancel()
})
onScopeDispose(() => {
  disposed = true
  routeEpoch++
})
onMounted(() => {
  void load()
  void statusRequest.run()
  void agentRequest.run()
})
function open(key: string) {
  void router.push({
    name: 'booking',
    params: { key },
    query: { from: route.fullPath },
  })
}
function refreshPage() {
  refreshing.value = false
  void load(true)
}
</script>
<template>
  <section class="summary-view">
    <slot :refresh="() => load(true)" />
    <section class="summary-controls" :aria-label="t('bookingUi.filters')">
      <div class="summary-search-sort">
        <label class="summary-search">
          <BaseIcon name="search" />
          <span class="sr-only">{{ t('bookingUi.searchBookings') }}</span>
          <input
            ref="searchInput"
            v-model="filters.q"
            maxlength="100"
            :placeholder="t('search_placeholder')"
            @input="changed"
          />
        </label>
        <div class="summary-sort">
          <label :for="sortField">{{ t('queueUi.sort') }}</label>
          <select :id="sortField" v-model="filters.sort" @change="sortChanged">
            <option value="">{{ t('queueUi.newest') }}</option>
            <option value="updated_at_asc">{{ t('queueUi.oldest') }}</option>
          </select>
        </div>
      </div>
      <div class="summary-quick-views" role="group" :aria-label="t('queueUi.views')">
        <template v-for="view in quickViews" :key="view.name">
          <button
            v-if="view.name !== 'mine' || auth.user"
            type="button"
            class="button"
            :aria-pressed="activeView === view.name"
            @click="chooseView(view.name)"
          >
            <BaseIcon :name="view.icon" />{{ t(`queueUi.${view.name}`) }}
          </button>
        </template>
      </div>
      <SummarySavedViews :query="appliedQuery" :disabled="dirty || !draftValid" @apply="applySavedView" />
      <ul v-if="chips.length" class="summary-filter-chips" :aria-label="t('queueUi.appliedFilters')">
        <li v-for="chip in chips" :key="chip.key">
          <button type="button" :aria-label="t('queueUi.removeFilter', { filter: chip.text })" @click="removeChip(chip.key, $event)">
            <span>{{ chip.text }}</span><BaseIcon name="close" />
          </button>
        </li>
      </ul>
      <details class="filter-details" :open="filtersExpanded" @toggle="filtersExpanded = ($event.target as HTMLDetailsElement).open">
        <summary><BaseIcon name="filter" />{{ t('bookingUi.filters') }}<span v-if="activeFilterCount" class="filter-count">{{ activeFilterCount }}</span><BaseIcon name="chevron" class="filter-chevron" /></summary>
        <div class="filter-grid">
          <label
            >{{ t('invoiceUi.filter')
            }}<select v-model="filters.invoice_state" @change="changed">
              <option value="">{{ t('invoiceUi.all') }}</option>
              <option value="has_invoice">{{ t('invoiceUi.has') }}</option>
              <option value="no_invoice">{{ t('invoice_state_none') }}</option>
              <option value="unknown">{{ t('invoiceUi.notDeclared') }}</option>
            </select></label
          >
          <label
            >{{ t('invoice_label')
            }}<input v-model="filters.invoice" maxlength="40" @input="changed"
          /></label>

          <label
            >{{ t('bookingUi.status')
            }}<select
              v-model="filters.status_code"
              :aria-label="t('bookingUi.status')"
              @change="changed"
            >
              <option value="">{{ t('bookingUi.allStatuses') }}</option>
              <option v-for="status in store.statuses" :key="status.id" :value="status.code">
                {{ status.label }}
              </option>
            </select></label
          >
          <label
            >{{ t('bookingUi.agent')
            }}<select
              v-model="filters.agent_id"
              :aria-label="t('bookingUi.agent')"
              @change="changed"
            >
              <option value="">{{ t('bookingUi.allAgents') }}</option>
              <option
                v-if="
                  filters.agent_id &&
                  !agentOptions.some((a) => String(a.id) === filters.agent_id)
                "
                :value="filters.agent_id"
              >
                {{ t('bookingUi.agentId', { id: filters.agent_id }) }}
              </option>
              <option v-for="agent in agentOptions" :key="agent.id" :value="String(agent.id)">
                {{ agent.full_name }}
              </option>
            </select></label
          >
          <label
            >{{ t('bookingUi.findAgent')
            }}<input
              v-model="agentQuery"
              maxlength="100"
              :placeholder="t('bookingUi.agentSearchPlaceholder')"
              @input="findAgents"
          /></label>
          <StationField v-model="filters.station_code" @change="changed" />
          <label
            >{{ t('bookingUi.type')
            }}<select
              v-model="filters.supplier_type"
              :aria-label="t('bookingUi.type')"
              @change="changed"
            >
              <option value="">{{ t('bookingUi.allTypes') }}</option>
              <option value="unclassified">{{ t('supplier_types.unclassified') }}</option>
              <option value="hotel">{{ t('supplier_types.hotel') }}</option>
              <option value="transportation">
                {{ t('supplier_types.transportation') }}
              </option>
            </select></label
          >
          <label
            >{{ t('bookingUi.period')
            }}<input
              v-model="filters.period"
              :aria-label="t('bookingUi.period')"
              type="month"
              min="2000-01"
              max="2099-12"
              @input="changed"
          /></label>
          <label
            >{{ t('bookingUi.supplier')
            }}<input
              v-model="filters.supplier"
              :aria-label="t('bookingUi.supplier')"
              maxlength="100"
              :placeholder="t('bookingUi.supplierPlaceholder')"
              @input="changed"
          /></label>
          <label
            >{{ t('bookingUi.completion')
            }}<select
              v-model="filters.is_done"
              :aria-label="t('bookingUi.completion')"
              @change="changed"
            >
              <option value="">{{ t('bookingUi.allBookings') }}</option>
              <option value="true">{{ t('status_labels.done') }}</option>
              <option value="false">{{ t('bookingUi.openBookings') }}</option>
            </select></label
          >
          <label
            >{{ t('bookingUi.dateFrom')
            }}<input
              v-model="filters.date_from"
              :aria-label="t('bookingUi.dateFrom')"
              type="date"
              min="2000-01-01"
              max="2099-12-31"
              @input="changed"
          /></label>
          <label
            >{{ t('bookingUi.dateTo')
            }}<input
              v-model="filters.date_to"
              :aria-label="t('bookingUi.dateTo')"
              type="date"
              min="2000-01-01"
              max="2099-12-31"
              @input="changed"
          /></label>
          <label
            >{{ t('bookingUi.stale')
            }}<select
              v-model="filters.stale"
              :aria-label="t('bookingUi.stale')"
              @change="changed"
            >
              <option value="">{{ t('bookingUi.allBookings') }}</option>
              <option value="true">{{ t('bookingUi.staleOnly') }}</option>
              <option value="false">{{ t('bookingUi.recentOnly') }}</option>
            </select></label
          >
          <div class="quick-filters">
            <button type="button" class="button" @click="today">
              {{ t('bookingUi.today') }}</button
            ><button type="button" class="text-button" @click="clearFilters">
              {{ t('bookingUi.clearFilters') }}
            </button>
          </div>
        </div>
        <p class="filter-timezone">
          {{ t('bookingUi.datesInZone', { timezone: auth.timezone }) }}
        </p>
      </details>
      <p v-if="validation" class="field-error" role="alert">
        {{ t(validation) }}
      </p>
      <RequestStatus
        :state="statusRequest.state.value"
        :error="statusRequest.error.value"
        @retry="statusRequest.run"
      /><RequestStatus
        :state="agentRequest.state.value"
        :error="agentRequest.error.value"
        @retry="agentRequest.run(agentQuery)"
      />
    </section>
    <div v-if="refreshing" class="booking-update-banner" role="status">
      <span>{{ t('bookingUi.filteredUpdate') }}</span
      ><button type="button" class="text-button" @click="refreshPage">
        {{ t('bookingUi.refresh') }}
      </button>
    </div>
    <RequestStatus
      :state="request.state.value"
      :error="request.error.value"
      @retry="load(true)"
    /><RequestStatus
      :state="live.failedCount.value ? 'error' : live.request.state.value"
      :error="live.error.value || live.request.error.value"
      @retry="live.retry"
    />
    <BookingTable
      :rows="rows"
      :loading="request.pending.value"
      :page="page"
      :total="total"
      :size="20"
      @page="changePage"
      @open="open"
      ><template #footer
        ><PageControls :page="page" :size="20" :total="total" @change="changePage" /></template
    ></BookingTable>
  </section>
</template>

<style scoped>
.summary-quick-views {
  display: flex;
  flex-wrap: wrap;
  gap: .5rem;
  margin-block: .875rem;
}
.summary-quick-views .button {
  display: inline-flex;
  align-items: center;
  gap: .5rem;
  min-height: 2.5rem;
  padding-inline: .75rem;
  text-align: start;
}
.summary-quick-views .button[aria-pressed='true'] {
  border-color: var(--primary);
  background: var(--primary-soft);
  color: var(--primary);
}
.summary-quick-views .icon {
  flex: 0 0 1rem;
  width: 1rem;
  height: 1rem;
}
.summary-search-sort {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: .75rem;
  align-items: end;
}
.summary-sort {
  display: grid;
  gap: .25rem;
  min-width: 10rem;
  color: var(--muted);
  font-size: .875rem;
}
.summary-sort select {
  min-height: 2.75rem;
  padding-inline: .625rem;
  border: 1px solid var(--line);
  border-radius: .625rem;
  background: var(--surface);
  color: var(--ink);
  font: inherit;
}
.summary-filter-chips {
  display: flex;
  flex-wrap: wrap;
  gap: .375rem;
  margin: .75rem 0 0;
  padding: 0;
  list-style: none;
}
.summary-filter-chips li { min-width: 0; max-width: 100%; }
.summary-filter-chips button {
  display: inline-flex;
  align-items: center;
  gap: .5rem;
  min-height: 2rem;
  max-width: 100%;
  padding: .375rem .625rem;
  border: 1px solid var(--line);
  border-radius: 1rem;
  background: var(--surface-soft);
  color: var(--ink);
  font: inherit;
  font-size: .8125rem;
  text-align: start;
  cursor: pointer;
}
.summary-filter-chips button:hover {
  border-color: var(--primary);
  background: var(--primary-soft);
}
.summary-filter-chips span { overflow-wrap: anywhere; }
.summary-filter-chips .icon { flex: 0 0 .875rem; width: .875rem; height: .875rem; }
@media (max-width: 40rem) {
  .summary-search-sort { grid-template-columns: minmax(0, 1fr); }
  .summary-sort { min-width: 0; }
  .summary-quick-views { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .summary-quick-views .button { min-width: 0; white-space: normal; overflow-wrap: anywhere; }
  .summary-quick-views .button, .summary-filter-chips button { min-height: 2.75rem; }
}
</style>
