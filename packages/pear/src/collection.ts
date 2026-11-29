import type { CollectionContents, Track } from '@better-youtube-music/contracts'
import { collectionKindOf, isPlaylistId, playlistIdOf } from './collection-ids.ts'
import { type Json, asArray, asString, at, findAll, lastThumbnailUrl, runsText } from './json.ts'
import { nameLinks } from './name-links.ts'

/** A playlist answers about 100 tracks a page: at most 2,000 tracks are read. */
export const MAX_COLLECTION_PAGES = 20

/** What a collection's "Start mix" plays: YouTube Music's radio of it. */
export type MixEndpoint = { readonly playlistId: string; readonly params: string }

export type ParsedCollection = {
  readonly contents: CollectionContents
  /** The list a Play starts, and that a track plays within; null when the page names none. */
  readonly playlistId: string | null
  /** The header menu's "Start mix"; null when it offers none. */
  readonly mix: MixEndpoint | null
}

/** Mix params as YouTube Music writes them: url-encoded base64. */
const MIX_PARAMS = /^[\w%=-]{1,128}$/u
const MIX_ICON = 'MIX'

export const isMixEndpoint = (value: unknown): value is MixEndpoint =>
  isPlaylistId(at(value, 'playlistId')) && MIX_PARAMS.test(asString(at(value, 'params')) ?? '')

/** The header menu's item with the mix icon, whatever its words say in the account's language. */
const mixOf = (header: Json): MixEndpoint | null => {
  const item = findAll(header, 'menuNavigationItemRenderer').find(
    (each) => at(each, 'icon', 'iconType') === MIX_ICON,
  )
  const endpoint = at(item, 'navigationEndpoint', 'watchPlaylistEndpoint')
  return isMixEndpoint(endpoint)
    ? { playlistId: endpoint.playlistId, params: endpoint.params }
    : null
}

const flexLine = (row: Json, column: number): Json =>
  at(row, 'flexColumns', column, 'musicResponsiveListItemFlexColumnRenderer', 'text')

const flexText = (row: Json, column: number): string => runsText(flexLine(row, column))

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

/** The album's artist, as its header's strapline names them: its rows leave the artist out. */
type AlbumArtist = { readonly text: string; readonly line: Json }

/** Per row: the artist, but an artist's songs name their album (the last column), and an album's rows leave it to the header. */
const subtitleLineOf = (browseId: string, row: Json, albumArtist: AlbumArtist): Json => {
  const kind = collectionKindOf(browseId)
  if (kind === 'artist') return flexLine(row, asArray(at(row, 'flexColumns')).length - 1)
  return kind === 'album' && flexText(row, 1) === '' ? albumArtist.line : flexLine(row, 1)
}

const toTrack = (browseId: string, row: Json, albumArtist: AlbumArtist): Track => ({
  videoId: asString(at(row, 'playlistItemData', 'videoId')) as string,
  title: flexText(row, 0),
  subtitle: runsText(subtitleLineOf(browseId, row, albumArtist)),
  links: nameLinks(subtitleLineOf(browseId, row, albumArtist)),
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

/** The header's subtitle as a library row words it: "Album • {artist} • 2008"; the artist is the strapline's. */
const headerSubtitle = (header: Json, albumArtist: AlbumArtist): string => {
  const parts = runsText(at(header, 'subtitle'))
    .split(SEPARATOR)
    .filter((part) => part !== '')
  if (albumArtist.text !== '') parts.splice(1, 0, albumArtist.text)
  return parts.join(SEPARATOR)
}

/**
 * A collection's pages (its browse page and the continuations of its track shelf) as its contents.
 * The summary is YouTube Music's own ("93 tracks • 6 hours"); an artist's library page has none, so its songs are counted.
 */
export const parseCollection = (browseId: string, pages: readonly Json[]): ParsedCollection => {
  const header = findAll(pages[0], 'musicResponsiveHeaderRenderer')[0]
  const strapline = at(header, 'straplineTextOne')
  const albumArtist = { text: runsText(strapline), line: strapline }
  const rows = songRows(pages)
  const tracks = rows.map((row) => toTrack(browseId, row, albumArtist))
  const listed = rows.map(rowPlaylistId).find(isPlaylistId) ?? null
  return {
    contents: {
      browseId,
      title: runsText(at(header, 'title')),
      subtitle: headerSubtitle(header, albumArtist),
      links: [...nameLinks(strapline), ...nameLinks(at(header, 'subtitle'))],
      thumbnailUrl: lastThumbnailUrl(
        at(header, 'thumbnail', 'musicThumbnailRenderer', 'thumbnail'),
      ),
      hasMix: mixOf(header) !== null,
      summary: summaryOf(header) ?? songCount(tracks.length),
      tracks,
    },
    playlistId: playlistIdOf(browseId) ?? headerPlaylistId(pages[0]) ?? listed,
    mix: mixOf(header),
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
