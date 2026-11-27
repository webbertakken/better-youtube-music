import {
  PEAR_SOCKET_URL,
  type PearClient,
  applyPearEvent,
  asLikeState,
  at,
  parsePearEvent,
  parseQueue,
} from '@music-wall/pear'
import type { Log } from '@music-wall/log'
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
  readonly openSocket: (url: string) => PearSocket
  readonly log: Log
}

/** Pear may be down for a while; try again this often. */
export const RECONNECT_MS = 2_000
/** Pear has no queue event: read the queue this often to catch edits made in Pear itself. */
export const QUEUE_POLL_MS = 5_000

export type PearLink = {
  readonly start: () => void
  readonly stop: () => void
  readonly refreshQueue: () => Promise<void>
  readonly refreshLikeState: () => Promise<void>
}

/** Keeps the wall state in step with Pear: one socket, reconnecting, plus a queue poll. */
export const createPearLink = ({ client, state, openSocket, log }: PearLinkOptions): PearLink => {
  let socket: PearSocket | null = null
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null
  let pollTimer: ReturnType<typeof setInterval> | null = null
  let stopped = false

  const refreshQueue = async (): Promise<void> => {
    const result = await client.call('GET', '/queue')
    if (!result.ok) {
      log('queue.read.failed', { reason: result.reason, detail: result.detail })
      return
    }
    state.setQueue(parseQueue(result.value))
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
    pollTimer = null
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
      pollTimer = setInterval(() => void refreshQueue(), QUEUE_POLL_MS)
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
      reconnectTimer = null
      pollTimer = null
      socket?.close()
    },
    refreshQueue,
    refreshLikeState,
  }
}
