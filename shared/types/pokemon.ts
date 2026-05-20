export type PokemonSummary = {
  id: number
  name: string
  displayName: string
  thumbnailUrl: string
  types: string[]
}

export type PokemonDetail = {
  id: number
  name: string
  displayName: string
  imageUrl: string
  height: number
  weight: number
  abilities: string[]
  types: string[]
}

export type PokemonListResponse = {
  results: PokemonSummary[]
  pagination: {
    limit: number
    offset: number
    count: number
    nextOffset: number | null
    previousOffset: number | null
  }
}
