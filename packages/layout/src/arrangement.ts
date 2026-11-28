import type { LayoutMode, Screen, Settings } from '@better-youtube-music/contracts'
import type { Rect } from '@better-youtube-music/desktop'

/** Where `restore` puts each role. `stream` is null while the Stream is off. */
export type Arrangement = {
  readonly mode: LayoutMode
  readonly player: Rect
  readonly panel: Rect
  readonly stream: Rect | null
  /** The Stream is a corner picture: it stands above the Player rather than beside it. */
  readonly streamOverPlayer: boolean
  /** Cinema: the Panel stands over the Player only when called. */
  readonly panelOnDemand: boolean
}

/** The corner picture is this share of the Player's width. */
export const STREAM_CORNER_FRACTION = 1 / 4
const WIDESCREEN = 9 / 16

type Cell = { readonly column: 0 | 1; readonly row: 0 | 1 }

/** Player, Panel and Stream quarters per side: the Stream takes the free half's quarter beside the Player. */
const HALF_SCREEN_CELLS: Readonly<
  Record<Settings['halfScreen']['side'], { player: Cell; panel: Cell; stream: Cell }>
> = {
  left: {
    player: { column: 0, row: 0 },
    panel: { column: 0, row: 1 },
    stream: { column: 1, row: 0 },
  },
  right: {
    player: { column: 1, row: 0 },
    panel: { column: 1, row: 1 },
    stream: { column: 0, row: 0 },
  },
  top: {
    player: { column: 0, row: 0 },
    panel: { column: 1, row: 0 },
    stream: { column: 0, row: 1 },
  },
  bottom: {
    player: { column: 0, row: 1 },
    panel: { column: 1, row: 1 },
    stream: { column: 0, row: 0 },
  },
}

/** A quarter of the screen; the odd pixel goes to the right column and the bottom row. */
export const quarter = (screen: Rect, { column, row }: Cell): Rect => {
  const leftWidth = Math.floor(screen.width / 2)
  const topHeight = Math.floor(screen.height / 2)
  return {
    x: screen.x + (column === 0 ? 0 : leftWidth),
    y: screen.y + (row === 0 ? 0 : topHeight),
    width: column === 0 ? leftWidth : screen.width - leftWidth,
    height: row === 0 ? topHeight : screen.height - topHeight,
  }
}

/** The bottom half of a screen; the odd pixel goes to it. */
const bottomHalf = (screen: Rect): Rect => {
  const topHeight = Math.floor(screen.height / 2)
  return { ...screen, y: screen.y + topHeight, height: screen.height - topHeight }
}

/** A 16:9 picture in the Player's top-right corner, a quarter of its width: clear of the Cinema Panel below. */
const corner = (player: Rect): Rect => {
  const width = Math.round(player.width * STREAM_CORNER_FRACTION)
  const height = Math.round(width * WIDESCREEN)
  return { x: player.x + player.width - width, y: player.y, width, height }
}

const area = ({ x, y, width, height }: Screen): Rect => ({ x, y, width, height })

const named = (screens: readonly Screen[], name: string | undefined): Rect | null => {
  const found = screens.find((each) => each.name === name)
  return found === undefined ? null : area(found)
}

const screenWith = (settings: Settings, role: string): string | undefined =>
  Object.entries(settings.multiScreen.roles).find(([, held]) => held === role)?.[0]

/** Where each role stands for these settings on these screens; null when a named screen is not connected. */
export const arrange = (settings: Settings, screens: readonly Screen[]): Arrangement | null => {
  const { mode, stream } = settings
  if (mode === 'half-screen') {
    const screen = named(screens, settings.halfScreen.screen)
    if (screen === null) return null
    const cells = HALF_SCREEN_CELLS[settings.halfScreen.side]
    return {
      mode,
      player: quarter(screen, cells.player),
      panel: quarter(screen, cells.panel),
      stream: stream ? quarter(screen, cells.stream) : null,
      streamOverPlayer: false,
      panelOnDemand: false,
    }
  }
  if (mode === 'whole-screen') {
    const screen = named(screens, settings.wholeScreen.screen)
    if (screen === null) return null
    return {
      mode,
      player: screen,
      panel: bottomHalf(screen),
      stream: stream ? corner(screen) : null,
      streamOverPlayer: stream,
      panelOnDemand: true,
    }
  }
  const player = named(screens, screenWith(settings, 'player'))
  const panel = named(screens, screenWith(settings, 'panel'))
  if (player === null || panel === null) return null
  const streamScreen = named(screens, screenWith(settings, 'stream'))
  return {
    mode,
    player,
    panel,
    stream: stream ? (streamScreen ?? corner(player)) : null,
    streamOverPlayer: stream && streamScreen === null,
    panelOnDemand: false,
  }
}
