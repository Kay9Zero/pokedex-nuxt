<script setup lang="ts">
import { formatTypeName, getTypeIconPath, useFallbackImage } from '~~/app/utils/pokemon-display'
import type { PokemonDetail } from '~~/shared/types/pokemon'

const route = useRoute()
const router = useRouter()

const name = computed(() => String(route.params.name).trim().toLowerCase())
const fetchKey = computed(() => `pokemon-detail-${name.value}`)

const backLocation = computed(() => ({
  path: '/',
  query: {
    limit: route.query.limit,
    offset: route.query.offset,
    q: route.query.q,
    type: route.query.type,
  },
}))

function goBackToPokedex() {
  if (window.history.length > 1) {
    router.back()
    return
  }

  void router.push(backLocation.value)
}

const { data, pending, error } = await useFetch<PokemonDetail>(
  () => `/api/pokemon/${encodeURIComponent(name.value)}`,
  {
    key: fetchKey,
    watch: [name],
  }
)

// Avoid briefly rendering data from the previous route
// while the current Pokémon request resolves.
const pokemon = computed(() => {
  if (data.value?.name !== name.value) {
    return null
  }

  return data.value
})

const abilities = computed(() => pokemon.value?.abilities.join(', ') ?? '')
</script>

<template>
  <main class="pokemon-detail-page">
    <button class="pokemon-detail-back-link" type="button" @click="goBackToPokedex">
      ← Back to Pokédex
    </button>

    <p v-if="error" role="alert">Failed to load Pokémon.</p>

    <p v-else-if="pending || !pokemon" aria-live="polite">Loading Pokémon...</p>

    <section v-else class="pokemon-detail-card" aria-labelledby="pokemon-name">
      <div class="pokemon-detail-details-panel">
        <header class="pokemon-detail-name-panel">
          <h1 id="pokemon-name">{{ pokemon.displayName }}</h1>

          <ul class="pokemon-detail-type-list" aria-label="Pokémon types">
            <li
              v-for="pokemonType in pokemon.types"
              :key="pokemonType"
              class="pokemon-detail-type-item"
            >
              <img
                class="pokemon-detail-type-icon"
                :src="getTypeIconPath(pokemonType)"
                :alt="`${formatTypeName(pokemonType)} type`"
                width="36"
                height="36"
              />
            </li>
          </ul>
        </header>

        <dl class="pokemon-detail-details-list">
          <div class="pokemon-detail-stats-row">
            <div class="pokemon-detail-stat-panel">
              <dt>Height</dt>
              <dd>{{ pokemon.height }} dm</dd>
            </div>

            <div class="pokemon-detail-stat-panel">
              <dt>Weight</dt>
              <dd>{{ pokemon.weight }} hg</dd>
            </div>
          </div>

          <div class="pokemon-detail-abilities-panel">
            <dt>Abilities</dt>
            <dd>{{ abilities }}</dd>
          </div>
        </dl>
      </div>

      <div class="pokemon-detail-image-panel">
        <img
          :src="pokemon.imageUrl"
          :alt="`${pokemon.displayName} official artwork`"
          width="340"
          height="340"
          @error="useFallbackImage"
        />
      </div>
    </section>
  </main>
</template>
