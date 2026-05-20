import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PokeApiPokemonResponse } from './pokeapi'

const cacheFilePath = (rootPath: string) =>
  join(rootPath, '.cache', 'pokedex', 'pokemon-details.json')

function createPokemonResponse(name: string, id: number, types: string[]): PokeApiPokemonResponse {
  return {
    id,
    name,
    height: 4,
    weight: 60,
    abilities: [
      {
        ability: {
          name: 'static',
        },
      },
    ],
    types: types.map((type, index) => ({
      slot: index + 1,
      type: {
        name: type,
      },
    })),
    sprites: {
      front_default: `https://img.example/${name}.png`,
      other: {
        'official-artwork': {
          front_default: `https://img.example/${name}-official.png`,
        },
      },
    },
  }
}

function getRequestedPokemonName(url: string): string {
  return decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).at(-1) ?? '')
}

describe('pokemon detail cache', () => {
  let temporaryRootPath: string

  beforeEach(() => {
    vi.resetModules()
    vi.useFakeTimers()

    temporaryRootPath = mkdtempPath()
    vi.spyOn(process, 'cwd').mockReturnValue(temporaryRootPath)
  })

  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    rmSync(temporaryRootPath, { force: true, recursive: true })
  })

  it('normalizes upstream Pokémon detail responses into the public detail model', async () => {
    const fetchMock = vi.fn(async (): Promise<PokeApiPokemonResponse> => {
      return {
        id: 122,
        name: 'mr-mime',
        height: 13,
        weight: 545,
        abilities: [
          {
            ability: {
              name: 'soundproof',
            },
          },
          {
            ability: {
              name: 'filter',
            },
          },
        ],
        types: [
          {
            slot: 2,
            type: {
              name: 'fairy',
            },
          },
          {
            slot: 1,
            type: {
              name: 'psychic',
            },
          },
        ],
        sprites: {
          front_default: 'https://img.example/mr-mime-front.png',
          other: {
            'official-artwork': {
              front_default: null,
            },
            home: {
              front_default: 'https://img.example/mr-mime-home.png',
            },
          },
        },
      }
    })
    vi.stubGlobal('$fetch', fetchMock)

    const { getCachedPokemonDetail } = await import('./pokemon-cache')

    await expect(getCachedPokemonDetail('mr-mime')).resolves.toEqual({
      id: 122,
      name: 'mr-mime',
      displayName: 'Mr Mime',
      imageUrl: 'https://img.example/mr-mime-home.png',
      height: 13,
      weight: 545,
      abilities: ['Soundproof', 'Filter'],
      types: ['psychic', 'fairy'],
    })
  })

  it('shares concurrent cache misses and persists resolved details', async () => {
    const fetchMock = vi.fn(async () => createPokemonResponse('pikachu', 25, ['electric']))
    vi.stubGlobal('$fetch', fetchMock)

    const { getCachedPokemonDetail } = await import('./pokemon-cache')
    const [firstDetail, secondDetail] = await Promise.all([
      getCachedPokemonDetail('Pikachu'),
      getCachedPokemonDetail('pikachu'),
    ])

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(firstDetail).toEqual(secondDetail)
    expect(firstDetail).toMatchObject({
      id: 25,
      name: 'pikachu',
      displayName: 'Pikachu',
      imageUrl: 'https://img.example/pikachu-official.png',
      types: ['electric'],
    })

    await vi.advanceTimersByTimeAsync(250)

    const persistedCache = JSON.parse(readFileSync(cacheFilePath(temporaryRootPath), 'utf-8'))

    expect(persistedCache.pikachu).toMatchObject({
      id: 25,
      name: 'pikachu',
      types: ['electric'],
    })
  })

  it('removes failed fetches from the in-flight cache so later calls can retry', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('temporary outage'))
      .mockResolvedValueOnce(createPokemonResponse('bulbasaur', 1, ['grass']))
    vi.stubGlobal('$fetch', fetchMock)

    const { getCachedPokemonDetail } = await import('./pokemon-cache')

    await expect(getCachedPokemonDetail('bulbasaur')).rejects.toThrow('temporary outage')
    await expect(getCachedPokemonDetail('bulbasaur')).resolves.toMatchObject({
      id: 1,
      name: 'bulbasaur',
      types: ['grass'],
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('ignores corrupt disk cache data and rebuilds entries from PokeAPI', async () => {
    mkdirSync(join(temporaryRootPath, '.cache', 'pokedex'), {
      recursive: true,
    })
    writeFileSync(cacheFilePath(temporaryRootPath), '{not-json', 'utf-8')

    const warnMock = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const fetchMock = vi.fn(async () => createPokemonResponse('charmander', 4, ['fire']))
    vi.stubGlobal('$fetch', fetchMock)

    const { getCachedPokemonDetail } = await import('./pokemon-cache')

    await expect(getCachedPokemonDetail('charmander')).resolves.toMatchObject({
      id: 4,
      name: 'charmander',
      types: ['fire'],
    })
    expect(warnMock).toHaveBeenCalledWith(
      'Ignoring invalid Pokémon disk cache',
      expect.any(SyntaxError)
    )
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('warms cache entries best-effort and leaves failures fetchable on demand', async () => {
    const warnMock = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const fetchMock = vi.fn(async (url: string) => {
      const pokemonName = getRequestedPokemonName(url)

      if (pokemonName === 'missingno') {
        throw new Error('not in cache')
      }

      return createPokemonResponse(pokemonName, 25, ['electric'])
    })
    vi.stubGlobal('$fetch', fetchMock)

    const { getCachedPokemonDetail, warmPokemonDetailCache } = await import('./pokemon-cache')

    await warmPokemonDetailCache(['pikachu', 'missingno'])
    await expect(getCachedPokemonDetail('pikachu')).resolves.toMatchObject({
      name: 'pikachu',
    })

    fetchMock.mockImplementation(async (url: string) => {
      const pokemonName = getRequestedPokemonName(url)
      return createPokemonResponse(pokemonName, 0, ['normal'])
    })

    await expect(getCachedPokemonDetail('missingno')).resolves.toMatchObject({
      name: 'missingno',
      types: ['normal'],
    })

    expect(warnMock).toHaveBeenCalledWith(
      'Failed to warm Pokémon cache for missingno',
      expect.any(Error)
    )
    expect(
      fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/pokemon/pikachu'))
    ).toHaveLength(1)
    expect(
      fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/pokemon/missingno'))
    ).toHaveLength(2)
  })

  it('loads valid disk cache entries before fetching from PokeAPI', async () => {
    mkdirSync(join(temporaryRootPath, '.cache', 'pokedex'), {
      recursive: true,
    })
    writeFileSync(
      cacheFilePath(temporaryRootPath),
      JSON.stringify({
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
      }),
      'utf-8'
    )

    const fetchMock = vi.fn()
    vi.stubGlobal('$fetch', fetchMock)

    const { getCachedPokemonDetail } = await import('./pokemon-cache')

    await expect(getCachedPokemonDetail('pikachu')).resolves.toMatchObject({
      id: 25,
      name: 'pikachu',
      types: ['electric'],
    })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(existsSync(cacheFilePath(temporaryRootPath))).toBe(true)
  })
})

function mkdtempPath(): string {
  return mkdtempSync(join(tmpdir(), 'pokedex-cache-test-'))
}
