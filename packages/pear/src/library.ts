import type { Collection, CollectionKind } from '@better-youtube-music/contracts'
import { collectionKindOf } from './collection-ids.ts'
import { type Json, asString, at, findAll, lastThumbnailUrl, runsText } from './json.ts'
import { nameLinks } from './name-links.ts'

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
  const flexLine = (column: number): Json =>
    at(item, 'flexColumns', column, 'musicResponsiveListItemFlexColumnRenderer', 'text')
  const subtitle = isRow ? flexLine(1) : at(item, 'subtitle')
  return {
    kind,
    browseId,
    title: runsText(isRow ? flexLine(0) : at(item, 'title')),
    subtitle: runsText(subtitle),
    links: nameLinks(subtitle),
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

export type LibrarySortOption = { readonly title: string; readonly token: string }

export type LibrarySortMenu = {
  /** The order the shelf answers in: the operator's saved YouTube Music preference. */
  readonly selected: string | null
  /** In YouTube Music's order: "Recently saved" first, then "A to Z", "Z to A" (and "Most songs" for artists). */
  readonly options: readonly LibrarySortOption[]
}

/** Where "Recently saved" stands in every shelf's sort menu (seen on all three shelves; titles are localised). */
export const RECENTLY_SAVED_OPTION = 0

/**
 * A shelf's sort menu. Reading an option's reload token answers the shelf in that order, and also saves the
 * order as the operator's YouTube Music preference.
 */
export const librarySortMenu = (page: Json): LibrarySortMenu => {
  const button = findAll(page, 'musicSortFilterButtonRenderer')[0]
  const options = findAll(button, 'musicMultiSelectMenuItemRenderer')
    .map((item) => ({
      title: runsText(at(item, 'title')),
      token: asString(at(findAll(item, 'reloadContinuationData')[0], 'continuation')),
    }))
    .filter((option): option is LibrarySortOption => option.token !== null)
  return { selected: button === undefined ? null : runsText(at(button, 'title')), options }
}
