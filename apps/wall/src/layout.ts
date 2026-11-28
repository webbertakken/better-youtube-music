/** Where the wall lives and how it is cut: pure geometry and parsing of X11 tool output. */

import type { Rect } from '@better-youtube-music/desktop'

export type Tile = 'cinema' | 'camera' | 'queue'

/** The screen the wall takes over: the left one. */
export const WALL_OUTPUT = 'DP-2'

/**
 * Each tile's quarter of the 2×2 grid: video and camera on top, the queue panel under the video.
 * The bottom-right quarter is left free (another window, such as Discord, may stand there).
 */
export const TILE_CELLS: Readonly<Record<Tile, { readonly column: 0 | 1; readonly row: 0 | 1 }>> = {
  cinema: { column: 0, row: 0 },
  camera: { column: 1, row: 0 },
  queue: { column: 0, row: 1 },
}

export const TILES: readonly Tile[] = ['cinema', 'camera', 'queue']

/** A tile's rectangle in the 2×2 grid; the odd pixel goes to the right column and the bottom row. */
export const tileRect = (monitor: Rect, tile: Tile): Rect => {
  const { column, row } = TILE_CELLS[tile]
  const leftWidth = Math.floor(monitor.width / 2)
  const topHeight = Math.floor(monitor.height / 2)
  return {
    x: monitor.x + (column === 0 ? 0 : leftWidth),
    y: monitor.y + (row === 0 ? 0 : topHeight),
    width: column === 0 ? leftWidth : monitor.width - leftWidth,
    height: row === 0 ? topHeight : monitor.height - topHeight,
  }
}

/** `xrandr --listmonitors`: ` 1: +DP-2 2560/596x1440/335+0+0  DP-2`. */
export const parseMonitor = (listing: string, output: string): Rect | null => {
  for (const line of listing.split('\n')) {
    const match = /\s(\d+)\/\d+x(\d+)\/\d+\+(\d+)\+(\d+)\s+(\S+)\s*$/u.exec(line)
    if (match?.[5] === output) {
      return {
        width: Number(match[1]),
        height: Number(match[2]),
        x: Number(match[3]),
        y: Number(match[4]),
      }
    }
  }
  return null
}
