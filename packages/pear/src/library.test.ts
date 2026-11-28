import { describe, expect, it } from 'vitest'
import { libraryContinuation, parseLibrary } from './library.ts'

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

describe('parseLibrary', () => {
  it('reads playlist tiles across pages, in order, each once', () => {
    const first = {
      contents: { grid: { items: [tile('VLLM', 'Liked music'), tile('VLPL1', 'Metal')] } },
    }
    const second = {
      continuationContents: { items: [tile('VLPL2', 'Yoga'), tile('VLPL1', 'Metal')] },
    }
    expect(parseLibrary([first, second])).toEqual([
      {
        playlistId: 'LM',
        title: 'Liked music',
        subtitle: 'Playlist • Webber',
        thumbnailUrl: 'art-Liked music',
      },
      {
        playlistId: 'PL1',
        title: 'Metal',
        subtitle: 'Playlist • Webber',
        thumbnailUrl: 'art-Metal',
      },
      { playlistId: 'PL2', title: 'Yoga', subtitle: 'Playlist • Webber', thumbnailUrl: 'art-Yoga' },
    ])
  })

  it('leaves out tiles that are not playlists: the new-playlist button, albums, artists', () => {
    expect(
      parseLibrary([{ items: [tile(null, 'New playlist'), tile('MPREb_album', 'Album')] }]),
    ).toEqual([])
  })

  it('reads a tile without artwork', () => {
    expect(
      parseLibrary([tile('VLPL3', 'Bare', { thumbnailRenderer: undefined })])[0]?.thumbnailUrl,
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
  it('reads all three pages of a real library: Liked music first, every playlist titled, none twice', async () => {
    const { default: pages } = await import('./fixtures/library-pages.json', {
      with: { type: 'json' },
    })
    const playlists = parseLibrary(pages)
    expect(playlists).toHaveLength(122)
    expect(playlists[0]).toMatchObject({
      playlistId: 'LM',
      title: 'Liked music',
      subtitle: 'Auto playlist',
    })
    expect(
      playlists.every((playlist) => playlist.title !== '' && playlist.thumbnailUrl !== null),
    ).toBe(true)
    expect(new Set(playlists.map((playlist) => playlist.playlistId)).size).toBe(122)
    expect(pages.slice(0, -1).every((page) => libraryContinuation(page) !== null)).toBe(true)
    expect(libraryContinuation(pages.at(-1))).toBeNull()
  })
})
