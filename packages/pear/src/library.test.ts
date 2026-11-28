import { describe, expect, it } from 'vitest'
import {
  LIBRARY_BROWSE_IDS,
  libraryContinuation,
  librarySortMenu,
  parseLibrary,
} from './library.ts'

const tile = (browseId: string | null, title: string, extra: Record<string, unknown> = {}) => ({
  musicTwoRowItemRenderer: {
    title: { runs: [{ text: title }] },
    subtitle: { runs: [{ text: 'Playlist' }, { text: ' • ' }, { text: 'Webber' }] },
    thumbnailRenderer: {
      musicThumbnailRenderer: {
        thumbnail: { thumbnails: [{ url: 's' }, { url: `art-${title}` }] },
      },
    },
    ...(browseId === null ? {} : { navigationEndpoint: { browseEndpoint: { browseId } } }),
    ...extra,
  },
})

const fixture = async (name: string): Promise<unknown[]> => {
  const { default: pages } = (await import(`./fixtures/${name}.json`, {
    with: { type: 'json' },
  })) as { default: unknown }
  return Array.isArray(pages) ? pages : [pages]
}

describe('LIBRARY_BROWSE_IDS', () => {
  it('names the library page of each kind', () => {
    expect(LIBRARY_BROWSE_IDS).toEqual({
      playlist: 'FEmusic_liked_playlists',
      artist: 'FEmusic_library_corpus_track_artists',
      album: 'FEmusic_liked_albums',
    })
  })
})

describe('parseLibrary', () => {
  it('reads playlist tiles across pages, in order, each once', () => {
    const first = {
      contents: { grid: { items: [tile('VLLM', 'Liked music'), tile('VLPL1', 'Metal')] } },
    }
    const second = {
      continuationContents: { items: [tile('VLPL2', 'Yoga'), tile('VLPL1', 'Metal')] },
    }
    expect(parseLibrary('playlist', [first, second])).toEqual([
      {
        kind: 'playlist',
        browseId: 'VLLM',
        title: 'Liked music',
        subtitle: 'Playlist • Webber',
        links: [],
        thumbnailUrl: 'art-Liked music',
      },
      {
        kind: 'playlist',
        browseId: 'VLPL1',
        title: 'Metal',
        subtitle: 'Playlist • Webber',
        links: [],
        thumbnailUrl: 'art-Metal',
      },
      {
        kind: 'playlist',
        browseId: 'VLPL2',
        title: 'Yoga',
        subtitle: 'Playlist • Webber',
        links: [],
        thumbnailUrl: 'art-Yoga',
      },
    ])
  })

  it('leaves out what is not of the kind: the new-playlist button, albums in a playlist shelf', () => {
    const page = { items: [tile(null, 'New playlist'), tile('MPREb_album', 'Album')] }
    expect(parseLibrary('playlist', [page])).toEqual([])
    expect(parseLibrary('album', [page]).map((each) => each.browseId)).toEqual(['MPREb_album'])
  })

  it('reads a tile without artwork', () => {
    expect(
      parseLibrary('playlist', [tile('VLPL3', 'Bare', { thumbnailRenderer: undefined })])[0]
        ?.thumbnailUrl,
    ).toBeNull()
  })
})

describe('libraryContinuation', () => {
  it('finds the next-page token in either shape YouTube Music uses', () => {
    expect(
      libraryContinuation({ continuations: [{ nextContinuationData: { continuation: 'a' } }] }),
    ).toBe('a')
    expect(
      libraryContinuation({
        continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token: 'b' } } },
      }),
    ).toBe('b')
  })

  it('is null on the last page', () => {
    expect(libraryContinuation({ items: [] })).toBeNull()
    expect(libraryContinuation({ nextContinuationData: { continuation: 5 } })).toBeNull()
  })
})

describe('parseLibrary on a real library', () => {
  it('reads all three playlist pages: Liked music first, every playlist titled, none twice', async () => {
    const pages = await fixture('library-pages')
    const playlists = parseLibrary('playlist', pages)
    expect(playlists).toHaveLength(122)
    expect(playlists[0]).toMatchObject({
      kind: 'playlist',
      browseId: 'VLLM',
      title: 'Liked music',
      subtitle: 'Auto playlist',
    })
    expect(
      playlists.every((playlist) => playlist.title !== '' && playlist.thumbnailUrl !== null),
    ).toBe(true)
    expect(new Set(playlists.map((playlist) => playlist.browseId)).size).toBe(122)
    expect(pages.slice(0, -1).every((page) => libraryContinuation(page) !== null)).toBe(true)
    expect(libraryContinuation(pages.at(-1))).toBeNull()
  })

  it('reads the albums page: album tiles with artist and year, and a next page', async () => {
    const pages = await fixture('library-albums')
    const albums = parseLibrary('album', pages)
    expect(albums).toHaveLength(23)
    expect(albums[0]).toEqual({
      kind: 'album',
      browseId: 'MPREb_X0003',
      title: 'Text T0002',
      subtitle: 'Album • Text T0002 • 2008',
      links: [{ text: 'Text T0002', browseId: 'UCX0004' }],
      thumbnailUrl: 'https://example.invalid/art/A0001',
    })
    expect(libraryContinuation(pages[0])).not.toBeNull()
  })

  it('reads the artists page: rows of the library’s songs per artist, with their count', async () => {
    const pages = await fixture('library-artists')
    const artists = parseLibrary('artist', pages)
    expect(artists).toHaveLength(25)
    expect(artists[0]).toMatchObject({
      kind: 'artist',
      browseId: 'MPLAUCX0137',
      title: 'Text T0136',
      subtitle: '1 song',
      links: [],
    })
    expect(artists.every((artist) => artist.thumbnailUrl !== null)).toBe(true)
    expect(libraryContinuation(pages[0])).not.toBeNull()
  })
})

describe('librarySortMenu', () => {
  it('reads the order a shelf answers in, and the reload token of each order it offers', async () => {
    const { default: menus } = await import('./fixtures/library-sort-menus.json', {
      with: { type: 'json' },
    })
    expect(librarySortMenu(menus.playlist)).toEqual({
      selected: 'A to Z',
      options: [
        { title: 'Recently saved', token: 'sort-1' },
        { title: 'A to Z', token: 'sort-2' },
        { title: 'Z to A', token: 'sort-3' },
      ],
    })
    expect(librarySortMenu(menus.artist).options.map((option) => option.title)).toEqual([
      'Recently saved',
      'A to Z',
      'Z to A',
      'Most songs',
    ])
  })

  it('has no orders on a page without the menu, and skips an order without a token', () => {
    expect(librarySortMenu({ items: [] })).toEqual({ selected: null, options: [] })
    const bare = {
      musicSortFilterButtonRenderer: {
        title: { runs: [{ text: 'A to Z' }] },
        menu: {
          items: [{ musicMultiSelectMenuItemRenderer: { title: { runs: [{ text: 'X' }] } } }],
        },
      },
    }
    expect(librarySortMenu(bare)).toEqual({ selected: 'A to Z', options: [] })
  })
})
