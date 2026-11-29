import type { LayoutMode, Screen, ScreenArea, Settings } from '@better-youtube-music/contracts'

/** Where `restore` puts each role. */
export type Arrangement = {
  readonly mode: LayoutMode
  readonly player: ScreenArea
  readonly panel: ScreenArea
  /** Cinema: the Panel stands over the Player only when called. */
  readonly panelOnDemand: boolean
}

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

/** The Player's and the Panel's quarters of the half. */
const halfScreenCells = ({ side, order }: HalfScreen): { player: Cell; panel: Cell } => {
  const { first, second } = HALF_SCREEN_CELLS[side]
  const [player, panel] = order === 'player-first' ? [first, second] : [second, first]
  return { player, panel }
}

/** A quarter of the screen; the odd pixel goes to the right column and the bottom row. */
export const quarter = (screen: ScreenArea, { column, row }: Cell): ScreenArea => {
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
export const halfScreenArea = (screen: ScreenArea, { side, place }: HalfScreen): ScreenArea => {
  const width = Math.round(screen.height / WIDESCREEN)
  if (screen.width <= width) return screen
  const at = side === 'left' ? 'left' : side === 'right' ? 'right' : place
  return { ...screen, x: screen.x + Math.floor((screen.width - width) * PLACE_SHARE[at]), width }
}

/** The bottom half of a screen; the odd pixel goes to it. */
const bottomHalf = (screen: ScreenArea): ScreenArea => {
  const topHeight = Math.floor(screen.height / 2)
  return { ...screen, y: screen.y + topHeight, height: screen.height - topHeight }
}

const area = ({ x, y, width, height }: Screen): ScreenArea => ({ x, y, width, height })

const named = (screens: readonly Screen[], name: string | undefined): ScreenArea | null => {
  const found = screens.find((each) => each.name === name)
  return found === undefined ? null : area(found)
}

const screenWith = (settings: Settings, role: string): string | undefined =>
  Object.entries(settings.multiScreen.roles).find(([, held]) => held === role)?.[0]

/** Where each role stands for these settings on these screens; null when a named screen is not connected. */
export const arrange = (settings: Settings, screens: readonly Screen[]): Arrangement | null => {
  const { mode } = settings
  if (mode === 'half-screen') {
    const screen = named(screens, settings.halfScreen.screen)
    if (screen === null) return null
    const cells = halfScreenCells(settings.halfScreen)
    const halved = halfScreenArea(screen, settings.halfScreen)
    return {
      mode,
      player: quarter(halved, cells.player),
      panel: quarter(halved, cells.panel),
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
      panelOnDemand: true,
    }
  }
  const player = named(screens, screenWith(settings, 'player'))
  const panel = named(screens, screenWith(settings, 'panel'))
  if (player === null || panel === null) return null
  return { mode, player, panel, panelOnDemand: false }
}
