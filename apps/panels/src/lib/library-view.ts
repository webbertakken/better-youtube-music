import type { Collection } from '@better-youtube-music/contracts'

/** The orders a library list can take: by title, or as the bridge reads it, most recently saved first. */
export type SortOrder = 'a-z' | 'z-a' | 'recent'

/** Lower case without accents, so "beyonce" finds "Beyoncé". */
const fold = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

/** Whether `text` holds every word of the query; an empty query matches everything. */
export const matchesQuery = (text: string, query: string): boolean => {
  const folded = fold(text)
  return fold(query)
    .split(/\s+/u)
    .every((word) => folded.includes(word))
}

/** Collections whose title holds every word of the query, in the order given. */
export const filterCollections = (
  collections: readonly Collection[],
  query: string,
): readonly Collection[] =>
  query.trim() === ''
    ? collections
    : collections.filter((collection) => matchesQuery(collection.title, query))

const byTitle = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true })

/** A sorted copy: by title, A to Z or Z to A; or as given (the library's own order, most recently saved first). */
export const sortCollections = (
  collections: readonly Collection[],
  order: SortOrder,
): readonly Collection[] => {
  if (order === 'recent') return collections
  const direction = order === 'a-z' ? 1 : -1
  return collections.toSorted((one, other) => direction * byTitle.compare(one.title, other.title))
}

/** Pinned, empty: in Browse's switch and in its own column alike. */
export const NO_PINS_TEXT = 'Pin a playlist, artist or album to keep it here.'
