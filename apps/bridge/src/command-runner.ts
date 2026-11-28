import type { Command, ScreenArea } from '@music-wall/contracts'
import { type PearClient, SIGN_IN_SCRIPT, playPlaylistScript } from '@music-wall/pear'
import type { Log } from '@music-wall/log'
import {
  type WallCommand,
  changesLikeState,
  changesQueue,
  isWallCommand,
  toPearCall,
} from './commands.ts'
import type { PearLink } from './pear-link.ts'
import type { PearPage } from './pear-page.ts'
import { MAX_PINS, pin, unpin } from './pins.ts'
import type { WallState } from './wall-state.ts'

/** How a command went, as the HTTP status and body the panels get. */
export type CommandOutcome =
  | { readonly ok: true }
  | {
      readonly ok: false
      readonly status: number
      readonly error: string
      readonly reason?: string
    }

/** Moves Pear's window; answers whether there was one to move. */
export type PearWindow = { readonly showAt: (area: ScreenArea) => Promise<boolean> }

export type CommandRunnerOptions = {
  readonly pearWindow: PearWindow
  readonly client: PearClient
  readonly page: PearPage
  readonly state: WallState
  readonly link: Pick<PearLink, 'refreshQueue' | 'refreshLikeState'>
  readonly log: Log
}

/** YouTube Music takes a moment to load a playlist's queue after the navigation. */
export const PLAYLIST_SETTLE_MS = 1_500

export const createCommandRunner = ({
  client,
  page,
  pearWindow,
  state,
  link,
  log,
}: CommandRunnerOptions) => {
  const runWallCommand = async (command: WallCommand): Promise<CommandOutcome> => {
    switch (command.type) {
      case 'sign-in': {
        const result = await page.evaluate(SIGN_IN_SCRIPT)
        if (!result.ok)
          return { ok: false, status: 503, error: result.detail, reason: result.reason }
        if (result.value === 'no-link') {
          return {
            ok: false,
            status: 503,
            error: 'YouTube Music shows no sign-in link; open it in Pear and sign in there',
          }
        }
        // Google's pages are no video: Pear stands in the panel that asked, until the sign-in is done.
        if (
          result.value === 'started' &&
          command.area !== undefined &&
          !(await pearWindow.showAt(command.area))
        ) {
          log('sign-in.window.missing')
        }
        return { ok: true }
      }
      case 'play-playlist': {
        const result = await page.evaluate(playPlaylistScript(command.playlistId))
        if (!result.ok)
          return { ok: false, status: 503, error: result.detail, reason: result.reason }
        if (result.value !== true)
          return { ok: false, status: 503, error: 'YouTube Music’s page is not ready' }
        setTimeout(() => void link.refreshQueue(), PLAYLIST_SETTLE_MS)
        return { ok: true }
      }
      case 'pin-playlist': {
        const playlist = state
          .library()
          .playlists.find((each) => each.playlistId === command.playlistId)
        if (playlist === undefined)
          return { ok: false, status: 404, error: 'that playlist is not in the library' }
        const pinned = pin(state.pins(), playlist)
        if (pinned === null)
          return { ok: false, status: 409, error: `at most ${MAX_PINS} lists can be pinned` }
        state.setPins(pinned)
        return { ok: true }
      }
      // unpin-playlist: the last wall command, so no path falls out of the switch.
      default:
        state.setPins(unpin(state.pins(), command.playlistId))
        return { ok: true }
    }
  }

  const runPearCommand = async (
    command: Exclude<Command, WallCommand>,
  ): Promise<CommandOutcome> => {
    const call = toPearCall(command)
    const result = await client.call(call.method, call.path, call.body)
    if (!result.ok) {
      return {
        ok: false,
        status: result.reason === 'offline' ? 503 : 502,
        error: result.detail,
        reason: result.reason,
      }
    }
    return { ok: true }
  }

  /** Carries out a validated command; afterwards re-reads whatever it may have changed. */
  const run = async (command: Command): Promise<CommandOutcome> => {
    const outcome = isWallCommand(command)
      ? await runWallCommand(command)
      : await runPearCommand(command)
    if (outcome.ok) {
      log('command.done', { type: command.type })
      if (changesQueue(command)) void link.refreshQueue()
      if (changesLikeState(command)) void link.refreshLikeState()
    } else {
      log('command.failed', { type: command.type, status: outcome.status, detail: outcome.error })
    }
    return outcome
  }

  return { run }
}

export type CommandRunner = ReturnType<typeof createCommandRunner>
