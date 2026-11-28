import type { ArtistAbout, Collection } from '@better-youtube-music/contracts'
import { collectionKindOf } from './collection-ids.ts'
import { artistSongsBrowseId } from './collection.ts'
import { type Json, asString, at, findAll, lastThumbnailUrl, runsText } from './json.ts'
import { parseArtistAbout } from './now-playing.ts'

/** A discography lists 100 albums a page: at most 2,000 albums are read. */
export const MAX_DISCOGRAPHY_PAGES = 20

/**
 * The shelves an artist page is told apart by: their titles, as YouTube Music writes them in the account's
 * language (English). "Singles and EPs" is never read.
 */
export const ALBUMS_SHELF_TITLE = 'Albums'
export const RELATED_SHELF_TITLE = 'Fans might also like'

/** The browse that lists all of an artist's albums: the Albums shelf's "More". */
export type DiscographyBrowse = { readonly browseId: string; readonly params: string }

/** What an artist's page holds, before their songs and discography are read. */
export type ArtistShelves = {
  readonly about: ArtistAbout | null
  /** The playlist of all their songs, which their top songs link to. */
  readonly songsBrowseId: string | null
  /** The Albums shelf's own tiles: all the albums when it has no "More". */
  readonly albums: readonly Collection[]
  readonly discography: DiscographyBrowse | null
  readonly related: readonly Collection[]
}

const DISCOGRAPHY_ID = /^MPADUC[\w-]{1,128}$/u
/** A browse's params as YouTube Music writes them: url-encoded base64. */
const PARAMS = /^[\w%=-]{1,512}$/u
const YEAR = /^\d{4}$/u
const SEPARATOR = ' • '
const ARTIST_PAGE = 'MUSIC_PAGE_TYPE_ARTIST'

export const isDiscographyBrowse = (browseId: unknown, params: unknown): boolean =>
  typeof browseId === 'string' &&
  DISCOGRAPHY_ID.test(browseId) &&
  typeof params === 'string' &&
  PARAMS.test(params)

const titleOf = (shelf: Json): string =>
  runsText(at(shelf, 'header', 'musicCarouselShelfBasicHeaderRenderer', 'title'))

const shelfTitled = (page: Json, title: string): Json =>
  findAll(page, 'musicCarouselShelfRenderer').find((shelf) => titleOf(shelf) === title)

const tiles = (shelf: Json): Json[] => findAll(shelf, 'musicTwoRowItemRenderer')

const tileBrowseId = (tile: Json): string | null =>
  asString(at(tile, 'navigationEndpoint', 'browseEndpoint', 'browseId'))

const tileThumbnail = (tile: Json): string | null =>
  lastThumbnailUrl(at(tile, 'thumbnailRenderer', 'musicThumbnailRenderer', 'thumbnail'))

/** An album tile, subtitled with its year alone ("Album • 2026" and "2026" both read "2026"). */
const toAlbum = (tile: Json): Collection | null => {
  const browseId = tileBrowseId(tile)
  if (collectionKindOf(browseId) !== 'album') return null
  return {
    kind: 'album',
    browseId: browseId as string,
    title: runsText(at(tile, 'title')),
    subtitle:
      runsText(at(tile, 'subtitle'))
        .split(SEPARATOR)
        .find((part) => YEAR.test(part)) ?? '',
    links: [],
    thumbnailUrl: tileThumbnail(tile),
  }
}

/** A related artist's tile, subtitled with their audience. */
const toArtist = (tile: Json): Collection | null => {
  const endpoint = at(tile, 'navigationEndpoint', 'browseEndpoint')
  const browseId = asString(at(endpoint, 'browseId'))
  const pageType = at(
    endpoint,
    'browseEndpointContextSupportedConfigs',
    'browseEndpointContextMusicConfig',
    'pageType',
  )
  if (pageType !== ARTIST_PAGE || !browseId?.startsWith('UC')) return null
  return {
    kind: 'artist',
    browseId,
    title: runsText(at(tile, 'title')),
    subtitle: runsText(at(tile, 'subtitle')),
    links: [],
    thumbnailUrl: tileThumbnail(tile),
  }
}

const present = <T>(each: T | null): each is T => each !== null

const discographyOf = (shelf: Json): DiscographyBrowse | null => {
  const endpoint = at(
    shelf,
    'header',
    'musicCarouselShelfBasicHeaderRenderer',
    'moreContentButton',
    'buttonRenderer',
    'navigationEndpoint',
    'browseEndpoint',
  )
  const browseId = at(endpoint, 'browseId')
  const params = at(endpoint, 'params')
  return isDiscographyBrowse(browseId, params)
    ? { browseId: browseId as string, params: params as string }
    : null
}

/** An artist's page (`UC…`): their header, the list of all their songs, their Albums shelf and related artists. */
export const parseArtistPage = (page: Json, browseId: string): ArtistShelves => {
  const albums = shelfTitled(page, ALBUMS_SHELF_TITLE)
  return {
    about: parseArtistAbout(page, browseId),
    songsBrowseId: artistSongsBrowseId(page),
    albums: tiles(albums).map(toAlbum).filter(present),
    discography: discographyOf(albums),
    related: tiles(shelfTitled(page, RELATED_SHELF_TITLE)).map(toArtist).filter(present),
  }
}

/** The albums of a discography's pages, in YouTube Music's order, each once. */
export const parseDiscography = (pages: readonly Json[]): Collection[] => {
  const seen = new Set<string>()
  return pages
    .flatMap(tiles)
    .map(toAlbum)
    .filter(present)
    .filter((each) => !seen.has(each.browseId) && seen.add(each.browseId))
}

/** The token for a discography's next page; null on its last. */
export const discographyContinuation = (page: Json): string | null =>
  findAll(page, 'nextContinuationData')
    .map((data) => asString(at(data, 'continuation')))
    .find((token): token is string => token !== null) ?? null

/** Albums by year, newest first; within a year YouTube Music's order stays, and albums without a year come last. */
export const newestFirst = (albums: readonly Collection[]): Collection[] =>
  albums.toSorted((a, b) => Number(b.subtitle || 0) - Number(a.subtitle || 0))
