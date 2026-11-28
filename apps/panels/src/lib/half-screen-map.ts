import type {
  HalfScreenPlace,
  HalfScreenSide,
  Screen,
  Settings,
} from '@better-youtube-music/contracts'
import { type Arrangement, arrange } from '@better-youtube-music/layout'

type HalfScreen = Settings['halfScreen']
type Rect = {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** A part of the map: pressing it moves the half to its side (and place, on a wide screen). */
export type MapZone = {
  readonly label: string
  readonly side: HalfScreenSide
  /** Only on a screen wider than 16:9, for Top and Bottom. */
  readonly place: HalfScreenPlace | null
  /** Its corners, in the screen's own pixels. */
  readonly points: readonly (readonly [number, number])[]
}

/** A rect as shares (%) of the map. */
export type MapRect = {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

const WIDESCREEN = 16 / 9
const PLACES: readonly HalfScreenPlace[] = ['left', 'centre', 'right']

const isWide = ({ width, height }: Screen): boolean => width > Math.round(height * WIDESCREEN)

/**
 * The map's parts: each edge's, meeting in the middle. On a wide screen the middle is a line between the 16:9
 * areas' centres at either end, and the top and bottom split in three there: left, centre and right.
 */
export const mapZones = (screen: Screen): MapZone[] => {
  const { width: w, height: h } = screen
  const wide = isWide(screen)
  const half = Math.round(h * WIDESCREEN) / 2
  const [from, to] = wide ? [half, w - half] : [w / 2, w / 2]
  const mid = h / 2
  const cuts = [from, from + (to - from) / 3, from + ((to - from) * 2) / 3, to].map(Math.round)
  const edge = (side: 'top' | 'bottom', y: number): MapZone[] =>
    wide
      ? PLACES.map((place, index) => ({
          label: `${side === 'top' ? 'Top' : 'Bottom'} half, ${place}`,
          side,
          place,
          points: [
            [index === 0 ? 0 : (cuts[index] as number), y],
            [index === 2 ? w : (cuts[index + 1] as number), y],
            [cuts[index + 1] as number, mid],
            [cuts[index] as number, mid],
          ],
        }))
      : [
          {
            label: `${side === 'top' ? 'Top' : 'Bottom'} half`,
            side,
            place: null,
            points: [
              [0, y],
              [w, y],
              [w / 2, mid],
            ],
          },
        ]
  return [
    {
      label: 'Left half',
      side: 'left',
      place: null,
      points: [
        [0, 0],
        [from, mid],
        [0, h],
      ],
    },
    {
      label: 'Right half',
      side: 'right',
      place: null,
      points: [
        [w, 0],
        [to, mid],
        [w, h],
      ],
    },
    ...edge('top', 0),
    ...edge('bottom', h),
  ]
}

/** The half moved to a part of a screen: that screen, its side, and its place when it names one; the order stays. */
export const picked = (half: HalfScreen, zone: MapZone, screen: Screen): HalfScreen => ({
  ...half,
  screen: screen.name,
  side: zone.side,
  place: zone.place ?? half.place,
})

/** Whether a part of a screen is where the half stands now. */
export const isCurrent = (half: HalfScreen, zone: MapZone, screen: Screen): boolean =>
  half.screen === screen.name &&
  half.side === zone.side &&
  (zone.place === null || !isWide(screen) || half.place === zone.place)

/** A part's name with its screen: "Left half of DP-2", "Top half, centre, of DP-0". */
export const zoneName = (zone: MapZone, screen: Screen): string =>
  `${zone.label}${zone.place === null ? '' : ','} of ${screen.name}`

export const percentRect = (rect: Rect, screen: Screen): MapRect => ({
  left: ((rect.x - screen.x) / screen.width) * 100,
  top: ((rect.y - screen.y) / screen.height) * 100,
  width: (rect.width / screen.width) * 100,
  height: (rect.height / screen.height) * 100,
})

export type Standing = {
  readonly player: MapRect
  readonly panel: MapRect
  readonly stream: MapRect | null
}

/** Where the video, the panel and a turned-on Stream stand for this half, as `restore` places them. */
export const standing = (settings: Settings, half: HalfScreen, screen: Screen): Standing => {
  const halfScreen = { ...half, screen: screen.name }
  const { player, panel, stream } = arrange({ ...settings, mode: 'half-screen', halfScreen }, [
    screen,
  ]) as Arrangement
  return {
    player: percentRect(player, screen),
    panel: percentRect(panel, screen),
    stream: stream === null ? null : percentRect(stream, screen),
  }
}

/** The whole half: the video's and the panel's quarters together. */
export const halfOf = ({ player, panel }: Standing): MapRect => {
  const left = Math.min(player.left, panel.left)
  const top = Math.min(player.top, panel.top)
  return {
    left,
    top,
    width: Math.max(player.left + player.width, panel.left + panel.width) - left,
    height: Math.max(player.top + player.height, panel.top + panel.height) - top,
  }
}
