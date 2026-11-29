import { readFile } from 'node:fs/promises'
import { type IncomingMessage, type Server, type ServerResponse, createServer } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'
import { WebSocketServer } from 'ws'
import {
  type PearClient,
  type PearFailure,
  collectionKindOf,
  isNameBrowseId,
  isVideoId,
  parseSearch,
  parseSearchCollections,
} from '@better-youtube-music/pear'
import type { SearchResults } from '@better-youtube-music/contracts'
import type { ArtistReader } from './artist-reader.ts'
import type { PlaylistIndex } from './playlist-index.ts'
import type { CollectionReader } from './collection-reader.ts'
import type { CommandRunner } from './command-runner.ts'
import type { NowPlayingReader } from './now-playing-reader.ts'
import { parseCommand } from './commands.ts'
import type { Log } from '@better-youtube-music/log'
import type { WallState } from './wall-state.ts'

export type BridgeServerOptions = {
  readonly state: WallState
  readonly client: PearClient
  readonly runner: Pick<CommandRunner, 'run'>
  readonly collections: Pick<CollectionReader, 'read'>
  readonly artists: ArtistReader
  readonly playlistIndex: Pick<PlaylistIndex, 'playlistsOf'>
  readonly nowPlaying: NowPlayingReader
  /** The built panels (`apps/panels/dist`). */
  readonly panelsDir: string
  /** Host headers we answer to; anything else is a DNS-rebinding attempt and gets a 421. */
  readonly allowedHosts: ReadonlySet<string>
  readonly log: Log
}

/** A command body is a few dozen bytes; anything near this is not a panel talking. */
export const MAX_BODY_BYTES = 4_096
export const MAX_QUERY_LENGTH = 200
/** An artist's YouTube Music page; an album is the other kind of name. */
const ARTIST_PAGE_PREFIX = 'UC'

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
}

const json = (response: ServerResponse, status: number, body: unknown): void => {
  response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
  response.end(JSON.stringify(body))
}

/** Pear being down is a 503 the panels explain; any other Pear failure is a 502. */
const pearFailure = (response: ServerResponse, failure: PearFailure): void =>
  json(response, failure.reason === 'offline' ? 503 : 502, {
    error: failure.detail,
    reason: failure.reason,
  })

const readBody = (request: IncomingMessage): Promise<string | null> =>
  new Promise((resolve) => {
    const chunks: Buffer[] = []
    let size = 0
    request.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        resolve(null)
        request.destroy()
        return
      }
      chunks.push(chunk)
    })
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    request.on('error', () => resolve(null))
  })

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/** Same-origin only: a page elsewhere in the browser must not drive the wall. */
const isSameOrigin = (request: IncomingMessage): boolean => {
  const origin = request.headers.origin
  return origin === undefined || origin === `http://${hostOf(request)}`
}

const hostOf = (request: IncomingMessage): string => request.headers.host ?? ''

/** Always set on a request a server received; only client-side messages lack it. */
const targetOf = (request: IncomingMessage): string => request.url as string

export type BridgeServer = {
  readonly server: Server
  /** Ends every panel socket and connection, then stops listening: an open socket would hold the close forever. */
  readonly close: () => Promise<void>
}

export const createBridgeServer = ({
  state,
  client,
  runner,
  collections,
  artists,
  playlistIndex,
  nowPlaying,
  panelsDir,
  allowedHosts,
  log,
}: BridgeServerOptions): BridgeServer => {
  const handleCommand = async (
    request: IncomingMessage,
    response: ServerResponse,
  ): Promise<void> => {
    const text = await readBody(request)
    if (text === null) return json(response, 413, { error: 'body too large' })
    const parsed = parseCommand(parseJson(text))
    if (!parsed.ok) {
      log('command.rejected', { error: parsed.error })
      return json(response, 400, { error: parsed.error })
    }
    const outcome = await runner.run(parsed.command)
    if (!outcome.ok) {
      return json(response, outcome.status, {
        error: outcome.error,
        ...(outcome.reason === undefined ? {} : { reason: outcome.reason }),
      })
    }
    response.writeHead(204).end()
  }

  const handleSearch = async (url: URL, response: ServerResponse): Promise<void> => {
    const query = (url.searchParams.get('q') ?? '').trim()
    if (query === '' || query.length > MAX_QUERY_LENGTH) {
      return json(response, 400, { error: `q must be 1 to ${MAX_QUERY_LENGTH} characters` })
    }
    const result = await client.call('POST', '/search', { query })
    if (!result.ok) {
      log('search.failed', { reason: result.reason, detail: result.detail })
      return pearFailure(response, result)
    }
    const results: SearchResults = {
      tracks: parseSearch(result.value),
      collections: parseSearchCollections(result.value),
    }
    log('search.done', { tracks: results.tracks.length, collections: results.collections.length })
    json(response, 200, results)
  }

  /** A collection's contents, read from YouTube Music's page; a failure is a 503 the panel explains. */
  const handleCollection = async (url: URL, response: ServerResponse): Promise<void> => {
    const browseId = url.searchParams.get('browseId')
    if (collectionKindOf(browseId) === null)
      return json(response, 400, { error: 'browseId is not a playlist, artist or album' })
    const read = await collections.read(browseId as string)
    if (!read.ok) return json(response, 503, { error: read.detail, reason: read.reason })
    json(response, 200, read.value.contents)
  }

  /** An artist's page, read from YouTube Music's page; only the asking panel sees it. */
  const handleArtist = async (url: URL, response: ServerResponse): Promise<void> => {
    const browseId = url.searchParams.get('browseId')
    if (!isNameBrowseId(browseId) || !browseId.startsWith(ARTIST_PAGE_PREFIX))
      return json(response, 400, { error: 'browseId is not an artist’s page' })
    const read = await artists.read(browseId)
    if (!read.ok) return json(response, 503, { error: read.detail, reason: read.reason })
    json(response, 200, read.value)
  }

  /** The library's playlists holding an artist's songs, as far as the index has read. */
  const handleArtistPlaylists = (url: URL, response: ServerResponse): void => {
    const browseId = url.searchParams.get('browseId')
    if (!isNameBrowseId(browseId) || !browseId.startsWith(ARTIST_PAGE_PREFIX))
      return json(response, 400, { error: 'browseId is not an artist’s page' })
    json(response, 200, playlistIndex.playlistsOf(browseId))
  }

  /** What YouTube Music tells about a song; only the asking panel sees it. */
  const handleNowPlaying = async (url: URL, response: ServerResponse): Promise<void> => {
    const videoId = url.searchParams.get('videoId')
    if (!isVideoId(videoId)) return json(response, 400, { error: 'videoId is not a video id' })
    const read = await nowPlaying.read(videoId)
    if (!read.ok) return json(response, 503, { error: read.detail, reason: read.reason })
    json(response, 200, read.value)
  }

  /** A song's words; 404 when no source has them. */
  const handleLyrics = async (url: URL, response: ServerResponse): Promise<void> => {
    const videoId = url.searchParams.get('videoId')
    if (!isVideoId(videoId)) return json(response, 400, { error: 'videoId is not a video id' })
    const read = await nowPlaying.lyrics(videoId)
    if (!read.ok) return json(response, 503, { error: read.detail, reason: read.reason })
    if (read.value === null) return json(response, 404, { error: 'No lyrics found for this song.' })
    json(response, 200, read.value)
  }

  const serveFile = async (pathname: string, response: ServerResponse): Promise<void> => {
    const relative = normalize(decodeURIComponent(pathname)).replace(/^([/\\])+/u, '')
    const isAsset = relative !== '' && !relative.split(sep).includes('..')
    const file = isAsset ? join(panelsDir, relative) : join(panelsDir, 'index.html')
    const body = await readFile(file).catch(() => null)
    if (body !== null) {
      const immutable = relative.startsWith(`assets${sep}`)
      response.writeHead(200, {
        'content-type': CONTENT_TYPES[extname(file)] ?? 'application/octet-stream',
        'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
      })
      response.end(body)
      return
    }
    // A panel route (`/queue`) or a missing asset: the SPA decides.
    const index = await readFile(join(panelsDir, 'index.html')).catch(() => null)
    if (index === null) {
      log('panels.missing', { dir: panelsDir })
      return json(response, 500, { error: 'panels are not built: run yarn build' })
    }
    response.writeHead(200, { 'content-type': CONTENT_TYPES['.html'], 'cache-control': 'no-cache' })
    response.end(index)
  }

  const server = createServer((request, response) => {
    if (!allowedHosts.has(hostOf(request))) {
      log('request.rejected.host', { host: hostOf(request) })
      return json(response, 421, { error: 'unknown host' })
    }
    const url = new URL(targetOf(request), 'http://bridge')
    const route = `${request.method} ${url.pathname}`
    // How many panels are connected: where windows are placed by hand, restore opens the Panel only when none is.
    if (route === 'GET /api/health')
      return json(response, 200, { ok: true, panels: sockets.clients.size })
    if (route === 'POST /api/commands') {
      if (!isSameOrigin(request)) return json(response, 403, { error: 'cross-origin' })
      return void handleCommand(request, response)
    }
    if (route === 'GET /api/search') return void handleSearch(url, response)
    if (route === 'GET /api/collection') return void handleCollection(url, response)
    if (route === 'GET /api/artist') return void handleArtist(url, response)
    if (route === 'GET /api/artist/playlists') return handleArtistPlaylists(url, response)
    if (route === 'GET /api/now-playing') return void handleNowPlaying(url, response)
    if (route === 'GET /api/lyrics') return void handleLyrics(url, response)
    if (url.pathname.startsWith('/api/')) return json(response, 404, { error: 'no such route' })
    if (request.method !== 'GET') return json(response, 405, { error: 'method not allowed' })
    return void serveFile(url.pathname, response)
  })

  const sockets = new WebSocketServer({ noServer: true })
  server.on('upgrade', (request, socket, head) => {
    const isWall = new URL(targetOf(request), 'http://bridge').pathname === '/ws'
    if (!isWall || !allowedHosts.has(hostOf(request)) || !isSameOrigin(request)) {
      log('socket.rejected', { url: targetOf(request), origin: request.headers.origin ?? '' })
      socket.end('HTTP/1.1 403 Forbidden\r\n\r\n')
      return
    }
    sockets.handleUpgrade(request, socket, head, (panel) => {
      state.snapshot().forEach((message) => panel.send(JSON.stringify(message)))
      const unsubscribe = state.subscribe((message) => panel.send(JSON.stringify(message)))
      panel.on('close', unsubscribe)
    })
  })
  const close = (): Promise<void> =>
    new Promise((resolve) => {
      sockets.clients.forEach((panel) => panel.terminate())
      sockets.close()
      server.close(() => resolve())
      server.closeAllConnections()
    })
  return { server, close }
}
