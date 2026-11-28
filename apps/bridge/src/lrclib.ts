import type { LyricLine, Lyrics } from '@better-youtube-music/contracts'
import type { Log } from '@better-youtube-music/log'
import { parseLrc, parseLyricsfile } from './lyric-timing.ts'
import { type GetJson, normalise, plainTitle } from './web.ts'

const LRCLIB = 'https://lrclib.net/api/search?'
/** A recording within this many seconds of the song is the same recording. */
export const DURATION_TOLERANCE_SECONDS = 3
export const LRCLIB_SOURCE = 'Source: LRCLIB'

export type LyricsQuery = {
  readonly title: string
  readonly artists: string
  readonly album: string | null
  readonly durationSeconds: number | null
}

export type LyricsFinder = { readonly find: (song: LyricsQuery) => Promise<Lyrics | null> }

/** One recording in LRCLIB's answer; only what the choice reads. */
type LrclibRecord = {
  readonly albumName?: unknown
  readonly duration?: unknown
  readonly instrumental?: unknown
  readonly plainLyrics?: unknown
  readonly syncedLyrics?: unknown
  readonly hasWordSync?: unknown
  readonly lyricsfile?: unknown
}

const textOf = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

/** How finely a recording is timed: word by word (2), line by line (1), or not at all (0). */
const timingOf = (record: LrclibRecord): number =>
  record.hasWordSync === true && typeof record.lyricsfile === 'string'
    ? 2
    : textOf(record.syncedLyrics) === ''
      ? 0
      : 1

/** The finest timing the recording holds: its word file, else its LRC lines; null when untimed. */
const linesOf = (record: LrclibRecord, songEndMs: number | null): LyricLine[] | null =>
  (typeof record.lyricsfile === 'string' && record.hasWordSync === true
    ? parseLyricsfile(record.lyricsfile)
    : null) ?? parseLrc(textOf(record.syncedLyrics), songEndMs)

/** LRCLIB (lrclib.net): free, open lyrics, searched by title and artist, matched by length, timing and album. */
export const createLrclib = ({
  getJson,
  log,
}: {
  readonly getJson: GetJson
  readonly log: Log
}): LyricsFinder => ({
  find: async ({ title, artists, album, durationSeconds }) => {
    const name = plainTitle(title, artists)
    const result = await getJson(
      `${LRCLIB}track_name=${encodeURIComponent(name)}&artist_name=${encodeURIComponent(artists)}`,
    )
    if (!result.ok) {
      log('lyrics.lrclib.failed', { title: name, detail: result.detail })
      return null
    }
    const records = (Array.isArray(result.value) ? result.value : []) as LrclibRecord[]
    const usable = records.filter(
      (each) =>
        each.instrumental !== true &&
        (textOf(each.plainLyrics) !== '' || textOf(each.syncedLyrics) !== '') &&
        (durationSeconds === null ||
          (typeof each.duration === 'number' &&
            Math.abs(each.duration - durationSeconds) <= DURATION_TOLERANCE_SECONDS)),
    )
    const wantedAlbum = album === null ? null : normalise(album)
    const albumMatches = (each: LrclibRecord): number =>
      typeof each.albumName === 'string' && normalise(each.albumName) === wantedAlbum ? 1 : 0
    const [chosen] = usable.toSorted(
      (one, other) => timingOf(other) - timingOf(one) || albumMatches(other) - albumMatches(one),
    )
    if (chosen === undefined) {
      log('lyrics.lrclib.none', { title: name, records: records.length })
      return null
    }
    const lines = linesOf(chosen, durationSeconds === null ? null : durationSeconds * 1000)
    const text = textOf(chosen.plainLyrics) || (lines?.map((line) => line.text).join('\n') ?? '')
    if (text === '') {
      log('lyrics.lrclib.none', { title: name, records: records.length })
      return null
    }
    const timing =
      lines === null ? 'none' : lines.some((line) => line.words !== null) ? 'words' : 'lines'
    log('lyrics.lrclib.found', { title: name, timing })
    return { text, source: LRCLIB_SOURCE, lines }
  },
})
