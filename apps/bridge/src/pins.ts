import type { Collection } from '@better-youtube-music/contracts'
import type { NameLink } from '@better-youtube-music/contracts'
import { collectionKindOf, isNameBrowseId, isPlaylistId } from '@better-youtube-music/pear'

/** At most this many pins: the Pinned column shows them as tiles, not a scroll. */
export const MAX_PINS = 24

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

/** Words longer than this are no title; a picture is an https url of sane length. */
const MAX_TEXT = 300
const MAX_URL = 2_048

const isText = (value: unknown): boolean => typeof value === 'string' && value.length <= MAX_TEXT

const isPicture = (value: unknown): boolean =>
  value === null ||
  (typeof value === 'string' && value.length <= MAX_URL && value.startsWith('https://'))

const hasText = (value: Record<string, unknown>): boolean =>
  isText(value['title']) && isText(value['subtitle']) && isPicture(value['thumbnailUrl'])

const isNameLink = (value: unknown): value is NameLink =>
  isRecord(value) &&
  typeof value['text'] === 'string' &&
  value['text'] !== '' &&
  isNameBrowseId(value['browseId'])

/** A stored pin's names; a pin stored before names were kept has none, and a malformed name is dropped. */
const linksOf = (value: Record<string, unknown>): NameLink[] =>
  Array.isArray(value['links'])
    ? value['links'].filter(isNameLink).map(({ text, browseId }) => ({ text, browseId }))
    : []

/**
 * A pin as stored or as a panel sends it, or as the playlist-only format stored it (`playlistId`); anything else is
 * null, never trusted.
 */
export const toPin = (value: unknown): Collection | null => {
  if (!isRecord(value) || !hasText(value)) return null
  const { title, subtitle, thumbnailUrl } = value as Omit<Collection, 'kind' | 'browseId'>
  const links = linksOf(value)
  if ('playlistId' in value) {
    const { playlistId } = value
    return isPlaylistId(playlistId)
      ? { kind: 'playlist', browseId: `VL${playlistId}`, title, subtitle, links, thumbnailUrl }
      : null
  }
  const kind = collectionKindOf(value['browseId'])
  return kind !== null && kind === value['kind']
    ? { kind, browseId: value['browseId'] as string, title, subtitle, links, thumbnailUrl }
    : null
}

/** The pins file's text as pins: anything malformed is dropped, never trusted. */
export const parsePins = (text: string | null): Collection[] => {
  if (text === null) return []
  try {
    const value: unknown = JSON.parse(text)
    return Array.isArray(value)
      ? value
          .map(toPin)
          .filter((each): each is Collection => each !== null)
          .slice(0, MAX_PINS)
      : []
  } catch {
    return []
  }
}

/** Pins with this collection added at the end; pinning twice changes nothing. */
export const pin = (pins: readonly Collection[], collection: Collection): Collection[] | null => {
  if (pins.some((each) => each.browseId === collection.browseId)) return [...pins]
  return pins.length >= MAX_PINS ? null : [...pins, collection]
}

export const unpin = (pins: readonly Collection[], browseId: string): Collection[] =>
  pins.filter((each) => each.browseId !== browseId)

/** A pin takes the library's newer title and artwork, when the library still has the collection. */
export const refreshPins = (
  pins: readonly Collection[],
  library: readonly Collection[],
): Collection[] =>
  pins.map((each) => library.find((collection) => collection.browseId === each.browseId) ?? each)
