/** The X11 desktop: windows found with `wmctrl`, placed with `wmctrl` and `xprop`, screens from `xrandr`. */

import { PANEL_WINDOW_TITLE, type ScreenArea } from '@better-youtube-music/contracts'
import type { ControlledDesktop, Point, Run, Stacking, WindowRole } from './port.ts'
import { parseScreens } from './screens.ts'

export type WindowInfo = { readonly id: string; readonly wmClass: string; readonly title: string }

/** Pear's window class (Pear started as th-ch/youtube-music). */
export const PEAR_WM_CLASS = 'com.github.th-ch.youtube-music'

export const isPearWindow = (window: WindowInfo): boolean =>
  window.wmClass.startsWith(PEAR_WM_CLASS)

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

export const listWindows = async (run: Run, host: string): Promise<WindowInfo[]> =>
  parseWindows((await run('wmctrl', ['-lx'])).stdout, host)

/** Unmaximised, undecorated, at exactly `area`: the window's content fills it edge to edge. */
export const placeWindow = async (run: Run, id: string, area: ScreenArea): Promise<void> => {
  await run('wmctrl', ['-i', '-r', id, '-b', 'remove,maximized_vert,maximized_horz'])
  await run('wmctrl', ['-i', '-r', id, '-b', 'remove,fullscreen'])
  await run('xprop', [
    '-id',
    id,
    '-f',
    '_MOTIF_WM_HINTS',
    '32c',
    '-set',
    '_MOTIF_WM_HINTS',
    '2, 0, 0, 0, 0',
  ])
  await run('wmctrl', ['-i', '-r', id, '-e', `0,${area.x},${area.y},${area.width},${area.height}`])
}

/** Brings a window to the front and gives it focus. */
export const raiseWindow = async (run: Run, id: string): Promise<void> => {
  await run('wmctrl', ['-i', '-a', id])
}

const OTHER_STACKING: Readonly<Record<Stacking, string>> = {
  above: 'remove,below',
  below: 'remove,above',
  normal: 'remove,above,below',
}

/** Restacks a window without giving it focus. */
export const stackWindow = async (run: Run, id: string, stacking: Stacking): Promise<void> => {
  await run('wmctrl', ['-i', '-r', id, '-b', OTHER_STACKING[stacking]])
  if (stacking !== 'normal') await run('wmctrl', ['-i', '-r', id, '-b', `add,${stacking}`])
}

/** `xprop -id <id> _NET_WM_STATE`: `_NET_WM_STATE(ATOM) = _NET_WM_STATE_ABOVE, _NET_WM_STATE_FOCUSED`. */
export const readStacking = async (run: Run, id: string): Promise<Stacking> => {
  const { stdout } = await run('xprop', ['-id', id, '_NET_WM_STATE'])
  if (stdout.includes('_NET_WM_STATE_ABOVE')) return 'above'
  return stdout.includes('_NET_WM_STATE_BELOW') ? 'below' : 'normal'
}

/** Where the pointer is (`xdotool getmouselocation --shell`); read only, never moved. Null when unknown. */
export const readPointer = async (run: Run): Promise<Point | null> => {
  const { stdout } = await run('xdotool', ['getmouselocation', '--shell'])
  const x = /^X=(-?\d+)$/mu.exec(stdout)?.[1]
  const y = /^Y=(-?\d+)$/mu.exec(stdout)?.[1]
  return x === undefined || y === undefined ? null : { x: Number(x), y: Number(y) }
}

/** Ids as wmctrl writes them: `0x` and eight hex digits. */
const WINDOW_ID_DIGITS = 8

/** The window with the keyboard focus (`xdotool getactivewindow`, decimal), as wmctrl names it; null when none. */
export const readActiveWindow = async (run: Run): Promise<string | null> => {
  const { code, stdout } = await run('xdotool', ['getactivewindow'])
  const decimal = stdout.trim()
  if (code !== 0 || !/^\d+$/u.test(decimal)) return null
  return `0x${Number(decimal).toString(16).padStart(WINDOW_ID_DIGITS, '0')}`
}

/** wmctrl pads ids and xprop does not: compare them by value. */
export const isSameWindow = (one: string, other: string): boolean =>
  Number.parseInt(one, 16) === Number.parseInt(other, 16)

/** Whether the window is minimised: the window manager marks it hidden. */
export const isMinimised = async (run: Run, id: string): Promise<boolean> =>
  (await run('xprop', ['-id', id, '_NET_WM_STATE'])).stdout.includes('_NET_WM_STATE_HIDDEN')

/**
 * Brings a minimised window back. Cinnamon ignores a request to drop the hidden state and maps nothing back;
 * only activating does it. So the window is activated, and the focus goes straight back to the window that held it.
 */
export const unminimiseWindow = async (run: Run, id: string): Promise<void> => {
  const owner = await readActiveWindow(run)
  await raiseWindow(run, id)
  if (owner !== null && !isSameWindow(owner, id)) await raiseWindow(run, owner)
}

const isRoleWindow = (window: WindowInfo, role: WindowRole): boolean =>
  role === 'player' ? isPearWindow(window) : window.title.endsWith(PANEL_WINDOW_TITLE)

/** The X11 adapter of the desktop port; `host` is the hostname `wmctrl -l` prints beside each title. */
export const createX11Desktop = (run: Run, host: string): ControlledDesktop => ({
  name: 'x11',
  placement: 'automatic',
  listScreens: async () => parseScreens((await run('xrandr', ['--listmonitors'])).stdout),
  findWindow: async (role) =>
    (await listWindows(run, host)).find((window) => isRoleWindow(window, role))?.id ?? null,
  placeWindow: (id, area) => placeWindow(run, id, area),
  stackWindow: (id, stacking) => stackWindow(run, id, stacking),
  readStacking: (id) => readStacking(run, id),
  isMinimised: (id) => isMinimised(run, id),
  unminimiseWindow: (id) => unminimiseWindow(run, id),
  activeWindow: () => readActiveWindow(run),
  focusWindow: (id) => raiseWindow(run, id),
  isSameWindow,
  readPointer: () => readPointer(run),
  lendFocus: async () => undefined,
})
