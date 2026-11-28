import type { Collection } from '@music-wall/contracts'

/** The orders a library list can take; both are the panel's own, so YouTube Music's saved sort is never touched. */
export type SortOrder = 'a-z' | 'z-a'

/** Lower case without accents, so "beyonce" finds "Beyoncé". */
const fold = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

/** Collections whose title holds every word of the query, in the order given. */
export const filterCollections = (
  collections: readonly Collection[],
  query: string,
): readonly Collection[] => {
  const words = fold(query)
    .split(/\s+/u)
    .filter((word) => word !== '')
  if (words.length === 0) return collections
  return collections.filter((collection) => {
    const title = fold(collection.title)
    return words.every((word) => title.includes(word))
  })
}

const byTitle = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true })

/** A sorted copy: by title, A to Z or Z to A. */
export const sortCollections = (
  collections: readonly Collection[],
  order: SortOrder,
): readonly Collection[] => {
  const direction = order === 'a-z' ? 1 : -1
  return collections.toSorted((one, other) => direction * byTitle.compare(one.title, other.title))
}
