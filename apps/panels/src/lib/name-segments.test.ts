import { describe, expect, it } from 'vitest'
import { opensArtistPage, segmentsOf, toPick } from './name-segments.ts'

describe('segmentsOf', () => {
  it('splits a line into plain words and its names, in order (panels.md: Names)', () => {
    expect(
      segmentsOf('Album • Nightwish & Floor • 1998', [
        { text: 'Nightwish', browseId: 'UCX1' },
        { text: 'Floor', browseId: 'UCX2' },
      ]),
    ).toEqual([
      { text: 'Album • ', browseId: null },
      { text: 'Nightwish', browseId: 'UCX1' },
      { text: ' & ', browseId: null },
      { text: 'Floor', browseId: 'UCX2' },
      { text: ' • 1998', browseId: null },
    ])
  })

  it('finds a repeated word after the name before it, and drops a name the line does not show', () => {
    expect(
      segmentsOf('Oceanborn • Oceanborn', [
        { text: 'Oceanborn', browseId: 'UCX1' },
        { text: 'Missing', browseId: 'UCX2' },
        { text: '', browseId: 'UCX4' },
        { text: 'Oceanborn', browseId: 'MPREb_X3' },
      ]),
    ).toEqual([
      { text: 'Oceanborn', browseId: 'UCX1' },
      { text: ' • ', browseId: null },
      { text: 'Oceanborn', browseId: 'MPREb_X3' },
    ])
  })

  it('is the plain line without names, and nothing for an empty line', () => {
    expect(segmentsOf('3 songs', [])).toEqual([{ text: '3 songs', browseId: null }])
    expect(segmentsOf('', [])).toEqual([])
  })
})

describe('toPick', () => {
  it('opens an artist’s page or an album as a pick known only by its name', () => {
    expect(toPick({ text: 'Nightwish', browseId: 'UCX1' })).toEqual({
      kind: 'artist',
      browseId: 'UCX1',
      title: 'Nightwish',
      subtitle: '',
      links: [],
      thumbnailUrl: null,
    })
    expect(toPick({ text: 'Oceanborn', browseId: 'MPREb_X1' }).kind).toBe('album')
  })
})

describe('opensArtistPage', () => {
  it('opens an artist from YouTube Music as their page, never the library’s songs by them', () => {
    expect(opensArtistPage({ browseId: 'UCX1' })).toBe(true)
    expect(opensArtistPage({ browseId: 'MPLAUCX1' })).toBe(false)
    expect(opensArtistPage({ browseId: 'MPREb_X1' })).toBe(false)
  })
})
