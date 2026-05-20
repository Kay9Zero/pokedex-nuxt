import { warmPokemonDetailCache } from '~~/server/utils/pokemon-cache'
import {
  POKEAPI_BASE_URL,
  POKEAPI_FULL_CATALOG_LIMIT,
  POKEAPI_TIMEOUT_MS,
  type PokeApiListResponse,
} from '~~/server/utils/pokeapi'

// Cache warming starts in the background during server startup.
// If it fails, normal requests fetch missing details on demand.
export default defineNitroPlugin(() => {
  void warmPokemonCacheOnStartup()
})

async function warmPokemonCacheOnStartup(): Promise<void> {
  try {
    const pokemonCatalog = await $fetch<PokeApiListResponse>(`${POKEAPI_BASE_URL}/pokemon`, {
      query: {
        limit: POKEAPI_FULL_CATALOG_LIMIT,
        offset: 0,
      },
      timeout: POKEAPI_TIMEOUT_MS,
    })

    await warmPokemonDetailCache(pokemonCatalog.results.map((pokemon) => pokemon.name))
  } catch (error) {
    console.warn('Failed to warm Pokémon cache on startup', error)
  }
}
