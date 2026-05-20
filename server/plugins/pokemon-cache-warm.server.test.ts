import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const warmPokemonDetailCacheMock = vi.fn()

async function importPlugin() {
  vi.resetModules()
  vi.doMock('~~/server/utils/pokemon-cache', () => ({
    warmPokemonDetailCache: warmPokemonDetailCacheMock,
  }))
  vi.stubGlobal('defineNitroPlugin', (plugin: unknown) => plugin)

  const module = await import('./pokemon-cache-warm.server')
  return module.default as () => void
}

describe('pokemon cache warm plugin', () => {
  beforeEach(() => {
    warmPokemonDetailCacheMock.mockReset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('starts cache warming with the full Pokémon catalog', async () => {
    vi.stubGlobal(
      '$fetch',
      vi.fn(async () => ({
        results: [{ name: 'pikachu' }, { name: 'bulbasaur' }],
      }))
    )

    const plugin = await importPlugin()
    plugin()

    await vi.waitFor(() => {
      expect(warmPokemonDetailCacheMock).toHaveBeenCalledWith(['pikachu', 'bulbasaur'])
    })
  })

  it('logs startup warming failures without throwing', async () => {
    const warnMock = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal(
      '$fetch',
      vi.fn(async () => Promise.reject(new Error('bad')))
    )

    const plugin = await importPlugin()

    expect(() => plugin()).not.toThrow()
    await vi.waitFor(() => {
      expect(warnMock).toHaveBeenCalledWith(
        'Failed to warm Pokémon cache on startup',
        expect.any(Error)
      )
    })
  })
})
