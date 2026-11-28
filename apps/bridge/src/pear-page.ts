import { PEAR_DEVTOOLS_PORT } from '@better-youtube-music/contracts'
import type { Json } from '@better-youtube-music/pear'
import type { Log } from '@better-youtube-music/log'

/** The part of a WebSocket the page client uses; the global `WebSocket` fits it. */
export type DevtoolsSocket = {
  onopen: (() => void) | null
  onmessage: ((event: { readonly data: unknown }) => void) | null
  onclose: (() => void) | null
  onerror: (() => void) | null
  send: (data: string) => void
  close: () => void
}

export type PageFailure = {
  readonly ok: false
  /** `unavailable`: no DevTools port or no YouTube Music page. `script`: the page threw. `timeout`: no answer. */
  readonly reason: 'unavailable' | 'script' | 'timeout'
  readonly detail: string
}

export type PageResult = { readonly ok: true; readonly value: Json } | PageFailure

export type PearPage = {
  /** Evaluates an expression in YouTube Music's page, awaiting a promise, answering its JSON value. */
  readonly evaluate: (expression: string) => Promise<PageResult>
  readonly close: () => void
}

export const DEVTOOLS_ORIGIN = `http://127.0.0.1:${PEAR_DEVTOOLS_PORT}`
/** A library page takes a second or two; nothing the wall asks should take longer than this. */
export const EVALUATE_TIMEOUT_MS = 15_000
/** Pear's one page: YouTube Music, or Google's sign-in pages while the operator signs in. */
const PEAR_PAGES = [
  'https://music.youtube.com/',
  'https://accounts.google.com/',
  'https://www.youtube.com/',
]
/** Only a socket on Pear's own loopback port is ever opened, whatever `/json/list` says. */
const SOCKET_PREFIX = `ws://127.0.0.1:${PEAR_DEVTOOLS_PORT}/devtools/page/`

/** A DevTools answer to one of our calls; events (no `id`) are ignored. */
type DevtoolsAnswer = {
  readonly id?: number
  readonly result?: {
    readonly result?: { readonly value?: Json }
    readonly exceptionDetails?: {
      readonly text?: string
      readonly exception?: { readonly description?: string }
    }
  }
}

const parseMessage = (data: unknown): DevtoolsAnswer | null => {
  try {
    return JSON.parse(String(data)) as DevtoolsAnswer
  } catch {
    return null
  }
}

type Target = { type?: unknown; url?: unknown; webSocketDebuggerUrl?: unknown }

const unavailable = (detail: string): PageFailure => ({ ok: false, reason: 'unavailable', detail })

export type PearPageOptions = {
  readonly fetchImpl?: typeof fetch
  readonly openSocket: (url: string) => DevtoolsSocket
  readonly log: Log
  readonly timeoutMs?: number
}

export const createPearPage = ({
  fetchImpl = fetch,
  openSocket,
  log,
  timeoutMs = EVALUATE_TIMEOUT_MS,
}: PearPageOptions): PearPage => {
  let socket: Promise<DevtoolsSocket | PageFailure> | null = null
  let nextId = 0
  const pending = new Map<number, (result: PageResult) => void>()

  const forget = (detail: string): void => {
    socket = null
    pending.forEach((resolve) => resolve(unavailable(detail)))
    pending.clear()
  }

  const findPage = async (): Promise<string | PageFailure> => {
    let targets: Target[]
    try {
      targets = (await (await fetchImpl(`${DEVTOOLS_ORIGIN}/json/list`)).json()) as Target[]
    } catch {
      return unavailable(
        'Pear runs without its DevTools port: quit Pear, then run better-youtube-music restore',
      )
    }
    const page = targets.find(
      (target) =>
        target.type === 'page' &&
        typeof target.url === 'string' &&
        PEAR_PAGES.some((prefix) => (target.url as string).startsWith(prefix)),
    )
    const url = page?.webSocketDebuggerUrl
    return typeof url === 'string' && url.startsWith(SOCKET_PREFIX)
      ? url
      : unavailable('Pear shows no YouTube Music page')
  }

  const connect = async (): Promise<DevtoolsSocket | PageFailure> => {
    const url = await findPage()
    if (typeof url !== 'string') return url
    return new Promise((resolve) => {
      const opened = openSocket(url)
      opened.onopen = () => {
        log('page.connected')
        resolve(opened)
      }
      opened.onerror = () => log('page.socket.error')
      opened.onclose = () => {
        log('page.disconnected')
        resolve(unavailable('the DevTools socket closed'))
        forget('the DevTools socket closed')
      }
      opened.onmessage = ({ data }) => {
        const message = parseMessage(data)
        if (message === null) return
        const id = message.id ?? -1
        const resolveCall = pending.get(id)
        if (resolveCall === undefined) return
        pending.delete(id)
        const thrown = message.result?.exceptionDetails
        resolveCall(
          thrown === undefined
            ? { ok: true, value: message.result?.result?.value ?? null }
            : {
                ok: false,
                reason: 'script',
                detail: thrown.exception?.description ?? thrown.text ?? 'the page threw',
              },
        )
      }
    })
  }

  const evaluate = async (expression: string): Promise<PageResult> => {
    socket ??= connect()
    const connected = await socket
    if ('ok' in connected) {
      socket = null
      return connected
    }
    nextId += 1
    const id = nextId
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        pending.delete(id)
        resolve({
          ok: false,
          reason: 'timeout',
          detail: `the page did not answer within ${timeoutMs / 1000} s`,
        })
      }, timeoutMs)
      pending.set(id, (result) => {
        clearTimeout(timer)
        resolve(result)
      })
      connected.send(
        JSON.stringify({
          id,
          method: 'Runtime.evaluate',
          params: { expression, awaitPromise: true, returnByValue: true },
        }),
      )
    })
  }

  return {
    evaluate,
    close: () => {
      void socket?.then((connected) => {
        if (!('ok' in connected)) connected.close()
        return undefined
      })
      forget('closed')
    },
  }
}
