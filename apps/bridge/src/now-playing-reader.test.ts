import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import albumAbout from '../../../packages/pear/src/fixtures/album-about.json' with { type: 'json' }
import artistAbout from '../../../packages/pear/src/fixtures/artist-about.json' with { type: 'json' }
import nextSong from '../../../packages/pear/src/fixtures/next-song.json' with { type: 'json' }
import nextVideo from '../../../packages/pear/src/fixtures/next-video.json' with { type: 'json' }
import lyricsStargazers from '../../../packages/pear/src/fixtures/lyrics-stargazers.json' with { type: 'json' }
import type { Lyrics } from '@better-youtube-music/contracts'
import type { LyricsQuery } from './lrclib.ts'
import {
  MAX_CACHED_SONGS,
  NOW_PLAYING_CACHE_MS,
  createNowPlayingReader,
} from './now-playing-reader.ts'
import type { PageResult } from './pear-page.ts'

const ok = (value: unknown): PageResult => ({ ok: true, value })

/** Answers each script by what it asks for: a watch page, an album or an artist. */
const page =
  (
    next: unknown,
    overrides: { album?: PageResult; artist?: PageResult; lyrics?: PageResult } = {},
  ) =>
  (script: string): PageResult =>
    script.includes("'/next'")
      ? ok(next)
      : script.includes('MPLYt_')
        ? (overrides.lyrics ?? ok(lyricsStargazers))
        : script.includes('MPREb_')
          ? (overrides.album ?? ok(albumAbout))
          : (overrides.artist ?? ok(artistAbout))

/** A watch page for whichever song is asked. */
const anySong = (script: string): PageResult => {
  const videoId = /videoId: "([^"]+)"/u.exec(script)?.[1]
  return ok({ playlistPanelVideoRenderer: { videoId, title: { runs: [{ text: 'Song' }] } } })
}

const FROM_LRCLIB: Lyrics = { text: 'Words', source: 'Source: LRCLIB', lines: null }
const TIMED: Lyrics = {
  text: 'Words',
  source: 'Source: LRCLIB',
  lines: [{ text: 'Words', startMs: 1_000, endMs: 2_000, words: null }],
}

const setup = (
  answer: (script: string) => PageResult,
  options: { story?: string | null; lrclib?: Lyrics | null } = {},
) => {
  const scripts: string[] = []
  const logs: { event: string; fields: unknown }[] = []
  const lrclibAsked: LyricsQuery[] = []
  const reader = createNowPlayingReader({
    page: {
      evaluate: async (script) => {
        scripts.push(script)
        return answer(script)
      },
      close: () => undefined,
    },
    stories: { find: async () => options.story ?? null },
    lrclib: {
      find: async (query) => {
        lrclibAsked.push(query)
        return options.lrclib === undefined ? FROM_LRCLIB : options.lrclib
      },
    },
    log: (event, fields) => logs.push({ event, fields }),
  })
  return { reader, scripts, logs, lrclibAsked }
}

describe('createNowPlayingReader', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('tells about a song: its album’s cover, year and story, its artist’s, and its own', async () => {
    const { reader, logs } = setup(page(nextSong), { story: 'Stargazers is a song.' })
    const read = await reader.read('LYFdsz622wA')
    expect(read.ok && read.value).toMatchObject({
      videoId: 'LYFdsz622wA',
      kind: 'song',
      title: 'Stargazers',
      artists: 'Nightwish',
      artistLinks: [{ text: 'Nightwish', browseId: 'UCnDibivBAgWYKWi9qOiCNnA' }],
      year: '1998',
      stats: null,
      album: { title: 'Oceanborn', kind: 'Album' },
      artist: { name: 'Nightwish', audience: '5.54m monthly audience' },
      story: 'Stargazers is a song.',
    })
    expect(read.ok && read.value.artworkUrl).toBe(read.ok && read.value.album?.artworkUrl)
    expect(logs.at(-1)).toEqual({
      event: 'now-playing.read',
      fields: {
        videoId: 'LYFdsz622wA',
        album: true,
        albumDescription: true,
        artistDescription: true,
        story: true,
      },
    })
  })

  it('takes the year from the album when the song names none, and leaves out a part that fails', async () => {
    const failed: PageResult = { ok: false, reason: 'unavailable', detail: 'gone' }
    const { reader, logs } = setup(page(nextVideo, { artist: failed }))
    const read = await reader.read('LBsR70Lht28')
    expect(read.ok && read.value).toMatchObject({
      kind: 'video',
      year: '1998',
      stats: '153k views • 1.3k likes',
      artist: null,
    })
    expect(logs.map((each) => each.event)).toContain('now-playing.part.failed')
  })

  it('reads a song without album or artist links as the song alone, with its own artwork', async () => {
    const bare = {
      playlistPanelVideoRenderer: {
        videoId: 'abcdefghijk',
        title: { runs: [{ text: 'Demo' }] },
        thumbnail: { thumbnails: [{ url: 'https://i.ytimg.com/vi/abcdefghijk/hq.jpg' }] },
      },
    }
    const { reader, scripts } = setup(page(bare))
    const read = await reader.read('abcdefghijk')
    expect(read.ok && read.value).toMatchObject({
      album: null,
      artist: null,
      year: null,
      artworkUrl: 'https://i.ytimg.com/vi/abcdefghijk/hq.jpg',
    })
    expect(scripts).toHaveLength(1)
  })

  it('fails when the page fails or names no such song, and reads again after', async () => {
    let answer: PageResult = { ok: false, reason: 'unavailable', detail: 'no port' }
    const { reader, logs } = setup((script) => (script.includes("'/next'") ? answer : ok({})))
    expect(await reader.read('LYFdsz622wA')).toEqual(answer)
    answer = ok({})
    expect(await reader.read('LYFdsz622wA')).toEqual({
      ok: false,
      reason: 'unavailable',
      detail: 'YouTube Music did not name that song',
    })
    expect(logs.filter((each) => each.event === 'now-playing.read.failed')).toHaveLength(2)
  })

  it('keeps a newer read when an older one fails late', async () => {
    const pending: ((result: PageResult) => void)[] = []
    const scripts: string[] = []
    const reader = createNowPlayingReader({
      stories: { find: async () => null },
      lrclib: { find: async () => null },
      page: {
        evaluate: (script) => {
          scripts.push(script)
          return new Promise<PageResult>((resolve) => pending.push(resolve))
        },
        close: () => undefined,
      },
      log: () => undefined,
    })
    const older = reader.read('LYFdsz622wA')
    vi.advanceTimersByTime(NOW_PLAYING_CACHE_MS)
    const newer = reader.read('LYFdsz622wA')
    pending[0]?.({ ok: false, reason: 'unavailable', detail: 'late' })
    await older
    const again = reader.read('LYFdsz622wA')
    expect(scripts).toHaveLength(2)
    pending[1]?.({ ok: false, reason: 'unavailable', detail: 'also' })
    await Promise.all([newer, again])
    expect(scripts).toHaveLength(2)
  })

  it('reads a song once while it is fresh, and forgets the oldest past the cap', async () => {
    const { reader, scripts } = setup(anySong)
    await Promise.all([reader.read('LYFdsz622wA'), reader.read('LYFdsz622wA')])
    expect(scripts.filter((each) => each.includes("'/next'"))).toHaveLength(1)
    vi.advanceTimersByTime(NOW_PLAYING_CACHE_MS)
    await reader.read('LYFdsz622wA')
    expect(scripts.filter((each) => each.includes("'/next'"))).toHaveLength(2)
    for (let index = 0; index < MAX_CACHED_SONGS; index += 1)
      await reader.read(`aaaaaaaaa${String(index).padStart(2, '0')}`)
    await reader.read('LYFdsz622wA')
    expect(scripts.filter((each) => each.includes("'/next'"))).toHaveLength(MAX_CACHED_SONGS + 3)
  })
})

describe('lyrics', () => {
  it('takes LRCLIB’s timed lines first, once, by the artist, album and length', async () => {
    const { reader, lrclibAsked, logs } = setup(page(nextSong), { lrclib: TIMED })
    expect(await reader.lyrics('LYFdsz622wA')).toEqual({ ok: true, value: TIMED })
    await reader.lyrics('LYFdsz622wA')
    expect(lrclibAsked).toEqual([
      { title: 'Stargazers', artists: 'Nightwish', album: 'Oceanborn', durationSeconds: 269 },
    ])
    expect(logs.filter((each) => each.event === 'lyrics.found')).toEqual([
      { event: 'lyrics.found', fields: { videoId: 'LYFdsz622wA', source: 'lrclib', timed: true } },
    ])
  })

  it('takes YouTube Music’s Lyrics tab over LRCLIB’s untimed words', async () => {
    const { reader, logs } = setup(page(nextSong))
    const lyrics = await reader.lyrics('LYFdsz622wA')
    expect(lyrics.ok && lyrics.value).toMatchObject({ source: 'Source: Musixmatch', lines: null })
    expect(logs.at(-1)).toEqual({
      event: 'lyrics.found',
      fields: { videoId: 'LYFdsz622wA', source: 'youtube-music', timed: false },
    })
  })

  it('falls back to LRCLIB’s untimed words when the tab fails or holds nothing', async () => {
    const failed = setup(
      page(nextSong, { lyrics: { ok: false, reason: 'unavailable', detail: 'gone' } }),
    )
    expect(await failed.reader.lyrics('LYFdsz622wA')).toEqual({ ok: true, value: FROM_LRCLIB })
    expect(failed.logs.map((each) => each.event)).toContain('lyrics.youtube-music.failed')
    const empty = setup(page(nextSong, { lyrics: ok({}) }), { lrclib: null })
    expect(await empty.reader.lyrics('LYFdsz622wA')).toEqual({ ok: true, value: null })
    expect(empty.logs.at(-1)).toEqual({
      event: 'lyrics.none',
      fields: { videoId: 'LYFdsz622wA', source: 'lrclib' },
    })
  })

  it('asks LRCLIB straight away for a song without a Lyrics tab, by its artists when none is linked', async () => {
    const { reader, lrclibAsked } = setup(anySong)
    await reader.lyrics('abcdefghijk')
    expect(lrclibAsked).toEqual([
      { title: 'Song', artists: '', album: null, durationSeconds: null },
    ])
  })

  it('fails as the song’s read fails', async () => {
    const { reader } = setup(() => ({ ok: false, reason: 'unavailable', detail: 'no port' }))
    expect(await reader.lyrics('LYFdsz622wA')).toEqual({
      ok: false,
      reason: 'unavailable',
      detail: 'no port',
    })
  })
})
