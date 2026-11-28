import {
  type Json,
  MAX_COLLECTION_PAGES,
  type ParsedCollection,
  artistSongsBrowseId,
  browseScript,
  collectionContinuation,
  continuationScript,
  parseCollection,
} from '@better-youtube-music/pear'
import type { Log } from '@better-youtube-music/log'
import type { PageFailure, PearPage } from './pear-page.ts'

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
}

export type CollectionReaderOptions = {
  readonly page: PearPage
  readonly log: Log
}

export const createCollectionReader = ({
  page,
  log,
}: CollectionReaderOptions): CollectionReader => {
  const cache = new Map<string, { readonly at: number; readonly read: Promise<CollectionRead> }>()

  const readPages = async (browseId: string): Promise<CollectionRead> => {
    const first = await page.evaluate(browseScript(browseId))
    if (!first.ok) return first
    if (first.value === null)
      return { ok: false, reason: 'unavailable', detail: 'YouTube Music’s page is not ready' }
    // An artist's page shows five top songs; the playlist it links holds all of them.
    const songs = browseId.startsWith(ARTIST_PAGE_PREFIX) ? artistSongsBrowseId(first.value) : null
    if (songs !== null) {
      const all = await readPages(songs)
      return all.ok
        ? { ok: true, value: { ...all.value, contents: { ...all.value.contents, browseId } } }
        : all
    }
    const pages: Json[] = [first.value]
    let token = collectionContinuation(first.value)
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
    const parsed = parseCollection(browseId, pages)
    log('collection.read', {
      browseId,
      tracks: parsed.contents.tracks.length,
      pages: pages.length,
    })
    return { ok: true, value: parsed }
  }

  const read = (browseId: string): Promise<CollectionRead> => {
    const cached = cache.get(browseId)
    if (cached !== undefined && Date.now() - cached.at < COLLECTION_CACHE_MS) return cached.read
    cache.delete(browseId)
    const reading = readPages(browseId).then((result) => {
      if (!result.ok) {
        log('collection.read.failed', { reason: result.reason, detail: result.detail })
        // A slow failure must not forget a newer read of the same collection.
        if (cache.get(browseId)?.read === reading) cache.delete(browseId)
      }
      return result
    })
    cache.set(browseId, { at: Date.now(), read: reading })
    if (cache.size > MAX_CACHED_COLLECTIONS) cache.delete(cache.keys().next().value as string)
    return reading
  }

  return { read }
}
