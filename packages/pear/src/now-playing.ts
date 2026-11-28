import type { AlbumAbout, ArtistAbout, Lyrics, NameLink } from '@better-youtube-music/contracts'
import { type Json, asArray, asString, at, findAll, lastThumbnailUrl, runsText } from './json.ts'
import { nameLinks } from './name-links.ts'

/** A song as YouTube Music's watch page (`/next`) names it: what the bridge reads its album and artist by. */
export type WatchItem = {
  readonly videoId: string
  readonly kind: 'song' | 'video'
  readonly title: string
  readonly artists: string
  /** The artists named in `artists`. */
  readonly artistLinks: readonly NameLink[]
  readonly artistBrowseId: string | null
  readonly albumBrowseId: string | null
  readonly year: string | null
  readonly stats: string | null
  readonly artworkUrl: string | null
  /** From its length, "4:44"; null when the page gives none. */
  readonly durationSeconds: number | null
  /** The watch page's Lyrics tab, when it offers one. */
  readonly lyricsBrowseId: string | null
}

const SEPARATOR = ' • '
const YEAR = /^\d{4}$/u
const ARTIST_PREFIX = 'UC'
const ALBUM_PREFIX = 'MPREb_'
const LYRICS_PREFIX = 'MPLYt_'

/** "1:02:03", "4:44" or "44" in seconds; null for anything else. */
const secondsOf = (text: string): number | null =>
  /^\d+(?::\d{1,2}){0,2}$/u.test(text)
    ? text.split(':').reduce((total, part) => total * 60 + Number(part), 0)
    : null

const lyricsTab = (page: Json): string | null =>
  findAll(page, 'tabRenderer')
    .filter((tab) => at(tab, 'unselectable') !== true)
    .map((tab) => asString(at(tab, 'endpoint', 'browseEndpoint', 'browseId')))
    .find((id): id is string => id?.startsWith(LYRICS_PREFIX) === true) ?? null

type Segment = { text: string; browseIds: string[]; runs: Json[] }

type Byline = {
  artists: string
  artistLinks: NameLink[]
  artistBrowseId: string | null
  albumBrowseId: string | null
  year: string | null
  rest: string[]
}

/** "Nightwish • Oceanborn • 1998", or "Unleashed • 153k views • 1.3k likes", split into what each part is. */
const readByline = (renderer: Json): Byline => {
  const segments: Segment[] = [{ text: '', browseIds: [], runs: [] }]
  for (const run of asArray(at(renderer, 'longBylineText', 'runs'))) {
    const text = asString(at(run, 'text')) ?? ''
    if (text === SEPARATOR) {
      segments.push({ text: '', browseIds: [], runs: [] })
      continue
    }
    const segment = segments.at(-1) as Segment
    segment.text += text
    segment.runs.push(run)
    const browseId = asString(at(run, 'navigationEndpoint', 'browseEndpoint', 'browseId'))
    if (browseId !== null) segment.browseIds.push(browseId)
  }
  // The list starts with one segment and only grows.
  const first = segments[0] as Segment
  const others = segments.slice(1)
  const albumBrowseId =
    others.flatMap((each) => each.browseIds).find((id) => id.startsWith(ALBUM_PREFIX)) ?? null
  const album = others.find(
    (each) => albumBrowseId !== null && each.browseIds.includes(albumBrowseId),
  )
  const year = others.find((each) => YEAR.test(each.text))
  return {
    artists: first.text,
    artistLinks: nameLinks({ runs: first.runs }),
    artistBrowseId: first.browseIds.find((id) => id.startsWith(ARTIST_PREFIX)) ?? null,
    albumBrowseId,
    year: year?.text ?? null,
    rest: others.filter((each) => each !== album && each !== year).map((each) => each.text),
  }
}

/**
 * The song `videoId` on a `/next` page. A video carries its song as a counterpart, and the other way round:
 * the counterpart names the album when the asked one does not.
 */
export const parseWatchItem = (page: Json, videoId: string): WatchItem | null => {
  const renderers = findAll(page, 'playlistPanelVideoRenderer')
  const asked = renderers.find((each) => at(each, 'videoId') === videoId)
  if (asked === undefined) return null
  const own = readByline(asked)
  const other = renderers.find((each) => each !== asked && at(each, 'videoId') !== undefined)
  const counterpart = other === undefined ? null : readByline(other)
  return {
    videoId,
    kind: own.albumBrowseId === null ? 'video' : 'song',
    title: runsText(at(asked, 'title')),
    artists: own.artists,
    artistLinks: own.artistLinks,
    artistBrowseId: own.artistBrowseId ?? counterpart?.artistBrowseId ?? null,
    albumBrowseId: own.albumBrowseId ?? counterpart?.albumBrowseId ?? null,
    year: own.year ?? counterpart?.year ?? null,
    stats: own.rest.length === 0 ? null : own.rest.join(SEPARATOR),
    artworkUrl: lastThumbnailUrl(at(asked, 'thumbnail')),
    durationSeconds: secondsOf(runsText(at(asked, 'lengthText'))),
    lyricsBrowseId: lyricsTab(page),
  }
}

const textOrNull = (value: Json): string | null => {
  const text = runsText(value).trim()
  return text === '' ? null : text
}

/** An album page's header: "Album • 1998", its description shelf and its cover. */
export const parseAlbumAbout = (page: Json, browseId: string): AlbumAbout | null => {
  const [header] = findAll(page, 'musicResponsiveHeaderRenderer')
  if (header === undefined) return null
  const parts = runsText(at(header, 'subtitle')).split(SEPARATOR)
  return {
    browseId,
    title: runsText(at(header, 'title')),
    // Splitting always yields a first part.
    kind: parts[0] as string,
    year: parts.find((part) => YEAR.test(part)) ?? null,
    description: textOrNull(
      at(header, 'description', 'musicDescriptionShelfRenderer', 'description'),
    ),
    artworkUrl: lastThumbnailUrl(at(header, 'thumbnail', 'musicThumbnailRenderer', 'thumbnail')),
  }
}

/** An artist page's header: name, description, monthly audience and picture. */
export const parseArtistAbout = (page: Json, browseId: string): ArtistAbout | null => {
  const header =
    at(page, 'header', 'musicImmersiveHeaderRenderer') ??
    at(page, 'header', 'musicVisualHeaderRenderer')
  if (header === undefined) return null
  return {
    browseId,
    name: runsText(at(header, 'title')),
    description: textOrNull(at(header, 'description')),
    audience: textOrNull(at(header, 'monthlyListenerCount')),
    thumbnailUrl: lastThumbnailUrl(at(header, 'thumbnail', 'musicThumbnailRenderer', 'thumbnail')),
  }
}

/** A Lyrics tab's page: the words and the source YouTube Music names ("Source: Musixmatch"). */
export const parseLyrics = (page: Json): Lyrics | null => {
  const [shelf] = findAll(page, 'musicDescriptionShelfRenderer')
  const text = runsText(at(shelf, 'description'))
  return text.trim() === '' ? null : { text, source: runsText(at(shelf, 'footer')), lines: null }
}
