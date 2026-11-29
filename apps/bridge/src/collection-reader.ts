import {
  type Json,
  MAX_COLLECTION_PAGES,
  type ParsedCollection,
  artistSongsBrowseId,
  browseScript,
  collectionContinuation,
  continuationScript,
  parseCollection,
  playlistIdOf,
} from '@better-youtube-music/pear'
import type { Log } from '@better-youtube-music/log'
import type { PageFailure, PearPage } from './pear-page.ts'
import { cachedReads } from './read-cache.ts'

/** A collection changes rarely while it is looked at: one read serves a minute of browsing and playing. */
export const COLLECTION_CACHE_MS = 60_000
/** About 2 MB of tracks at worst; the oldest read is forgotten first. */
export const MAX_CACHED_COLLECTIONS = 32
/** An artist's YouTube Music page, rather than the library's songs by them. */
const ARTIST_PAGE_PREFIX = 'UC'

export type CollectionRead = { readonly ok: true; readonly value: ParsedCollection } | PageFailure

export type CollectionReader = {
  /** A collection's contents, by its validated browse id; cached, and read once however many ask. */
  readonly read: (browseId: string) => Promise<CollectionRead>
  /** The same read, uncached: background passes leave the panels' cache alone. */
  readonly readUncached: (browseId: string) => Promise<CollectionRead>
}

export type CollectionReaderOptions = {
  readonly page: PearPage
  readonly log: Log
}

type FirstPage = { readonly ok: true; readonly value: Json } | PageFailure

export const createCollectionReader = ({
  page,
  log,
}: CollectionReaderOptions): CollectionReader => {
  const readFirst = async (browseId: string): Promise<FirstPage> => {
    const first = await page.evaluate(browseScript(browseId))
    if (!first.ok) return first
    return first.value === null
      ? { ok: false, reason: 'unavailable', detail: 'YouTube Music’s page is not ready' }
      : first
  }

  /** The first page and its track shelf's continuations, up to the cap; a failing page ends the reading. */
  const readRest = async (browseId: string, first: Json): Promise<Json[]> => {
    const pages: Json[] = [first]
    let token = collectionContinuation(first)
    while (token !== null && pages.length < MAX_COLLECTION_PAGES) {
      const next = await page.evaluate(continuationScript(token))
      if (!next.ok) {
        log('collection.page.failed', {
          page: pages.length + 1,
          reason: next.reason,
          detail: next.detail,
        })
        token = null
        break
      }
      pages.push(next.value)
      token = collectionContinuation(next.value)
    }
    if (token !== null) log('collection.capped', { browseId, pages: pages.length })
    return pages
  }

  const readCollection = async (browseId: string): Promise<CollectionRead> => {
    const first = await readFirst(browseId)
    if (!first.ok) return first
    // An artist's page shows five top songs; the playlist it links holds all of them, read as the artist's.
    const songs = browseId.startsWith(ARTIST_PAGE_PREFIX) ? artistSongsBrowseId(first.value) : null
    const source = songs === null ? first : await readFirst(songs)
    if (!source.ok) return source
    const pages = await readRest(songs ?? browseId, source.value)
    const parsed = parseCollection(browseId, pages)
    log('collection.read', {
      browseId,
      tracks: parsed.contents.tracks.length,
      pages: pages.length,
    })
    return {
      ok: true,
      value: songs === null ? parsed : { ...parsed, playlistId: playlistIdOf(songs) },
    }
  }

  const read = cachedReads(
    readCollection,
    { ttlMs: COLLECTION_CACHE_MS, max: MAX_CACHED_COLLECTIONS },
    (_, failure) =>
      log('collection.read.failed', { reason: failure.reason, detail: failure.detail }),
  )

  return { read, readUncached: readCollection }
}
