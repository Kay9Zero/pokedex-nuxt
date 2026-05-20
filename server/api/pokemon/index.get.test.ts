import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PokemonDetail, PokemonListResponse } from '~~/shared/types/pokemon'

const getCachedPokemonDetailMock = vi.fn()
const getQueryMock = vi.fn()

const detailsByName: Record<string, PokemonDetail> = {
  bulbasaur: {
    id: 1,
    name: 'bulbasaur',
    displayName: 'Bulbasaur',
    imageUrl: 'https://img.example/bulbasaur.png',
    height: 7,
    weight: 69,
    abilities: ['Overgrow'],
    types: ['grass', 'poison'],
  },
  charmander: {
    id: 4,
    name: 'charmander',
    displayName: 'Charmander',
    imageUrl: 'https://img.example/charmander.png',
    height: 6,
    weight: 85,
    abilities: ['Blaze'],
    types: ['fire'],
  },
  pikachu: {
    id: 25,
    name: 'pikachu',
    displayName: 'Pikachu',
    imageUrl: 'https://img.example/pikachu.png',
    height: 4,
    weight: 60,
    abilities: ['Static'],
    types: ['electric'],
  },
}

async function importHandler() {
  vi.resetModules()
  vi.doMock('~~/server/utils/pokemon-cache', () => ({
    getCachedPokemonDetail: getCachedPokemonDetailMock,
  }))
  vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
  vi.stubGlobal('getQuery', getQueryMock)
  vi.stubGlobal('createError', (input: { statusMessage: string }) =>
    Object.assign(new Error(input.statusMessage), input)
  )

  const module = await import('./index.get')
  return module.default as (event: unknown) => Promise<PokemonListResponse>
}

function resource(name: string, id: number) {
  return {
    name,
    url: `https://pokeapi.co/api/v2/pokemon/${id}/`,
  }
}

describe('pokemon list API route', () => {
  beforeEach(() => {
    getCachedPokemonDetailMock.mockReset()
    getCachedPokemonDetailMock.mockImplementation(async (name: string) => detailsByName[name])
    getQueryMock.mockReset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('returns paginated Pokémon summaries enriched with cached detail data', async () => {
    const fetchMock = vi.fn(async () => ({
      count: 3,
      next: 'https://pokeapi.co/api/v2/pokemon?offset=2&limit=2',
      previous: null,
      results: [resource('bulbasaur', 1), resource('charmander', 4)],
    }))
    vi.stubGlobal('$fetch', fetchMock)
    getQueryMock.mockReturnValue({
      limit: '2',
      offset: '0',
    })

    const handler = await importHandler()
    const response = await handler({})

    expect(response).toEqual({
      results: [
        {
          id: 1,
          name: 'bulbasaur',
          displayName: 'Bulbasaur',
          thumbnailUrl: 'https://img.example/bulbasaur.png',
          types: ['grass', 'poison'],
        },
        {
          id: 4,
          name: 'charmander',
          displayName: 'Charmander',
          thumbnailUrl: 'https://img.example/charmander.png',
          types: ['fire'],
        },
      ],
      pagination: {
        limit: 2,
        offset: 0,
        count: 3,
        nextOffset: 2,
        previousOffset: null,
      },
    })
    expect(fetchMock).toHaveBeenCalledWith('https://pokeapi.co/api/v2/pokemon', {
      query: {
        limit: 2,
        offset: 0,
      },
      timeout: 5_000,
    })
  })

  it('filters type results by search query and paginates locally', async () => {
    vi.stubGlobal(
      '$fetch',
      vi.fn(async () => ({
        pokemon: [
          {
            pokemon: resource('charmander', 4),
          },
          {
            pokemon: resource('bulbasaur', 1),
          },
          {
            pokemon: resource('pikachu', 25),
          },
        ],
      }))
    )
    getQueryMock.mockReturnValue({
      limit: '1',
      offset: '0',
      q: 'char',
      type: 'fire',
    })

    const handler = await importHandler()
    const response = await handler({})

    expect(response.results).toEqual([
      {
        id: 4,
        name: 'charmander',
        displayName: 'Charmander',
        thumbnailUrl: 'https://img.example/charmander.png',
        types: ['fire'],
      },
    ])
    expect(response.pagination).toEqual({
      limit: 1,
      offset: 0,
      count: 1,
      nextOffset: null,
      previousOffset: null,
    })
  })

  it('searches the full catalog and clamps requested page size', async () => {
    vi.stubGlobal(
      '$fetch',
      vi.fn(async () => ({
        count: 3,
        next: null,
        previous: null,
        results: [resource('bulbasaur', 1), resource('charmander', 4), resource('pikachu', 25)],
      }))
    )
    getQueryMock.mockReturnValue({
      limit: '500',
      offset: '0',
      q: 'saur',
    })

    const handler = await importHandler()
    const response = await handler({})

    expect(response.results).toHaveLength(1)
    expect(response.results[0]?.name).toBe('bulbasaur')
    expect(response.pagination).toMatchObject({
      limit: 100,
      count: 1,
    })
  })

  it('maps timeout and invalid type errors to route errors', async () => {
    const timeoutError = new Error('aborted')
    timeoutError.name = 'AbortError'

    vi.stubGlobal(
      '$fetch',
      vi.fn(async () => Promise.reject(timeoutError))
    )
    getQueryMock.mockReturnValue({})

    const timeoutHandler = await importHandler()

    await expect(timeoutHandler({})).rejects.toMatchObject({
      statusCode: 504,
      statusMessage: 'Pokémon API request timed out',
    })

    vi.stubGlobal(
      '$fetch',
      vi.fn(async () =>
        Promise.reject({
          statusCode: 404,
        })
      )
    )
    getQueryMock.mockReturnValue({
      type: 'unknown',
    })

    const notFoundHandler = await importHandler()

    await expect(notFoundHandler({})).rejects.toMatchObject({
      statusCode: 404,
      statusMessage: 'Pokémon type not found',
    })
  })

  it('maps unknown upstream failures to a bad gateway response', async () => {
    vi.stubGlobal(
      '$fetch',
      vi.fn(async () => Promise.reject(new Error('bad')))
    )
    getQueryMock.mockReturnValue({})

    const handler = await importHandler()

    await expect(handler({})).rejects.toMatchObject({
      statusCode: 502,
      statusMessage: 'Failed to fetch Pokémon list from PokeAPI',
    })
  })
})
