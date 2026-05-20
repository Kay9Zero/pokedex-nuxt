import type { PokemonDetail } from '~~/shared/types/pokemon'
import { getCachedPokemonDetail } from '~~/server/utils/pokemon-cache'
import { getStatusCode, isTimeoutError } from '~~/server/utils/pokeapi'

export default defineEventHandler(async (event): Promise<PokemonDetail> => {
  const name = getRouterParam(event, 'name')?.trim().toLowerCase()

  if (!name) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Pokémon name is required',
    })
  }

  try {
    // Share normalized detail data between direct visits and list navigation.
    return await getCachedPokemonDetail(name)
  } catch (error) {
    if (isTimeoutError(error)) {
      throw createError({
        statusCode: 504,
        statusMessage: 'Pokémon API request timed out',
      })
    }

    if (getStatusCode(error) === 404) {
      throw createError({
        statusCode: 404,
        statusMessage: 'Pokémon not found',
      })
    }

    if (getStatusCode(error) === 502) {
      throw error
    }

    throw createError({
      statusCode: 502,
      statusMessage: 'Failed to fetch Pokémon from PokeAPI',
    })
  }
})
