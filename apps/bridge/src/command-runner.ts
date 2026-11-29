import type { Command, ScreenArea } from '@better-youtube-music/contracts'
import {
  type PearClient,
  SIGN_IN_SCRIPT,
  type WatchTarget,
  autoplayScript,
  mixScript,
  playScript,
  playlistIdOf,
} from '@better-youtube-music/pear'
import type { Log } from '@better-youtube-music/log'
import {
  type WallCommand,
  changesLikeState,
  changesPosition,
  changesQueue,
  isWallCommand,
  toPearCall,
} from './commands.ts'
import type { CinemaPanel } from './cinema-panel.ts'
import type { CollectionReader } from './collection-reader.ts'
import type { HiddenStore } from './hidden-store.ts'
import type { PearLink } from './pear-link.ts'
import type { PageFailure, PearPage } from './pear-page.ts'
import { MAX_PINS, pin, unpin } from './pins.ts'
import type { RestoreRunner } from './restore-runner.ts'
import type { SettingsStore } from './settings-store.ts'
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
  readonly collections: Pick<CollectionReader, 'read'>
  readonly state: WallState
  readonly link: Pick<PearLink, 'refreshQueue' | 'refreshLikeState' | 'refreshPosition'>
  readonly settings: Pick<SettingsStore, 'save'>
  readonly restorer: RestoreRunner
  readonly cinema: Pick<CinemaPanel, 'toggle' | 'hide'>
  readonly hidden: Pick<HiddenStore, 'change'>
  readonly log: Log
}

/** YouTube Music takes a moment to load the new queue after a navigation to play. */
export const QUEUE_SETTLE_MS = 1_500

const pageFailure = (failure: PageFailure): CommandOutcome => ({
  ok: false,
  status: 503,
  error: failure.detail,
  reason: failure.reason,
})

export const createCommandRunner = ({
  client,
  page,
  collections,
  pearWindow,
  state,
  link,
  settings,
  restorer,
  cinema,
  hidden,
  log,
}: CommandRunnerOptions) => {
  /** A navigation to play, as a click does; the queue is re-read once YouTube Music has loaded it. */
  /** Runs a script that navigates to a watch page, as a click does; the queue is read once it settles. */
  const navigate = async (script: string): Promise<CommandOutcome> => {
    const result = await page.evaluate(script)
    if (!result.ok) return pageFailure(result)
    if (result.value !== true)
      return { ok: false, status: 503, error: 'YouTube Music’s page is not ready' }
    setTimeout(() => void link.refreshQueue(), QUEUE_SETTLE_MS)
    return { ok: true }
  }

  const startPlaying = (target: WatchTarget): Promise<CommandOutcome> =>
    navigate(playScript(target))

  /** YouTube Music's own mix of a collection: its header's "Start mix" (panels.md: Contents). */
  const playMix = async (browseId: string): Promise<CommandOutcome> => {
    const read = await collections.read(browseId)
    if (!read.ok) return pageFailure(read)
    const { mix } = read.value
    return mix === null
      ? { ok: false, status: 404, error: 'YouTube Music offers no mix of that collection' }
      : navigate(mixScript(mix))
  }

  /** A playlist plays by its own id; an album or an artist by the list its page names, or its first song. */
  const playCollection = async (browseId: string): Promise<CommandOutcome> => {
    const playlistId = playlistIdOf(browseId)
    if (playlistId !== null) return startPlaying({ playlistId })
    const read = await collections.read(browseId)
    if (!read.ok) return pageFailure(read)
    const listed = read.value.playlistId
    const first = read.value.contents.tracks[0]
    if (listed !== null) return startPlaying({ playlistId: listed })
    if (first !== undefined) return startPlaying({ videoId: first.videoId })
    return { ok: false, status: 404, error: 'that collection has nothing to play' }
  }

  /** A song within its collection, so what follows is the rest of it. */
  const playTrack = async (browseId: string, videoId: string): Promise<CommandOutcome> => {
    const read = await collections.read(browseId)
    if (!read.ok) return pageFailure(read)
    if (!read.value.contents.tracks.some((track) => track.videoId === videoId))
      return { ok: false, status: 404, error: 'that song is not in the collection' }
    const { playlistId } = read.value
    return startPlaying(playlistId === null ? { videoId } : { videoId, playlistId })
  }

  const runWallCommand = async (command: WallCommand): Promise<CommandOutcome> => {
    switch (command.type) {
      case 'sign-in': {
        const result = await page.evaluate(SIGN_IN_SCRIPT)
        if (!result.ok) return pageFailure(result)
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
      case 'play-collection':
        return playCollection(command.browseId)
      case 'play-track':
        return playTrack(command.browseId, command.videoId)
      case 'play-song':
        return startPlaying({ videoId: command.videoId })
      case 'play-mix':
        return playMix(command.browseId)
      case 'pin-collection': {
        const { playlists, artists, albums } = state.library()
        const listed = [...playlists, ...artists, ...albums].find(
          (each) => each.browseId === command.collection.browseId,
        )
        const pinned = pin(state.pins(), listed ?? command.collection)
        if (pinned === null)
          return { ok: false, status: 409, error: `at most ${MAX_PINS} can be pinned` }
        state.setPins(pinned)
        return { ok: true }
      }
      case 'set-autoplay': {
        const result = await page.evaluate(autoplayScript(command.enabled))
        if (!result.ok) return pageFailure(result)
        if (result.value === 'no-switch')
          return {
            ok: false,
            status: 503,
            error: 'YouTube Music shows no Auto-play switch: open the player in Pear',
          }
        if (result.value !== 'set')
          return { ok: false, status: 503, error: 'YouTube Music’s Auto-play switch did not turn' }
        log('autoplay.set', { enabled: command.enabled })
        void link.refreshQueue()
        return { ok: true }
      }
      case 'set-settings': {
        const saved = await settings.save(command.settings)
        if (!saved.ok) return { ok: false, status: 400, error: saved.error }
        // Applied in the background: the panel hears the new settings at once, the windows follow.
        void restorer.request()
        return { ok: true }
      }
      // Shown at once; the gist follows in the background (architecture.md: hidden).
      case 'hide-item':
        void hidden.change({ op: 'hide', kind: command.kind, id: command.id, title: command.title })
        return { ok: true }
      case 'show-item':
        void hidden.change({ op: 'show', kind: command.kind, id: command.id })
        return { ok: true }
      case 'toggle-panel':
        return cinema.toggle()
      case 'hide-panel':
        return cinema.hide()
      // unpin-collection: the last wall command, so no path falls out of the switch.
      default:
        state.setPins(unpin(state.pins(), command.browseId))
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
      if (changesPosition(command)) void link.refreshPosition()
    } else {
      log('command.failed', { type: command.type, status: outcome.status, detail: outcome.error })
    }
    return outcome
  }

  return { run }
}

export type CommandRunner = ReturnType<typeof createCommandRunner>
