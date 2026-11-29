import type { Command, ScreenArea, Settings } from '@better-youtube-music/contracts'
import { type HttpMethod, collectionKindOf, isVideoId } from '@better-youtube-music/pear'
import { MAX_HIDDEN_TITLE, isHiddenId } from './hidden.ts'
import { toPin } from './pins.ts'

export type CommandParse =
  | { readonly ok: true; readonly command: Command }
  | { readonly ok: false; readonly error: string }

export type PearCall = {
  readonly method: HttpMethod
  readonly path: string
  readonly body?: unknown
}

/** Commands that carry nothing but their type. */
const SIMPLE = new Set([
  'toggle-panel',
  'hide-panel',
  'toggle-play',
  'next',
  'previous',
  'toggle-mute',
  'shuffle',
  'cycle-repeat',
  'like',
  'dislike',
])
const MAX_VOLUME = 100

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isIndex = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0

const rejected = (error: string): CommandParse => ({ ok: false, error })

/** Screens up to 16K: anything outside is not a panel measuring itself. */
const MAX_COORDINATE = 16_384
const MIN_AREA_SIDE = 200

const isCoordinate = (value: unknown, min: number): value is number =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= MAX_COORDINATE

const isScreenArea = (value: unknown): value is ScreenArea =>
  isRecord(value) &&
  isCoordinate(value['x'], -MAX_COORDINATE) &&
  isCoordinate(value['y'], -MAX_COORDINATE) &&
  isCoordinate(value['width'], MIN_AREA_SIDE) &&
  isCoordinate(value['height'], MIN_AREA_SIDE)

/** A panel's `POST /api/commands` body, validated. Anything off is rejected with the reason. */
export const parseCommand = (body: unknown): CommandParse => {
  if (!isRecord(body) || typeof body['type'] !== 'string') return rejected('command.type missing')
  const type = body['type']
  if (SIMPLE.has(type)) return { ok: true, command: { type } as Command }
  switch (type) {
    case 'seek': {
      const seconds = body['seconds']
      return typeof seconds === 'number' && Number.isFinite(seconds) && seconds >= 0
        ? { ok: true, command: { type, seconds } }
        : rejected('seek.seconds must be a number ≥ 0')
    }
    case 'volume': {
      const volume = body['volume']
      return typeof volume === 'number' &&
        Number.isFinite(volume) &&
        volume >= 0 &&
        volume <= MAX_VOLUME
        ? { ok: true, command: { type, volume } }
        : rejected('volume.volume must be a number from 0 to 100')
    }
    case 'play-queue-item':
    case 'remove-queue-item': {
      const index = body['index']
      return isIndex(index)
        ? { ok: true, command: { type, index } }
        : rejected(`${type}.index must be an index`)
    }
    case 'enqueue': {
      const { videoId, position } = body
      if (!isVideoId(videoId)) return rejected('enqueue.videoId is not a video id')
      if (position !== 'next' && position !== 'end')
        return rejected('enqueue.position must be next or end')
      return { ok: true, command: { type, videoId, position } }
    }
    case 'sign-in': {
      const area = body['area']
      if (area === undefined) return { ok: true, command: { type } }
      return isScreenArea(area)
        ? { ok: true, command: { type, area } }
        : rejected('sign-in.area is not a screen area')
    }
    case 'pin-collection': {
      const collection = toPin(body['collection'])
      return collection === null
        ? rejected('pin-collection.collection is not a collection')
        : { ok: true, command: { type, collection } }
    }
    case 'play-collection':
    case 'play-mix':
    case 'unpin-collection': {
      const browseId = body['browseId']
      return collectionKindOf(browseId) === null
        ? rejected(`${type}.browseId is not a collection`)
        : { ok: true, command: { type, browseId: browseId as string } }
    }
    case 'play-song': {
      const videoId = body['videoId']
      return isVideoId(videoId)
        ? { ok: true, command: { type, videoId } }
        : rejected('play-song.videoId is not a video id')
    }
    case 'play-track': {
      const { browseId, videoId } = body
      if (collectionKindOf(browseId) === null)
        return rejected('play-track.browseId is not a collection')
      if (!isVideoId(videoId)) return rejected('play-track.videoId is not a video id')
      return { ok: true, command: { type, browseId: browseId as string, videoId } }
    }
    case 'set-autoplay': {
      const enabled = body['enabled']
      return typeof enabled === 'boolean'
        ? { ok: true, command: { type, enabled } }
        : rejected('set-autoplay.enabled must be true or false')
    }
    case 'set-settings': {
      // Checked whole against the connected screens when saved (settings-store.ts).
      const settings = body['settings']
      return isRecord(settings)
        ? { ok: true, command: { type, settings: settings as Settings } }
        : rejected('set-settings.settings is not an object')
    }
    case 'hide-item':
    case 'show-item': {
      const { kind, id, title } = body
      if (kind !== 'playlist' && kind !== 'video')
        return rejected(`${type}.kind must be playlist or video`)
      if (!isHiddenId(kind, id)) return rejected(`${type}.id is not a ${kind}`)
      if (type === 'show-item') return { ok: true, command: { type, kind, id } }
      return typeof title === 'string' && title.length <= MAX_HIDDEN_TITLE
        ? { ok: true, command: { type, kind, id, title } }
        : rejected('hide-item.title must be a title')
    }
    default:
      return rejected(`unknown command ${type}`)
  }
}

/** Commands YouTube Music's page or the bridge itself carries out, rather than Pear's API. */
export type WallCommand = Extract<
  Command,
  {
    type:
      | 'sign-in'
      | 'play-collection'
      | 'play-mix'
      | 'play-track'
      | 'play-song'
      | 'pin-collection'
      | 'unpin-collection'
      | 'set-settings'
      | 'set-autoplay'
      | 'toggle-panel'
      | 'hide-panel'
      | 'hide-item'
      | 'show-item'
  }
>
export type PearCommand = Exclude<Command, WallCommand>

const WALL_COMMANDS: ReadonlySet<string> = new Set([
  'sign-in',
  'play-collection',
  'play-mix',
  'play-track',
  'play-song',
  'pin-collection',
  'unpin-collection',
  'set-settings',
  'set-autoplay',
  'toggle-panel',
  'hide-panel',
  'hide-item',
  'show-item',
])

export const isWallCommand = (command: Command): command is WallCommand =>
  WALL_COMMANDS.has(command.type)

/** The Pear API call that carries out a command. */
export const toPearCall = (command: PearCommand): PearCall => {
  switch (command.type) {
    case 'toggle-play':
      return { method: 'POST', path: '/toggle-play' }
    case 'next':
      return { method: 'POST', path: '/next' }
    case 'previous':
      return { method: 'POST', path: '/previous' }
    case 'toggle-mute':
      return { method: 'POST', path: '/toggle-mute' }
    case 'shuffle':
      return { method: 'POST', path: '/shuffle' }
    case 'cycle-repeat':
      return { method: 'POST', path: '/switch-repeat', body: { iteration: 1 } }
    case 'like':
      return { method: 'POST', path: '/like' }
    case 'dislike':
      return { method: 'POST', path: '/dislike' }
    case 'seek':
      return { method: 'POST', path: '/seek-to', body: { seconds: command.seconds } }
    case 'volume':
      return { method: 'POST', path: '/volume', body: { volume: command.volume } }
    case 'play-queue-item':
      return { method: 'PATCH', path: '/queue', body: { index: command.index } }
    case 'remove-queue-item':
      return { method: 'DELETE', path: `/queue/${command.index}` }
    case 'enqueue':
      return {
        method: 'POST',
        path: '/queue',
        body: {
          videoId: command.videoId,
          insertPosition:
            command.position === 'next' ? 'INSERT_AFTER_CURRENT_VIDEO' : 'INSERT_AT_END',
        },
      }
  }
}

/** Commands after which the queue or the like state may differ, so the bridge reads them again. */
export const changesQueue = (command: Command): boolean =>
  ['next', 'previous', 'shuffle', 'play-queue-item', 'remove-queue-item', 'enqueue'].includes(
    command.type,
  )

export const changesLikeState = (command: Command): boolean =>
  command.type === 'like' || command.type === 'dislike'

/** Commands after which the video stands elsewhere or plays otherwise, so the bridge reads it at once. */
export const changesPosition = (command: Command): boolean =>
  ['seek', 'toggle-play', 'next', 'previous', 'play-queue-item'].includes(command.type)
