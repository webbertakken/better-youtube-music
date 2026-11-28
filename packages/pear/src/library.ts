import type { Playlist } from '@music-wall/contracts'
import { type Json, asString, at, findAll, lastThumbnailUrl, runsText } from './json.ts'

/** Library pages read per refresh: about 25 tiles a page, so 500 playlists. */
export const MAX_LIBRARY_PAGES = 20

/** A playlist's browse id is its playlist id behind this prefix (`VLLM` is Liked music). */
const PLAYLIST_BROWSE_PREFIX = 'VL'

const toPlaylist = (item: Json): Playlist | null => {
  const browseId = asString(at(item, 'navigationEndpoint', 'browseEndpoint', 'browseId'))
  if (browseId === null || !browseId.startsWith(PLAYLIST_BROWSE_PREFIX)) return null
  return {
    playlistId: browseId.slice(PLAYLIST_BROWSE_PREFIX.length),
    title: runsText(at(item, 'title')),
    subtitle: runsText(at(item, 'subtitle')),
    thumbnailUrl: lastThumbnailUrl(
      at(item, 'thumbnailRenderer', 'musicThumbnailRenderer', 'thumbnail'),
    ),
  }
}

/**
 * The pages of YouTube Music's library (`FEmusic_liked_playlists` and its continuations) as playlists, in
 * library order, each once. Tiles that are not playlists ("New playlist", albums) are left out.
 */
export const parseLibrary = (pages: readonly Json[]): Playlist[] => {
  const seen = new Set<string>()
  return pages
    .flatMap((page) => findAll(page, 'musicTwoRowItemRenderer'))
    .map(toPlaylist)
    .filter((playlist): playlist is Playlist => playlist !== null)
    .filter((playlist) => !seen.has(playlist.playlistId) && seen.add(playlist.playlistId))
}

/** The token for the next page of a library answer, wherever YouTube Music put it this year. */
export const libraryContinuation = (page: Json): string | null =>
  [
    ...findAll(page, 'nextContinuationData').map((data) => at(data, 'continuation')),
    ...findAll(page, 'continuationCommand').map((command) => at(command, 'token')),
  ]
    .map(asString)
    .find((token): token is string => token !== null) ?? null
