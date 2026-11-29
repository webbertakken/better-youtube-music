import type { Log } from '@better-youtube-music/log'
import { MANUAL_DESKTOP, type Desktop, type Run } from './port.ts'
import { createWindowsDesktop } from './windows.ts'
import { createX11Desktop } from './x11.ts'

export type DesktopEnvironment = {
  /** Node's `process.platform`. */
  readonly platform: string
  readonly env: Readonly<Record<string, string | undefined>>
  readonly run: Run
  readonly host: string
  readonly log: Log
}

/**
 * The platform's adapter: X11 on Linux unless the session is Wayland, user32 on Windows, by hand everywhere else.
 * The Windows binding loads only on Windows; when it cannot, the windows are placed by hand.
 */
export const selectDesktop = async ({
  platform,
  env,
  run,
  host,
  log,
}: DesktopEnvironment): Promise<Desktop> => {
  if (platform === 'linux' && env['XDG_SESSION_TYPE'] !== 'wayland')
    return createX11Desktop(run, host)
  if (platform !== 'win32') return MANUAL_DESKTOP
  try {
    const { loadWin32 } = await import('./windows-user32.ts')
    return createWindowsDesktop(loadWin32(), log)
  } catch (error) {
    log('desktop.load.failed', { detail: String(error) })
    return MANUAL_DESKTOP
  }
}
