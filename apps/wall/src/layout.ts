/** Where the wall lives and how it is cut: pure geometry and parsing of X11 tool output. */

export type Rect = {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export type Tile = 'cinema' | 'camera' | 'queue'

/** The screen the wall takes over: the left one. */
export const WALL_OUTPUT = 'DP-2'

/** Each tile's cell in the 2×2 grid: video and camera on top, the queue across the bottom. */
export const TILE_CELLS: Readonly<
  Record<Tile, { readonly column: 0 | 1; readonly row: 0 | 1; readonly columns: 1 | 2 }>
> = {
  cinema: { column: 0, row: 0, columns: 1 },
  camera: { column: 1, row: 0, columns: 1 },
  queue: { column: 0, row: 1, columns: 2 },
}

export const TILES: readonly Tile[] = ['cinema', 'camera', 'queue']

/** A tile's rectangle in the 2×2 grid; the odd pixel goes to the right column and the bottom row. */
export const tileRect = (monitor: Rect, tile: Tile): Rect => {
  const { column, row, columns } = TILE_CELLS[tile]
  const leftWidth = Math.floor(monitor.width / 2)
  const topHeight = Math.floor(monitor.height / 2)
  const x = column === 0 ? 0 : leftWidth
  const right = column + columns === 2 ? monitor.width : leftWidth
  return {
    x: monitor.x + x,
    y: monitor.y + (row === 0 ? 0 : topHeight),
    width: right - x,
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

export type WindowInfo = { readonly id: string; readonly wmClass: string; readonly title: string }

/** `wmctrl -lx`: `0x09800003  0 com.github.th-ch.youtube-music.com.github.th-ch.youtube-music  host Title`. */
export const parseWindows = (listing: string, host: string): WindowInfo[] =>
  listing
    .split('\n')
    .map((line) => /^(0x[0-9a-f]+)\s+-?\d+\s+(\S+)\s+(\S+)\s?(.*)$/u.exec(line))
    .filter((match): match is RegExpExecArray => match !== null)
    .map((match) => ({
      id: match[1] as string,
      wmClass: match[2] as string,
      title: (match[3] === host ? match[4] : `${match[3]} ${match[4]}`.trim()) as string,
    }))
