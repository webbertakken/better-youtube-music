import { describe, expect, it, vi } from 'vitest'
import {
  fetchArtist,
  fetchArtistPlaylists,
  fetchCollection,
  fetchLyrics,
  fetchNowPlaying,
  searchYouTubeMusic,
  sendCommand,
} from './bridge-api.ts'

const answer = (status: number, body?: unknown) =>
  vi.fn(
    async () => new Response(body === undefined ? null : JSON.stringify(body), { status }),
  ) as unknown as typeof fetch

describe('sendCommand', () => {
  it('posts the command as JSON', async () => {
    const fetchImpl = answer(204)
    expect(await sendCommand({ type: 'next' }, fetchImpl)).toEqual({ ok: true, value: null })
    expect(fetchImpl).toHaveBeenCalledWith('/api/commands', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"type":"next"}',
    })
  })

  it('explains a Pear that is down, the bridge’s own error, or a bare status', async () => {
    expect(
      await sendCommand({ type: 'next' }, answer(503, { reason: 'offline', error: 'x' })),
    ).toEqual({
      ok: false,
      error: 'YouTube Music (Pear) is not running.',
    })
    expect(await sendCommand({ type: 'next' }, answer(400, { error: 'bad' }))).toEqual({
      ok: false,
      error: 'bad',
    })
    expect(await sendCommand({ type: 'next' }, answer(500))).toEqual({
      ok: false,
      error: 'The bridge answered 500.',
    })
    expect(await sendCommand({ type: 'next' }, answer(502, { error: 5 }))).toEqual({
      ok: false,
      error: 'The bridge answered 502.',
    })
  })

  it('says Better YouTube Music is not running when the bridge does not answer', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    }) as unknown as typeof fetch
    expect(await sendCommand({ type: 'next' }, fetchImpl)).toEqual({
      ok: false,
      error: 'Better YouTube Music is not running.',
    })
  })
})

describe('fetchArtist', () => {
  it('asks the bridge for an artist’s page by their browse id (architecture.md: GET /api/artist)', async () => {
    const fetchImpl = answer(200, { songs: [] })
    expect(await fetchArtist('UCX-1_y', fetchImpl)).toEqual({ ok: true, value: { songs: [] } })
    expect(fetchImpl).toHaveBeenCalledWith('/api/artist?browseId=UCX-1_y')
  })
})

describe('fetchArtistPlaylists', () => {
  it('asks the bridge which playlists hold an artist (architecture.md: playlist index)', async () => {
    const fetchImpl = answer(200, { browseIds: [], read: 0, total: 0 })
    expect((await fetchArtistPlaylists('UCX1', fetchImpl)).ok).toBe(true)
    expect(fetchImpl).toHaveBeenCalledWith('/api/artist/playlists?browseId=UCX1')
  })
})

describe('fetchCollection', () => {
  const CONTENTS = { browseId: 'VLPL1', summary: '0 songs', tracks: [] }

  it('asks the bridge for a collection by its browse id', async () => {
    const fetchImpl = answer(200, CONTENTS)
    expect(await fetchCollection('VLPL-1_x', fetchImpl)).toEqual({ ok: true, value: CONTENTS })
    expect(fetchImpl).toHaveBeenCalledWith('/api/collection?browseId=VLPL-1_x')
  })

  it('explains why it could not', async () => {
    expect(
      await fetchCollection('VLPL1', answer(503, { error: 'the page did not answer' })),
    ).toEqual({
      ok: false,
      error: 'the page did not answer',
    })
    const unreachable = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    }) as unknown as typeof fetch
    expect(await fetchCollection('VLPL1', unreachable)).toEqual({
      ok: false,
      error: 'Better YouTube Music is not running.',
    })
  })
})

describe('searchYouTubeMusic', () => {
  it('asks the bridge to search, the query encoded', async () => {
    const fetchImpl = answer(200, { tracks: [], collections: [] })
    expect(await searchYouTubeMusic('arch & enemy', fetchImpl)).toEqual({
      ok: true,
      value: { tracks: [], collections: [] },
    })
    expect(fetchImpl).toHaveBeenCalledWith('/api/search?q=arch%20%26%20enemy')
  })
})

describe('fetchNowPlaying', () => {
  it('asks the bridge about a song by its video id', async () => {
    const fetchImpl = answer(200, { videoId: 'v' })
    expect(await fetchNowPlaying('h5nDeMvPJZE', fetchImpl)).toEqual({
      ok: true,
      value: { videoId: 'v' },
    })
    expect(fetchImpl).toHaveBeenCalledWith('/api/now-playing?videoId=h5nDeMvPJZE')
  })
})

describe('fetchLyrics', () => {
  it('reads the words, none on a 404, and explains a failure', async () => {
    const lyrics = { text: 'Words', source: 'Source: LRCLIB', lines: null }
    const fetchImpl = answer(200, lyrics)
    expect(await fetchLyrics('h5nDeMvPJZE', fetchImpl)).toEqual({ ok: true, value: lyrics })
    expect(fetchImpl).toHaveBeenCalledWith('/api/lyrics?videoId=h5nDeMvPJZE')
    expect(await fetchLyrics('v', answer(404, { error: 'none' }))).toEqual({
      ok: true,
      value: null,
    })
    expect(await fetchLyrics('v', answer(503, { error: 'no port' }))).toEqual({
      ok: false,
      error: 'no port',
    })
    const unreachable = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    }) as unknown as typeof fetch
    expect(await fetchLyrics('v', unreachable)).toEqual({
      ok: false,
      error: 'Better YouTube Music is not running.',
    })
  })
})
