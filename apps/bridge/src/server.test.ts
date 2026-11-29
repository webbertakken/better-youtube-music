import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { request } from 'node:http'
import { type AddressInfo, connect } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { WebSocket } from 'ws'
import type { BridgeMessage, SearchResults } from '@better-youtube-music/contracts'
import type { HttpMethod, PearClient, PearResult } from '@better-youtube-music/pear'
import searchArchEnemy from '../../../packages/pear/src/fixtures/search-arch-enemy.json' with { type: 'json' }
import type { CollectionRead } from './collection-reader.ts'
import type { ArtistRead } from './artist-reader.ts'
import type { ArtistPlaylists } from '@better-youtube-music/contracts'
import type { LyricsRead, NowPlayingRead } from './now-playing-reader.ts'
import { createCommandRunner } from './command-runner.ts'
import { MAX_BODY_BYTES, createBridgeServer } from './server.ts'
import { createWallState } from './wall-state.ts'

type Harness = Awaited<ReturnType<typeof start>>

const start = async (options: { panels?: boolean } = {}) => {
  const panelsDir = await mkdtemp(join(tmpdir(), 'better-youtube-music-panels-'))
  if (options.panels !== false) {
    await mkdir(join(panelsDir, 'assets'))
    await writeFile(join(panelsDir, 'index.html'), '<!doctype html><title>wall</title>')
    await writeFile(join(panelsDir, 'assets', 'app.js'), 'console.log(1)')
    await writeFile(join(panelsDir, 'favicon.svg'), '<svg/>')
    await writeFile(join(panelsDir, 'blob.bin'), 'x')
  }
  const calls: { method: HttpMethod; path: string; body: unknown }[] = []
  const answers = new Map<string, PearResult<unknown>>()
  const client: PearClient = {
    call: async (method, path, body) => {
      calls.push({ method, path, body })
      return answers.get(path) ?? { ok: true, value: null }
    },
    token: async () => ({ ok: true, value: 't' }),
    forgetToken: () => undefined,
  }
  const refreshed: string[] = []
  const logs: string[] = []
  const state = createWallState()
  const allowedHosts = new Set<string>()
  const collectionReads = new Map<string, CollectionRead>()
  const songReads = new Map<string, NowPlayingRead>()
  const lyricsReads = new Map<string, LyricsRead>()
  const artistReads = new Map<string, ArtistRead>()
  const artistPlaylists = new Map<string, ArtistPlaylists>()
  const collections = {
    read: async (browseId: string): Promise<CollectionRead> =>
      collectionReads.get(browseId) ?? { ok: false, reason: 'unavailable', detail: 'no port' },
  }
  const { server, close } = createBridgeServer({
    state,
    client,
    runner: createCommandRunner({
      client,
      page: { evaluate: async () => ({ ok: true, value: true }), close: () => undefined },
      collections,
      pearWindow: { showAt: async () => true },
      state,
      link: {
        refreshQueue: async () => void refreshed.push('queue'),
        refreshLikeState: async () => void refreshed.push('like'),
        refreshPosition: async () => void refreshed.push('position'),
      },
      settings: { save: async () => ({ ok: true }) },
      restorer: { request: async () => undefined },
      cinema: { toggle: async () => ({ ok: true }), hide: async () => ({ ok: true }) },
      hidden: { change: async () => undefined },
      log: (event) => logs.push(event),
    }),
    collections,
    artists: {
      read: async (browseId: string): Promise<ArtistRead> =>
        artistReads.get(browseId) ?? { ok: false, reason: 'unavailable', detail: 'no port' },
    },
    playlistIndex: {
      playlistsOf: (browseId: string): ArtistPlaylists =>
        artistPlaylists.get(browseId) ?? { browseIds: [], read: 0, total: 0 },
    },
    nowPlaying: {
      read: async (videoId: string): Promise<NowPlayingRead> =>
        songReads.get(videoId) ?? { ok: false, reason: 'unavailable', detail: 'no port' },
      lyrics: async (videoId: string): Promise<LyricsRead> =>
        lyricsReads.get(videoId) ?? { ok: false, reason: 'unavailable', detail: 'no port' },
    },
    panelsDir,
    allowedHosts,
    log: (event) => logs.push(event),
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  const host = `127.0.0.1:${port}`
  allowedHosts.add(host)
  const base = `http://${host}`
  return {
    server,
    close,
    base,
    host,
    calls,
    answers,
    refreshed,
    logs,
    state,
    panelsDir,
    collectionReads,
    songReads,
    lyricsReads,
    artistReads,
    artistPlaylists,
  }
}

const post = (base: string, body: string, headers: Record<string, string> = {}) =>
  fetch(`${base}/api/commands`, {
    method: 'POST',
    body,
    headers: { 'content-type': 'application/json', ...headers },
  })

let harness: Harness

beforeEach(async () => {
  harness = await start()
})

afterEach(async () => {
  await harness.close()
  await rm(harness.panelsDir, { recursive: true, force: true })
})

describe('bridge commands', () => {
  it('carries a valid command to Pear and answers 204', async () => {
    const response = await post(harness.base, JSON.stringify({ type: 'seek', seconds: 30 }))
    expect(response.status).toBe(204)
    expect(harness.calls).toEqual([{ method: 'POST', path: '/seek-to', body: { seconds: 30 } }])
    expect(harness.logs).toContain('command.done')
  })

  it('re-reads the queue after a queue command and the like state after a like', async () => {
    await post(harness.base, JSON.stringify({ type: 'enqueue', videoId: 'abc', position: 'next' }))
    await post(harness.base, JSON.stringify({ type: 'like' }))
    expect(harness.refreshed).toEqual(['queue', 'like'])
  })

  it('rejects an invalid command, and a body that is not JSON, with 400', async () => {
    const invalid = await post(harness.base, JSON.stringify({ type: 'volume', volume: 500 }))
    expect(invalid.status).toBe(400)
    expect(await invalid.json()).toEqual({ error: 'volume.volume must be a number from 0 to 100' })
    expect((await post(harness.base, '{')).status).toBe(400)
    expect(harness.calls).toEqual([])
    expect(harness.logs).toContain('command.rejected')
  })

  it('rejects a body that is too large with 413', async () => {
    const response = await post(harness.base, 'x'.repeat(MAX_BODY_BYTES + 1)).catch(() => null)
    expect(response === null || response.status === 413).toBe(true)
  })

  it('gives up on a body the panel abandons halfway', async () => {
    const port = Number(harness.host.split(':')[1])
    const socket = connect(port, '127.0.0.1', () => {
      socket.write(
        `POST /api/commands HTTP/1.1\r\nHost: ${harness.host}\r\nContent-Length: 100\r\n\r\n{"ty`,
      )
      setTimeout(() => socket.destroy(), 20)
    })
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect(harness.calls).toEqual([])
  })

  it('refuses a command from another origin', async () => {
    const response = await post(harness.base, '{"type":"next"}', { origin: 'https://evil.example' })
    expect(response.status).toBe(403)
    expect((await post(harness.base, '{"type":"next"}', { origin: harness.base })).status).toBe(204)
  })

  it('answers 503 when Pear is down and 502 when Pear fails otherwise', async () => {
    harness.answers.set('/next', { ok: false, reason: 'offline', detail: 'ECONNREFUSED' })
    const down = await post(harness.base, '{"type":"next"}')
    expect(down.status).toBe(503)
    expect(await down.json()).toEqual({ error: 'ECONNREFUSED', reason: 'offline' })
    const missing = await post(
      harness.base,
      JSON.stringify({ type: 'play-mix', browseId: 'VLPLnope' }),
    )
    expect(missing.status).toBe(503)
    harness.collectionReads.set('VLPLnomix', {
      ok: true,
      value: {
        contents: {
          browseId: 'VLPLnomix',
          title: '',
          subtitle: '',
          links: [],
          thumbnailUrl: null,
          hasMix: false,
          summary: '',
          tracks: [],
        },
        playlistId: 'PLnomix',
        mix: null,
      },
    })
    const unmixed = await post(
      harness.base,
      JSON.stringify({ type: 'play-mix', browseId: 'VLPLnomix' }),
    )
    expect(unmixed.status).toBe(404)
    expect(await unmixed.json()).toEqual({
      error: 'YouTube Music offers no mix of that collection',
    })
    harness.answers.set('/next', { ok: false, reason: 'http', status: 500, detail: 'boom' })
    expect((await post(harness.base, '{"type":"next"}')).status).toBe(502)
    expect(harness.logs).toContain('command.failed')
  })
})

describe('bridge collection', () => {
  const CONTENTS = {
    browseId: 'MPREb_X1',
    title: 'Record',
    subtitle: 'Album • Band • 2008',
    links: [{ text: 'Band', browseId: 'UCX1' }],
    thumbnailUrl: null,
    hasMix: false,
    summary: '1 song',
    tracks: [
      {
        videoId: 'v1',
        title: 'One',
        subtitle: 'Band',
        links: [{ text: 'Band', browseId: 'UCX1' }],
        durationText: '1:00',
        thumbnailUrl: null,
      },
    ],
  }

  it('answers a collection’s contents, never its list id', async () => {
    harness.collectionReads.set('MPREb_X1', {
      ok: true,
      value: { contents: CONTENTS, playlistId: 'OLAK5uy_P1', mix: null },
    })
    const response = await fetch(`${harness.base}/api/collection?browseId=MPREb_X1`)
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(await response.json()).toEqual(CONTENTS)
  })

  it('refuses what is not a collection with 400, and explains an unread one with 503', async () => {
    for (const query of ['', '?browseId=', '?browseId=FEmusic_home', '?browseId=VL%22x']) {
      const response = await fetch(`${harness.base}/api/collection${query}`)
      expect(response.status).toBe(400)
    }
    const down = await fetch(`${harness.base}/api/collection?browseId=VLPL1`)
    expect(down.status).toBe(503)
    expect(await down.json()).toEqual({ error: 'no port', reason: 'unavailable' })
  })
})

describe('bridge artist', () => {
  const ARTIST = {
    about: {
      browseId: 'UCX1',
      name: 'Nightwish',
      description: null,
      audience: '5.54m monthly audience',
      thumbnailUrl: null,
    },
    songs: [],
    hasMix: false,
    albums: [],
    related: [],
  }

  it('answers an artist’s page (architecture.md: GET /api/artist)', async () => {
    harness.artistReads.set('UCX1', { ok: true, value: ARTIST })
    const response = await fetch(`${harness.base}/api/artist?browseId=UCX1`)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual(ARTIST)
  })

  it('refuses what is no artist’s page with 400, and explains an unread one with 503', async () => {
    for (const query of ['', '?browseId=MPLAUCX1', '?browseId=MPREb_X1', '?browseId=UC%22x']) {
      const response = await fetch(`${harness.base}/api/artist${query}`)
      expect(response.status).toBe(400)
    }
    const down = await fetch(`${harness.base}/api/artist?browseId=UCX2`)
    expect(down.status).toBe(503)
    expect(await down.json()).toEqual({ error: 'no port', reason: 'unavailable' })
  })
})

describe('bridge artist playlists', () => {
  it('answers the playlists holding an artist, as far as the index has read', async () => {
    harness.artistPlaylists.set('UCX1', { browseIds: ['VLPL1'], read: 3, total: 9 })
    const response = await fetch(`${harness.base}/api/artist/playlists?browseId=UCX1`)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ browseIds: ['VLPL1'], read: 3, total: 9 })
    const none = await fetch(`${harness.base}/api/artist/playlists?browseId=UCX2`)
    expect(await none.json()).toEqual({ browseIds: [], read: 0, total: 0 })
  })

  it('refuses what is no artist’s page with 400', async () => {
    for (const query of ['', '?browseId=MPLAUCX1', '?browseId=VLPL1']) {
      const response = await fetch(`${harness.base}/api/artist/playlists${query}`)
      expect(response.status).toBe(400)
    }
  })
})

describe('bridge now playing', () => {
  const ABOUT = {
    videoId: 'LYFdsz622wA',
    kind: 'song' as const,
    title: 'Stargazers',
    artists: 'Nightwish',
    artistLinks: [],
    year: '1998',
    stats: null,
    artworkUrl: null,
    album: null,
    artist: null,
    story: null,
  }

  it('answers what YouTube Music tells about a song', async () => {
    harness.songReads.set('LYFdsz622wA', { ok: true, value: ABOUT })
    const response = await fetch(`${harness.base}/api/now-playing?videoId=LYFdsz622wA`)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual(ABOUT)
  })

  it('refuses what is not a video id with 400, and explains an unread song with 503', async () => {
    for (const query of ['', '?videoId=', '?videoId=x%22y']) {
      expect((await fetch(`${harness.base}/api/now-playing${query}`)).status).toBe(400)
    }
    const down = await fetch(`${harness.base}/api/now-playing?videoId=h5nDeMvPJZE`)
    expect(down.status).toBe(503)
    expect(await down.json()).toEqual({ error: 'no port', reason: 'unavailable' })
  })
})

describe('bridge lyrics', () => {
  it('answers a song’s words, 404 when none are found, 400 for no video id, 503 when unread', async () => {
    const lyrics = { text: 'A grand oasis', source: 'Source: Musixmatch', lines: null }
    harness.lyricsReads.set('LYFdsz622wA', { ok: true, value: lyrics })
    harness.lyricsReads.set('h5nDeMvPJZE', { ok: true, value: null })
    const found = await fetch(`${harness.base}/api/lyrics?videoId=LYFdsz622wA`)
    expect(found.status).toBe(200)
    expect(await found.json()).toEqual(lyrics)
    const none = await fetch(`${harness.base}/api/lyrics?videoId=h5nDeMvPJZE`)
    expect(none.status).toBe(404)
    expect(await none.json()).toEqual({ error: 'No lyrics found for this song.' })
    expect((await fetch(`${harness.base}/api/lyrics?videoId=x%22y`)).status).toBe(400)
    expect((await fetch(`${harness.base}/api/lyrics?videoId=aaaaaaaaaaa`)).status).toBe(503)
  })
})

describe('bridge search', () => {
  it('searches Pear and answers lean songs and collections', async () => {
    harness.answers.set('/search', { ok: true, value: searchArchEnemy })
    const response = await fetch(
      `${harness.base}/api/search?q=${encodeURIComponent(' arch enemy ')}`,
    )
    expect(response.status).toBe(200)
    const { tracks, collections } = (await response.json()) as SearchResults
    expect(tracks[0]?.videoId).toBe('h5nDeMvPJZE')
    expect(collections.map((each) => each.title)).toContain('Deceivers')
    expect(harness.calls).toEqual([
      { method: 'POST', path: '/search', body: { query: 'arch enemy' } },
    ])
  })

  it('rejects an empty or overlong query', async () => {
    expect((await fetch(`${harness.base}/api/search?q=%20`)).status).toBe(400)
    expect((await fetch(`${harness.base}/api/search`)).status).toBe(400)
    expect((await fetch(`${harness.base}/api/search?q=${'a'.repeat(201)}`)).status).toBe(400)
  })

  it('answers 503 when Pear is down', async () => {
    harness.answers.set('/search', { ok: false, reason: 'offline', detail: 'down' })
    expect((await fetch(`${harness.base}/api/search?q=x`)).status).toBe(503)
    harness.answers.set('/search', { ok: false, reason: 'http', status: 500, detail: 'boom' })
    expect((await fetch(`${harness.base}/api/search?q=x`)).status).toBe(502)
    expect(harness.logs).toContain('search.failed')
  })
})

describe('bridge routing', () => {
  it('answers health, and 404 for unknown API routes', async () => {
    expect(await (await fetch(`${harness.base}/api/health`)).json()).toEqual({
      ok: true,
      panels: 0,
    })
    expect((await fetch(`${harness.base}/api/nope`)).status).toBe(404)
  })

  it('refuses a request for another host (DNS rebinding)', async () => {
    const status = await new Promise((resolve) => {
      const port = Number(harness.host.split(':')[1])
      request(
        { host: '127.0.0.1', port, path: '/api/health', headers: { host: 'evil.example' } },
        (response) => {
          response.resume()
          resolve(response.statusCode)
        },
      ).end()
    })
    expect(status).toBe(421)
    const hostless = await new Promise((resolve) => {
      const port = Number(harness.host.split(':')[1])
      const socket = connect(port, '127.0.0.1', () =>
        socket.end('GET /api/health HTTP/1.0\r\n\r\n'),
      )
      let text = ''
      socket.on('data', (chunk) => (text += String(chunk)))
      socket.on('end', () => resolve(text.split(' ')[1]))
    })
    expect(hostless).toBe('421')
    expect(harness.logs).toContain('request.rejected.host')
  })

  it('serves the panels: index for routes, assets immutable, other files fresh', async () => {
    const index = await fetch(`${harness.base}/`)
    expect(index.headers.get('content-type')).toBe('text/html; charset=utf-8')
    expect(index.headers.get('cache-control')).toBe('no-cache')
    expect(await (await fetch(`${harness.base}/queue`)).text()).toContain('<title>wall</title>')
    const asset = await fetch(`${harness.base}/assets/app.js`)
    expect(asset.headers.get('cache-control')).toBe('public, max-age=31536000, immutable')
    expect(asset.headers.get('content-type')).toBe('text/javascript; charset=utf-8')
    expect((await fetch(`${harness.base}/favicon.svg`)).headers.get('cache-control')).toBe(
      'no-cache',
    )
    expect((await fetch(`${harness.base}/blob.bin`)).headers.get('content-type')).toBe(
      'application/octet-stream',
    )
  })

  it('never serves a file outside the panels', async () => {
    const response = await fetch(`${harness.base}/%2e%2e/%2e%2e/etc/passwd`)
    expect(await response.text()).toContain('<title>wall</title>')
  })

  it('refuses other methods on panel routes', async () => {
    expect((await fetch(`${harness.base}/queue`, { method: 'DELETE' })).status).toBe(405)
  })
})

describe('bridge without built panels', () => {
  it('says the panels are not built', async () => {
    const bare = await start({ panels: false })
    const response = await fetch(`${bare.base}/queue`)
    expect(response.status).toBe(500)
    expect(bare.logs).toContain('panels.missing')
    await bare.close()
  })
})

const open = (url: string, headers: Record<string, string> = {}) => new WebSocket(url, { headers })

describe('bridge socket', () => {
  it('counts the connected panels in health, as restore asks when windows are placed by hand', async () => {
    const health = async (): Promise<unknown> => (await fetch(`${harness.base}/api/health`)).json()
    const panel = open(`ws://${harness.host}/ws`)
    await new Promise((resolve) => panel.once('open', resolve))
    expect(await health()).toEqual({ ok: true, panels: 1 })
    panel.close()
    await new Promise((resolve) => panel.once('close', resolve))
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(await health()).toEqual({ ok: true, panels: 0 })
  })

  it('sends a snapshot, then every change, until the panel leaves', async () => {
    const panel = open(`ws://${harness.host}/ws`)
    const heard: BridgeMessage[] = []
    panel.on('message', (data) => heard.push(JSON.parse(String(data)) as BridgeMessage))
    await new Promise((resolve) => panel.once('open', resolve))
    await new Promise((resolve) => setTimeout(resolve, 20))
    harness.state.setPear('online')
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(heard.map((message) => message.type)).toEqual([
      'pear',
      'player',
      'queue',
      'library',
      'pins',
      'settings',
      'screens',
      'panel-visibility',
      'hidden',
      'placement',
      'pear',
    ])
    panel.close()
    await new Promise((resolve) => panel.once('close', resolve))
    await new Promise((resolve) => setTimeout(resolve, 20))
    harness.state.setPear('offline')
  })

  it('closes promptly even while a panel is connected', async () => {
    const panel = open(`ws://${harness.host}/ws`)
    await new Promise((resolve) => panel.once('open', resolve))
    const closed = new Promise<number>((resolve) => panel.once('close', resolve))
    await harness.close()
    expect(await closed).toBe(1006)
    harness = await start()
  })

  it('refuses another path or another origin', async () => {
    for (const [path, headers] of [
      ['/other', {}],
      ['/ws', { origin: 'https://evil.example' }],
    ] as const) {
      const panel = open(`ws://${harness.host}${path}`, headers)
      const outcome = await new Promise((resolve) => {
        panel.once('open', () => resolve('open'))
        panel.once('error', () => resolve('refused'))
      })
      expect(outcome).toBe('refused')
    }
    expect(harness.logs).toContain('socket.rejected')
  })
})
