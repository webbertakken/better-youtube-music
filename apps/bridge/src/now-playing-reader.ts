import type { AlbumAbout, ArtistAbout, SongAbout } from '@better-youtube-music/contracts'
import {
  browseScript,
  nextScript,
  parseAlbumAbout,
  parseArtistAbout,
  parseWatchItem,
} from '@better-youtube-music/pear'
import type { Log } from '@better-youtube-music/log'
import type { PageFailure, PearPage } from './pear-page.ts'

/** What YouTube Music tells about a song changes seldom: one read serves the song and a replay soon after. */
export const NOW_PLAYING_CACHE_MS = 10 * 60_000
/** A few dozen songs of a listening session; the oldest read is forgotten first. */
export const MAX_CACHED_SONGS = 32

export type NowPlayingRead = { readonly ok: true; readonly value: SongAbout } | PageFailure

export type NowPlayingReader = {
  /** What YouTube Music tells about a validated video id; cached, and read once however many ask. */
  readonly read: (videoId: string) => Promise<NowPlayingRead>
}

export const createNowPlayingReader = ({
  page,
  log,
}: {
  readonly page: PearPage
  readonly log: Log
}): NowPlayingReader => {
  const cache = new Map<string, { readonly at: number; readonly read: Promise<NowPlayingRead> }>()

  /** An album or artist page; a failure leaves that part out rather than the whole song. */
  const about = async <T>(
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

  const readSong = async (videoId: string): Promise<NowPlayingRead> => {
    const next = await page.evaluate(nextScript(videoId))
    if (!next.ok) return next
    const item = parseWatchItem(next.value, videoId)
    if (item === null)
      return { ok: false, reason: 'unavailable', detail: 'YouTube Music did not name that song' }
    const [album, artist] = await Promise.all([
      about<AlbumAbout>(item.albumBrowseId, parseAlbumAbout),
      about<ArtistAbout>(item.artistBrowseId, parseArtistAbout),
    ])
    log('now-playing.read', {
      videoId,
      album: album !== null,
      albumDescription: album?.description != null,
      artistDescription: artist?.description != null,
    })
    return {
      ok: true,
      value: {
        videoId,
        kind: item.kind,
        title: item.title,
        artists: item.artists,
        year: item.year ?? album?.year ?? null,
        stats: item.stats,
        artworkUrl: album?.artworkUrl ?? item.artworkUrl,
        album,
        artist,
      },
    }
  }

  const read = (videoId: string): Promise<NowPlayingRead> => {
    const cached = cache.get(videoId)
    if (cached !== undefined && Date.now() - cached.at < NOW_PLAYING_CACHE_MS) return cached.read
    cache.delete(videoId)
    const reading = readSong(videoId).then((result) => {
      if (!result.ok) {
        log('now-playing.read.failed', { videoId, reason: result.reason, detail: result.detail })
        if (cache.get(videoId)?.read === reading) cache.delete(videoId)
      }
      return result
    })
    cache.set(videoId, { at: Date.now(), read: reading })
    if (cache.size > MAX_CACHED_SONGS) cache.delete(cache.keys().next().value as string)
    return reading
  }

  return { read }
}
