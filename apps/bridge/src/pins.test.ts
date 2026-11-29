import type { Collection } from '@better-youtube-music/contracts'
import { describe, expect, it } from 'vitest'
import { MAX_PINS, parsePins, pin, refreshPins, unpin } from './pins.ts'

const pinned = (browseId: string, title = browseId): Collection => ({
  kind: browseId.startsWith('VL') ? 'playlist' : browseId.startsWith('MPREb_') ? 'album' : 'artist',
  browseId,
  title,
  subtitle: 'Playlist',
  links: [],
  thumbnailUrl: null,
})

describe('parsePins', () => {
  it('reads playlists, artists and albums, and drops malformed pins', () => {
    const text = JSON.stringify([
      pinned('VLPL1'),
      { browseId: 'VLx' },
      pinned('MPREb_X1'),
      { ...pinned('MPLAUCX2'), thumbnailUrl: 'https://lh3.googleusercontent.com/u' },
      { ...pinned('VLPL3'), kind: 'album' },
      { ...pinned('UCX4'), kind: 'album' },
      { ...pinned('VLPL5'), thumbnailUrl: 'javascript:alert(1)' },
      { ...pinned('VLPL6'), title: 'x'.repeat(301) },
      null,
    ])
    expect(parsePins(text).map((each) => each.browseId)).toEqual(['VLPL1', 'MPREb_X1', 'MPLAUCX2'])
  })

  it('reads a pin of the playlist-only format as a playlist', () => {
    const old = {
      playlistId: 'PL1',
      title: 'Metal',
      subtitle: 'Playlist',
      thumbnailUrl: 'https://lh3.googleusercontent.com/u',
    }
    expect(parsePins(JSON.stringify([old, { ...old, playlistId: 'x"' }]))).toEqual([
      {
        kind: 'playlist',
        browseId: 'VLPL1',
        title: 'Metal',
        subtitle: 'Playlist',
        links: [],
        thumbnailUrl: 'https://lh3.googleusercontent.com/u',
      },
    ])
  })

  it('keeps a pin’s names, dropping malformed ones (panels.md: Names)', () => {
    const album = {
      ...pinned('MPREb_X1'),
      subtitle: 'Album • Band • 2008',
      links: [
        { text: 'Band', browseId: 'UCX2', extra: true },
        { text: '', browseId: 'UCX3' },
        { text: 'Mix', browseId: 'VLPL4' },
        'Band',
      ],
    }
    expect(parsePins(JSON.stringify([album]))[0]?.links).toEqual([
      { text: 'Band', browseId: 'UCX2' },
    ])
  })

  it('reads no file, bad JSON or a non-list as no pins, and caps the count', () => {
    expect(parsePins(null)).toEqual([])
    expect(parsePins('{')).toEqual([])
    expect(parsePins('{}')).toEqual([])
    const many = Array.from({ length: MAX_PINS + 5 }, (_, index) => pinned(`VLPL${index}`))
    expect(parsePins(JSON.stringify(many))).toHaveLength(MAX_PINS)
  })
})

describe('pin and unpin', () => {
  it('adds at the end, once', () => {
    expect(pin([pinned('VLA1')], pinned('MPREb_B2'))).toEqual([pinned('VLA1'), pinned('MPREb_B2')])
    expect(pin([pinned('VLA1')], pinned('VLA1'))).toEqual([pinned('VLA1')])
  })

  it('refuses a pin past the cap', () => {
    const full = Array.from({ length: MAX_PINS }, (_, index) => pinned(`VLPL${index}`))
    expect(pin(full, pinned('VLZZ'))).toBeNull()
  })

  it('removes by browse id', () => {
    expect(unpin([pinned('VLA1'), pinned('MPREb_B2')], 'VLA1')).toEqual([pinned('MPREb_B2')])
  })
})

describe('refreshPins', () => {
  it('takes the library’s newer title, and keeps a pin the library no longer has', () => {
    expect(
      refreshPins([pinned('VLA1', 'old'), pinned('MPREb_B2', 'gone')], [pinned('VLA1', 'new')]),
    ).toEqual([pinned('VLA1', 'new'), pinned('MPREb_B2', 'gone')])
  })
})
