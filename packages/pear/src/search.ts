import type {
  Collection,
  CollectionKind,
  SearchResult,
  SearchResultKind,
} from '@better-youtube-music/contracts'
import { collectionKindOf } from './collection-ids.ts'
import { type Json, asArray, asString, at, findAll, lastThumbnailUrl, runsText } from './json.ts'
import { nameLinks, nameLinksWithin } from './name-links.ts'

const SEGMENT_SEPARATOR = ' • '
/** The type word YouTube Music puts first in a result's subtitle. */
const TYPE_WORDS = new Set(['Song', 'Video', 'Episode'])
/** A podcast episode's type word: no music, so never a result. */
const EPISODE = 'Episode'
const DURATION = /^\d{1,2}:\d{2}(?::\d{2})?$/u
/** Official audio tracks; every other music video type is a video. */
const SONG_VIDEO_TYPE = 'MUSIC_VIDEO_TYPE_ATV'

const segmentsOf = (subtitle: string): string[] =>
  subtitle === '' ? [] : subtitle.split(SEGMENT_SEPARATOR)

/** Counts YouTube Music shows beside a result: "22M plays", "164K views", "113K likes". */
const STATISTIC = /\s(?:plays|views|likes)$/u
/** An upload date YouTube Music shows for some videos: "Apr 17, 2021". */
const DATE = /^[A-Z][a-z]{2} \d{1,2}, \d{4}$/u

/** The first segment that is not the type word, a duration or a statistic; songs under an artist card have none. */
const artistOf = (segments: readonly string[]): string =>
  segments.find(
    (segment) =>
      !TYPE_WORDS.has(segment) &&
      !DURATION.test(segment) &&
      !STATISTIC.test(segment) &&
      !DATE.test(segment),
  ) ?? ''

const durationOf = (segments: readonly string[]): string | null =>
  segments.find((segment) => DURATION.test(segment)) ?? null

const kindOf = (watchEndpoint: Json): SearchResultKind =>
  at(
    watchEndpoint,
    'watchEndpointMusicSupportedConfigs',
    'watchEndpointMusicConfig',
    'musicVideoType',
  ) === SONG_VIDEO_TYPE
    ? 'song'
    : 'video'

/** The card at the top of a search: the best match. */
const fromCard = (card: Json): SearchResult | null => {
  const titleRun = at(card, 'title', 'runs', 0)
  const watchEndpoint = at(titleRun, 'navigationEndpoint', 'watchEndpoint')
  const videoId = asString(at(watchEndpoint, 'videoId'))
  if (videoId === null) return null
  const segments = segmentsOf(runsText(at(card, 'subtitle')))
  const artist = artistOf(segments)
  return {
    videoId,
    kind: kindOf(watchEndpoint),
    title: runsText(at(card, 'title')),
    artist,
    links: nameLinksWithin(at(card, 'subtitle'), artist),
    durationText: durationOf(segments),
    thumbnailUrl: lastThumbnailUrl(at(card, 'thumbnail', 'musicThumbnailRenderer', 'thumbnail')),
  }
}

const fromListItem = (item: Json): SearchResult | null => {
  const lines = asArray(at(item, 'flexColumns')).map((column) =>
    at(column, 'musicResponsiveListItemFlexColumnRenderer', 'text'),
  )
  const columns = lines.map(runsText)
  const titleEndpoint = at(
    item,
    'flexColumns',
    0,
    'musicResponsiveListItemFlexColumnRenderer',
    'text',
    'runs',
    0,
    'navigationEndpoint',
    'watchEndpoint',
  )
  const videoId =
    asString(at(item, 'playlistItemData', 'videoId')) ??
    asString(
      at(
        item,
        'overlay',
        'musicItemThumbnailOverlayRenderer',
        'content',
        'musicPlayButtonRenderer',
        'playNavigationEndpoint',
        'watchEndpoint',
        'videoId',
      ),
    )
  if (videoId === null || segmentsOf(columns[1] ?? '')[0] === EPISODE) return null
  const segments = columns.slice(1).flatMap(segmentsOf)
  const artist = artistOf(segmentsOf(columns[1] ?? ''))
  return {
    videoId,
    kind: kindOf(titleEndpoint),
    title: columns[0] ?? '',
    artist,
    links: nameLinksWithin(lines[1], artist),
    durationText: durationOf(segments),
    thumbnailUrl: lastThumbnailUrl(at(item, 'thumbnail', 'musicThumbnailRenderer', 'thumbnail')),
  }
}

/**
 * Pear's `POST /api/v1/search` (YouTube Music's raw search answer) as playable results:
 * the top card first, then every song and video, each once. Podcast episodes are left out; artists, albums and
 * playlists are `parseSearchCollections`'.
 */
export const parseSearch = (raw: Json): SearchResult[] => {
  const results = [
    ...findAll(raw, 'musicCardShelfRenderer').map(fromCard),
    ...findAll(raw, 'musicResponsiveListItemRenderer').map(fromListItem),
  ].filter((result): result is SearchResult => result !== null)
  const seen = new Set<string>()
  return results.filter((result) => !seen.has(result.videoId) && seen.add(result.videoId))
}

/** The page types a search lists that the wall can open, by the kind each is. */
const PAGE_KINDS: Readonly<Record<string, CollectionKind>> = {
  MUSIC_PAGE_TYPE_ARTIST: 'artist',
  MUSIC_PAGE_TYPE_ALBUM: 'album',
  MUSIC_PAGE_TYPE_PLAYLIST: 'playlist',
}

/** A browse endpoint as a collection of the kind its page type names, when its id agrees. */
const toCollection = (
  endpoint: Json,
  title: string,
  subtitle: Json,
  thumbnailUrl: string | null,
): Collection | null => {
  const browseId = asString(at(endpoint, 'browseId'))
  const pageType = asString(
    at(
      endpoint,
      'browseEndpointContextSupportedConfigs',
      'browseEndpointContextMusicConfig',
      'pageType',
    ),
  )
  const kind = PAGE_KINDS[pageType ?? '']
  if (kind === undefined || collectionKindOf(browseId) !== kind) return null
  return {
    kind,
    browseId: browseId as string,
    title,
    subtitle: runsText(subtitle),
    links: nameLinks(subtitle),
    thumbnailUrl,
  }
}

const cardCollection = (card: Json): Collection | null =>
  toCollection(
    at(card, 'title', 'runs', 0, 'navigationEndpoint', 'browseEndpoint'),
    runsText(at(card, 'title')),
    at(card, 'subtitle'),
    lastThumbnailUrl(at(card, 'thumbnail', 'musicThumbnailRenderer', 'thumbnail')),
  )

const rowCollection = (row: Json): Collection | null => {
  const column = (index: number): Json =>
    at(row, 'flexColumns', index, 'musicResponsiveListItemFlexColumnRenderer', 'text')
  return toCollection(
    at(row, 'navigationEndpoint', 'browseEndpoint'),
    runsText(column(0)),
    column(1),
    lastThumbnailUrl(at(row, 'thumbnail', 'musicThumbnailRenderer', 'thumbnail')),
  )
}

/**
 * The artists, albums and playlists of a search answer, the top card first, in YouTube Music's rank order,
 * each once. Profiles and podcasts are left out: the wall cannot open them.
 */
export const parseSearchCollections = (raw: Json): Collection[] => {
  const seen = new Set<string>()
  return [
    ...findAll(raw, 'musicCardShelfRenderer').map(cardCollection),
    ...findAll(raw, 'musicResponsiveListItemRenderer').map(rowCollection),
  ]
    .filter((collection): collection is Collection => collection !== null)
    .filter((collection) => !seen.has(collection.browseId) && seen.add(collection.browseId))
}
