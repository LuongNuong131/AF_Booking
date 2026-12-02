import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { i18n } from '../i18n'
import { useAuthStore } from '../stores/auth'
import { user } from '../test/bookingFixtures'
import type { SavedBookingViewInput } from '../types/api.generated'
import SummarySavedViews from './SummarySavedViews.vue'

let wrapper: VueWrapper | undefined
beforeEach(() => {
  setActivePinia(createPinia())
  useAuthStore().user = user
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.restoreAllMocks()
})

it('keeps the original identifiers and filter values when a save is retried', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({ data: [] })
  const send = vi.spyOn(api, 'request')
    .mockRejectedValueOnce(new Error('Response lost'))
    .mockImplementation(async (config) => ({
      data: [{ ...(config.data as SavedBookingViewInput), id: config.url?.split('/').at(-1) }],
    }))
  const query = { station_code: 'RDU', stale: 'true', sort: 'updated_at_asc' }
  const view = mount(SummarySavedViews, { props: { query }, global: { plugins: [i18n] } })
  wrapper = view
  await flushPromises()
  await view.get('.saved-views-trigger').trigger('click')
  await view.get('.saved-views-form input').setValue('Morning review')
  await view.setProps({ query: { station_code: 'YUL' } })
  await view.get('form').trigger('submit')
  await flushPromises()
  expect(view.find('[role="alert"]').exists()).toBe(true)
  await view.get('form').trigger('submit')
  await flushPromises()

  expect(send).toHaveBeenCalledTimes(2)
  expect(send.mock.calls[1]?.[0]).toMatchObject({
    method: 'PUT',
    url: send.mock.calls[0]?.[0].url,
    data: { name: 'Morning review', query },
  })
  expect(view.get('select').text()).toContain('Morning review')
  expect(view.find('form').exists()).toBe(false)
})

it('does not render a delayed saved view response from a previous session', async () => {
  let finish!: (response: { data: unknown }) => void
  vi.spyOn(api, 'get')
    .mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
    .mockResolvedValueOnce({ data: [{ id: 'new', name: 'New account view', query: {} }] })
  const auth = useAuthStore()
  wrapper = mount(SummarySavedViews, { props: { query: {} }, global: { plugins: [i18n] } })
  await flushPromises()
  auth.epoch++
  auth.user = { ...user, id: 5 }
  await flushPromises()
  finish({ data: [{ id: 'old', name: 'Previous account view', query: {} }] })
  await flushPromises()

  expect(wrapper.get('select').text()).toContain('New account view')
  expect(wrapper.get('select').text()).not.toContain('Previous account view')
})
