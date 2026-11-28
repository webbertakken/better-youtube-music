import type { CollectionKind } from '@better-youtube-music/contracts'

/**
 * A collection's browse id: its kind's prefix, then YouTube's id alphabet. An artist is either the library's songs
 * by them (`MPLAUC…`) or their YouTube Music page (`UC…`).
 */
const COLLECTION_BROWSE_ID = /^(VL|MPLAUC|UC|MPREb_)[\w-]{1,128}$/u
const KIND_OF_PREFIX: Readonly<Record<string, CollectionKind>> = {
  VL: 'playlist',
  MPLAUC: 'artist',
  UC: 'artist',
  MPREb_: 'album',
}
const PLAYLIST_BROWSE_PREFIX = 'VL'
const PLAYLIST_ID = /^[\w-]{2,128}$/u
const VIDEO_ID = /^[\w-]{1,64}$/u

/** The kind of collection a browse id names, or null for anything that is not one. */
export const collectionKindOf = (value: unknown): CollectionKind | null => {
  if (typeof value !== 'string') return null
  const prefix = COLLECTION_BROWSE_ID.exec(value)?.[1]
  return prefix === undefined ? null : (KIND_OF_PREFIX[prefix] as CollectionKind)
}

/** A playlist's browse id is its playlist id behind `VL` (`VLLM` is Liked music). */
export const playlistIdOf = (browseId: string): string | null =>
  collectionKindOf(browseId) === 'playlist' ? browseId.slice(PLAYLIST_BROWSE_PREFIX.length) : null

export const isPlaylistId = (value: unknown): value is string =>
  typeof value === 'string' && PLAYLIST_ID.test(value)

export const isVideoId = (value: unknown): value is string =>
  typeof value === 'string' && VIDEO_ID.test(value)
