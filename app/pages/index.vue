<script setup lang="ts">
import {
  formatTypeName,
  getTypeIconPath,
  pokemonTypes,
  useFallbackImage,
} from '~~/app/utils/pokemon-display'
import type { PokemonListResponse } from '~~/shared/types/pokemon'

const route = useRoute()
const router = useRouter()
const SEARCH_DEBOUNCE_MS = 300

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

function getStringQueryValue(value: unknown): string {
  if (typeof value !== 'string') {
    return ''
  }

  return value
}

const limit = computed(() => parsePaginationValue(route.query.limit, 60))
const offset = computed(() => parsePaginationValue(route.query.offset, 0))
const routeSearchQuery = computed(() => getStringQueryValue(route.query.q))
const routeTypeFilter = computed(() => getStringQueryValue(route.query.type))

const searchInput = ref(routeSearchQuery.value)
const selectedType = ref(routeTypeFilter.value)
let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null

function clearSearchDebounce() {
  if (!searchDebounceTimer) {
    return
  }

  clearTimeout(searchDebounceTimer)
  searchDebounceTimer = null
}

function replaceFilterQuery(searchValue: string, typeValue: string) {
  void router.replace({
    path: '/',
    query: {
      limit: String(limit.value),
      offset: '0',
      q: searchValue.trim() || undefined,
      type: typeValue || undefined,
    },
  })
}

function scheduleSearchRouteUpdate(value: string) {
  clearSearchDebounce()

  searchDebounceTimer = setTimeout(() => {
    searchDebounceTimer = null
    replaceFilterQuery(value, selectedType.value)
  }, SEARCH_DEBOUNCE_MS)
}

watch(routeSearchQuery, (value) => {
  searchInput.value = value
})

watch(routeTypeFilter, (value) => {
  selectedType.value = value
})

onBeforeUnmount(clearSearchDebounce)

const searchQuery = computed({
  get() {
    return searchInput.value
  },
  set(value: string) {
    searchInput.value = value
    scheduleSearchRouteUpdate(value)
  },
})

const typeFilter = computed({
  get() {
    return selectedType.value
  },
  set(value: string) {
    selectedType.value = value
    clearSearchDebounce()
    replaceFilterQuery(searchInput.value, value)
  },
})

const requestQuery = computed(() => ({
  limit: limit.value,
  offset: offset.value,
  q: routeSearchQuery.value.trim() || undefined,
  type: routeTypeFilter.value || undefined,
}))

const { data, pending, error } = await useFetch<PokemonListResponse>('/api/pokemon', {
  query: requestQuery,
  watch: [requestQuery],
})

const pokemon = computed(() => data.value?.results ?? [])
const pagination = computed(() => data.value?.pagination)

const startResult = computed(() => {
  if (!pagination.value || pagination.value.count === 0) {
    return 0
  }

  return Math.min(pagination.value.offset + 1, pagination.value.count)
})

const endResult = computed(() => {
  if (!pagination.value || pagination.value.count === 0) {
    return 0
  }

  return Math.min(pagination.value.offset + pagination.value.limit, pagination.value.count)
})

function getPokemonDetailLocation(name: string) {
  return {
    path: `/pokemon/${name}`,
    query: {
      limit: String(limit.value),
      offset: String(offset.value),
      q: routeSearchQuery.value.trim() || undefined,
      type: routeTypeFilter.value || undefined,
    },
  }
}

async function goToOffset(nextOffset: number | null | undefined) {
  if (nextOffset === null || nextOffset === undefined) {
    return
  }

  await router.push({
    path: '/',
    query: {
      limit: String(limit.value),
      offset: String(nextOffset),
      q: routeSearchQuery.value.trim() || undefined,
      type: routeTypeFilter.value || undefined,
    },
  })
}

async function goToPreviousPage() {
  await goToOffset(pagination.value?.previousOffset)
}

async function goToNextPage() {
  await goToOffset(pagination.value?.nextOffset)
}
</script>

<template>
  <main class="pokemon-list-page">
    <h1>Pokédex Explorer</h1>

    <section class="pokemon-list-filter-panel" aria-label="Pokémon filters">
      <div class="pokemon-list-filters">
        <div class="pokemon-list-filter-field">
          <label class="pokemon-list-filter-label" for="pokemon-search"> Search by name </label>
          <input
            id="pokemon-search"
            v-model="searchQuery"
            class="pokemon-list-filter-control"
            type="search"
            placeholder="e.g. Bulbasaur"
          />
        </div>

        <div class="pokemon-list-filter-field">
          <label class="pokemon-list-filter-label" for="pokemon-type"> Filter by type </label>
          <select id="pokemon-type" v-model="typeFilter" class="pokemon-list-filter-control">
            <option value="">All types</option>
            <option v-for="pokemonType in pokemonTypes" :key="pokemonType" :value="pokemonType">
              {{ formatTypeName(pokemonType) }}
            </option>
          </select>
        </div>
      </div>
    </section>

    <p v-if="pending">Loading Pokémon...</p>

    <p v-else-if="error">Failed to load Pokémon.</p>

    <section v-else>
      <p v-if="pagination" class="pokemon-list-summary" aria-live="polite">
        Showing {{ startResult }}-{{ endResult }} of {{ pagination.count }}
        results
      </p>

      <p v-if="pokemon.length === 0" aria-live="polite">No Pokémon match your filters.</p>

      <ul v-else class="pokemon-list-results">
        <li v-for="item in pokemon" :key="item.id" class="pokemon-list-item">
          <NuxtLink class="pokemon-list-link" :to="getPokemonDetailLocation(item.name)">
            <span class="pokemon-list-link-main">
              <span>{{ item.displayName }}</span>

              <span class="pokemon-list-type-icons" aria-label="Pokémon types">
                <img
                  v-for="pokemonType in item.types"
                  :key="pokemonType"
                  class="pokemon-list-type-icon"
                  :src="getTypeIconPath(pokemonType)"
                  :alt="`${formatTypeName(pokemonType)} type`"
                  width="18"
                  height="18"
                />
              </span>
            </span>

            <img
              class="pokemon-list-thumbnail"
              :src="item.thumbnailUrl"
              alt=""
              width="48"
              height="48"
              @error="useFallbackImage"
            />
          </NuxtLink>
        </li>
      </ul>

      <nav class="pokemon-list-pagination" aria-label="Pokémon pagination">
        <button
          type="button"
          :disabled="pagination?.previousOffset == null"
          @click="goToPreviousPage"
        >
          Previous
        </button>

        <button type="button" :disabled="pagination?.nextOffset == null" @click="goToNextPage">
          Next
        </button>
      </nav>
    </section>
  </main>
</template>
