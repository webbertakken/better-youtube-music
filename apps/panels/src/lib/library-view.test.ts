import type { Collection } from '@better-youtube-music/contracts'
import { describe, expect, it } from 'vitest'
import { collection } from '../test-data.ts'
import {
  atLeastSongs,
  filterCollections,
  matchesQuery,
  songCount,
  songMinimum,
  sortCollections,
} from './library-view.ts'

const list = (title: string): Collection => ({
  kind: 'playlist',
  browseId: `VL${title.replaceAll(' ', '')}`,
  title,
  subtitle: '',
  links: [],
  thumbnailUrl: null,
})
const LIBRARY = [
  list('Liked music'),
  list('Coder eN3rgie'),
  list('Beyoncé live'),
  list('Sleep short'),
]

describe('filterCollections', () => {
  it('keeps every collection for an empty query', () => {
    expect(filterCollections(LIBRARY, '   ')).toBe(LIBRARY)
  })

  it('matches every word, ignoring case and accents', () => {
    expect(filterCollections(LIBRARY, 'CODER').map((each) => each.title)).toEqual(['Coder eN3rgie'])
    expect(filterCollections(LIBRARY, 'beyonce').map((each) => each.title)).toEqual([
      'Beyoncé live',
    ])
    expect(filterCollections(LIBRARY, 'sleep  music')).toEqual([])
    expect(filterCollections(LIBRARY, 's').map((each) => each.title)).toEqual([
      'Liked music',
      'Sleep short',
    ])
  })
})

describe('sortCollections', () => {
  it('sorts A to Z or Z to A by title, ignoring case and accents, numbers by value', () => {
    const titles = ['b', 'Éclipse', 'a 10', 'a 9', 'Delta'].map(list)
    expect(sortCollections(titles, 'a-z').map((each) => each.title)).toEqual([
      'a 9',
      'a 10',
      'b',
      'Delta',
      'Éclipse',
    ])
    expect(sortCollections(titles, 'z-a').map((each) => each.title)).toEqual([
      'Éclipse',
      'Delta',
      'b',
      'a 10',
      'a 9',
    ])
    expect(titles.map((each) => each.title)).toEqual(['b', 'Éclipse', 'a 10', 'a 9', 'Delta'])
    expect(sortCollections(titles, 'recent')).toBe(titles)
  })
})

describe('matchesQuery', () => {
  it('matches every word anywhere, ignoring case and accents', () => {
    expect(matchesQuery('The Watcher ARCH ENEMY', 'enemy watch')).toBe(true)
    expect(matchesQuery('Beyoncé', 'BEYONCE')).toBe(true)
    expect(matchesQuery('Nemesis', 'nemesis live')).toBe(false)
  })
})

describe('songCount', () => {
  it('reads the count YouTube Music gives a row, or null without one', () => {
    expect(songCount(collection('artist', 'A', { subtitle: '1 song' }))).toBe(1)
    expect(songCount(collection('artist', 'A', { subtitle: '1,204 songs' }))).toBe(1_204)
    expect(songCount(collection('playlist', 'P', { subtitle: 'Playlist Owner • 50 tracks' }))).toBe(
      50,
    )
    expect(songCount(collection('album', 'X', { subtitle: 'Album • NTO • 2021' }))).toBeNull()
  })
})

describe('sortCollections, most songs', () => {
  it('puts the most songs first, ties A to Z, rows without a count last', () => {
    const rows = [
      collection('artist', 'b', { title: 'Beta', subtitle: '2 songs' }),
      collection('artist', 'n', { title: 'None', subtitle: '' }),
      collection('artist', 'a', { title: 'Alpha', subtitle: '2 songs' }),
      collection('artist', 'g', { title: 'Gamma', subtitle: '14 songs' }),
    ]
    expect(sortCollections(rows, 'songs').map((row) => row.title)).toEqual([
      'Gamma',
      'Alpha',
      'Beta',
      'None',
    ])
  })
})

describe('atLeastSongs', () => {
  it('keeps the rows with at least that many songs; 1 keeps every row', () => {
    const rows = [
      collection('artist', 'a', { subtitle: '1 song' }),
      collection('artist', 'b', { subtitle: '3 songs' }),
      collection('artist', 'c', { subtitle: '' }),
    ]
    expect(atLeastSongs(rows, 2).map((row) => row.subtitle)).toEqual(['3 songs'])
    expect(atLeastSongs(rows, 1)).toBe(rows)
  })
})

describe('songMinimum', () => {
  it('takes a whole number from 1 to 999; an empty or odd entry hides nothing', () => {
    expect(songMinimum(5)).toBe(5)
    expect(songMinimum(2.7)).toBe(2)
    expect(songMinimum(5_000)).toBe(999)
    expect(songMinimum(null)).toBe(1)
    expect(songMinimum(0)).toBe(1)
    expect(songMinimum(Number.NaN)).toBe(1)
  })
})
