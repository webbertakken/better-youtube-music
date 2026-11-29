import type { CollectionContents } from '@better-youtube-music/contracts'
import { MAX_DISCOGRAPHY_PAGES } from '@better-youtube-music/pear'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ARTIST_CACHE_MS, MAX_CACHED_ARTISTS, createArtistReader } from './artist-reader.ts'
import type { CollectionRead } from './collection-reader.ts'
import type { PageResult } from './pear-page.ts'
import artistPage from '../../../packages/pear/src/fixtures/artist-page-shelves.json' with { type: 'json' }
import discography from '../../../packages/pear/src/fixtures/artist-discography.json' with { type: 'json' }

const CONTENTS: CollectionContents = {
  browseId: 'UCX0021',
  title: '',
  subtitle: '',
  links: [],
  thumbnailUrl: null,
  hasMix: true,
  summary: '1 song',
  tracks: [
    {
      videoId: 'v1',
      title: 'One',
      subtitle: 'Record',
      links: [{ text: 'Record', browseId: 'MPREb_X1' }],
      durationText: '3:00',
      thumbnailUrl: null,
    },
  ],
}
const SONGS: CollectionRead = {
  ok: true,
  value: { contents: CONTENTS, playlistId: 'P1', mix: { playlistId: 'RDAMPLP1', params: 'wAEB' } },
}

/** Answers the artist's page, then the discography's pages in turn, by what each script asks. */
const real = (script: string): PageResult => {
  if (script.includes('"params"')) return { ok: true, value: discography[0] }
  const token = /continuation: "([^"]+)"/u.exec(script)?.[1]
  if (token === undefined) return { ok: true, value: artistPage }
  const index = discography.findIndex(
    (_, at) => at > 0 && JSON.stringify(discography[at - 1]).includes(token),
  )
  return { ok: true, value: discography[index] }
}

const setup = (answer: (script: string) => PageResult = real, songs: CollectionRead = SONGS) => {
  const scripts: string[] = []
  const logs: { event: string; fields: unknown }[] = []
  const reader = createArtistReader({
    page: {
      evaluate: async (script) => {
        scripts.push(script)
        return answer(script)
      },
      close: () => undefined,
    },
    collections: { read: async () => songs },
    log: (event, fields) => logs.push({ event, fields }),
  })
  return { reader, scripts, logs }
}

describe('createArtistReader', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('reads the page, all songs, every album page newest first, and related artists (panels.md: Artist page)', async () => {
    const { reader, scripts, logs } = setup()
    const read = await reader.read('UCX0021')
    expect(read.ok && read.value.about.audience).toBe('4.69m monthly audience')
    expect(read.ok && read.value.songs).toEqual(CONTENTS.tracks)
    expect(read.ok && read.value.hasMix).toBe(true)
    expect(read.ok && read.value.albums.map((each) => each.subtitle)).toEqual([
      '2026',
      '2026',
      '2026',
      '2024',
      '2024',
      '2016',
      '2016',
      '2016',
    ])
    expect(read.ok && read.value.related).toHaveLength(4)
    expect(scripts).toHaveLength(4)
    expect(logs).toEqual([
      { event: 'artist.read', fields: { browseId: 'UCX0021', songs: 1, albums: 8, related: 4 } },
    ])
  })

  it('keeps the Albums shelf when the discography fails, and leaves out songs that fail', async () => {
    const { reader, logs } = setup(
      (script) =>
        script.includes('"params"')
          ? { ok: false, reason: 'timeout', detail: 'slow' }
          : real(script),
      { ok: false, reason: 'script', detail: 'threw' },
    )
    const read = await reader.read('UCX0021')
    expect(read.ok && read.value.songs).toEqual([])
    expect(read.ok && read.value.hasMix).toBe(false)
    expect(read.ok && read.value.albums).toHaveLength(4)
    expect(logs.map((each) => each.event)).toEqual([
      'artist.songs.failed',
      'artist.albums.failed',
      'artist.read',
    ])
    expect(logs[1]?.fields).toEqual({
      browseId: 'UCX0021',
      page: 1,
      reason: 'timeout',
      detail: 'slow',
    })
  })

  it('keeps the albums read so far when a later page fails or the page is not ready', async () => {
    const later = setup((script) =>
      script.includes('continuation:') ? { ok: true, value: null } : real(script),
    )
    const read = await later.reader.read('UCX0021')
    expect(read.ok && read.value.albums).toHaveLength(3)
    expect(later.logs[0]).toEqual({
      event: 'artist.albums.failed',
      fields: {
        browseId: 'UCX0021',
        page: 2,
        reason: 'unavailable',
        detail: 'YouTube Music’s page is not ready',
      },
    })
  })

  it('stops at the page cap, saying so', async () => {
    const endless = setup((script) =>
      script.includes('"params"') || script.includes('continuation:')
        ? { ok: true, value: discography[0] }
        : real(script),
    )
    await endless.reader.read('UCX0021')
    expect(endless.scripts).toHaveLength(1 + MAX_DISCOGRAPHY_PAGES)
    expect(endless.logs[0]).toEqual({
      event: 'artist.albums.capped',
      fields: { browseId: 'UCX0021', pages: MAX_DISCOGRAPHY_PAGES },
    })
  })

  it('takes the Albums shelf itself when it has no More', async () => {
    const text = JSON.stringify(artistPage).replaceAll('"MPADUCX0021"', '"VLnot-a-discography"')
    const { reader, scripts } = setup(() => ({ ok: true, value: JSON.parse(text) }))
    const read = await reader.read('UCX0021')
    expect(read.ok && read.value.albums).toHaveLength(4)
    expect(scripts).toHaveLength(1)
  })

  it('fails when the page fails, is not ready, or is no artist’s page', async () => {
    const down = setup(() => ({ ok: false, reason: 'timeout', detail: 'slow' }))
    expect(await down.reader.read('UCX1')).toEqual({ ok: false, reason: 'timeout', detail: 'slow' })
    expect(down.logs).toEqual([
      {
        event: 'artist.read.failed',
        fields: { browseId: 'UCX1', reason: 'timeout', detail: 'slow' },
      },
    ])
    const early = setup(() => ({ ok: true, value: null }))
    expect(await early.reader.read('UCX1')).toMatchObject({ ok: false, reason: 'unavailable' })
    const other = setup(() => ({ ok: true, value: {} }))
    expect(await other.reader.read('UCX1')).toEqual({
      ok: false,
      reason: 'unavailable',
      detail: 'YouTube Music has no page for that artist',
    })
  })

  it('answers from its cache for a minute, and keeps at most so many artists', async () => {
    const { reader, scripts } = setup()
    await Promise.all([reader.read('UCX0021'), reader.read('UCX0021')])
    await vi.advanceTimersByTimeAsync(ARTIST_CACHE_MS - 1)
    await reader.read('UCX0021')
    expect(scripts).toHaveLength(4)
    await vi.advanceTimersByTimeAsync(1)
    await reader.read('UCX0021')
    expect(scripts).toHaveLength(8)
    for (let index = 0; index <= MAX_CACHED_ARTISTS; index += 1) await reader.read(`UCX${index}`)
    expect(scripts).toHaveLength(8 + (MAX_CACHED_ARTISTS + 1) * 4)
  })
})
