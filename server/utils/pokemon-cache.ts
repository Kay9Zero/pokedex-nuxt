import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { PokemonDetail } from '~~/shared/types/pokemon'
import {
  formatDisplayName,
  getPokemonImageUrl,
  POKEAPI_BASE_URL,
  POKEAPI_TIMEOUT_MS,
  type PokeApiPokemonResponse,
} from '~~/server/utils/pokeapi'

// Local runtime cache; intentionally uncommitted.
// Delete it to rebuild details from PokeAPI.
const CACHE_FILE_PATH = join(process.cwd(), '.cache', 'pokedex', 'pokemon-details.json')

// Keep in-flight detail requests here so concurrent calls
// for the same Pokémon share one upstream fetch.
const pokemonDetailCache = new Map<string, Promise<PokemonDetail>>()
// Store resolved details separately so concrete values
// can be serialized to disk.
const resolvedPokemonDetails = new Map<string, PokemonDetail>()

let hasLoadedDiskCache = false
let persistTimer: ReturnType<typeof setTimeout> | null = null

function normalizePokemonName(name: string): string {
  return name.trim().toLowerCase()
}

function isPokemonDetail(value: unknown): value is PokemonDetail {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const candidate = value as Partial<PokemonDetail>

  return (
    typeof candidate.id === 'number' &&
    typeof candidate.name === 'string' &&
    candidate.name.length > 0 &&
    typeof candidate.displayName === 'string' &&
    candidate.displayName.length > 0 &&
    typeof candidate.imageUrl === 'string' &&
    candidate.imageUrl.length > 0 &&
    typeof candidate.height === 'number' &&
    typeof candidate.weight === 'number' &&
    Array.isArray(candidate.abilities) &&
    candidate.abilities.every((item) => typeof item === 'string') &&
    Array.isArray(candidate.types) &&
    candidate.types.every((item) => typeof item === 'string')
  )
}

// Treat the disk cache as opportunistic; invalid local data
// should not stop the app.
function loadDiskCache(): void {
  if (hasLoadedDiskCache) {
    return
  }

  hasLoadedDiskCache = true

  if (!existsSync(CACHE_FILE_PATH)) {
    return
  }

  try {
    const rawCache = readFileSync(CACHE_FILE_PATH, 'utf-8')
    const parsedCache: unknown = JSON.parse(rawCache)

    if (typeof parsedCache !== 'object' || parsedCache === null) {
      return
    }

    for (const [name, value] of Object.entries(parsedCache)) {
      if (!isPokemonDetail(value)) {
        continue
      }

      const normalizedName = normalizePokemonName(name)
      const canonicalName = normalizePokemonName(value.name)

      resolvedPokemonDetails.set(normalizedName, value)
      resolvedPokemonDetails.set(canonicalName, value)
      pokemonDetailCache.set(normalizedName, Promise.resolve(value))
      pokemonDetailCache.set(canonicalName, Promise.resolve(value))
    }
  } catch (error) {
    console.warn('Ignoring invalid Pokémon disk cache', error)
  }
}

function persistDiskCache(): void {
  const serializedCache = Object.fromEntries(
    [...resolvedPokemonDetails.entries()].sort(([left], [right]) => left.localeCompare(right))
  )

  mkdirSync(dirname(CACHE_FILE_PATH), { recursive: true })

  const temporaryCacheFilePath = `${CACHE_FILE_PATH}.tmp`

  writeFileSync(temporaryCacheFilePath, `${JSON.stringify(serializedCache, null, 2)}\n`, 'utf-8')
  renameSync(temporaryCacheFilePath, CACHE_FILE_PATH)
}

// Debounce persistence so warming does not rewrite the JSON file
// for every Pokémon.
function schedulePersistDiskCache(): void {
  if (persistTimer) {
    clearTimeout(persistTimer)
  }

  persistTimer = setTimeout(() => {
    persistTimer = null
    persistDiskCache()
  }, 250)
}

function cachePokemonDetail(name: string, pokemonDetail: PokemonDetail): void {
  const normalizedName = normalizePokemonName(name)
  const canonicalName = normalizePokemonName(pokemonDetail.name)

  resolvedPokemonDetails.set(normalizedName, pokemonDetail)
  resolvedPokemonDetails.set(canonicalName, pokemonDetail)
  pokemonDetailCache.set(normalizedName, Promise.resolve(pokemonDetail))
  pokemonDetailCache.set(canonicalName, Promise.resolve(pokemonDetail))

  schedulePersistDiskCache()
}

async function fetchPokemonDetailFromPokeApi(name: string): Promise<PokemonDetail> {
  const pokemon = await $fetch<PokeApiPokemonResponse>(
    `${POKEAPI_BASE_URL}/pokemon/${encodeURIComponent(name)}`,
    {
      timeout: POKEAPI_TIMEOUT_MS,
    }
  )

  return {
    id: pokemon.id,
    name: pokemon.name,
    displayName: formatDisplayName(pokemon.name),
    imageUrl: getPokemonImageUrl(pokemon),
    height: pokemon.height,
    weight: pokemon.weight,
    abilities: pokemon.abilities.map((item) => formatDisplayName(item.ability.name)),
    types: pokemon.types
      .sort((left, right) => left.slot - right.slot)
      .map((item) => item.type.name),
  }
}

/**
 * Returns normalized Pokémon details from memory, local disk, or PokeAPI.
 *
 * Cache misses share one in-flight upstream request per Pokémon. Failed fetches
 * are removed from that in-flight cache so transient errors can be retried.
 */
export function getCachedPokemonDetail(name: string): Promise<PokemonDetail> {
  loadDiskCache()

  const normalizedName = normalizePokemonName(name)
  const resolvedPokemonDetail = resolvedPokemonDetails.get(normalizedName)

  if (resolvedPokemonDetail) {
    return Promise.resolve(resolvedPokemonDetail)
  }

  const cachedPokemonPromise = pokemonDetailCache.get(normalizedName)

  if (cachedPokemonPromise) {
    return cachedPokemonPromise
  }

  const pokemonPromise = fetchPokemonDetailFromPokeApi(normalizedName)
    .then((pokemonDetail) => {
      cachePokemonDetail(normalizedName, pokemonDetail)
      return pokemonDetail
    })
    .catch((error: unknown) => {
      pokemonDetailCache.delete(normalizedName)
      throw error
    })

  pokemonDetailCache.set(normalizedName, pokemonPromise)

  return pokemonPromise
}

/**
 * Best-effort warmer for the shared Pokémon detail cache.
 *
 * Missing entries are added to the same memory and disk-backed cache used by
 * requests; failures are logged and later calls still fetch on demand.
 */
export async function warmPokemonDetailCache(names: string[]): Promise<void> {
  loadDiskCache()

  const missingNames = names
    .map(normalizePokemonName)
    .filter((name) => !resolvedPokemonDetails.has(name))

  const concurrency = 8
  let nextIndex = 0

  async function worker(): Promise<void> {
    while (nextIndex < missingNames.length) {
      const name = missingNames[nextIndex]
      nextIndex += 1

      if (!name) {
        continue
      }

      try {
        await getCachedPokemonDetail(name)
      } catch (error) {
        console.warn(`Failed to warm Pokémon cache for ${name}`, error)
      }
    }
  }

  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      await worker()
    })
  )
}
