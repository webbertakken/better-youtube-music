import type { Collection } from '@better-youtube-music/contracts'

/** The orders a library list can take: by title, as the bridge reads it (most recently saved first), or by songs. */
export type SortOrder = 'a-z' | 'z-a' | 'recent' | 'songs'

/** "14 songs", "1 song", "50 tracks": the count YouTube Music gives a row. */
const SONG_COUNT = /(\d[\d,]*) (?:songs?|tracks?)/u

/** How many songs a row holds, as YouTube Music says; null when it says not (albums). */
export const songCount = (collection: Collection): number | null => {
  const count = SONG_COUNT.exec(collection.subtitle)?.[1]
  return count === undefined ? null : Number(count.replaceAll(',', ''))
}

/** The rows with at least `minimum` songs; a minimum of 1 keeps every row, counted or not. */
export const atLeastSongs = (
  collections: readonly Collection[],
  minimum: number,
): readonly Collection[] =>
  minimum <= 1 ? collections : collections.filter((each) => (songCount(each) ?? 0) >= minimum)

/** Lower case without accents, so "beyonce" finds "Beyoncé". */
export const fold = (text: string): string =>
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
  if (order === 'songs')
    return collections.toSorted(
      (one, other) =>
        (songCount(other) ?? -1) - (songCount(one) ?? -1) ||
        byTitle.compare(one.title, other.title),
    )
  const direction = order === 'a-z' ? 1 : -1
  return collections.toSorted((one, other) => direction * byTitle.compare(one.title, other.title))
}

/** Pinned, empty: in Browse's switch and in its own column alike. */
export const NO_PINS_TEXT = 'Pin a playlist, artist or album to keep it here.'

/** The most songs the filter asks for: an artist's count stays below it. */
export const MAX_SONG_MINIMUM = 999

/** The filter as asked: a whole number from 1 to 999; an empty or odd entry hides nothing (1). */
export const songMinimum = (value: number | null): number =>
  value === null || !Number.isFinite(value) || value < 1
    ? 1
    : Math.min(MAX_SONG_MINIMUM, Math.floor(value))
