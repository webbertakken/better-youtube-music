import type { CollectionContents, Track } from '@better-youtube-music/contracts'
import { collectionKindOf, isPlaylistId, playlistIdOf } from './collection-ids.ts'
import { type Json, asArray, asString, at, findAll, lastThumbnailUrl, runsText } from './json.ts'

/** A playlist answers about 100 tracks a page: at most 2,000 tracks are read. */
export const MAX_COLLECTION_PAGES = 20

export type ParsedCollection = {
  readonly contents: CollectionContents
  /** The list a Play starts, and that a track plays within; null when the page names none. */
  readonly playlistId: string | null
}

const flexText = (row: Json, column: number): string =>
  runsText(at(row, 'flexColumns', column, 'musicResponsiveListItemFlexColumnRenderer', 'text'))

const rowPlaylistId = (row: Json): string | null =>
  asString(
    at(
      row,
      'flexColumns',
      0,
      'musicResponsiveListItemFlexColumnRenderer',
      'text',
      'runs',
      0,
      'navigationEndpoint',
      'watchEndpoint',
      'playlistId',
    ),
  )

/** The song rows of the pages; rows without a video (the shuffle row, unavailable songs) are left out. */
const songRows = (pages: readonly Json[]): Json[] =>
  pages
    .flatMap((page) => findAll(page, 'musicResponsiveListItemRenderer'))
    .filter((row) => asString(at(row, 'playlistItemData', 'videoId')) !== null)

/** Per row: the artist, but an artist's songs name their album (the last column), and an album's rows leave it to the header. */
const subtitleOf = (browseId: string, row: Json, albumArtist: string): string => {
  const kind = collectionKindOf(browseId)
  if (kind === 'artist') return flexText(row, asArray(at(row, 'flexColumns')).length - 1)
  const artist = flexText(row, 1)
  return kind === 'album' && artist === '' ? albumArtist : artist
}

const toTrack = (browseId: string, row: Json, albumArtist: string): Track => ({
  videoId: asString(at(row, 'playlistItemData', 'videoId')) as string,
  title: flexText(row, 0),
  subtitle: subtitleOf(browseId, row, albumArtist),
  durationText: runsText(
    at(row, 'fixedColumns', 0, 'musicResponsiveListItemFixedColumnRenderer', 'text'),
  ),
  thumbnailUrl: lastThumbnailUrl(at(row, 'thumbnail', 'musicThumbnailRenderer', 'thumbnail')),
})

/** The list an artist page's Play button starts (their mix), when the page is one. */
const headerPlaylistId = (page: Json): string | null => {
  const header = findAll(page, 'musicImmersiveHeaderRenderer')[0]
  const playlistId = findAll(at(header, 'playButton'), 'watchEndpoint').map((each) =>
    at(each, 'playlistId'),
  )[0]
  return isPlaylistId(playlistId) ? playlistId : null
}

/** The playlist of all an artist's songs, which their page's top songs link to; null when the page has none. */
export const artistSongsBrowseId = (page: Json): string | null => {
  const shelf = findAll(page, 'musicShelfRenderer')[0]
  const browseId = asString(at(shelf, 'bottomEndpoint', 'browseEndpoint', 'browseId'))
  return collectionKindOf(browseId) === 'playlist' ? browseId : null
}

const songCount = (count: number): string => `${count} ${count === 1 ? 'song' : 'songs'}`

const SEPARATOR = ' • '
const SIZE = /\d.*\b(tracks?|songs?)\b/iu

/** The header's second subtitle from its size on ("42 tracks • 2 hours"): a public playlist leads with its views. */
const summaryOf = (header: Json): string | null => {
  const parts = runsText(at(header, 'secondSubtitle')).split(SEPARATOR)
  const start = parts.findIndex((part) => SIZE.test(part))
  return start === -1 ? null : parts.slice(start).join(SEPARATOR)
}

/**
 * A collection's pages (its browse page and the continuations of its track shelf) as its contents.
 * The summary is YouTube Music's own ("93 tracks • 6 hours"); an artist's library page has none, so its songs are counted.
 */
export const parseCollection = (browseId: string, pages: readonly Json[]): ParsedCollection => {
  const header = findAll(pages[0], 'musicResponsiveHeaderRenderer')[0]
  const albumArtist = runsText(at(header, 'straplineTextOne'))
  const rows = songRows(pages)
  const tracks = rows.map((row) => toTrack(browseId, row, albumArtist))
  const listed = rows.map(rowPlaylistId).find(isPlaylistId) ?? null
  return {
    contents: {
      browseId,
      summary: summaryOf(header) ?? songCount(tracks.length),
      tracks,
    },
    playlistId: playlistIdOf(browseId) ?? headerPlaylistId(pages[0]) ?? listed,
  }
}

/**
 * The token for more of a collection's tracks: only the track shelf's own (first page) or the appended
 * items' (later pages), never the page's suggestions.
 */
export const collectionContinuation = (page: Json): string | null =>
  [
    ...findAll(page, 'musicPlaylistShelfRenderer'),
    ...findAll(page, 'appendContinuationItemsAction'),
  ]
    .flatMap((shelf) => findAll(shelf, 'continuationCommand'))
    .map((command) => asString(at(command, 'token')))
    .find((token): token is string => token !== null) ?? null
