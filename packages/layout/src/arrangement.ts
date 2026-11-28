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

type HalfScreen = Settings['halfScreen']

/** The half's two quarters per side: the first above (Left, Right) or on the left (Top, Bottom). */
const HALF_SCREEN_CELLS: Readonly<Record<HalfScreen['side'], { first: Cell; second: Cell }>> = {
  left: { first: { column: 0, row: 0 }, second: { column: 0, row: 1 } },
  right: { first: { column: 1, row: 0 }, second: { column: 1, row: 1 } },
  top: { first: { column: 0, row: 0 }, second: { column: 1, row: 0 } },
  bottom: { first: { column: 0, row: 1 }, second: { column: 1, row: 1 } },
}

const other = (index: 0 | 1): 0 | 1 => (index === 0 ? 1 : 0)

/** Player, Panel and Stream quarters: the Stream takes the free half's quarter beside the Player. */
const halfScreenCells = ({
  side,
  order,
}: HalfScreen): { player: Cell; panel: Cell; stream: Cell } => {
  const { first, second } = HALF_SCREEN_CELLS[side]
  const [player, panel] = order === 'player-first' ? [first, second] : [second, first]
  const stream =
    side === 'left' || side === 'right'
      ? { column: other(player.column), row: player.row }
      : { column: player.column, row: other(player.row) }
  return { player, panel, stream }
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

/** How far into the free width the area stands, per place. */
const PLACE_SHARE: Readonly<Record<HalfScreen['place'], number>> = {
  left: 0,
  centre: 0.5,
  right: 1,
}

/**
 * The part of a screen Half screen halves: a screen wider than 16:9 (an ultrawide) as its 16:9 area at full height;
 * 5120×1440 is halved as one 2560×1440 screen. Left and Right stand at their own edge; Top and Bottom at the place.
 */
export const halfScreenArea = (screen: Rect, { side, place }: HalfScreen): Rect => {
  const width = Math.round(screen.height / WIDESCREEN)
  if (screen.width <= width) return screen
  const at = side === 'left' ? 'left' : side === 'right' ? 'right' : place
  return { ...screen, x: screen.x + Math.floor((screen.width - width) * PLACE_SHARE[at]), width }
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
    const cells = halfScreenCells(settings.halfScreen)
    const halved = halfScreenArea(screen, settings.halfScreen)
    return {
      mode,
      player: quarter(halved, cells.player),
      panel: quarter(halved, cells.panel),
      stream: stream ? quarter(halved, cells.stream) : null,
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
