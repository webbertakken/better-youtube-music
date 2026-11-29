import {
  type BridgeMessage,
  type Collection,
  type Hidden,
  IDLE_PLAYER,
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
import { defaultSettings } from '@better-youtube-music/layout'

export type Listener = (message: BridgeMessage) => void

/** What every panel sees. Tells listeners only of real changes. */
export type WallState = {
  readonly snapshot: () => BridgeMessage[]
  readonly subscribe: (listener: Listener) => () => void
  readonly player: () => Player
  readonly queue: () => Queue
  readonly library: () => Library
  readonly pins: () => readonly Collection[]
  readonly settings: () => Settings
  readonly screens: () => readonly Screen[]
  readonly panelVisibility: () => PanelVisibility
  readonly hidden: () => Hidden
  readonly placement: () => Placement
  readonly setPear: (pear: PearStatus) => void
  readonly setPlayer: (player: Player) => void
  readonly setQueue: (queue: Queue) => void
  readonly setLibrary: (library: Library) => void
  readonly setPins: (pins: readonly Collection[]) => void
  readonly setSettings: (settings: Settings) => void
  readonly setScreens: (screens: readonly Screen[]) => void
  readonly setPanelVisibility: (visibility: PanelVisibility) => void
  readonly setHidden: (hidden: Hidden) => void
  /** Set once at start, from the desktop adapter the bridge took. */
  readonly setPlacement: (placement: Placement) => void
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
  const settings = slice<Settings>(
    defaultSettings([]),
    (value) => ({ type: 'settings', settings: value }),
    emit,
  )
  const screens = slice<readonly Screen[]>(
    [],
    (value) => ({ type: 'screens', screens: value }),
    emit,
  )
  const panelVisibility = slice<PanelVisibility>(
    'always',
    (value) => ({ type: 'panel-visibility', visibility: value }),
    emit,
  )

  const hidden = slice<Hidden>(NOTHING_HIDDEN, (value) => ({ type: 'hidden', hidden: value }), emit)
  const placement = slice<Placement>(
    'automatic',
    (value) => ({ type: 'placement', placement: value }),
    emit,
  )

  return {
    snapshot: () => [
      pear.message(),
      player.message(),
      queue.message(),
      library.message(),
      pins.message(),
      settings.message(),
      screens.message(),
      panelVisibility.message(),
      hidden.message(),
      placement.message(),
    ],
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    player: player.get,
    queue: queue.get,
    library: library.get,
    pins: pins.get,
    settings: settings.get,
    screens: screens.get,
    panelVisibility: panelVisibility.get,
    hidden: hidden.get,
    placement: placement.get,
    setPear: pear.set,
    setPlayer: player.set,
    setQueue: queue.set,
    setLibrary: library.set,
    setPins: pins.set,
    setSettings: settings.set,
    setScreens: screens.set,
    setPanelVisibility: panelVisibility.set,
    setHidden: hidden.set,
    setPlacement: placement.set,
  }
}
