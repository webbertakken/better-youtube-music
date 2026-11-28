import type { Screen } from '@better-youtube-music/contracts'
import type { MapRect } from './half-screen-map.ts'

/** A screen and where it stands on the desk, as shares of it. */
export type DeskPlace = { readonly screen: Screen; readonly box: MapRect }

/** Every connected screen as the screens are arranged: the desk's size, and each screen's place on it. */
export type Desk = {
  readonly width: number
  readonly height: number
  readonly places: readonly DeskPlace[]
}

export const deskLayout = (screens: readonly Screen[]): Desk => {
  if (screens.length === 0) return { width: 0, height: 0, places: [] }
  const left = Math.min(...screens.map((each) => each.x))
  const top = Math.min(...screens.map((each) => each.y))
  const width = Math.max(...screens.map((each) => each.x + each.width)) - left
  const height = Math.max(...screens.map((each) => each.y + each.height)) - top
  const places = screens.map((screen) => ({
    screen,
    box: {
      left: ((screen.x - left) / width) * 100,
      top: ((screen.y - top) / height) * 100,
      width: (screen.width / width) * 100,
      height: (screen.height / height) * 100,
    },
  }))
  return { width, height, places }
}
