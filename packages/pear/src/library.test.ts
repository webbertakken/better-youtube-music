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
