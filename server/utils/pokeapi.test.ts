import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  formatDisplayName,
  getPokemonIdFromUrl,
  getPokemonImageUrl,
  getStatusCode,
  isTimeoutError,
  POKEMON_IMAGE_FALLBACK_URL,
  type PokeApiPokemonResponse,
} from './pokeapi'

function createPokemonResponse(sprites: PokeApiPokemonResponse['sprites']): PokeApiPokemonResponse {
  return {
    id: 25,
    name: 'pikachu',
    height: 4,
    weight: 60,
    abilities: [
      {
        ability: {
          name: 'static',
        },
      },
    ],
    types: [
      {
        slot: 1,
        type: {
          name: 'electric',
        },
      },
    ],
    sprites,
  }
}

describe('pokeapi utilities', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('formats PokeAPI names into display labels', () => {
    expect(formatDisplayName('mr-mime')).toBe('Mr Mime')
    expect(formatDisplayName('ho-oh')).toBe('Ho Oh')
  })

  it('detects timeout-like errors from fetch implementations', () => {
    const abortError = new Error('Request aborted')
    abortError.name = 'AbortError'

    expect(isTimeoutError(abortError)).toBe(true)
    expect(isTimeoutError(new Error('request timeout after 5000ms'))).toBe(true)
    expect(isTimeoutError(new Error('not found'))).toBe(false)
    expect(isTimeoutError('timeout')).toBe(false)
  })

  it('reads status codes from common error shapes', () => {
    expect(getStatusCode({ statusCode: 504 })).toBe(504)
    expect(getStatusCode({ status: 404 })).toBe(404)
    expect(getStatusCode({ response: { status: 502 } })).toBe(502)
    expect(getStatusCode(null)).toBeUndefined()
    expect(getStatusCode({})).toBeUndefined()
  })

  it('extracts Pokémon ids from PokeAPI resource URLs', () => {
    expect(getPokemonIdFromUrl('https://pokeapi.co/api/v2/pokemon/25/')).toBe(25)
  })

  it('throws a gateway error for invalid PokeAPI resource URLs', () => {
    const createErrorMock = vi.fn((input: { statusMessage: string }) =>
      Object.assign(new Error(input.statusMessage), input)
    )
    vi.stubGlobal('createError', createErrorMock)

    expect(() => getPokemonIdFromUrl('https://pokeapi.co/api/v2/pokemon/not-a-number/')).toThrow(
      'Received an invalid Pokémon URL from PokeAPI'
    )
    expect(createErrorMock).toHaveBeenCalledWith({
      statusCode: 502,
      statusMessage: 'Received an invalid Pokémon URL from PokeAPI',
    })
  })

  it('prefers official artwork before other sprite sources', () => {
    const pokemon = createPokemonResponse({
      front_default: 'https://img.example/front.png',
      other: {
        'official-artwork': {
          front_default: 'https://img.example/official.png',
        },
        home: {
          front_default: 'https://img.example/home.png',
        },
        showdown: {
          front_default: 'https://img.example/showdown.png',
        },
      },
    })

    expect(getPokemonImageUrl(pokemon)).toBe('https://img.example/official.png')
  })

  it('falls back through sprite sources before using the local placeholder', () => {
    expect(
      getPokemonImageUrl(
        createPokemonResponse({
          front_default: 'https://img.example/front.png',
          other: {
            'official-artwork': {
              front_default: null,
            },
            home: {
              front_default: 'https://img.example/home.png',
            },
          },
        })
      )
    ).toBe('https://img.example/home.png')

    expect(
      getPokemonImageUrl(
        createPokemonResponse({
          front_default: 'https://img.example/front.png',
          other: {
            'official-artwork': {
              front_default: null,
            },
            home: {
              front_default: null,
            },
          },
        })
      )
    ).toBe('https://img.example/front.png')

    expect(
      getPokemonImageUrl(
        createPokemonResponse({
          front_default: null,
          other: {
            'official-artwork': {
              front_default: null,
            },
            home: {
              front_default: null,
            },
            showdown: {
              front_default: 'https://img.example/showdown.png',
            },
          },
        })
      )
    ).toBe('https://img.example/showdown.png')

    expect(
      getPokemonImageUrl(
        createPokemonResponse({
          front_default: null,
          front_shiny: 'https://img.example/front-shiny.png',
          other: {
            'official-artwork': {
              front_default: null,
              front_shiny: 'https://img.example/official-shiny.png',
            },
          },
        })
      )
    ).toBe('https://img.example/official-shiny.png')

    expect(
      getPokemonImageUrl(
        createPokemonResponse({
          front_default: null,
          front_shiny: null,
          other: {
            'official-artwork': {
              front_default: null,
              front_shiny: null,
            },
            home: {
              front_default: null,
              front_shiny: null,
            },
            showdown: {
              front_default: null,
              front_shiny: null,
            },
          },
        })
      )
    ).toBe(POKEMON_IMAGE_FALLBACK_URL)
  })
})
