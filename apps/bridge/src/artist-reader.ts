import type { ArtistPage, Collection, Track } from '@better-youtube-music/contracts'
import {
  type ArtistShelves,
  type Json,
  MAX_DISCOGRAPHY_PAGES,
  browseScript,
  continuationScript,
  discographyContinuation,
  discographyScript,
  newestFirst,
  parseArtistPage,
  parseDiscography,
} from '@better-youtube-music/pear'
import type { Log } from '@better-youtube-music/log'
import type { CollectionReader } from './collection-reader.ts'
import type { PageFailure, PearPage } from './pear-page.ts'
import { cachedReads } from './read-cache.ts'

/** An artist's page changes rarely while it is looked at: one read serves a minute of browsing. */
export const ARTIST_CACHE_MS = 60_000
/** Up to 2,000 albums and their songs each, at worst a few MB; the oldest read is forgotten first. */
export const MAX_CACHED_ARTISTS = 32

export type ArtistRead = { readonly ok: true; readonly value: ArtistPage } | PageFailure

export type ArtistReader = {
  /** An artist's page by their validated `UC…` id; cached, and read once however many ask. */
  readonly read: (browseId: string) => Promise<ArtistRead>
}

export type ArtistReaderOptions = {
  readonly page: PearPage
  /** Reads all of the artist's songs, as Play and a song's press play them. */
  readonly collections: Pick<CollectionReader, 'read'>
  readonly log: Log
}

export const createArtistReader = ({
  page,
  collections,
  log,
}: ArtistReaderOptions): ArtistReader => {
  /** All their songs, and whether YouTube Music mixes them; a failure leaves both out rather than the page. */
  const readSongs = async (
    browseId: string,
  ): Promise<{ readonly songs: readonly Track[]; readonly hasMix: boolean }> => {
    const read = await collections.read(browseId)
    if (read.ok) return { songs: read.value.contents.tracks, hasMix: read.value.mix !== null }
    log('artist.songs.failed', { browseId, reason: read.reason, detail: read.detail })
    return { songs: [], hasMix: false }
  }

  /** The discography's pages, else the Albums shelf's own tiles; a failing page ends the reading. */
  const readAlbums = async (
    browseId: string,
    shelves: ArtistShelves,
  ): Promise<readonly Collection[]> => {
    if (shelves.discography === null) return shelves.albums
    const pages: Json[] = []
    let next = await page.evaluate(discographyScript(shelves.discography))
    while (next.ok && next.value !== null) {
      pages.push(next.value)
      const token = discographyContinuation(next.value)
      if (token === null) break
      if (pages.length === MAX_DISCOGRAPHY_PAGES) {
        log('artist.albums.capped', { browseId, pages: pages.length })
        break
      }
      next = await page.evaluate(continuationScript(token))
    }
    if (!next.ok || next.value === null)
      log('artist.albums.failed', {
        browseId,
        page: pages.length + 1,
        ...(next.ok
          ? { reason: 'unavailable', detail: 'YouTube Music’s page is not ready' }
          : { reason: next.reason, detail: next.detail }),
      })
    return pages.length === 0 ? shelves.albums : parseDiscography(pages)
  }

  const readArtist = async (browseId: string): Promise<ArtistRead> => {
    const first = await page.evaluate(browseScript(browseId))
    if (!first.ok) return first
    if (first.value === null)
      return { ok: false, reason: 'unavailable', detail: 'YouTube Music’s page is not ready' }
    const shelves = parseArtistPage(first.value, browseId)
    if (shelves.about === null)
      return {
        ok: false,
        reason: 'unavailable',
        detail: 'YouTube Music has no page for that artist',
      }
    const [{ songs, hasMix }, albums] = await Promise.all([
      readSongs(browseId),
      readAlbums(browseId, shelves),
    ])
    const artist: ArtistPage = {
      about: shelves.about,
      songs,
      hasMix,
      albums: newestFirst(albums),
      related: shelves.related,
    }
    log('artist.read', {
      browseId,
      songs: songs.length,
      albums: artist.albums.length,
      related: artist.related.length,
    })
    return { ok: true, value: artist }
  }

  const read = cachedReads(
    readArtist,
    { ttlMs: ARTIST_CACHE_MS, max: MAX_CACHED_ARTISTS },
    (browseId, failure) =>
      log('artist.read.failed', { browseId, reason: failure.reason, detail: failure.detail }),
  )

  return { read }
}
