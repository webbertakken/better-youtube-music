import type { Collection, CollectionKind } from '@music-wall/contracts'
import { collectionKindOf } from './collection-ids.ts'
import { type Json, asString, at, findAll, lastThumbnailUrl, runsText } from './json.ts'

/** Library pages read per kind and refresh: about 25 items a page, so 500 of each. */
export const MAX_LIBRARY_PAGES = 20

/** The library page of each kind; its sort is the operator's own YouTube Music preference. */
export const LIBRARY_BROWSE_IDS: Readonly<Record<CollectionKind, string>> = {
  playlist: 'FEmusic_liked_playlists',
  artist: 'FEmusic_library_corpus_track_artists',
  album: 'FEmusic_liked_albums',
}

/** Playlists and albums are tiles; artists are rows of [name, "N songs"]. */
const toCollection = (kind: CollectionKind, item: Json): Collection | null => {
  const browseId = asString(at(item, 'navigationEndpoint', 'browseEndpoint', 'browseId'))
  if (browseId === null || collectionKindOf(browseId) !== kind) return null
  const isRow = kind === 'artist'
  const flexText = (column: number): string =>
    runsText(at(item, 'flexColumns', column, 'musicResponsiveListItemFlexColumnRenderer', 'text'))
  return {
    kind,
    browseId,
    title: isRow ? flexText(0) : runsText(at(item, 'title')),
    subtitle: isRow ? flexText(1) : runsText(at(item, 'subtitle')),
    thumbnailUrl: lastThumbnailUrl(
      at(item, isRow ? 'thumbnail' : 'thumbnailRenderer', 'musicThumbnailRenderer', 'thumbnail'),
    ),
  }
}

/**
 * The pages of one library shelf (its `LIBRARY_BROWSE_IDS` page and continuations) as collections, in
 * library order, each once. Anything not of the kind ("New playlist", stray tiles) is left out.
 */
export const parseLibrary = (kind: CollectionKind, pages: readonly Json[]): Collection[] => {
  const seen = new Set<string>()
  const renderer = kind === 'artist' ? 'musicResponsiveListItemRenderer' : 'musicTwoRowItemRenderer'
  return pages
    .flatMap((page) => findAll(page, renderer))
    .map((item) => toCollection(kind, item))
    .filter((collection): collection is Collection => collection !== null)
    .filter((collection) => !seen.has(collection.browseId) && seen.add(collection.browseId))
}

/** The token for the next page of a library answer, wherever YouTube Music put it this year. */
export const libraryContinuation = (page: Json): string | null =>
  [
    ...findAll(page, 'nextContinuationData').map((data) => at(data, 'continuation')),
    ...findAll(page, 'continuationCommand').map((command) => at(command, 'token')),
  ]
    .map(asString)
    .find((token): token is string => token !== null) ?? null
