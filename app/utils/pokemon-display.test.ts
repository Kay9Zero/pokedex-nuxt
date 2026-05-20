// @vitest-environment happy-dom

import { describe, expect, it } from 'vitest'
import {
  formatTypeName,
  getTypeIconPath,
  pokemonImageFallbackUrl,
  pokemonTypes,
  useFallbackImage,
} from './pokemon-display'

describe('pokemon display helpers', () => {
  it('exposes the standard Pokémon types used by the type filter', () => {
    expect(pokemonTypes).toEqual([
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
    ])
  })

  it('formats normalized type names for display', () => {
    expect(formatTypeName('fire')).toBe('Fire')
    expect(formatTypeName('electric')).toBe('Electric')
    expect(formatTypeName('mr-mime')).toBe('Mr-mime')
  })

  it('resolves type icon paths with normalized casing', () => {
    expect(getTypeIconPath('fire')).toBe('/type-icons/fire.svg')
    expect(getTypeIconPath('Fire')).toBe('/type-icons/fire.svg')
  })

  it('exposes the local Pokémon image fallback', () => {
    expect(pokemonImageFallbackUrl).toBe('/images/pokemon-placeholder.svg')
  })

  it('swaps failed Pokémon images to the local fallback', () => {
    const image = document.createElement('img')

    useFallbackImage({ target: image } as unknown as Event)

    expect(image.src).toMatch(/\/images\/pokemon-placeholder\.svg$/)
  })

  it('ignores non-image event targets', () => {
    const target = document.createElement('div')

    expect(() => useFallbackImage({ target } as unknown as Event)).not.toThrow()
  })
})
