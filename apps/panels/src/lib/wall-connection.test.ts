import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { IDLE_PLAYER } from '@better-youtube-music/contracts'
import {
  type PanelSocket,
  RECONNECT_MS,
  WallConnection,
  bridgeSocketUrl,
} from './wall-connection.svelte.ts'

const setup = () => {
  const sockets: (PanelSocket & { closed: boolean })[] = []
  const urls: string[] = []
  const connection = new WallConnection('ws://wall/ws', (url) => {
    urls.push(url)
    const socket = {
      onopen: null,
      onmessage: null,
      onclose: null,
      closed: false,
      close: () => {
        socket.closed = true
      },
    }
    sockets.push(socket)
    return socket
  })
  return { connection, sockets, urls }
}

describe('WallConnection', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('connects, opens, and applies what the bridge says', () => {
    const { connection, sockets, urls } = setup()
    connection.start()
    expect(urls).toEqual(['ws://wall/ws'])
    expect(connection.link).toBe('connecting')
    sockets[0]?.onopen?.()
    expect(connection.link).toBe('open')
    const send = (message: object) => sockets[0]?.onmessage?.({ data: JSON.stringify(message) })
    send({ type: 'pear', pear: 'online' })
    send({ type: 'player', player: { ...IDLE_PLAYER, isPlaying: true } })
    send({
      type: 'queue',
      queue: { items: [{ videoId: 'v' }], autoplay: [], autoplayEnabled: null },
    })
    send({ type: 'library', library: { status: 'ready', playlists: [], artists: [], albums: [] } })
    send({ type: 'pins', pins: [{ browseId: 'VLLM' }] })
    expect(connection.settings).toBeNull()
    send({ type: 'settings', settings: { mode: 'whole-screen' } })
    send({ type: 'screens', screens: [{ name: 'DP-2' }] })
    expect(connection.panelVisibility).toBe('always')
    send({ type: 'panel-visibility', visibility: 'shown' })
    expect(connection.panelVisibility).toBe('shown')
    send({ type: 'hidden', hidden: { playlists: [], videos: [], sync: 'off', syncDetail: null } })
    expect(connection.hidden.sync).toBe('off')
    expect(connection.placement).toBe('automatic')
    send({ type: 'placement', placement: 'manual' })
    expect(connection.placement).toBe('manual')
    expect(connection.pear).toBe('online')
    expect(connection.player.isPlaying).toBe(true)
    expect(connection.queue.items).toHaveLength(1)
    expect(connection.library.status).toBe('ready')
    expect(connection.pins).toHaveLength(1)
    expect(connection.settings?.mode).toBe('whole-screen')
    expect(connection.screens).toHaveLength(1)
    connection.stop()
  })

  it('ignores binary, malformed and unknown messages', () => {
    const { connection, sockets } = setup()
    connection.start()
    sockets[0]?.onmessage?.({ data: new ArrayBuffer(1) })
    sockets[0]?.onmessage?.({ data: '{' })
    sockets[0]?.onmessage?.({ data: '{"type":"other"}' })
    expect(connection.pear).toBe('offline')
    expect(connection.player).toEqual(IDLE_PLAYER)
    connection.stop()
  })

  it('reconnects after the bridge goes away', async () => {
    const { connection, sockets } = setup()
    connection.start()
    sockets[0]?.onclose?.()
    expect(connection.link).toBe('closed')
    await vi.advanceTimersByTimeAsync(RECONNECT_MS)
    expect(sockets).toHaveLength(2)
    connection.stop()
    expect(sockets[1]?.closed).toBe(true)
  })

  it('stops for good: no reconnect after stop, even when a retry was pending', async () => {
    const { connection, sockets } = setup()
    connection.start()
    sockets[0]?.onclose?.()
    connection.stop()
    await vi.advanceTimersByTimeAsync(RECONNECT_MS * 2)
    expect(sockets).toHaveLength(1)

    const other = setup()
    other.connection.start()
    other.connection.stop()
    other.sockets[0]?.onclose?.()
    await vi.advanceTimersByTimeAsync(RECONNECT_MS * 2)
    expect(other.sockets).toHaveLength(1)
    other.connection.stop()
  })
})

describe('bridgeSocketUrl', () => {
  it('uses the page’s own host, secure when the page is', () => {
    expect(bridgeSocketUrl({ protocol: 'http:', host: '127.0.0.1:26539' })).toBe(
      'ws://127.0.0.1:26539/ws',
    )
    expect(bridgeSocketUrl({ protocol: 'https:', host: 'wall.local' })).toBe('wss://wall.local/ws')
  })
})
