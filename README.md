# Pokédex Explorer

A Nuxt-based Pokédex explorer that displays Pokémon from PokeAPI.

The app provides a paginated Pokémon list, name search, type filtering, and detail pages for individual Pokémon.

## Features

- Paginated Pokémon list
- Name search across the Pokémon catalog
- Type filtering
- Pokémon detail pages with name, height, weight, abilities, artwork, and type icons
- URL-backed pagination, search, and type filter state
- Nuxt server API routes that proxy and normalize PokeAPI responses
- Server-side Pokémon detail cache with local disk persistence
- Local SVG type icons
- Image fallback handling for missing Pokémon sprite/artwork data
- Plain CSS with no external styling framework

## Tech stack

- Nuxt 4
- Vue 3
- TypeScript
- PokeAPI
- Plain CSS

## Setup

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

The app runs at:

```text
http://localhost:3000
```

## Useful commands

Format the project:

```bash
npm run format
```

Check formatting:

```bash
npm run format:check
```

Typecheck the project:

```bash
npm run typecheck
```

Build for production:

```bash
npm run build
```

Preview the production build locally:

```bash
npm run preview
```

## Validation

The current validation suite passes with:

```bash
npm run format:check
npm run typecheck
npm run test
npm run build
```

## Project structure

Frontend pages:

- `app/pages/index.vue`
- `app/pages/pokemon/[name].vue`

Frontend display helpers:

- `app/utils/pokemon-display.ts`

Backend API routes:

- `server/api/pokemon/index.get.ts`
- `server/api/pokemon/[name].get.ts`

PokeAPI helpers and response types:

- `server/utils/pokeapi.ts`

Pokémon detail cache:

- `server/utils/pokemon-cache.ts`

Startup cache warmer:

- `server/plugins/pokemon-cache-warm.server.ts`

Shared API response types:

- `shared/types/pokemon.ts`

## Cache behavior

Pokémon detail responses are cached in memory during server runtime and persisted locally under `.cache/`.

The local cache is intentionally ignored by Git. Delete this directory to force the app to rebuild cached Pokémon detail data:

```bash
rm -rf .cache/pokedex
```

## Data source

Pokémon data is fetched from PokeAPI and normalized by the Nuxt server routes before being returned to the frontend.
