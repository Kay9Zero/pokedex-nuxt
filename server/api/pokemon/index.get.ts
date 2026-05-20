import type { PokemonListResponse, PokemonSummary } from '~~/shared/types/pokemon'
import { getCachedPokemonDetail } from '~~/server/utils/pokemon-cache'
import {
  getPokemonIdFromUrl,
  getStatusCode,
  isTimeoutError,
  POKEAPI_BASE_URL,
  POKEAPI_FULL_CATALOG_LIMIT,
  POKEAPI_TIMEOUT_MS,
  type PokeApiListResponse,
  type PokeApiNamedResource,
  type PokeApiTypeResponse,
} from '~~/server/utils/pokeapi'

const DEFAULT_LIMIT = 60
const MAX_LIMIT = 100

function parsePaginationValue(value: unknown, fallback: number): number {
  if (typeof value !== 'string') {
    return fallback
  }

  const parsedValue = Number(value)

  if (!Number.isInteger(parsedValue) || parsedValue < 0) {
    return fallback
  }

  return parsedValue
}

function parseSearchQuery(value: unknown): string {
  if (typeof value !== 'string') {
    return ''
  }

  return value.trim().toLowerCase()
}

function parseTypeFilter(value: unknown): string {
  if (typeof value !== 'string') {
    return ''
  }

  return value.trim().toLowerCase()
}

function clampLimit(value: number): number {
  return Math.min(value, MAX_LIMIT)
}

function getOffsetFromUrl(url: string | null): number | null {
  if (!url) {
    return null
  }

  const parsedUrl = new URL(url)
  const offset = Number(parsedUrl.searchParams.get('offset'))

  if (!Number.isInteger(offset) || offset < 0) {
    return null
  }

  return offset
}

function getPageOffsets(
  offset: number,
  limit: number,
  count: number
): Pick<PokemonListResponse['pagination'], 'nextOffset' | 'previousOffset'> {
  return {
    nextOffset: offset + limit < count ? offset + limit : null,
    previousOffset: offset - limit >= 0 ? offset - limit : null,
  }
}

/**
 * Uses cached detail data instead of trusting the list endpoint because the
 * list endpoint does not include types or artwork.
 */
async function mapPokemonSummary(item: PokeApiNamedResource): Promise<PokemonSummary> {
  const id = getPokemonIdFromUrl(item.url)
  const pokemonDetail = await getCachedPokemonDetail(item.name)

  return {
    id,
    name: item.name,
    displayName: pokemonDetail.displayName,
    thumbnailUrl: pokemonDetail.imageUrl,
    types: pokemonDetail.types,
  }
}

/**
 * Enriches the current page with cached normalized details so the frontend can
 * display type icons and thumbnails without duplicating mapping logic.
 */
async function paginateResults(
  results: PokeApiNamedResource[],
  offset: number,
  limit: number
): Promise<PokemonListResponse> {
  const pageResults = results.slice(offset, offset + limit)

  return {
    results: await Promise.all(pageResults.map(mapPokemonSummary)),
    pagination: {
      limit,
      offset,
      count: results.length,
      ...getPageOffsets(offset, limit, results.length),
    },
  }
}

export default defineEventHandler(async (event): Promise<PokemonListResponse> => {
  const query = getQuery(event)

  const limit = clampLimit(parsePaginationValue(query.limit, DEFAULT_LIMIT))
  const offset = parsePaginationValue(query.offset, 0)
  const searchQuery = parseSearchQuery(query.q)
  const typeFilter = parseTypeFilter(query.type)

  try {
    if (typeFilter) {
      const typeResponse = await $fetch<PokeApiTypeResponse>(
        `${POKEAPI_BASE_URL}/type/${encodeURIComponent(typeFilter)}`,
        {
          timeout: POKEAPI_TIMEOUT_MS,
        }
      )

      const typeResults = typeResponse.pokemon
        .map((item) => item.pokemon)
        .filter((item) => item.name.toLowerCase().includes(searchQuery))
        .sort((left, right) => {
          return getPokemonIdFromUrl(left.url) - getPokemonIdFromUrl(right.url)
        })

      return await paginateResults(typeResults, offset, limit)
    }

    if (searchQuery) {
      const pokemonCatalog = await $fetch<PokeApiListResponse>(`${POKEAPI_BASE_URL}/pokemon`, {
        query: {
          limit: POKEAPI_FULL_CATALOG_LIMIT,
          offset: 0,
        },
        timeout: POKEAPI_TIMEOUT_MS,
      })

      const filteredResults = pokemonCatalog.results.filter((item) =>
        item.name.toLowerCase().includes(searchQuery)
      )

      return await paginateResults(filteredResults, offset, limit)
    }

    const pokemonList = await $fetch<PokeApiListResponse>(`${POKEAPI_BASE_URL}/pokemon`, {
      query: {
        limit,
        offset,
      },
      timeout: POKEAPI_TIMEOUT_MS,
    })

    return {
      results: await Promise.all(pokemonList.results.map(mapPokemonSummary)),
      pagination: {
        limit,
        offset,
        count: pokemonList.count,
        nextOffset: getOffsetFromUrl(pokemonList.next),
        previousOffset: getOffsetFromUrl(pokemonList.previous),
      },
    }
  } catch (error) {
    if (isTimeoutError(error)) {
      throw createError({
        statusCode: 504,
        statusMessage: 'Pokémon API request timed out',
      })
    }

    if (getStatusCode(error) === 404 && typeFilter) {
      throw createError({
        statusCode: 404,
        statusMessage: 'Pokémon type not found',
      })
    }

    throw createError({
      statusCode: 502,
      statusMessage: 'Failed to fetch Pokémon list from PokeAPI',
    })
  }
})
