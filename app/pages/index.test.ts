// @vitest-environment happy-dom

import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PokemonListResponse } from '~~/shared/types/pokemon'

const listResponse: PokemonListResponse = {
  results: [
    {
      id: 25,
      name: 'pikachu',
      displayName: 'Pikachu',
      thumbnailUrl: 'https://img.example/pikachu.png',
      types: ['electric'],
    },
  ],
  pagination: {
    limit: 60,
    offset: 0,
    count: 1,
    nextOffset: null,
    previousOffset: null,
  },
}

async function mountIndexPage(options?: {
  error?: unknown
  pending?: boolean
  query?: Record<string, string | undefined>
  response?: PokemonListResponse
}) {
  vi.resetModules()
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('onBeforeUnmount', onBeforeUnmount)
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('watch', watch)

  const route = reactive({
    query: options?.query ?? {},
  })
  const router = {
    push: vi.fn(),
    replace: vi.fn(),
  }
  const useFetchMock = vi.fn(async () => ({
    data: ref(options?.response ?? listResponse),
    error: ref(options?.error ?? null),
    pending: ref(options?.pending ?? false),
  }))

  vi.stubGlobal('useRoute', () => route)
  vi.stubGlobal('useRouter', () => router)
  vi.stubGlobal('useFetch', useFetchMock)

  const IndexPage = (await import('./index.vue')).default
  const wrapper = mount(
    {
      components: {
        IndexPage,
      },
      template: '<Suspense><IndexPage /></Suspense>',
    },
    {
      global: {
        stubs: {
          NuxtLink: RouterLinkStub,
        },
      },
    }
  )

  await flushPromises()

  return {
    route,
    router,
    useFetchMock,
    wrapper,
  }
}

describe('Pokédex list page', () => {
  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('renders list results from the API response', async () => {
    const { useFetchMock, wrapper } = await mountIndexPage()

    expect(useFetchMock).toHaveBeenCalledWith('/api/pokemon', {
      query: expect.any(Object),
      watch: [expect.any(Object)],
    })
    expect(wrapper.text()).toContain('Showing 1-1 of 1 results')
    expect(wrapper.text()).toContain('Pikachu')
    expect(wrapper.text()).toContain('Electric')
    expect(wrapper.find('img[src="/type-icons/electric.svg"]').exists()).toBe(true)
    expect(wrapper.findComponent(RouterLinkStub).props('to')).toEqual({
      path: '/pokemon/pikachu',
      query: {
        limit: '60',
        offset: '0',
        q: undefined,
        type: undefined,
      },
    })
  })

  it('debounces search route updates while trimming input and preserving type', async () => {
    vi.useFakeTimers()

    const { router, wrapper } = await mountIndexPage({
      query: {
        limit: '20',
        offset: '40',
        q: 'old',
        type: 'fire',
      },
    })
    const searchInput = wrapper.find<HTMLInputElement>('#pokemon-search')

    expect(searchInput.element.value).toBe('old')
    await searchInput.setValue(' pika ')
    expect(searchInput.element.value).toBe(' pika ')
    expect(router.replace).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(299)
    expect(router.replace).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1)
    expect(router.replace).toHaveBeenLastCalledWith({
      path: '/',
      query: {
        limit: '20',
        offset: '0',
        q: 'pika',
        type: 'fire',
      },
    })
  })

  it('clears search query values after the debounce', async () => {
    vi.useFakeTimers()

    const { router, wrapper } = await mountIndexPage({
      query: {
        limit: '20',
        offset: '40',
        q: 'old',
        type: 'fire',
      },
    })

    await wrapper.find('#pokemon-search').setValue('   ')
    await vi.advanceTimersByTimeAsync(300)

    expect(router.replace).toHaveBeenLastCalledWith({
      path: '/',
      query: {
        limit: '20',
        offset: '0',
        q: undefined,
        type: 'fire',
      },
    })
  })

  it('updates type filters immediately while preserving the latest search input', async () => {
    vi.useFakeTimers()

    const { router, wrapper } = await mountIndexPage({
      query: {
        limit: '20',
        offset: '40',
        q: 'old',
        type: 'fire',
      },
    })

    await wrapper.find('#pokemon-search').setValue(' pika ')
    await wrapper.find('#pokemon-type').setValue('water')

    expect(router.replace).toHaveBeenLastCalledWith({
      path: '/',
      query: {
        limit: '20',
        offset: '0',
        q: 'pika',
        type: 'water',
      },
    })
    expect(router.replace).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(300)
    expect(router.replace).toHaveBeenCalledTimes(1)
  })

  it('pushes pagination changes while preserving active filters', async () => {
    const { router, wrapper } = await mountIndexPage({
      query: {
        limit: '20',
        offset: '20',
        q: 'pika',
        type: 'electric',
      },
      response: {
        ...listResponse,
        pagination: {
          limit: 20,
          offset: 20,
          count: 100,
          nextOffset: 40,
          previousOffset: 0,
        },
      },
    })

    const buttons = wrapper.findAll('button')
    await buttons[1]?.trigger('click')
    expect(router.push).toHaveBeenLastCalledWith({
      path: '/',
      query: {
        limit: '20',
        offset: '40',
        q: 'pika',
        type: 'electric',
      },
    })

    await buttons[0]?.trigger('click')
    expect(router.push).toHaveBeenLastCalledWith({
      path: '/',
      query: {
        limit: '20',
        offset: '0',
        q: 'pika',
        type: 'electric',
      },
    })
  })

  it('shows loading, error, and empty result states', async () => {
    const loadingPage = await mountIndexPage({ pending: true })
    expect(loadingPage.wrapper.text()).toContain('Loading Pokémon...')
    loadingPage.wrapper.unmount()

    const errorPage = await mountIndexPage({ error: new Error('failed') })
    expect(errorPage.wrapper.text()).toContain('Failed to load Pokémon.')
    errorPage.wrapper.unmount()

    const emptyPage = await mountIndexPage({
      response: {
        results: [],
        pagination: {
          limit: 60,
          offset: 0,
          count: 0,
          nextOffset: null,
          previousOffset: null,
        },
      },
    })
    expect(emptyPage.wrapper.text()).toContain('No Pokémon match your filters.')
  })

  it('keeps the result summary sane when the route offset is out of range', async () => {
    const { wrapper } = await mountIndexPage({
      response: {
        results: [],
        pagination: {
          limit: 60,
          offset: 500,
          count: 1,
          nextOffset: null,
          previousOffset: 440,
        },
      },
    })

    expect(wrapper.text()).toContain('Showing 1-1 of 1 results')
    expect(wrapper.text()).not.toContain('Showing 501-1 of 1 results')
  })
})
