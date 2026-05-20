export type PokeApiNamedResource = {
  name: string
  url: string
}

export type PokeApiListResponse = {
  count: number
  next: string | null
  previous: string | null
  results: PokeApiNamedResource[]
}

export type PokeApiPokemonResponse = {
  id: number
  name: string
  height: number
  weight: number
  abilities: Array<{
    ability: {
      name: string
    }
  }>
  types: Array<{
    slot: number
    type: {
      name: string
    }
  }>
  sprites: {
    front_default: string | null
    back_default?: string | null
    front_shiny?: string | null
    other?: {
      'official-artwork'?: {
        front_default: string | null
        front_shiny?: string | null
      }
      home?: {
        front_default: string | null
        front_shiny?: string | null
      }
      showdown?: {
        front_default: string | null
        front_shiny?: string | null
      }
    }
  }
}

export type PokeApiTypeResponse = {
  pokemon: Array<{
    pokemon: PokeApiNamedResource
  }>
}

export const POKEAPI_BASE_URL = 'https://pokeapi.co/api/v2'
export const POKEAPI_TIMEOUT_MS = 5_000
export const POKEAPI_FULL_CATALOG_LIMIT = 2_000
export const POKEMON_IMAGE_FALLBACK_URL = '/images/pokemon-placeholder.svg'

/**
 * Converts PokeAPI's kebab-case names into display labels while preserving
 * the normalized API value elsewhere.
 */
export function formatDisplayName(value: string): string {
  return value
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

/**
 * Detects timeout-like errors across fetch implementations used by Nitro.
 */
export function isTimeoutError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === 'AbortError' || error.message.toLowerCase().includes('timeout'))
  )
}

/**
 * Reads a status code from common fetch error shapes without assuming one
 * specific HTTP client implementation.
 */
export function getStatusCode(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null) {
    return undefined
  }

  const maybeError = error as {
    status?: number
    statusCode?: number
    response?: {
      status?: number
    }
  }

  return maybeError.statusCode ?? maybeError.status ?? maybeError.response?.status
}

/**
 * Extracts the numeric Pokémon id embedded in PokeAPI resource URLs.
 */
export function getPokemonIdFromUrl(url: string): number {
  const id = Number(url.split('/').filter(Boolean).at(-1))

  if (!Number.isInteger(id) || id <= 0) {
    throw createError({
      statusCode: 502,
      statusMessage: 'Received an invalid Pokémon URL from PokeAPI',
    })
  }

  return id
}

/**
 * Chooses the best available sprite URL: official artwork, Home/front sprites,
 * Showdown sprites, shiny variants, then a local placeholder instead of
 * throwing so API responses stay usable when PokeAPI has no artwork.
 */
export function getPokemonImageUrl(pokemon: PokeApiPokemonResponse): string {
  return (
    pokemon.sprites.other?.['official-artwork']?.front_default ??
    pokemon.sprites.other?.home?.front_default ??
    pokemon.sprites.front_default ??
    pokemon.sprites.other?.showdown?.front_default ??
    pokemon.sprites.other?.['official-artwork']?.front_shiny ??
    pokemon.sprites.other?.home?.front_shiny ??
    pokemon.sprites.front_shiny ??
    pokemon.sprites.other?.showdown?.front_shiny ??
    POKEMON_IMAGE_FALLBACK_URL
  )
}
