import type { AutoplayItem, NameLink, Queue, QueueItem } from '@better-youtube-music/contracts'
import { type Json, asArray, asString, at, findAll, lastThumbnailUrl, runsText } from './json.ts'
import { nameLinks } from './name-links.ts'

const BYLINE_SEPARATOR = ' • '

/** A queue item is a renderer, or a wrapper whose primary renderer is the song. */
const songRenderer = (item: Json): Json =>
  at(item, 'playlistPanelVideoRenderer') ??
  at(item, 'playlistPanelVideoWrapperRenderer', 'primaryRenderer', 'playlistPanelVideoRenderer')

const artistOf = (renderer: Json): string => {
  const short = runsText(at(renderer, 'shortBylineText'))
  if (short !== '') return short
  const byline = runsText(at(renderer, 'longBylineText'))
  const end = byline.indexOf(BYLINE_SEPARATOR)
  return end === -1 ? byline : byline.slice(0, end)
}

/** The artists the long byline links before its first separator: the part the artist line shows. */
const artistLinksOf = (renderer: Json): NameLink[] => {
  const runs = asArray(at(renderer, 'longBylineText', 'runs'))
  const end = runs.findIndex((run) => at(run, 'text') === BYLINE_SEPARATOR)
  return nameLinks({ runs: end === -1 ? runs : runs.slice(0, end) })
}

const toSong = (renderer: Json): AutoplayItem | null => {
  const videoId = asString(at(renderer, 'videoId'))
  if (videoId === null) return null
  return {
    videoId,
    title: runsText(at(renderer, 'title')),
    artist: artistOf(renderer),
    links: artistLinksOf(renderer),
    durationText: runsText(at(renderer, 'lengthText')),
    thumbnailUrl: lastThumbnailUrl(at(renderer, 'thumbnail')),
  }
}

const toQueueItem = (item: Json, index: number): QueueItem | null => {
  const renderer = songRenderer(item)
  const song = toSong(renderer)
  return song === null ? null : { index, ...song, isCurrent: at(renderer, 'selected') === true }
}

/** Pear's `GET /api/v1/queue` (YouTube Music's own queue state) as the panels' queue; autoplay is the page's. */
export const parseQueue = (raw: Json): Queue => ({
  items: asArray(at(raw, 'items'))
    .map(toQueueItem)
    .filter((item): item is QueueItem => item !== null),
  autoplay: [],
  autoplayEnabled: null,
})

/** The page's `queue.autoplay` (`AUTOPLAY_SCRIPT`'s `enabled`): YouTube Music's Auto-play, or null when unsaid. */
export const parseAutoplayEnabled = (raw: Json): boolean | null => {
  const enabled = at(raw, 'enabled')
  return typeof enabled === 'boolean' ? enabled : null
}

/** The page's `queue.automixItems`: what YouTube Music autoplays once the queue runs out. */
export const parseAutoplay = (raw: Json): AutoplayItem[] =>
  findAll(raw, 'playlistPanelVideoRenderer')
    .map(toSong)
    .filter((item): item is AutoplayItem => item !== null)
