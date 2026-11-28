import { describe, expect, it } from 'vitest'
import { filterPlaylists } from './filter.ts'

const list = (title: string) => ({
  playlistId: title.replaceAll(' ', ''),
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

describe('filterPlaylists', () => {
  it('keeps every playlist for an empty query', () => {
    expect(filterPlaylists(LIBRARY, '   ')).toBe(LIBRARY)
  })

  it('matches every word, ignoring case and accents', () => {
    expect(filterPlaylists(LIBRARY, 'CODER').map((each) => each.title)).toEqual(['Coder eN3rgie'])
    expect(filterPlaylists(LIBRARY, 'beyonce').map((each) => each.title)).toEqual(['Beyoncé live'])
    expect(filterPlaylists(LIBRARY, 'sleep  music')).toEqual([])
    expect(filterPlaylists(LIBRARY, 's').map((each) => each.title)).toEqual([
      'Liked music',
      'Sleep short',
    ])
  })
})
