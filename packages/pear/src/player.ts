import {
  IDLE_PLAYER,
  type LikeState,
  type Player,
  type RepeatMode,
  type Song,
} from '@better-youtube-music/contracts'
import { type Json, asString, at } from './json.ts'

const REPEAT_MODES: ReadonlySet<string> = new Set<RepeatMode>(['NONE', 'ALL', 'ONE'])
const LIKE_STATES: ReadonlySet<string> = new Set<LikeState>(['LIKE', 'DISLIKE', 'INDIFFERENT'])

const asNumber = (value: Json): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null

const asBoolean = (value: Json): boolean | null => (typeof value === 'boolean' ? value : null)

const asRepeat = (value: Json): RepeatMode | null =>
  typeof value === 'string' && REPEAT_MODES.has(value) ? (value as RepeatMode) : null

export const asLikeState = (value: Json): LikeState | null =>
  typeof value === 'string' && LIKE_STATES.has(value) ? (value as LikeState) : null

/** Pear's `SongInfo` (the `song` of its socket and `GET /api/v1/song`) as a song. */
export const toSong = (raw: Json): Song | null => {
  const videoId = asString(at(raw, 'videoId'))
  if (videoId === null) return null
  return {
    videoId,
    title: asString(at(raw, 'title')) ?? '',
    artist: asString(at(raw, 'artist')) ?? '',
    album: asString(at(raw, 'album')),
    artworkUrl: asString(at(raw, 'imageSrc')),
    durationSeconds: asNumber(at(raw, 'songDuration')) ?? 0,
  }
}

/** One message of Pear's `/api/v1/ws`, typed. Unknown or malformed messages are `null`. */
export type PearEvent =
  | { readonly kind: 'snapshot'; readonly changes: Partial<Player> }
  | { readonly kind: 'song-changed'; readonly changes: Partial<Player> }
  | { readonly kind: 'changed'; readonly changes: Partial<Player> }

type Changes = { -readonly [K in keyof Player]?: Player[K] }

const changesOf = (message: Json): Changes => {
  const changes: Changes = {}
  const song = at(message, 'song')
  if (song !== undefined) changes.song = toSong(song)
  const isPlaying = asBoolean(at(message, 'isPlaying'))
  if (isPlaying !== null) changes.isPlaying = isPlaying
  const position = asNumber(at(message, 'position'))
  if (position !== null) changes.positionSeconds = position
  const volume = asNumber(at(message, 'volume'))
  if (volume !== null) changes.volume = volume
  const muted = asBoolean(at(message, 'muted'))
  if (muted !== null) changes.muted = muted
  const repeat = asRepeat(at(message, 'repeat'))
  if (repeat !== null) changes.repeat = repeat
  const shuffle = asBoolean(at(message, 'shuffle'))
  if (shuffle !== null) changes.shuffle = shuffle
  return changes
}

const CHANGE_TYPES: ReadonlySet<string> = new Set([
  'PLAYER_STATE_CHANGED',
  'POSITION_CHANGED',
  'VOLUME_CHANGED',
  'REPEAT_CHANGED',
  'SHUFFLE_CHANGED',
])

export const parsePearEvent = (text: string): PearEvent | null => {
  let message: Json
  try {
    message = JSON.parse(text)
  } catch {
    return null
  }
  const type = asString(at(message, 'type'))
  if (type === 'PLAYER_INFO') return { kind: 'snapshot', changes: changesOf(message) }
  if (type === 'VIDEO_CHANGED') return { kind: 'song-changed', changes: changesOf(message) }
  if (type !== null && CHANGE_TYPES.has(type))
    return { kind: 'changed', changes: changesOf(message) }
  return null
}

/** A snapshot starts from scratch; every other event changes only what it names. */
export const applyPearEvent = (player: Player, event: PearEvent): Player =>
  event.kind === 'snapshot'
    ? { ...IDLE_PLAYER, likeState: player.likeState, ...event.changes }
    : { ...player, ...event.changes }

/** The page's video, as `PLAYBACK_SCRIPT` answers it: the position (to the millisecond) and whether it plays. */
export const parsePlayback = (
  value: Json,
): Pick<Player, 'positionSeconds' | 'isPlaying'> | null => {
  const currentTime = asNumber(at(value, 'currentTime'))
  const paused = asBoolean(at(value, 'paused'))
  if (currentTime === null || paused === null) return null
  return { positionSeconds: Math.round(currentTime * 1000) / 1000, isPlaying: !paused }
}
