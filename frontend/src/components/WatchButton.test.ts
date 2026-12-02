import { beforeEach, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { i18n } from '../i18n'
import WatchButton from './WatchButton.vue'

beforeEach(() => setActivePinia(createPinia()))

it('shows when a booking is followed through its folder without changing direct follow state', () => {
  const wrapper = mount(WatchButton, {
    props: { bookingKey: 'CW2154654-RDU-2609', folderFollowing: true },
    global: { plugins: [i18n] },
  })

  expect(wrapper.get('button').text()).toBe('Follow booking')
  expect(wrapper.get('.watch-folder-context').text()).toBe('Following the folder containing this booking')
  expect(wrapper.get('button').attributes('aria-pressed')).toBe('false')
})
