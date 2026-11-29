import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  COLLECTION_CACHE_MS,
  MAX_CACHED_COLLECTIONS,
  createCollectionReader,
} from './collection-reader.ts'
import type { PageResult } from './pear-page.ts'

const fixture = async (name: string): Promise<unknown[]> => {
  const { default: pages } = (await import(`../../../packages/pear/src/fixtures/${name}.json`, {
    with: { type: 'json' },
  })) as { default: unknown }
  return Array.isArray(pages) ? pages : [pages]
}

const setup = (answer: (script: string) => PageResult) => {
  const scripts: string[] = []
  const logs: { event: string; fields: unknown }[] = []
  const reader = createCollectionReader({
    page: {
      evaluate: async (script) => {
        scripts.push(script)
        return answer(script)
      },
      close: () => undefined,
    },
    log: (event, fields) => logs.push({ event, fields }),
  })
  return { reader, scripts, logs }
}

describe('createCollectionReader', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('reads a collection’s page and its track shelf’s continuations', async () => {
    const [first, second] = await fixture('playlist-long-pages')
    const { reader, scripts, logs } = setup((script) =>
      script.includes('continuation-34')
        ? { ok: true, value: second }
        : script.includes('continuation:')
          ? { ok: false, reason: 'timeout', detail: 'slow' }
          : { ok: true, value: first },
    )
    const read = await reader.read('VLPLP0001')
    expect(read.ok && read.value.contents.tracks).toHaveLength(6)
    expect(read.ok && read.value.playlistId).toBe('PLP0001')
    expect(scripts).toHaveLength(3)
    expect(logs.map((each) => each.event)).toEqual(['collection.page.failed', 'collection.read'])
    expect(logs[1]?.fields).toEqual({ browseId: 'VLPLP0001', tracks: 6, pages: 2 })
  })

  it('opens an artist’s page as the playlist of all their songs, or as their page without one', async () => {
    const [artist] = await fixture('artist-page')
    const [playlist] = await fixture('artist-songs')
    const { reader, scripts } = setup((script) =>
      script.includes('VLP0004') ? { ok: true, value: playlist } : { ok: true, value: artist },
    )
    const read = await reader.read('UCX0001')
    expect(scripts.map((script) => /"(UC|VL)\w+"/u.exec(script)?.[0])).toEqual([
      '"UCX0001"',
      '"VLP0004"',
    ])
    expect(read.ok && read.value.contents.browseId).toBe('UCX0001')
    expect(read.ok && read.value.contents.tracks).toHaveLength(9)
    // The artist's songs name their album, linked; they play within the playlist of all their songs.
    expect(read.ok && read.value.contents.tracks[0]?.links).toEqual([
      {
        text: read.ok && read.value.contents.tracks[0]?.subtitle,
        browseId: expect.stringMatching(/^MPREb_/u),
      },
    ])
    expect(read.ok && read.value.playlistId).toBe('P0004')
    const failing = setup((script) =>
      script.includes('VLP0004')
        ? { ok: false, reason: 'timeout', detail: 'slow' }
        : { ok: true, value: artist },
    )
    expect((await failing.reader.read('UCX0001')).ok).toBe(false)
    const bare = setup(() => ({ ok: true, value: { contents: [] } }))
    expect((await bare.reader.read('UCX0002')).ok).toBe(true)
  })

  it('answers from its cache for a minute, and asks once for reads that overlap', async () => {
    const { reader, scripts } = setup(() => ({ ok: true, value: {} }))
    await Promise.all([reader.read('MPREb_X1'), reader.read('MPREb_X1')])
    await vi.advanceTimersByTimeAsync(COLLECTION_CACHE_MS - 1)
    await reader.read('MPREb_X1')
    expect(scripts).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1)
    await reader.read('MPREb_X1')
    expect(scripts).toHaveLength(2)
  })

  it('reads uncached on asking, for background passes', async () => {
    const { reader, scripts } = setup(() => ({ ok: true, value: {} }))
    await reader.readUncached('VLPL1')
    await reader.readUncached('VLPL1')
    expect(scripts).toHaveLength(2)
  })

  it('keeps at most so many collections, forgetting the oldest', async () => {
    const { reader, scripts } = setup(() => ({ ok: true, value: {} }))
    for (let index = 0; index <= MAX_CACHED_COLLECTIONS; index += 1)
      await reader.read(`VLPL${index}`)
    await reader.read(`VLPL${MAX_CACHED_COLLECTIONS}`)
    expect(scripts).toHaveLength(MAX_CACHED_COLLECTIONS + 1)
    await reader.read('VLPL0')
    expect(scripts).toHaveLength(MAX_CACHED_COLLECTIONS + 2)
  })

  it('stops after the page cap even if YouTube Music keeps offering more', async () => {
    const endless = {
      musicPlaylistShelfRenderer: {
        contents: [
          {
            continuationItemRenderer: {
              continuationEndpoint: { continuationCommand: { token: 'again' } },
            },
          },
        ],
      },
    }
    const { reader, scripts, logs } = setup(() => ({ ok: true, value: endless }))
    await reader.read('VLPL1')
    expect(scripts).toHaveLength(20)
    expect(logs.map((each) => each.event)).toContain('collection.capped')
  })

  it('lets a slow failure forget only itself, not a newer read', async () => {
    let calls = 0
    const scripts: string[] = []
    const reader = createCollectionReader({
      page: {
        evaluate: async (script) => {
          scripts.push(script)
          calls += 1
          if (calls === 1) {
            await new Promise((resolve) => setTimeout(resolve, COLLECTION_CACHE_MS * 1.5))
            return { ok: false, reason: 'timeout', detail: 'slow' }
          }
          return { ok: true, value: {} }
        },
        close: () => undefined,
      },
      log: () => undefined,
    })
    const slow = reader.read('VLPL1')
    await vi.advanceTimersByTimeAsync(COLLECTION_CACHE_MS)
    expect((await reader.read('VLPL1')).ok).toBe(true)
    await vi.advanceTimersByTimeAsync(COLLECTION_CACHE_MS / 2)
    expect((await slow).ok).toBe(false)
    await reader.read('VLPL1')
    expect(scripts).toHaveLength(2)
  })

  it('says why it could not read, logs it, and tries again next time', async () => {
    let answer: PageResult = { ok: false, reason: 'unavailable', detail: 'no port' }
    const { reader, scripts, logs } = setup(() => answer)
    expect(await reader.read('VLPL1')).toEqual(answer)
    answer = { ok: true, value: null }
    expect(await reader.read('VLPL1')).toEqual({
      ok: false,
      reason: 'unavailable',
      detail: 'YouTube Music’s page is not ready',
    })
    expect(scripts).toHaveLength(2)
    expect(logs.map((each) => each.event)).toEqual([
      'collection.read.failed',
      'collection.read.failed',
    ])
  })
})
