/** The X11 desktop as Better YouTube Music sees it: windows found with `wmctrl`, placed with `wmctrl` and `xprop`. */

export type Rect = {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export type WindowInfo = { readonly id: string; readonly wmClass: string; readonly title: string }

export type CommandResult = {
  readonly code: number
  readonly stdout: string
  readonly stderr: string
}

/** Runs a program to completion; the seam every desktop call goes through. */
export type Run = (command: string, args: readonly string[]) => Promise<CommandResult>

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

/** Unmaximised, undecorated, at exactly `rect`: the window's content fills it edge to edge. */
export const placeWindow = async (run: Run, id: string, rect: Rect): Promise<void> => {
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
  await run('wmctrl', ['-i', '-r', id, '-e', `0,${rect.x},${rect.y},${rect.width},${rect.height}`])
}

/** Brings a window to the front and gives it focus. */
export const raiseWindow = async (run: Run, id: string): Promise<void> => {
  await run('wmctrl', ['-i', '-a', id])
}
