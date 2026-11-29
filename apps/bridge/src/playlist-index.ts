import type { ArtistPlaylists, Collection } from '@better-youtube-music/contracts'
import type { Log } from '@better-youtube-music/log'
import type { CollectionRead } from './collection-reader.ts'

/** A playlist changes slowly: each is read again an hour after its last read (default). */
export const PLAYLIST_INDEX_TTL_MS = 60 * 60_000
/** Only an artist's page counts as an artist a playlist holds. */
const ARTIST_PAGE_PREFIX = 'UC'

export type PlaylistIndex = {
  /** Reads the playlists that are new or an hour old, one at a time; a call during a pass runs once more after it. */
  readonly refresh: (playlists: readonly Collection[]) => Promise<void>
  /** The library's playlists holding any of an artist's songs, in the library's order. */
  readonly playlistsOf: (artistPageId: string) => ArtistPlaylists
}

export type PlaylistIndexOptions = {
  /** A playlist's tracks, read uncached, so the pass never pushes the panels' collections out of their cache. */
  readonly read: (browseId: string) => Promise<CollectionRead>
  readonly log: Log
  readonly now?: () => number
}

/** The artist pages a playlist's tracks name. */
const artistsOf = (result: Extract<CollectionRead, { ok: true }>): Set<string> =>
  new Set(
    result.value.contents.tracks.flatMap((track) =>
      track.links.map((link) => link.browseId).filter((id) => id.startsWith(ARTIST_PAGE_PREFIX)),
    ),
  )

type Entry = { readonly at: number; readonly artists: ReadonlySet<string> }

export const createPlaylistIndex = ({
  read,
  log,
  now = Date.now,
}: PlaylistIndexOptions): PlaylistIndex => {
  let order: readonly string[] = []
  const entries = new Map<string, Entry>()
  let running: Promise<void> | null = null
  let again = false

  const pass = async (): Promise<void> => {
    let reads = 0
    let failed = 0
    for (const browseId of order) {
      const entry = entries.get(browseId)
      if (entry !== undefined && now() - entry.at < PLAYLIST_INDEX_TTL_MS) continue
      const result = await read(browseId)
      reads += 1
      if (!result.ok) {
        failed += 1
        log('playlist-index.failed', { browseId, reason: result.reason, detail: result.detail })
      }
      // A failure keeps the last answer, and is tried again within the hour after.
      entries.set(browseId, {
        at: now(),
        artists: result.ok ? artistsOf(result) : (entry?.artists ?? new Set()),
      })
    }
    const artists = new Set([...entries.values()].flatMap((entry) => [...entry.artists]))
    log('playlist-index.done', {
      read: reads,
      failed,
      playlists: order.length,
      artists: artists.size,
    })
  }

  const run = async (): Promise<void> => {
    do {
      again = false
      await pass()
    } while (again)
    running = null
  }

  const refresh = (playlists: readonly Collection[]): Promise<void> => {
    order = playlists.map((each) => each.browseId)
    for (const browseId of entries.keys()) if (!order.includes(browseId)) entries.delete(browseId)
    if (running !== null) {
      again = true
      return running
    }
    running = run()
    return running
  }

  const playlistsOf = (artistPageId: string): ArtistPlaylists => ({
    browseIds: order.filter(
      (browseId) => entries.get(browseId)?.artists.has(artistPageId) === true,
    ),
    read: order.filter((browseId) => entries.has(browseId)).length,
    total: order.length,
  })

  return { refresh, playlistsOf }
}
