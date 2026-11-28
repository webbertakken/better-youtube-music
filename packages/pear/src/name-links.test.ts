import { describe, expect, it } from 'vitest'
import { isNameBrowseId, nameLinks, nameLinksWithin } from './name-links.ts'

const run = (text: string, browseId?: string, pageType?: string) => ({
  text,
  ...(browseId === undefined
    ? {}
    : {
        navigationEndpoint: {
          browseEndpoint: {
            browseId,
            ...(pageType === undefined
              ? {}
              : {
                  browseEndpointContextSupportedConfigs: {
                    browseEndpointContextMusicConfig: { pageType },
                  },
                }),
          },
        },
      }),
})

const ARTIST = 'MUSIC_PAGE_TYPE_ARTIST'
const ALBUM = 'MUSIC_PAGE_TYPE_ALBUM'

describe('isNameBrowseId', () => {
  it('accepts an artist’s page and an album, nothing else', () => {
    expect(['UCX1', 'MPREb_X1'].every(isNameBrowseId)).toBe(true)
    expect(['MPLAUCX1', 'VLPL1', 'UC', 'UCx"', 1, null].some(isNameBrowseId)).toBe(false)
  })
})

describe('nameLinksWithin', () => {
  it('keeps the names a shorter text shows', () => {
    const line = {
      runs: [run('Band', 'UCX1', ARTIST), run(' • '), run('Record', 'MPREb_X2', ALBUM)],
    }
    expect(nameLinksWithin(line, 'Band')).toEqual([{ text: 'Band', browseId: 'UCX1' }])
  })
})

describe('nameLinks', () => {
  it('names the artists and albums a line links, in its order (architecture.md: NameLink)', () => {
    const line = {
      runs: [
        run('Album'),
        run(' • '),
        run('Nightwish', 'UCX0001', ARTIST),
        run(' & '),
        run('Floor Jansen', 'UCX0002', ARTIST),
        run(' • '),
        run('Oceanborn', 'MPREb_X0003', ALBUM),
      ],
    }
    expect(nameLinks(line)).toEqual([
      { text: 'Nightwish', browseId: 'UCX0001' },
      { text: 'Floor Jansen', browseId: 'UCX0002' },
      { text: 'Oceanborn', browseId: 'MPREb_X0003' },
    ])
  })

  it('leaves out profiles, playlists, pages of another type and runs without a page type', () => {
    const line = {
      runs: [
        run('Webber', 'UCX0004', 'MUSIC_PAGE_TYPE_USER_CHANNEL'),
        run('Mix', 'VLP0005', 'MUSIC_PAGE_TYPE_PLAYLIST'),
        run('Mislabelled', 'MPREb_X0006', ARTIST),
        run('Bare', 'UCX0007'),
        run('', 'UCX0008', ARTIST),
        run('Library', 'MPLAUCX0009', ARTIST),
      ],
    }
    expect(nameLinks(line)).toEqual([])
  })

  it('answers none for a line without runs', () => {
    expect(nameLinks(undefined)).toEqual([])
    expect(nameLinks({ simpleText: 'x' })).toEqual([])
  })
})
