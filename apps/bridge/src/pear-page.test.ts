import { describe, expect, it, vi } from 'vitest'
import { type DevtoolsSocket, createPearPage } from './pear-page.ts'

const PAGE_SOCKET = 'ws://127.0.0.1:26541/devtools/page/ABC'

const targets = (list: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(list))) as unknown as typeof fetch

const YTM = [
  {
    type: 'service_worker',
    url: 'https://music.youtube.com/sw.js',
    webSocketDebuggerUrl: 'ws://127.0.0.1:26541/devtools/page/SW',
  },
  { type: 'page', url: 'https://music.youtube.com/watch?v=x', webSocketDebuggerUrl: PAGE_SOCKET },
]

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

type FakeSocket = DevtoolsSocket & {
  sent: { id: number; method: string; params: { expression: string } }[]
  closed: boolean
}

const setup = (list: unknown = YTM, options: { timeoutMs?: number; autoOpen?: boolean } = {}) => {
  const sockets: FakeSocket[] = []
  const urls: string[] = []
  const logs: string[] = []
  const page = createPearPage({
    fetchImpl: targets(list),
    openSocket: (url) => {
      urls.push(url)
      const socket: FakeSocket = {
        onopen: null,
        onmessage: null,
        onclose: null,
        onerror: null,
        sent: [],
        closed: false,
        send: (data) => socket.sent.push(JSON.parse(data)),
        close: () => {
          socket.closed = true
        },
      }
      sockets.push(socket)
      if (options.autoOpen !== false) queueMicrotask(() => socket.onopen?.())
      return socket
    },
    log: (event) => logs.push(event),
    ...(options.timeoutMs === undefined ? {} : { timeoutMs: options.timeoutMs }),
  })
  const answer = (socket: FakeSocket | undefined, message: object) =>
    socket?.onmessage?.({ data: JSON.stringify(message) })
  return { page, sockets, urls, logs, answer }
}

describe('createPearPage', () => {
  it('connects to YouTube Music’s page and evaluates, awaiting the value', async () => {
    const { page, sockets, urls, answer, logs } = setup()
    const result = page.evaluate('1 + 1')
    await settle()
    expect(urls).toEqual([PAGE_SOCKET])
    expect(sockets[0]?.sent).toEqual([
      {
        id: 1,
        method: 'Runtime.evaluate',
        params: { expression: '1 + 1', awaitPromise: true, returnByValue: true },
      },
    ])
    answer(sockets[0], { method: 'Runtime.consoleAPICalled' })
    answer(sockets[0], { id: 1, result: { result: { type: 'number', value: 2 } } })
    expect(await result).toEqual({ ok: true, value: 2 })
    expect(logs).toContain('page.connected')
  })

  it('reuses the socket, and reads an undefined value as null', async () => {
    const { page, sockets, answer } = setup()
    const first = page.evaluate('a')
    await settle()
    answer(sockets[0], { id: 1, result: { result: { type: 'undefined' } } })
    expect(await first).toEqual({ ok: true, value: null })
    const second = page.evaluate('b')
    await settle()
    answer(sockets[0], { id: 2, result: {} })
    expect(await second).toEqual({ ok: true, value: null })
    expect(sockets).toHaveLength(1)
  })

  it('reports what the page threw', async () => {
    const { page, sockets, answer } = setup()
    const thrown = page.evaluate('x')
    await settle()
    answer(sockets[0], {
      id: 1,
      result: {
        exceptionDetails: { text: 'Uncaught', exception: { description: 'ReferenceError: x' } },
      },
    })
    expect(await thrown).toEqual({ ok: false, reason: 'script', detail: 'ReferenceError: x' })
    const bare = page.evaluate('y')
    await settle()
    answer(sockets[0], { id: 2, result: { exceptionDetails: { text: 'Uncaught' } } })
    expect(await bare).toMatchObject({ detail: 'Uncaught' })
    const empty = page.evaluate('z')
    await settle()
    answer(sockets[0], { id: 3, result: { exceptionDetails: {} } })
    expect(await empty).toMatchObject({ detail: 'the page threw' })
  })

  it('ignores messages that are not JSON', async () => {
    const { page, sockets, answer } = setup()
    const result = page.evaluate('a')
    await settle()
    sockets[0]?.onmessage?.({ data: '{' })
    answer(sockets[0], { id: 1, result: { result: { value: 'ok' } } })
    expect(await result).toEqual({ ok: true, value: 'ok' })
  })

  it('is unavailable without the DevTools port, or without a YouTube Music page', async () => {
    const down = createPearPage({
      fetchImpl: (async () => {
        throw new Error('ECONNREFUSED')
      }) as unknown as typeof fetch,
      openSocket: () => {
        throw new Error('never')
      },
      log: () => undefined,
    })
    expect(await down.evaluate('1')).toEqual({
      ok: false,
      reason: 'unavailable',
      detail:
        'Pear runs without its DevTools port: quit Pear, then run better-youtube-music restore',
    })
    expect(
      await setup([{ type: 'page', url: 'https://example.com/' }]).page.evaluate('1'),
    ).toMatchObject({
      detail: 'Pear shows no YouTube Music page',
    })
  })

  it('finds Pear’s page on Google’s sign-in too', async () => {
    const signingIn = [
      {
        type: 'page',
        url: 'https://accounts.google.com/v3/signin',
        webSocketDebuggerUrl: PAGE_SOCKET,
      },
    ]
    const { page, urls } = setup(signingIn)
    void page.evaluate('1')
    await settle()
    expect(urls).toEqual([PAGE_SOCKET])
    page.close()
  })

  it('never opens a socket outside Pear’s own loopback port', async () => {
    const elsewhere = [
      {
        type: 'page',
        url: 'https://music.youtube.com/',
        webSocketDebuggerUrl: 'ws://evil.example/devtools/page/1',
      },
    ]
    const { page, urls } = setup(elsewhere)
    expect(await page.evaluate('1')).toMatchObject({ reason: 'unavailable' })
    expect(urls).toEqual([])
  })

  it('times out a call the page never answers', async () => {
    const { page } = setup(YTM, { timeoutMs: 5 })
    expect(await page.evaluate('new Promise(() => {})')).toEqual({
      ok: false,
      reason: 'timeout',
      detail: 'the page did not answer within 0.005 s',
    })
  })

  it('fails pending calls when the socket closes, then connects afresh', async () => {
    const { page, sockets, answer, logs } = setup()
    const pending = page.evaluate('slow')
    await settle()
    sockets[0]?.onerror?.()
    sockets[0]?.onclose?.()
    expect(await pending).toEqual({
      ok: false,
      reason: 'unavailable',
      detail: 'the DevTools socket closed',
    })
    expect(logs).toEqual(expect.arrayContaining(['page.socket.error', 'page.disconnected']))
    const again = page.evaluate('fresh')
    await settle()
    answer(sockets[1], { id: 2, result: { result: { value: 1 } } })
    expect(await again).toEqual({ ok: true, value: 1 })
  })

  it('fails a call whose socket closes before it opens', async () => {
    const { page, sockets } = setup(YTM, { autoOpen: false })
    const result = page.evaluate('1')
    await settle()
    sockets[0]?.onclose?.()
    expect(await result).toEqual({
      ok: false,
      reason: 'unavailable',
      detail: 'the DevTools socket closed',
    })
  })

  it('closes its socket and fails what is pending', async () => {
    const { page, sockets } = setup()
    const pending = page.evaluate('slow')
    await settle()
    page.close()
    expect(await pending).toEqual({ ok: false, reason: 'unavailable', detail: 'closed' })
    await settle()
    expect(sockets[0]?.closed).toBe(true)
    page.close()
  })

  it('closes while a connection is still failing to open', async () => {
    const { page, sockets } = setup(YTM, { autoOpen: false })
    const result = page.evaluate('1')
    await settle()
    page.close()
    sockets[0]?.onclose?.()
    expect(await result).toMatchObject({ ok: false, reason: 'unavailable' })
    await settle()
    expect(sockets[0]?.closed).toBe(false)
  })

  it('closes cleanly when the connection had failed', async () => {
    const { page, urls } = setup([])
    expect(await page.evaluate('1')).toMatchObject({ ok: false })
    page.close()
    expect(urls).toEqual([])
  })
})
