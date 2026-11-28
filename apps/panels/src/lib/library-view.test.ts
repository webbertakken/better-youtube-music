import type { Collection } from '@music-wall/contracts'
import { describe, expect, it } from 'vitest'
import { filterCollections, sortCollections } from './library-view.ts'

const list = (title: string): Collection => ({
  kind: 'playlist',
  browseId: `VL${title.replaceAll(' ', '')}`,
  title,
  subtitle: '',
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
  })
})
