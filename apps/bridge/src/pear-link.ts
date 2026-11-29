import type { Collection, CollectionKind } from '@better-youtube-music/contracts'
import {
  AUTOPLAY_SCRIPT,
  LIBRARY_BROWSE_IDS,
  LIBRARY_SCRIPT,
  PLAYBACK_SCRIPT,
  RECENTLY_SAVED_OPTION,
  MAX_LIBRARY_PAGES,
  PEAR_SOCKET_URL,
  type Json,
  type PearClient,
  applyPearEvent,
  asLikeState,
  at,
  browseScript,
  continuationScript,
  libraryContinuation,
  librarySortMenu,
  parseAutoplay,
  parseAutoplayEnabled,
  parseLibrary,
  parsePearEvent,
  parsePlayback,
  parseQueue,
} from '@better-youtube-music/pear'
import type { PearPage } from './pear-page.ts'
import { refreshPins } from './pins.ts'
import type { Log } from '@better-youtube-music/log'
import type { WallState } from './wall-state.ts'

/** The part of a WebSocket the link uses; the global `WebSocket` fits it. */
export type PearSocket = {
  onopen: (() => void) | null
  onmessage: ((event: { readonly data: unknown }) => void) | null
  onclose: ((event: { readonly code: number; readonly reason: string }) => void) | null
  onerror: (() => void) | null
  close: () => void
}

export type PearLinkOptions = {
  readonly client: PearClient
  readonly state: WallState
  readonly page: PearPage
  readonly openSocket: (url: string) => PearSocket
  readonly log: Log
}

/** Pear may be down for a while; try again this often. */
export const RECONNECT_MS = 2_000
/** Pear has no queue event: read the queue this often to catch edits made in Pear itself. */
export const QUEUE_POLL_MS = 5_000
/** The page's video is read this often: the panels run their own clock in between (karaoke lyrics). */
export const POSITION_POLL_MS = 1_000
/** Playlists change rarely: read the library this often, and whenever Pear comes back. */
export const LIBRARY_REFRESH_MS = 10 * 60_000

export type PearLink = {
  readonly start: () => void
  readonly stop: () => void
  readonly refreshQueue: () => Promise<void>
  readonly refreshLikeState: () => Promise<void>
  readonly refreshLibrary: () => Promise<void>
  /** Reads where the video is and whether it plays, from the page: Pear's own position stalls. */
  readonly refreshPosition: () => Promise<void>
}

/** Keeps the wall state in step with Pear: one socket, reconnecting, plus a queue poll. */
export const createPearLink = ({
  client,
  state,
  page,
  openSocket,
  log,
}: PearLinkOptions): PearLink => {
  let socket: PearSocket | null = null
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null
  let pollTimer: ReturnType<typeof setInterval> | null = null
  let positionTimer: ReturnType<typeof setInterval> | null = null
  let readingPosition = false
  let positionFailing = false

  const refreshPosition = async (): Promise<void> => {
    if (readingPosition) return
    readingPosition = true
    const result = await page.evaluate(PLAYBACK_SCRIPT)
    readingPosition = false
    if (!result.ok) {
      if (!positionFailing)
        log('position.read.failed', { reason: result.reason, detail: result.detail })
      positionFailing = true
      return
    }
    positionFailing = false
    const playback = parsePlayback(result.value as Json)
    if (playback !== null) state.setPlayer({ ...state.player(), ...playback })
  }
  let libraryTimer: ReturnType<typeof setInterval> | null = null
  let autoplayFailing = false
  let stopped = false

  const refreshQueue = async (): Promise<void> => {
    const result = await client.call('GET', '/queue')
    if (!result.ok) {
      log('queue.read.failed', { reason: result.reason, detail: result.detail })
      return
    }
    const autoplay = await page.evaluate(AUTOPLAY_SCRIPT)
    // Logged when it starts failing, not every poll.
    if (!autoplay.ok && !autoplayFailing)
      log('autoplay.read.failed', { reason: autoplay.reason, detail: autoplay.detail })
    autoplayFailing = !autoplay.ok
    state.setQueue({
      ...parseQueue(result.value),
      autoplay: autoplay.ok ? parseAutoplay(autoplay.value) : [],
      autoplayEnabled: autoplay.ok ? parseAutoplayEnabled(autoplay.value) : null,
    })
  }

  /** A shelf's first page and its continuations, up to the cap; a failing page ends it with what it has. */
  const readPages = async (kind: CollectionKind, first: Json): Promise<Json[]> => {
    const pages: Json[] = [first]
    let token = libraryContinuation(first)
    while (token !== null && pages.length < MAX_LIBRARY_PAGES) {
      const next = await page.evaluate(continuationScript(token))
      if (!next.ok) {
        log('library.page.failed', {
          kind,
          page: pages.length + 1,
          reason: next.reason,
          detail: next.detail,
        })
        return pages
      }
      pages.push(next.value)
      token = libraryContinuation(next.value)
    }
    if (token !== null) log('library.capped', { kind, pages: pages.length })
    return pages
  }

  /**
   * A shelf in "Recently saved" order, newest first. Asking for an order saves it as the operator's YouTube Music
   * preference, so the order the shelf answered in is asked for again right after: the preference ends as it was.
   */
  const readRecentlySaved = async (kind: CollectionKind, first: Json): Promise<Json[]> => {
    const menu = librarySortMenu(first)
    const recent = menu.options[RECENTLY_SAVED_OPTION]
    if (recent === undefined) {
      log('library.sort.missing', { kind })
      return readPages(kind, first)
    }
    if (menu.selected === recent.title) return readPages(kind, first)
    const reordered = await page.evaluate(continuationScript(recent.token))
    if (!reordered.ok) {
      log('library.sort.failed', { kind, reason: reordered.reason, detail: reordered.detail })
      return readPages(kind, first)
    }
    const pages = await readPages(kind, reordered.value)
    const previous = menu.options.find((option) => option.title === menu.selected)
    if (previous === undefined) {
      log('library.sort.restore.missing', { kind, order: String(menu.selected) })
      return pages
    }
    const restored = await page.evaluate(continuationScript(previous.token))
    log(restored.ok ? 'library.sort.restored' : 'library.sort.restore.failed', {
      kind,
      order: previous.title,
    })
    return pages
  }

  /** The artists or albums shelf; null when its first page fails, so the last one read stays. */
  const readShelf = async (kind: 'artist' | 'album'): Promise<Collection[] | null> => {
    const first = await page.evaluate(browseScript(LIBRARY_BROWSE_IDS[kind]))
    if (!first.ok) {
      log('library.shelf.failed', { kind, reason: first.reason, detail: first.detail })
      return null
    }
    return parseLibrary(kind, await readRecentlySaved(kind, first.value))
  }

  const readLibrary = async (): Promise<void> => {
    const first = await page.evaluate(LIBRARY_SCRIPT)
    if (!first.ok) {
      log('library.read.failed', { reason: first.reason, detail: first.detail })
      state.setLibrary({ ...state.library(), status: 'unavailable' })
      return
    }
    if (at(first.value, 'signedIn') !== true) {
      log('library.signed-out')
      state.setLibrary({ status: 'signed-out', playlists: [], artists: [], albums: [] })
      return
    }
    const playlists = parseLibrary(
      'playlist',
      await readRecentlySaved('playlist', at(first.value, 'page')),
    )
    const artists = (await readShelf('artist')) ?? state.library().artists
    const albums = (await readShelf('album')) ?? state.library().albums
    log('library.read', {
      playlists: playlists.length,
      artists: artists.length,
      albums: albums.length,
    })
    state.setLibrary({ status: 'ready', playlists, artists, albums })
    state.setPins(refreshPins(state.pins(), [...playlists, ...artists, ...albums]))
  }

  let libraryReading: Promise<void> | null = null

  /** One read at a time: a refresh asked for while one runs (a poll, Pear coming back) joins it. */
  const refreshLibrary = (): Promise<void> => {
    libraryReading ??= readLibrary().finally(() => {
      libraryReading = null
    })
    return libraryReading
  }

  const refreshLikeState = async (): Promise<void> => {
    const result = await client.call('GET', '/like-state')
    if (!result.ok) {
      log('like.read.failed', { reason: result.reason, detail: result.detail })
      return
    }
    const likeState = asLikeState(at(result.value, 'state')) ?? 'INDIFFERENT'
    state.setPlayer({ ...state.player(), likeState })
  }

  const scheduleReconnect = (): void => {
    if (stopped || reconnectTimer !== null) return
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null
      void connect()
    }, RECONNECT_MS)
  }

  const goOffline = (): void => {
    socket = null
    if (pollTimer !== null) clearInterval(pollTimer)
    if (positionTimer !== null) clearInterval(positionTimer)
    if (libraryTimer !== null) clearInterval(libraryTimer)
    pollTimer = null
    positionTimer = null
    libraryTimer = null
    state.setPear('offline')
    scheduleReconnect()
  }

  const connect = async (): Promise<void> => {
    const token = await client.token()
    if (stopped) return
    if (!token.ok) {
      log('pear.connect.failed', { reason: token.reason, detail: token.detail })
      goOffline()
      return
    }
    const opened = openSocket(`${PEAR_SOCKET_URL}?token=${encodeURIComponent(token.value)}`)
    socket = opened
    opened.onopen = () => {
      log('pear.online')
      state.setPear('online')
      void refreshQueue()
      void refreshLikeState()
      void refreshLibrary()
      pollTimer = setInterval(() => {
        void refreshQueue()
        // Until the library is read, look again every poll: a sign-in shows within seconds.
        if (state.library().status !== 'ready') void refreshLibrary()
      }, QUEUE_POLL_MS)
      libraryTimer = setInterval(() => void refreshLibrary(), LIBRARY_REFRESH_MS)
      positionTimer = setInterval(() => void refreshPosition(), POSITION_POLL_MS)
    }
    opened.onmessage = ({ data }) => {
      const event = typeof data === 'string' ? parsePearEvent(data) : null
      if (event === null) return
      state.setPlayer(applyPearEvent(state.player(), event))
      if (event.kind === 'song-changed') {
        void refreshQueue()
        void refreshLikeState()
      }
    }
    opened.onerror = () => {
      log('pear.socket.error')
    }
    opened.onclose = ({ code, reason }) => {
      log('pear.offline', { code, reason })
      // Pear closes with 1008 when it no longer accepts the token (a new secret): fetch another.
      client.forgetToken()
      goOffline()
    }
  }

  return {
    start: () => {
      stopped = false
      void connect()
    },
    stop: () => {
      stopped = true
      if (reconnectTimer !== null) clearTimeout(reconnectTimer)
      if (pollTimer !== null) clearInterval(pollTimer)
      if (positionTimer !== null) clearInterval(positionTimer)
      if (libraryTimer !== null) clearInterval(libraryTimer)
      reconnectTimer = null
      pollTimer = null
      positionTimer = null
      libraryTimer = null
      socket?.close()
      page.close()
    },
    refreshQueue,
    refreshLikeState,
    refreshLibrary,
    refreshPosition,
  }
}
