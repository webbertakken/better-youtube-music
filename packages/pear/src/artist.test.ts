import type { Collection } from '@better-youtube-music/contracts'
import { describe, expect, it } from 'vitest'
import {
  discographyContinuation,
  newestFirst,
  parseArtistPage,
  parseDiscography,
} from './artist.ts'
import artistPage from './fixtures/artist-page-shelves.json' with { type: 'json' }
import discography from './fixtures/artist-discography.json' with { type: 'json' }

const album = (browseId: string, subtitle: string): Collection => ({
  kind: 'album',
  browseId,
  title: browseId,
  subtitle,
  links: [],
  thumbnailUrl: null,
})

describe('parseArtistPage on a real page', () => {
  const page = parseArtistPage(artistPage, 'UCX0021')

  it('reads the header and the playlist of all their songs (panels.md: Artist page)', () => {
    expect(page.about).toMatchObject({
      browseId: 'UCX0021',
      name: expect.stringMatching(/^Text T\d+$/u),
      audience: '4.69m monthly audience',
    })
    expect(page.songsBrowseId).toBe('VLOLAK5uy_P0023')
  })

  it('reads the Albums shelf, never Singles and EPs, with the browse that lists them all', () => {
    expect(page.albums).toHaveLength(4)
    expect(page.albums[0]).toEqual({
      kind: 'album',
      browseId: expect.stringMatching(/^MPREb_X\d+$/u),
      title: expect.stringMatching(/^Text T\d+$/u),
      subtitle: '2026',
      links: [],
      thumbnailUrl: expect.stringMatching(/^https:\/\/example\.invalid\/art\//u),
    })
    expect(page.discography).toEqual({ browseId: 'MPADUCX0021', params: 'params-0060' })
  })

  it('reads the artists fans might also like, with their audience', () => {
    expect(page.related).toHaveLength(4)
    expect(page.related[0]).toEqual({
      kind: 'artist',
      browseId: expect.stringMatching(/^UCX\d+$/u),
      title: expect.stringMatching(/^Text T\d+$/u),
      subtitle: '3.02m monthly audience',
      links: [],
      thumbnailUrl: expect.stringMatching(/^https:\/\/example\.invalid\/art\//u),
    })
  })
})

const carousel = (title: string, items: unknown[], more?: unknown) => ({
  musicCarouselShelfRenderer: {
    header: {
      musicCarouselShelfBasicHeaderRenderer: {
        title: { runs: [{ text: title }] },
        ...(more === undefined
          ? {}
          : { moreContentButton: { buttonRenderer: { navigationEndpoint: more } } }),
      },
    },
    contents: items,
  },
})
const tile = (browseId: string, pageType: string, subtitle: string) => ({
  musicTwoRowItemRenderer: {
    title: { runs: [{ text: browseId }] },
    subtitle: { runs: [{ text: subtitle }] },
    navigationEndpoint: {
      browseEndpoint: {
        browseId,
        browseEndpointContextSupportedConfigs: { browseEndpointContextMusicConfig: { pageType } },
      },
    },
  },
})
const ALBUM = 'MUSIC_PAGE_TYPE_ALBUM'
const ARTIST = 'MUSIC_PAGE_TYPE_ARTIST'

describe('parseArtistPage', () => {
  it('has nothing for a page without header or shelves', () => {
    expect(parseArtistPage({}, 'UCX1')).toEqual({
      about: null,
      songsBrowseId: null,
      albums: [],
      discography: null,
      related: [],
    })
  })

  it('takes the shelf itself when it has no More, and skips tiles of another kind', () => {
    const page = {
      contents: [
        carousel('Albums', [tile('MPREb_X1', ALBUM, '2001'), tile('VLPL2', ALBUM, '2002')]),
        carousel('Fans might also like', [
          tile('UCX3', ARTIST, '1k subscribers'),
          tile('UCX4', 'MUSIC_PAGE_TYPE_USER_CHANNEL', 'x'),
        ]),
      ],
    }
    const read = parseArtistPage(page, 'UCX1')
    expect(read.albums.map((each) => each.browseId)).toEqual(['MPREb_X1'])
    expect(read.discography).toBeNull()
    expect(read.related.map((each) => each.browseId)).toEqual(['UCX3'])
  })

  it('ignores a More that is no discography browse, and a shelf without a title', () => {
    const page = {
      contents: [
        carousel('Albums', [], { browseEndpoint: { browseId: 'VLPL1', params: 'p' } }),
        { musicCarouselShelfRenderer: { contents: [tile('MPREb_X9', ALBUM, '2009')] } },
      ],
    }
    expect(parseArtistPage(page, 'UCX1')).toMatchObject({ albums: [], discography: null })
    const unsafe = {
      contents: [
        carousel('Albums', [], { browseEndpoint: { browseId: 'MPADUCX1', params: 'a"' } }),
      ],
    }
    expect(parseArtistPage(unsafe, 'UCX1').discography).toBeNull()
  })
})

describe('parseDiscography', () => {
  it('reads every album of every page, each once, with its year (architecture.md: discography)', () => {
    const albums = parseDiscography(discography)
    expect(albums.map((each) => each.subtitle)).toEqual([
      '2026',
      '2026',
      '2026',
      '2024',
      '2024',
      '2016',
      '2016',
      '2016',
    ])
    expect(new Set(albums.map((each) => each.browseId)).size).toBe(8)
    expect(parseDiscography([discography[0], discography[0]])).toHaveLength(3)
  })

  it('pages on until the last page, which has no continuation', () => {
    expect(discography.map(discographyContinuation)).toEqual([
      expect.stringMatching(/^continuation-\d+$/u),
      expect.stringMatching(/^continuation-\d+$/u),
      null,
    ])
  })

  it('leaves the year empty for an album without one', () => {
    const page = {
      musicTwoRowItemRenderer: {
        title: { runs: [{ text: 'Demo' }] },
        navigationEndpoint: { browseEndpoint: { browseId: 'MPREb_X1' } },
      },
    }
    expect(parseDiscography([page])).toEqual([
      {
        kind: 'album',
        browseId: 'MPREb_X1',
        title: 'Demo',
        subtitle: '',
        links: [],
        thumbnailUrl: null,
      },
    ])
  })
})

describe('newestFirst', () => {
  it('sorts by year, newest first, keeping YouTube Music’s order within a year (panels.md: Albums)', () => {
    const albums = [
      album('MPREb_a', '2003'),
      album('MPREb_b', ''),
      album('MPREb_c', '2024'),
      album('MPREb_d', '2003'),
      album('MPREb_e', '2024'),
    ]
    expect(newestFirst(albums).map((each) => each.browseId)).toEqual([
      'MPREb_c',
      'MPREb_e',
      'MPREb_a',
      'MPREb_d',
      'MPREb_b',
    ])
  })
})
