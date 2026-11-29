import type { Desktop } from '@better-youtube-music/desktop'
import type { PlatformContext } from '@better-youtube-music/platform'

/** Everything the wall command does to the machine, behind one seam so the steps can be tested. */
export type CommandResult = {
  readonly code: number
  readonly stdout: string
  readonly stderr: string
}

export type System = {
  /** The operating system, home folder and environment: the folders and programs follow from them. */
  readonly platform: PlatformContext
  /** The platform's window control, or none (windows placed by hand). */
  readonly desktop: Desktop
  /** The node binary running this command: PM2 runs the bridge with the same one. */
  readonly nodePath: string
  readonly repoRoot: string
  readonly run: (command: string, args: readonly string[], cwd?: string) => Promise<CommandResult>
  /** Starts a program that outlives this command (its own session, output discarded). */
  readonly spawnDetached: (command: string, args: readonly string[]) => void
  readonly readText: (path: string) => Promise<string | null>
  /** Writes atomically, creating the folder; `mode` applies to the file. */
  readonly writeText: (path: string, text: string, mode: number) => Promise<void>
  readonly exists: (path: string) => Promise<boolean>
  readonly randomHex: (bytes: number) => string
  readonly sleep: (ms: number) => Promise<void>
  /** Whether a GET of the url answers at all (any status). */
  readonly answers: (url: string) => Promise<boolean>
  /** GETs the url's text; null when nothing answers. */
  readonly getText: (url: string) => Promise<string | null>
  /** POSTs a JSON body; the status and text of the answer, or null when nothing answers. */
  readonly post: (
    url: string,
    body: unknown,
  ) => Promise<{ readonly status: number; readonly text: string } | null>
}
