import type { Lyrics } from '@better-youtube-music/contracts'
import type { Log } from '@better-youtube-music/log'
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
}

/** LRCLIB (lrclib.net): free, open lyrics, searched by title and artist, matched by length and album. */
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
        typeof each.plainLyrics === 'string' &&
        each.plainLyrics.trim() !== '' &&
        (durationSeconds === null ||
          (typeof each.duration === 'number' &&
            Math.abs(each.duration - durationSeconds) <= DURATION_TOLERANCE_SECONDS)),
    )
    const wantedAlbum = album === null ? null : normalise(album)
    const chosen =
      usable.find(
        (each) => typeof each.albumName === 'string' && normalise(each.albumName) === wantedAlbum,
      ) ?? usable[0]
    if (chosen === undefined) {
      log('lyrics.lrclib.none', { title: name, records: records.length })
      return null
    }
    return { text: (chosen.plainLyrics as string).trim(), source: LRCLIB_SOURCE }
  },
})
