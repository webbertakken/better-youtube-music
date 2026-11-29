import { MANUAL_DESKTOP, type Desktop, type Run } from './port.ts'
import { createX11Desktop } from './x11.ts'

export type DesktopEnvironment = {
  /** Node's `process.platform`. */
  readonly platform: string
  readonly env: Readonly<Record<string, string | undefined>>
  readonly run: Run
  readonly host: string
}

/** The platform's adapter: X11 on Linux unless the session is Wayland; by hand everywhere else. */
export const selectDesktop = ({ platform, env, run, host }: DesktopEnvironment): Desktop =>
  platform === 'linux' && env['XDG_SESSION_TYPE'] !== 'wayland'
    ? createX11Desktop(run, host)
    : MANUAL_DESKTOP
