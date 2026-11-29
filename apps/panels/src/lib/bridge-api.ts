import type {
  ArtistPage,
  ArtistPlaylists,
  Command,
  CollectionContents,
  Lyrics,
  SearchResults,
  SongAbout,
} from '@better-youtube-music/contracts'

export type ApiResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: string }

const errorOf = async (response: Response): Promise<string> => {
  const body: unknown = await response.json().catch(() => null)
  const reason = typeof body === 'object' && body !== null && 'reason' in body ? body.reason : null
  if (reason === 'offline') return 'YouTube Music (Pear) is not running.'
  const error = typeof body === 'object' && body !== null && 'error' in body ? body.error : null
  return typeof error === 'string' ? error : `The bridge answered ${response.status}.`
}

const UNREACHABLE = 'Better YouTube Music is not running.'

export const sendCommand = async (
  command: Command,
  fetchImpl: typeof fetch = fetch,
): Promise<ApiResult<null>> => {
  try {
    const response = await fetchImpl('/api/commands', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(command),
    })
    return response.ok ? { ok: true, value: null } : { ok: false, error: await errorOf(response) }
  } catch {
    return { ok: false, error: UNREACHABLE }
  }
}

/** A GET of the bridge's JSON, explained when it fails. */
const getJson = async <T>(path: string, fetchImpl: typeof fetch): Promise<ApiResult<T>> => {
  try {
    const response = await fetchImpl(path)
    return response.ok
      ? { ok: true, value: (await response.json()) as T }
      : { ok: false, error: await errorOf(response) }
  } catch {
    return { ok: false, error: UNREACHABLE }
  }
}

/** What a collection holds, read through the bridge from YouTube Music. */
export const fetchCollection = (
  browseId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ApiResult<CollectionContents>> =>
  getJson(`/api/collection?browseId=${encodeURIComponent(browseId)}`, fetchImpl)

/** An artist's YouTube Music page, read through the bridge. */
export const fetchArtist = (
  browseId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ApiResult<ArtistPage>> =>
  getJson(`/api/artist?browseId=${encodeURIComponent(browseId)}`, fetchImpl)

/** The library's playlists holding an artist's songs, as far as the bridge has read them. */
export const fetchArtistPlaylists = (
  browseId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ApiResult<ArtistPlaylists>> =>
  getJson(`/api/artist/playlists?browseId=${encodeURIComponent(browseId)}`, fetchImpl)

/** All of YouTube Music, searched through Pear. */
export const searchYouTubeMusic = (
  query: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ApiResult<SearchResults>> =>
  getJson(`/api/search?q=${encodeURIComponent(query)}`, fetchImpl)

/** What YouTube Music tells about a song, read through the bridge. */
export const fetchNowPlaying = (
  videoId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ApiResult<SongAbout>> =>
  getJson(`/api/now-playing?videoId=${encodeURIComponent(videoId)}`, fetchImpl)

/** A song's words through the bridge; null when no source has them (404). */
export const fetchLyrics = async (
  videoId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ApiResult<Lyrics | null>> => {
  try {
    const response = await fetchImpl(`/api/lyrics?videoId=${encodeURIComponent(videoId)}`)
    if (response.status === 404) return { ok: true, value: null }
    return response.ok
      ? { ok: true, value: (await response.json()) as Lyrics }
      : { ok: false, error: await errorOf(response) }
  } catch {
    return { ok: false, error: UNREACHABLE }
  }
}
