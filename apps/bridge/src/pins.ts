import type { Playlist } from '@music-wall/contracts'
import { isPlaylistId } from '@music-wall/pear'

/** At most this many pinned lists: the middle column shows them as tiles, not a scroll. */
export const MAX_PINS = 24

const isPlaylist = (value: unknown): value is Playlist => {
  if (typeof value !== 'object' || value === null) return false
  const { playlistId, title, subtitle, thumbnailUrl } = value as Record<string, unknown>
  return (
    isPlaylistId(playlistId) &&
    typeof title === 'string' &&
    typeof subtitle === 'string' &&
    (thumbnailUrl === null || typeof thumbnailUrl === 'string')
  )
}

/** The pins file's text as pins: anything malformed is dropped, never trusted. */
export const parsePins = (text: string | null): Playlist[] => {
  if (text === null) return []
  try {
    const value: unknown = JSON.parse(text)
    return Array.isArray(value) ? value.filter(isPlaylist).slice(0, MAX_PINS) : []
  } catch {
    return []
  }
}

/** Pins with this playlist added at the end; pinning twice changes nothing. */
export const pin = (pins: readonly Playlist[], playlist: Playlist): Playlist[] | null => {
  if (pins.some((each) => each.playlistId === playlist.playlistId)) return [...pins]
  return pins.length >= MAX_PINS ? null : [...pins, playlist]
}

export const unpin = (pins: readonly Playlist[], playlistId: string): Playlist[] =>
  pins.filter((each) => each.playlistId !== playlistId)

/** A pin takes the library's newer title and artwork, when the library still has the playlist. */
export const refreshPins = (pins: readonly Playlist[], library: readonly Playlist[]): Playlist[] =>
  pins.map((each) => library.find((playlist) => playlist.playlistId === each.playlistId) ?? each)
