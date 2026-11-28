/** Everything the wall command does to the machine, behind one seam so the steps can be tested. */
export type CommandResult = {
  readonly code: number
  readonly stdout: string
  readonly stderr: string
}

export type System = {
  readonly home: string
  readonly hostname: string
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
  /** POSTs a JSON body; the status and text of the answer, or null when nothing answers. */
  readonly post: (
    url: string,
    body: unknown,
  ) => Promise<{ readonly status: number; readonly text: string } | null>
}
