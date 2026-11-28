import type { Screen } from '@better-youtube-music/contracts'

/** `xrandr --listmonitors`: ` 0: +*DP-0 5120/1200x1440/340+2560+0  DP-0`; `*` marks the primary screen. */
const MONITOR = /^\s*\d+:\s+\+(\*?)\S+\s+(\d+)\/\d+x(\d+)\/\d+\+(-?\d+)\+(-?\d+)\s+(\S+)\s*$/u

/** The connected screens, left to right as they stand (then top to bottom). */
export const parseScreens = (listing: string): Screen[] =>
  listing
    .split('\n')
    .map((line) => MONITOR.exec(line))
    .filter((match): match is RegExpExecArray => match !== null)
    .map((match) => ({
      name: match[6] as string,
      x: Number(match[4]),
      y: Number(match[5]),
      width: Number(match[2]),
      height: Number(match[3]),
      primary: match[1] === '*',
    }))
    .toSorted((one, other) => one.x - other.x || one.y - other.y)
