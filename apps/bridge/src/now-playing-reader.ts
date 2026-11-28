import type { AlbumAbout, ArtistAbout, Lyrics, SongAbout } from '@better-youtube-music/contracts'
import {
  type WatchItem,
  browseScript,
  lyricsScript,
  nextScript,
  parseAlbumAbout,
  parseArtistAbout,
  parseLyrics,
  parseWatchItem,
} from '@better-youtube-music/pear'
import type { LyricsFinder } from './lrclib.ts'
import type { SongStories } from './song-story.ts'
import type { Log } from '@better-youtube-music/log'
import type { PageFailure, PearPage } from './pear-page.ts'

/** What YouTube Music tells about a song changes seldom: one read serves the song and a replay soon after. */
export const NOW_PLAYING_CACHE_MS = 10 * 60_000
/** A few dozen songs of a listening session; the oldest read is forgotten first. */
export const MAX_CACHED_SONGS = 32

export type NowPlayingRead = { readonly ok: true; readonly value: SongAbout } | PageFailure

export type LyricsRead = { readonly ok: true; readonly value: Lyrics | null } | PageFailure

export type NowPlayingReader = {
  /** What YouTube Music (and Wikipedia) tell about a validated video id; cached, and read once however many ask. */
  readonly read: (videoId: string) => Promise<NowPlayingRead>
  /** A song's words: YouTube Music's Lyrics tab, else LRCLIB; null when neither has them. Cached alike. */
  readonly lyrics: (videoId: string) => Promise<LyricsRead>
}

/** A read song, with what its lyrics are found by. */
type SongRead =
  | { readonly ok: true; readonly value: { readonly about: SongAbout; readonly item: WatchItem } }
  | PageFailure

/** Remembers each answer a while, reads it once however many ask, and forgets failures and the oldest. */
const cached = <T extends { readonly ok: boolean }>(
  read: (key: string) => Promise<T>,
  onFailure: (key: string, failure: Extract<T, { readonly ok: false }>) => void,
): ((key: string) => Promise<T>) => {
  const cache = new Map<string, { readonly at: number; readonly read: Promise<T> }>()
  return (key) => {
    const hit = cache.get(key)
    if (hit !== undefined && Date.now() - hit.at < NOW_PLAYING_CACHE_MS) return hit.read
    cache.delete(key)
    const reading = read(key).then((result) => {
      if (!result.ok) {
        onFailure(key, result as Extract<T, { readonly ok: false }>)
        if (cache.get(key)?.read === reading) cache.delete(key)
      }
      return result
    })
    cache.set(key, { at: Date.now(), read: reading })
    if (cache.size > MAX_CACHED_SONGS) cache.delete(cache.keys().next().value as string)
    return reading
  }
}

export const createNowPlayingReader = ({
  page,
  stories,
  lrclib,
  log,
}: {
  readonly page: PearPage
  readonly stories: SongStories
  readonly lrclib: LyricsFinder
  readonly log: Log
}): NowPlayingReader => {
  /** An album or artist page; a failure leaves that part out rather than the whole song. */
  const readPart = async <T>(
    browseId: string | null,
    parse: (page: unknown, browseId: string) => T | null,
  ): Promise<T | null> => {
    if (browseId === null) return null
    const result = await page.evaluate(browseScript(browseId))
    if (!result.ok) {
      log('now-playing.part.failed', { browseId, reason: result.reason, detail: result.detail })
      return null
    }
    return parse(result.value, browseId)
  }

  const readSong = async (videoId: string): Promise<SongRead> => {
    const next = await page.evaluate(nextScript(videoId))
    if (!next.ok) return next
    const item = parseWatchItem(next.value, videoId)
    if (item === null)
      return { ok: false, reason: 'unavailable', detail: 'YouTube Music did not name that song' }
    const [album, artist] = await Promise.all([
      readPart<AlbumAbout>(item.albumBrowseId, parseAlbumAbout),
      readPart<ArtistAbout>(item.artistBrowseId, parseArtistAbout),
    ])
    const story = await stories.find({
      title: item.title,
      artists: item.artists,
      artist: artist?.name ?? null,
    })
    log('now-playing.read', {
      videoId,
      album: album !== null,
      albumDescription: album?.description != null,
      artistDescription: artist?.description != null,
      story: story !== null,
    })
    const about: SongAbout = {
      videoId,
      kind: item.kind,
      title: item.title,
      artists: item.artists,
      year: item.year ?? album?.year ?? null,
      stats: item.stats,
      artworkUrl: album?.artworkUrl ?? item.artworkUrl,
      album,
      artist,
      story,
    }
    return { ok: true, value: { about, item } }
  }

  const song = cached(readSong, (videoId, failure) =>
    log('now-playing.read.failed', { videoId, reason: failure.reason, detail: failure.detail }),
  )

  const read = async (videoId: string): Promise<NowPlayingRead> => {
    const result = await song(videoId)
    return result.ok ? { ok: true, value: result.value.about } : result
  }

  /** YouTube Music's Lyrics tab, untimed; null when it offers none or answers none. */
  const readTab = async (videoId: string, browseId: string | null): Promise<Lyrics | null> => {
    if (browseId === null) return null
    const tab = await page.evaluate(lyricsScript(browseId))
    if (!tab.ok)
      log('lyrics.youtube-music.failed', { videoId, reason: tab.reason, detail: tab.detail })
    return tab.ok ? parseLyrics(tab.value) : null
  }

  /** Timed lines first (LRCLIB), for karaoke; then YouTube Music's Lyrics tab; then LRCLIB's untimed words. */
  const readLyrics = async (videoId: string): Promise<LyricsRead> => {
    const result = await song(videoId)
    if (!result.ok) return result
    const { about, item } = result.value
    const found = await lrclib.find({
      title: about.title,
      artists: about.artist?.name ?? about.artists,
      album: about.album?.title ?? null,
      durationSeconds: item.durationSeconds,
    })
    const tab = found?.lines == null ? await readTab(videoId, item.lyricsBrowseId) : null
    const lyrics = tab ?? found
    if (lyrics === null) log('lyrics.none', { videoId, source: 'lrclib' })
    else
      log('lyrics.found', {
        videoId,
        source: tab === null ? 'lrclib' : 'youtube-music',
        timed: lyrics.lines !== null,
      })
    return { ok: true, value: lyrics }
  }

  const lyrics = cached(readLyrics, () => undefined)

  return { read, lyrics }
}
