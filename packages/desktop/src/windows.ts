import { PANEL_WINDOW_TITLE, type Screen, type ScreenArea } from '@better-youtube-music/contracts'
import type { Log } from '@better-youtube-music/log'
import type { ControlledDesktop, Point, Stacking, WindowRole } from './port.ts'

/**
 * The Windows desktop: user32 behind a narrow seam (`Win32`), so the adapter's choices are tested anywhere; the
 * binding itself is `windows-user32.ts` (docs/specs/003-system-architecture/architecture.md, Platforms: windows).
 */

/** A monitor as `EnumDisplayMonitors` and `GetMonitorInfoW` tell it; `device` is `\\.\DISPLAY1`. */
export type Win32Monitor = ScreenArea & { readonly device: string; readonly primary: boolean }

/** The user32 calls the adapter makes; window handles are numbers. */
export type Win32 = {
  readonly monitors: () => readonly Win32Monitor[]
  /** Top-level windows, front to back (`EnumWindows`). */
  readonly topWindows: () => readonly number[]
  readonly isVisible: (hwnd: number) => boolean
  readonly title: (hwnd: number) => string
  /** The full path of the window's process image, or null when the process cannot be opened. */
  readonly processImage: (hwnd: number) => string | null
  readonly style: (hwnd: number) => number
  readonly setStyle: (hwnd: number, style: number) => void
  readonly exStyle: (hwnd: number) => number
  readonly isIconic: (hwnd: number) => boolean
  readonly isZoomed: (hwnd: number) => boolean
  readonly showWindow: (hwnd: number, command: number) => boolean
  readonly setWindowPos: (
    hwnd: number,
    insertAfter: number,
    x: number,
    y: number,
    width: number,
    height: number,
    flags: number,
  ) => boolean
  /** The foreground window, 0 when none. */
  readonly foreground: () => number
  readonly setForeground: (hwnd: number) => boolean
  readonly cursor: () => Point | null
  /** `AllowSetForegroundWindow(ASFW_ANY)`: false when this process has no right to lend. */
  readonly allowForegroundToAny: () => boolean
  /** Where a window stands (`GetWindowRect`); the end-to-end check reads placements back with it. */
  readonly windowRect: (hwnd: number) => ScreenArea | null
}

/** Shows a window in its restored size and place, without activating it. */
export const SW_SHOWNOACTIVATE = 4
const WS_CAPTION = 0x00c00000
const WS_THICKFRAME = 0x00040000
const WS_EX_TOPMOST = 0x8
const SWP_NOSIZE = 0x1
const SWP_NOMOVE = 0x2
const SWP_NOZORDER = 0x4
const SWP_NOACTIVATE = 0x10
const SWP_FRAMECHANGED = 0x20
const HWND_BOTTOM = 1
const HWND_TOPMOST = -1
const HWND_NOTOPMOST = -2

/** Restacking alone: neither moved, nor sized, nor activated. */
const RESTACK = SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE
/** Placing alone: its stacking kept, not activated, its dropped frame applied. */
const PLACE = SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED

/** Pear's process image on Windows (its Electron `productName`). */
export const PEAR_IMAGE = 'YouTube Music.exe'

const imageName = (path: string): string => path.slice(path.lastIndexOf('\\') + 1).toLowerCase()

const idOf = (hwnd: number): string => `0x${hwnd.toString(16)}`
const hwndOf = (id: string): number => Number.parseInt(id, 16)

const isRoleWindow = (win32: Win32, hwnd: number, role: WindowRole): boolean => {
  if (!win32.isVisible(hwnd)) return false
  if (role === 'panel') return win32.title(hwnd).endsWith(PANEL_WINDOW_TITLE)
  const image = win32.processImage(hwnd)
  return image !== null && imageName(image) === PEAR_IMAGE.toLowerCase()
}

const screenOf = ({ device, x, y, width, height, primary }: Win32Monitor): Screen => ({
  name: device.replace(/^\\\\\.\\/u, ''),
  x,
  y,
  width,
  height,
  primary,
})

/** The Windows adapter of the desktop port. */
export const createWindowsDesktop = (win32: Win32, log: Log): ControlledDesktop => {
  const restack = (hwnd: number, after: number): boolean =>
    win32.setWindowPos(hwnd, after, 0, 0, 0, 0, RESTACK)

  const STACK: Readonly<Record<Stacking, (hwnd: number) => void>> = {
    above: (hwnd) => void restack(hwnd, HWND_TOPMOST),
    below: (hwnd) => {
      restack(hwnd, HWND_NOTOPMOST)
      restack(hwnd, HWND_BOTTOM)
    },
    normal: (hwnd) => void restack(hwnd, HWND_NOTOPMOST),
  }

  return {
    name: 'windows',
    placement: 'automatic',
    listScreens: async () =>
      win32
        .monitors()
        .map(screenOf)
        .toSorted((one, other) => one.x - other.x || one.y - other.y),
    findWindow: async (role) => {
      const hwnd = win32.topWindows().find((each) => isRoleWindow(win32, each, role))
      return hwnd === undefined ? null : idOf(hwnd)
    },
    placeWindow: async (id, { x, y, width, height }) => {
      const hwnd = hwndOf(id)
      if (win32.isZoomed(hwnd)) win32.showWindow(hwnd, SW_SHOWNOACTIVATE)
      win32.setStyle(hwnd, (win32.style(hwnd) & ~(WS_CAPTION | WS_THICKFRAME)) >>> 0)
      win32.setWindowPos(hwnd, 0, x, y, width, height, PLACE)
    },
    stackWindow: async (id, stacking) => STACK[stacking](hwndOf(id)),
    readStacking: async (id) =>
      (win32.exStyle(hwndOf(id)) & WS_EX_TOPMOST) === 0 ? 'normal' : 'above',
    isMinimised: async (id) => win32.isIconic(hwndOf(id)),
    unminimiseWindow: async (id) => void win32.showWindow(hwndOf(id), SW_SHOWNOACTIVATE),
    activeWindow: async () => {
      const hwnd = win32.foreground()
      return hwnd === 0 ? null : idOf(hwnd)
    },
    focusWindow: async (id) => {
      if (!win32.setForeground(hwndOf(id))) log('desktop.focus.refused', { window: id })
    },
    isSameWindow: (one, other) => hwndOf(one) === hwndOf(other),
    readPointer: async () => win32.cursor(),
    lendFocus: async () => {
      if (!win32.allowForegroundToAny()) log('desktop.focus.lend.refused', {})
    },
  }
}
