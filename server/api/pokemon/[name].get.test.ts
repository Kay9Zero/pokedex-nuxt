import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PokemonDetail } from '~~/shared/types/pokemon'

const pokemonDetail: PokemonDetail = {
  id: 25,
  name: 'pikachu',
  displayName: 'Pikachu',
  imageUrl: 'https://img.example/pikachu.png',
  height: 4,
  weight: 60,
  abilities: ['Static'],
  types: ['electric'],
}

const getCachedPokemonDetailMock = vi.fn()
const getRouterParamMock = vi.fn()

async function importHandler() {
  vi.resetModules()
  vi.doMock('~~/server/utils/pokemon-cache', () => ({
    getCachedPokemonDetail: getCachedPokemonDetailMock,
  }))
  vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
  vi.stubGlobal('getRouterParam', getRouterParamMock)
  vi.stubGlobal('createError', (input: { statusMessage: string }) =>
    Object.assign(new Error(input.statusMessage), input)
  )

  const module = await import('./[name].get')
  return module.default as (event: unknown) => Promise<PokemonDetail>
}

describe('pokemon detail API route', () => {
  beforeEach(() => {
    getCachedPokemonDetailMock.mockReset()
    getRouterParamMock.mockReset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('delegates normalized detail lookup to the shared cache', async () => {
    getRouterParamMock.mockReturnValue(' Pikachu ')
    getCachedPokemonDetailMock.mockResolvedValue(pokemonDetail)

    const handler = await importHandler()

    await expect(handler({})).resolves.toEqual(pokemonDetail)
    expect(getCachedPokemonDetailMock).toHaveBeenCalledWith('pikachu')
  })

  it('rejects missing route params', async () => {
    getRouterParamMock.mockReturnValue('')

    const handler = await importHandler()

    await expect(handler({})).rejects.toMatchObject({
      statusCode: 400,
      statusMessage: 'Pokémon name is required',
    })
  })

  it('maps upstream timeout and missing Pokémon errors', async () => {
    const timeoutError = new Error('aborted')
    timeoutError.name = 'AbortError'

    getRouterParamMock.mockReturnValue('pikachu')
    getCachedPokemonDetailMock.mockRejectedValueOnce(timeoutError)

    const timeoutHandler = await importHandler()

    await expect(timeoutHandler({})).rejects.toMatchObject({
      statusCode: 504,
      statusMessage: 'Pokémon API request timed out',
    })

    getCachedPokemonDetailMock.mockRejectedValueOnce({
      statusCode: 404,
    })

    const notFoundHandler = await importHandler()

    await expect(notFoundHandler({})).rejects.toMatchObject({
      statusCode: 404,
      statusMessage: 'Pokémon not found',
    })
  })

  it('preserves gateway errors and maps unknown upstream failures', async () => {
    const gatewayError = Object.assign(new Error('bad gateway'), {
      statusCode: 502,
    })

    getRouterParamMock.mockReturnValue('pikachu')
    getCachedPokemonDetailMock.mockRejectedValueOnce(gatewayError)

    const gatewayHandler = await importHandler()

    await expect(gatewayHandler({})).rejects.toBe(gatewayError)

    getCachedPokemonDetailMock.mockRejectedValueOnce(new Error('upstream'))

    const unknownHandler = await importHandler()

    await expect(unknownHandler({})).rejects.toMatchObject({
      statusCode: 502,
      statusMessage: 'Failed to fetch Pokémon from PokeAPI',
    })
  })
})
