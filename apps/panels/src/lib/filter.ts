import type { Playlist } from '@music-wall/contracts'

/** Lower case without accents, so "beyonce" finds "Beyoncé". */
const fold = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

/** Playlists whose title holds every word of the query, in library order. */
export const filterPlaylists = (
  playlists: readonly Playlist[],
  query: string,
): readonly Playlist[] => {
  const words = fold(query)
    .split(/\s+/u)
    .filter((word) => word !== '')
  if (words.length === 0) return playlists
  return playlists.filter((playlist) => {
    const title = fold(playlist.title)
    return words.every((word) => title.includes(word))
  })
}
