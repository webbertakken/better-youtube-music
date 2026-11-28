import type { Collection, NameLink } from '@better-youtube-music/contracts'

/** A piece of a line: plain words, or a name that opens `browseId`. */
export type Segment = { readonly text: string; readonly browseId: string | null }

const ALBUM_PREFIX = 'MPREb_'
const ARTIST_PAGE_PREFIX = 'UC'

/** A line cut at its names, in order; a name the line does not show (past the one before it) is left plain. */
export const segmentsOf = (text: string, links: readonly NameLink[]): Segment[] => {
  const segments: Segment[] = []
  let cursor = 0
  for (const link of links) {
    const start = link.text === '' ? -1 : text.indexOf(link.text, cursor)
    if (start === -1) continue
    if (start > cursor) segments.push({ text: text.slice(cursor, start), browseId: null })
    segments.push({ text: link.text, browseId: link.browseId })
    cursor = start + link.text.length
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), browseId: null })
  return segments
}

/** A name opened in Contents: the pick knows its name, and its page tells the rest once read. */
export const toPick = (link: NameLink): Collection => ({
  kind: link.browseId.startsWith(ALBUM_PREFIX) ? 'album' : 'artist',
  browseId: link.browseId,
  title: link.text,
  subtitle: '',
  links: [],
  thumbnailUrl: null,
})

/** An artist from YouTube Music opens as their page; the library's songs by an artist (`MPLAUC…`) do not. */
export const opensArtistPage = (collection: Pick<Collection, 'browseId'>): boolean =>
  collection.browseId.startsWith(ARTIST_PAGE_PREFIX)
