export const pokemonImageFallbackUrl = '/images/pokemon-placeholder.svg'

/**
 * Canonical type list used by filters and display helpers to stay aligned with
 * the available local type icon assets.
 */
export const pokemonTypes = [
  'normal',
  'fire',
  'water',
  'electric',
  'grass',
  'ice',
  'fighting',
  'poison',
  'ground',
  'flying',
  'psychic',
  'bug',
  'rock',
  'ghost',
  'dragon',
  'dark',
  'steel',
  'fairy',
]

/**
 * Formats normalized Pokémon type values for UI labels and image alt text.
 */
export function formatTypeName(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

/**
 * Resolves a normalized type value to the matching local SVG icon path.
 */
export function getTypeIconPath(value: string): string {
  return `/type-icons/${value.toLowerCase()}.svg`
}

/**
 * Final client-side fallback for remote Pokémon images that fail in the
 * browser after the backend has already selected its best available sprite.
 */
export function useFallbackImage(event: Event): void {
  const image = event.target

  if (!(image instanceof HTMLImageElement)) {
    return
  }

  image.src = pokemonImageFallbackUrl
}
