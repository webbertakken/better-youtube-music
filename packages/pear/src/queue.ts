import type { Queue, QueueItem } from '@music-wall/contracts'
import { type Json, asArray, asString, at, lastThumbnailUrl, runsText } from './json.ts'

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

const toQueueItem = (item: Json, index: number): QueueItem | null => {
  const renderer = songRenderer(item)
  const videoId = asString(at(renderer, 'videoId'))
  if (videoId === null) return null
  return {
    index,
    videoId,
    title: runsText(at(renderer, 'title')),
    artist: artistOf(renderer),
    durationText: runsText(at(renderer, 'lengthText')),
    thumbnailUrl: lastThumbnailUrl(at(renderer, 'thumbnail')),
    isCurrent: at(renderer, 'selected') === true,
  }
}

/** Pear's `GET /api/v1/queue` (YouTube Music's own queue state) as the panels' queue. */
export const parseQueue = (raw: Json): Queue => ({
  items: asArray(at(raw, 'items'))
    .map(toQueueItem)
    .filter((item): item is QueueItem => item !== null),
})
