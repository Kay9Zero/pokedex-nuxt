// @vitest-environment happy-dom

import { flushPromises, mount } from '@vue/test-utils'
import { computed, reactive, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PokemonDetail } from '~~/shared/types/pokemon'

const pikachuDetail: PokemonDetail = {
  id: 25,
  name: 'pikachu',
  displayName: 'Pikachu',
  imageUrl: 'https://img.example/pikachu.png',
  height: 4,
  weight: 60,
  abilities: ['Static', 'Lightning Rod'],
  types: ['electric'],
}

async function mountDetailPage(options?: {
  detail?: PokemonDetail | null
  error?: unknown
  name?: string
  pending?: boolean
}) {
  vi.resetModules()
  vi.stubGlobal('computed', computed)

  const route = reactive({
    params: {
      name: options?.name ?? 'pikachu',
    },
    query: {
      limit: '60',
      offset: '0',
      q: 'pika',
      type: 'electric',
    },
  })
  const router = {
    back: vi.fn(),
    push: vi.fn(),
  }
  const useFetchMock = vi.fn(async () => ({
    data: ref(options?.detail === undefined ? pikachuDetail : options.detail),
    error: ref(options?.error ?? null),
    pending: ref(options?.pending ?? false),
  }))

  vi.stubGlobal('useRoute', () => route)
  vi.stubGlobal('useRouter', () => router)
  vi.stubGlobal('useFetch', useFetchMock)

  const DetailPage = (await import('./[name].vue')).default
  const wrapper = mount({
    components: {
      DetailPage,
    },
    template: '<Suspense><DetailPage /></Suspense>',
  })

  await flushPromises()

  return {
    router,
    useFetchMock,
    wrapper,
  }
}

describe('Pokémon detail page', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('renders normalized detail data for the current route', async () => {
    const { useFetchMock, wrapper } = await mountDetailPage()

    expect(useFetchMock).toHaveBeenCalledWith(expect.any(Function), {
      key: expect.any(Object),
      watch: [expect.any(Object)],
    })
    expect(wrapper.text()).toContain('Pikachu')
    expect(wrapper.text()).toContain('Height')
    expect(wrapper.text()).toContain('4 dm')
    expect(wrapper.text()).toContain('Static, Lightning Rod')
    expect(wrapper.find('img[src="/type-icons/electric.svg"]').exists()).toBe(true)
  })

  it('uses the list route query when navigating back without browser history', async () => {
    const { router, wrapper } = await mountDetailPage()

    await wrapper.find('button').trigger('click')

    expect(router.push).toHaveBeenCalledWith({
      path: '/',
      query: {
        limit: '60',
        offset: '0',
        q: 'pika',
        type: 'electric',
      },
    })
  })

  it('does not render stale detail data for a previous route', async () => {
    const { wrapper } = await mountDetailPage({
      detail: {
        ...pikachuDetail,
        name: 'bulbasaur',
        displayName: 'Bulbasaur',
      },
      name: 'pikachu',
    })

    expect(wrapper.text()).toContain('Loading Pokémon...')
    expect(wrapper.text()).not.toContain('Bulbasaur')
  })

  it('shows loading and error states', async () => {
    const loadingPage = await mountDetailPage({ pending: true })
    expect(loadingPage.wrapper.text()).toContain('Loading Pokémon...')
    loadingPage.wrapper.unmount()

    const errorPage = await mountDetailPage({
      detail: null,
      error: new Error('failed'),
    })
    expect(errorPage.wrapper.text()).toContain('Failed to load Pokémon.')
    expect(errorPage.wrapper.text()).not.toContain('Loading Pokémon...')
    expect(errorPage.wrapper.find('[role="alert"]').exists()).toBe(true)
  })
})
