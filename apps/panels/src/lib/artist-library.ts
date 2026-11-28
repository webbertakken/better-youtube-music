import type { Collection, Library } from '@better-youtube-music/contracts'
import { fold } from './library-view.ts'

/** The library's songs by an artist are browsed as `MPLA` and their page's `UC…` id. */
const LIBRARY_ARTIST_PREFIX = 'MPLA'

/** An artist's page id, from it or from the library's artist. */
export const artistPageIdOf = (browseId: string): string =>
  browseId.startsWith(LIBRARY_ARTIST_PREFIX)
    ? browseId.slice(LIBRARY_ARTIST_PREFIX.length)
    : browseId

export const libraryArtistIdOf = (artistPageId: string): string =>
  `${LIBRARY_ARTIST_PREFIX}${artistPageId}`

const escaped = (text: string): string => text.replaceAll(/[.*+?^${}()|[\]\\]/gu, '\\$&')

/** Whether a title names the artist as whole words, case and accents ignored ("Best of Nightwish"). */
export const namesArtist = (title: string, name: string): boolean =>
  name.trim() !== '' &&
  new RegExp(`(^|[^\\p{L}\\p{N}])${escaped(fold(name.trim()))}($|[^\\p{L}\\p{N}])`, 'u').test(
    fold(title),
  )

/** What the library holds of an artist (panels.md: Artist page, Mine). */
export type Mine = {
  /** The library's artist, whose songs are theirs in the library; null when it holds none. */
  readonly artist: Collection | null
  /** Saved playlists by them (their page linked as the author) or named after them. */
  readonly playlists: readonly Collection[]
  /** Saved albums by them (their page linked in the subtitle), in the library's order. */
  readonly albums: readonly Collection[]
}

const linksTo = (collection: Collection, artistPageId: string): boolean =>
  collection.links.some((link) => link.browseId === artistPageId)

export const mineOf = (library: Library, artistPageId: string, name: string): Mine => ({
  artist: library.artists.find((each) => each.browseId === libraryArtistIdOf(artistPageId)) ?? null,
  playlists: library.playlists.filter(
    (each) => linksTo(each, artistPageId) || namesArtist(each.title, name),
  ),
  albums: library.albums.filter((each) => linksTo(each, artistPageId)),
})

export const hasMine = (mine: Mine): boolean =>
  mine.artist !== null || mine.playlists.length > 0 || mine.albums.length > 0
