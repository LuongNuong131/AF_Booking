import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createRouter, createMemoryHistory, RouterView, type Router } from 'vue-router'
import { api } from '../api/client'
import { i18n } from '../i18n'
import { useAuthStore } from '../stores/auth'
import { useBookingsStore } from '../stores/bookings'
import { statuses, user, item, event } from '../test/bookingFixtures'
import App from '../App.vue'
import SummaryView from './SummaryView.vue'
import WorkspaceLayout from '../layouts/WorkspaceLayout.vue'
let wrapper: VueWrapper | undefined, router: Router
beforeEach(() => {
  vi.useFakeTimers()
  setActivePinia(createPinia())
  useAuthStore().user = user
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { render: () => null } },
      { path: '/summary', name: 'summary', component: SummaryView },
      { path: '/search/notes', name: 'note-search', component: { template: '<div/>' } },
    ],
  })
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.useRealTimers()
  vi.restoreAllMocks()
})
async function render(path = '/summary') {
  await router.push(path)
  wrapper = mount(RouterView, { global: { plugins: [router, i18n] } })
  await flushPromises()
}
function basicMock() {
  return vi.spyOn(api, 'get').mockImplementation(async (url) => ({
    data:
      url === '/statuses'
        ? statuses
        : url === '/users/lookup' || url === '/profile/booking-views'
          ? []
          : { items: [], total: 0, page: 1, size: 20 },
  }))
}
it('does not replace a pending navigation with a debounced search', async () => {
  const get = basicMock()
  await render()
  let resolveNavigation!: () => void
  router.beforeEach((to) => {
    if (to.path === '/') return new Promise<void>((resolve) => { resolveNavigation = resolve })
  })
  await wrapper!.get('input[placeholder^="Search booking"]').setValue('Hotel')
  const navigation = router.push('/')
  await flushPromises()
  const calls = get.mock.calls.length
  await vi.advanceTimersByTimeAsync(500)
  expect(router.currentRoute.value.query.q).toBeUndefined()
  resolveNavigation()
  await navigation
  await flushPromises()
  expect(router.currentRoute.value.path).toBe('/')
  expect(get).toHaveBeenCalledTimes(calls)
})
it('cancels immediately when typing, debounces the URL and ignores an older list response', async () => {
  let finish!: (value: unknown) => void,
    signal: AbortSignal | undefined,
    count = 0
  vi.spyOn(api, 'get').mockImplementation((url, config) => {
    if (url === '/statuses') return Promise.resolve({ data: statuses })
    if (url === '/users/lookup' || url === '/profile/booking-views') return Promise.resolve({ data: [] })
    if (++count === 1) {
      signal = config?.signal as AbortSignal
      return new Promise((done) => {
        finish = done
      })
    }
    return Promise.resolve({
      data: { items: [item(2)], total: 1, page: 1, size: 20 },
    })
  })
  await render()
  await wrapper!.get('input[placeholder^="Search booking"]').setValue('Hotel')
  expect(signal?.aborted).toBe(true)
  await vi.advanceTimersByTimeAsync(300)
  await flushPromises()
  expect(router.currentRoute.value.query.q).toBe('Hotel')
  finish({ data: { items: [], total: 0, page: 1, size: 20 } })
  await flushPromises()
  expect(wrapper!.findAll('tbody tr')).toHaveLength(1)
})
it('applies quick views as shareable queries, preserves station and month, and removes an applied filter', async () => {
  const get = basicMock()
  await render('/summary?station_code=RDU&period=2026-09&q=Hotel&supplier_type=unclassified')
  const quickView = (label: string) => wrapper!.findAll('.summary-quick-views button').find((button) => button.text() === label)!
  await quickView(i18n.global.t('queueUi.stale')).trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.query).toEqual({ station_code: 'RDU', period: '2026-09', stale: 'true', sort: 'updated_at_asc' })
  expect(quickView(i18n.global.t('queueUi.stale')).attributes('aria-pressed')).toBe('true')
  expect(get).toHaveBeenCalledWith('/bookings', expect.objectContaining({
    params: expect.objectContaining({ station_code: 'RDU', period: '2609', stale: true, sort: 'updated_at_asc' }),
  }))
  await wrapper!.findAll('.summary-filter-chips button').find((button) => button.text().includes('RDU'))!.trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.query).toEqual({ period: '2026-09', stale: 'true', sort: 'updated_at_asc' })
  await quickView(i18n.global.t('queueUi.missingInvoice')).trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.query).toEqual({ period: '2026-09', is_done: 'true', invoice_state: 'unknown' })
  await quickView(i18n.global.t('queueUi.mine')).trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.query).toEqual({ period: '2026-09', is_done: 'false', agent_id: String(user.id) })
  await wrapper!.get('.summary-sort select').setValue('updated_at_asc')
  await flushPromises()
  expect(router.currentRoute.value.query.sort).toBe('updated_at_asc')
})
it('moves between folders and bookings without requesting the hidden mode', async () => {
  const get = basicMock()
  await render('/summary?station_code=RDU&stale=true&sort=updated_at_asc')
  const mode = (label: string) => wrapper!.findAll('.summary-mode-nav button').find((button) => button.text() === label)!
  await mode(i18n.global.t('folderUi.folders')).trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.query.view).toBe('folders')
  expect(get.mock.calls.filter(([url]) => url === '/bookings')).toHaveLength(1)
  expect(get.mock.calls.filter(([url]) => url === '/folders')).toHaveLength(1)
  await mode(i18n.global.t('folderUi.bookings')).trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.query).toEqual({ station_code: 'RDU', stale: 'true', sort: 'updated_at_asc' })
  expect(get.mock.calls.filter(([url]) => url === '/folders')).toHaveLength(1)
})
it('removes a Done booking from the undeclared invoice view when its declaration changes', async () => {
  vi.spyOn(api, 'get').mockImplementation(async (url) => ({ data: url === '/statuses' ? statuses : url === '/bookings' ? {
    items: [{ ...item(), is_done: true }], total: 1, page: 1, size: 20,
  } : [] }))
  await render('/summary?is_done=true&invoice_state=unknown')
  expect(wrapper!.findAll('tbody tr')).toHaveLength(1)
  useBookingsStore().observe({ ...event(), status_code: 'DONE', is_done: true, invoice_state: 'no_invoice', change_kind: 'invoice' })
  await flushPromises()
  expect(wrapper!.findAll('tbody tr')).toHaveLength(0)
  expect(wrapper!.find('.booking-update-banner').exists()).toBe(true)
})
it('keeps the Summary search focused while its URL is replaced', async () => {
  basicMock()
  useAuthStore().token = 'test-session'
  router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: WorkspaceLayout, children: [{ path: 'summary', name: 'summary', component: SummaryView, meta: { keepViewOnQueryChange: true } }] }],
  })
  await router.push('/summary')
  wrapper = mount(App, {
    attachTo: document.body,
    global: { plugins: [router, i18n], stubs: {
      RouterLink: true, NotificationBell: true, ThemeMenu: true, LanguageSelect: true,
      ShortcutHelp: true, TaskOverlays: true, OutboxPanel: true, DevPerformance: true, PwaUpdateBanner: true,
    } },
  })
  await flushPromises()
  const field = wrapper.get<HTMLInputElement>('.summary-search input')
  field.element.focus()
  await field.setValue('Grand ')
  await vi.advanceTimersByTimeAsync(300)
  await flushPromises()
  expect(router.currentRoute.value.query.q).toBe('Grand')
  expect(wrapper.get('.summary-search input').element).toBe(field.element)
  expect(document.activeElement).toBe(field.element)
  expect(field.element.value).toBe('Grand ')
})
