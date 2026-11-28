import {
  type BridgeMessage,
  type Collection,
  IDLE_PLAYER,
  type Library,
  LOADING_LIBRARY,
  type PearStatus,
  type Player,
  type Queue,
} from '@better-youtube-music/contracts'

export type Listener = (message: BridgeMessage) => void

/** What every panel sees. Tells listeners only of real changes. */
export type WallState = {
  readonly snapshot: () => BridgeMessage[]
  readonly subscribe: (listener: Listener) => () => void
  readonly player: () => Player
  readonly queue: () => Queue
  readonly library: () => Library
  readonly pins: () => readonly Collection[]
  readonly setPear: (pear: PearStatus) => void
  readonly setPlayer: (player: Player) => void
  readonly setQueue: (queue: Queue) => void
  readonly setLibrary: (library: Library) => void
  readonly setPins: (pins: readonly Collection[]) => void
}

/** One slice of state that emits its message when its value really changed. */
const slice = <T>(initial: T, toMessage: (value: T) => BridgeMessage, emit: Listener) => {
  let value = initial
  let text = JSON.stringify(initial)
  return {
    get: () => value,
    message: () => toMessage(value),
    set: (next: T) => {
      const nextText = JSON.stringify(next)
      if (nextText === text) return
      value = next
      text = nextText
      emit(toMessage(value))
    },
  }
}

export const createWallState = (): WallState => {
  const listeners = new Set<Listener>()
  const emit: Listener = (message) => listeners.forEach((listener) => listener(message))

  const pear = slice<PearStatus>('offline', (value) => ({ type: 'pear', pear: value }), emit)
  const player = slice<Player>(IDLE_PLAYER, (value) => ({ type: 'player', player: value }), emit)
  const queue = slice<Queue>(
    { items: [], autoplay: [] },
    (value) => ({ type: 'queue', queue: value }),
    emit,
  )
  const library = slice<Library>(
    LOADING_LIBRARY,
    (value) => ({ type: 'library', library: value }),
    emit,
  )
  const pins = slice<readonly Collection[]>([], (value) => ({ type: 'pins', pins: value }), emit)

  return {
    snapshot: () => [
      pear.message(),
      player.message(),
      queue.message(),
      library.message(),
      pins.message(),
    ],
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    player: player.get,
    queue: queue.get,
    library: library.get,
    pins: pins.get,
    setPear: pear.set,
    setPlayer: player.set,
    setQueue: queue.set,
    setLibrary: library.set,
    setPins: pins.set,
  }
}
