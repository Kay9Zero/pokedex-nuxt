// @vitest-environment happy-dom

import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import App from './app.vue'

describe('app shell', () => {
  it('renders the Nuxt route announcer and page outlet', () => {
    const wrapper = mount(App, {
      global: {
        stubs: {
          NuxtPage: {
            template: '<div data-test="nuxt-page" />',
          },
          NuxtRouteAnnouncer: {
            template: '<div data-test="route-announcer" />',
          },
        },
      },
    })

    expect(wrapper.find('[data-test="route-announcer"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="nuxt-page"]').exists()).toBe(true)
  })
})
