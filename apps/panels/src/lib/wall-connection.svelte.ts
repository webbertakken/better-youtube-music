import {
  type BridgeMessage,
  IDLE_PLAYER,
  type Collection,
  type Hidden,
  type Library,
  LOADING_LIBRARY,
  NOTHING_HIDDEN,
  type PanelVisibility,
  type PearStatus,
  type Placement,
  type Player,
  type Queue,
  type Screen,
  type Settings,
} from '@better-youtube-music/contracts'

/** The part of a WebSocket the connection uses; the browser's `WebSocket` fits it. */
export type PanelSocket = {
  onopen: (() => void) | null
  onmessage: ((event: { readonly data: unknown }) => void) | null
  onclose: (() => void) | null
  close: () => void
}

export type BridgeLink = 'connecting' | 'open' | 'closed'

/** The bridge may restart (PM2); try again this often. */
export const RECONNECT_MS = 1_500

const parseMessage = (data: unknown): BridgeMessage | null => {
  if (typeof data !== 'string') return null
  try {
    return JSON.parse(data) as BridgeMessage
  } catch {
    return null
  }
}

/** The panels’ live view of the wall: the bridge's socket, reconnecting, as reactive state. */
export class WallConnection {
  link = $state<BridgeLink>('connecting')
  pear = $state<PearStatus>('offline')
  player = $state<Player>(IDLE_PLAYER)
  queue = $state<Queue>({ items: [], autoplay: [], autoplayEnabled: null })
  library = $state<Library>(LOADING_LIBRARY)
  pins = $state<readonly Collection[]>([])
  /** Null until the bridge has said. */
  settings = $state<Settings | null>(null)
  screens = $state<readonly Screen[]>([])
  panelVisibility = $state<PanelVisibility>('always')
  hidden = $state<Hidden>(NOTHING_HIDDEN)
  /** Whether the platform places the windows; `automatic` until the bridge says otherwise. */
  placement = $state<Placement>('automatic')

  readonly #url: string
  readonly #open: (url: string) => PanelSocket
  #socket: PanelSocket | null = null
  #retry: ReturnType<typeof setTimeout> | null = null
  #stopped = false

  constructor(url: string, open: (url: string) => PanelSocket) {
    this.#url = url
    this.#open = open
  }

  start(): void {
    this.#stopped = false
    this.#connect()
  }

  stop(): void {
    this.#stopped = true
    if (this.#retry !== null) clearTimeout(this.#retry)
    this.#retry = null
    this.#socket?.close()
    this.#socket = null
  }

  #connect(): void {
    const socket = this.#open(this.#url)
    this.#socket = socket
    socket.onopen = () => {
      this.link = 'open'
    }
    socket.onmessage = ({ data }) => this.#apply(parseMessage(data))
    socket.onclose = () => {
      this.#socket = null
      this.link = 'closed'
      if (this.#stopped) return
      this.#retry = setTimeout(() => {
        this.#retry = null
        this.#connect()
      }, RECONNECT_MS)
    }
  }

  #apply(message: BridgeMessage | null): void {
    if (message?.type === 'pear') this.pear = message.pear
    else if (message?.type === 'player') this.player = message.player
    else if (message?.type === 'queue') this.queue = message.queue
    else if (message?.type === 'library') this.library = message.library
    else if (message?.type === 'pins') this.pins = message.pins
    else if (message?.type === 'settings') this.settings = message.settings
    else if (message?.type === 'screens') this.screens = message.screens
    else if (message?.type === 'panel-visibility') this.panelVisibility = message.visibility
    else if (message?.type === 'hidden') this.hidden = message.hidden
    else if (message?.type === 'placement') this.placement = message.placement
  }
}

/** `ws://<this host>/ws`, the bridge's socket on the panels' own origin. */
export const bridgeSocketUrl = (location: Pick<Location, 'host' | 'protocol'>): string =>
  `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`
