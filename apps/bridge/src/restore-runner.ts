import type { Log } from '@better-youtube-music/log'

/** Runs `better-youtube-music restore` to completion; answers its exit code. */
export type StartRestore = () => Promise<number>

export type RestoreRunner = { readonly request: () => Promise<void> }

/**
 * One restore at a time. Requests made while one runs are served by one more run after it,
 * so the last change is always applied and a burst of changes costs at most two runs.
 */
export const createRestoreRunner = (start: StartRestore, log: Log): RestoreRunner => {
  let running: Promise<void> | null = null
  let again = false

  const loop = async (): Promise<void> => {
    do {
      again = false
      log('restore.started')
      const code = await start()
      log(code === 0 ? 'restore.done' : 'restore.failed', { code })
    } while (again)
    running = null
  }

  return {
    request: () => {
      if (running !== null) {
        again = true
        return running
      }
      running = loop()
      return running
    },
  }
}
