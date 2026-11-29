import type { Library } from '@better-youtube-music/contracts'
import { describe, expect, it } from 'vitest'
import { collection } from '../test-data.ts'
import {
  artistPageIdOf,
  hasMine,
  libraryArtistIdOf,
  mineOf,
  namesArtist,
} from './artist-library.ts'

const NIGHTWISH = { text: 'Nightwish', browseId: 'UCX1' }

const LIBRARY: Library = {
  status: 'ready',
  playlists: [
    collection('playlist', 'P1', { title: 'Gym' }),
    collection('playlist', 'P2', { title: 'Best of Nightwish' }),
    collection('playlist', 'P3', { title: 'By them', links: [NIGHTWISH] }),
    collection('playlist', 'P4', { title: 'Nightwishes' }),
  ],
  artists: [
    collection('artist', 'X9', { browseId: 'MPLAUCX9' }),
    collection('artist', 'X1', { browseId: 'MPLAUCX1' }),
  ],
  albums: [
    collection('album', 'A1', { title: 'Oceanborn', links: [NIGHTWISH] }),
    collection('album', 'A2', { title: 'Other', links: [{ text: 'Epica', browseId: 'UCX2' }] }),
  ],
}

describe('artistPageIdOf and libraryArtistIdOf', () => {
  it('turn the library’s artist and their page into each other (panels.md: Artist page)', () => {
    expect(artistPageIdOf('MPLAUCX1')).toBe('UCX1')
    expect(artistPageIdOf('UCX1')).toBe('UCX1')
    expect(libraryArtistIdOf('UCX1')).toBe('MPLAUCX1')
  })
})

describe('namesArtist', () => {
  it('finds the artist’s name as whole words, case and accents ignored', () => {
    expect(namesArtist('Best of NIGHTWISH', 'Nightwish')).toBe(true)
    expect(namesArtist('Beyonce live', 'Beyoncé')).toBe(true)
    expect(namesArtist('Nightwishes', 'Nightwish')).toBe(false)
    expect(namesArtist('Above & Beyond (live)', 'Above & Beyond')).toBe(true)
    expect(namesArtist('Anything', '')).toBe(false)
  })
})

describe('mineOf', () => {
  it('finds the library’s artist, their playlists and their albums', () => {
    const mine = mineOf(LIBRARY, 'UCX1', 'Nightwish')
    expect(mine.artist?.browseId).toBe('MPLAUCX1')
    expect(mine.playlists.map((each) => each.title)).toEqual(['Best of Nightwish', 'By them'])
    expect(mine.albums.map((each) => each.title)).toEqual(['Oceanborn'])
    expect(hasMine(mine)).toBe(true)
  })

  it('lists playlists by or named after them first, then those holding their songs', () => {
    const mine = mineOf(LIBRARY, 'UCX1', 'Nightwish', ['VLP1', 'VLP3', 'VLP4'])
    expect(mine.playlists.map((each) => each.title)).toEqual([
      'Best of Nightwish',
      'By them',
      'Gym',
      'Nightwishes',
    ])
  })

  it('has nothing for an artist the library does not hold', () => {
    const mine = mineOf(LIBRARY, 'UCX5', 'Unknown')
    expect(mine).toEqual({ artist: null, playlists: [], albums: [] })
    expect(hasMine(mine)).toBe(false)
    expect(hasMine({ ...mine, albums: LIBRARY.albums })).toBe(true)
    expect(hasMine({ ...mine, playlists: LIBRARY.playlists })).toBe(true)
  })
})
