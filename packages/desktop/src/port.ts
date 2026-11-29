import type { Placement, Screen, ScreenArea } from '@better-youtube-music/contracts'

/**
 * The desktop port: what a platform's window control provides (docs/specs/003-system-architecture/architecture.md,
 * Platforms). A platform either controls windows, or leaves them to the operator.
 */

export type CommandResult = {
  readonly code: number
  readonly stdout: string
  readonly stderr: string
}

/** Runs a program to completion; the seam every desktop call goes through. */
export type Run = (command: string, args: readonly string[]) => Promise<CommandResult>

/** The windows the wall places: Pear is the Player, the queue page's app window the Panel. */
export type WindowRole = 'player' | 'panel'

/** Where a window stands among others: `above` every normal window, `below` them, or `normal`. */
export type Stacking = 'above' | 'below' | 'normal'

export type Point = { readonly x: number; readonly y: number }

export type ControlledDesktop = {
  readonly name: 'x11' | 'windows'
  readonly placement: Extract<Placement, 'automatic'>
  /** The connected screens, left to right as they stand (then top to bottom). */
  readonly listScreens: () => Promise<Screen[]>
  /** The role's window id, or null when it is not open. */
  readonly findWindow: (role: WindowRole) => Promise<string | null>
  /** Unmaximised, undecorated, at exactly `area`: the window's content fills it edge to edge. */
  readonly placeWindow: (id: string, area: ScreenArea) => Promise<void>
  /** Restacks a window without giving it focus. */
  readonly stackWindow: (id: string, stacking: Stacking) => Promise<void>
  readonly readStacking: (id: string) => Promise<Stacking>
  readonly isMinimised: (id: string) => Promise<boolean>
  /** Brings a minimised window back; the focus goes straight back to the window that held it. */
  readonly unminimiseWindow: (id: string) => Promise<void>
  /** The window with the keyboard focus, or null when none has it. */
  readonly activeWindow: () => Promise<string | null>
  /** Brings a window to the front and gives it focus. */
  readonly focusWindow: (id: string) => Promise<void>
  readonly isSameWindow: (one: string, other: string) => boolean
  /** Where the pointer is; read only, never moved. Null when unknown. */
  readonly readPointer: () => Promise<Point | null>
  /**
   * Lends this program's right to take the foreground to any program, so the bridge can focus the Panel for a key
   * this program was started by. Windows guards the foreground; X11 does not, so there it is nothing.
   */
  readonly lendFocus: () => Promise<void>
}

/** No window control: the operator places the windows by hand. */
export type ManualDesktop = {
  readonly name: 'manual'
  readonly placement: Extract<Placement, 'manual'>
}

export type Desktop = ControlledDesktop | ManualDesktop

export const MANUAL_DESKTOP: ManualDesktop = { name: 'manual', placement: 'manual' }
