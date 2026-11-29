import { describe, expect, it } from 'vitest'
import { artistSongsBrowseId, collectionContinuation, parseCollection } from './collection.ts'

const fixture = async (name: string): Promise<unknown[]> => {
  const { default: pages } = (await import(`./fixtures/${name}.json`, {
    with: { type: 'json' },
  })) as { default: unknown }
  return Array.isArray(pages) ? pages : [pages]
}

const row = (videoId: string | null, columns: string[], playlistId?: string) => ({
  musicResponsiveListItemRenderer: {
    flexColumns: columns.map((text, index) => ({
      musicResponsiveListItemFlexColumnRenderer: {
        text: {
          runs: [
            {
              text,
              ...(index === 0 && playlistId !== undefined
                ? { navigationEndpoint: { watchEndpoint: { videoId, playlistId } } }
                : {}),
            },
          ],
        },
      },
    })),
    ...(videoId === null ? {} : { playlistItemData: { videoId } }),
  },
})

describe('parseCollection on real pages', () => {
  it('reads a playlist: its count, every track with artist and duration, and the list to play', async () => {
    const pages = await fixture('playlist-pages')
    const { contents, playlistId } = parseCollection('VLPLP0237', pages.slice(0, 1))
    expect(contents.summary).toBe('93 tracks • Text T0711')
    expect(contents.tracks).toHaveLength(93)
    expect(contents.tracks[0]).toEqual({
      videoId: 'vV0241',
      title: 'Text T0240',
      subtitle: 'Text T0242',
      links: [{ text: 'Text T0242', browseId: 'UCX0243' }],
      durationText: '4:22',
      thumbnailUrl: expect.stringMatching(/^https:\/\/example\.invalid\/art\//u),
    })
    expect(playlistId).toBe('PLP0237')
    expect(parseCollection('VLPLP0237', pages.slice(0, 1)).mix).toEqual({
      playlistId: 'RDAMPLP0695',
      params: 'params-77',
    })
    expect(contents.hasMix).toBe(true)
    expect(contents).toMatchObject({
      title: 'Text T0706',
      subtitle: 'Playlist • Text T0707 • 2024',
      links: [],
      thumbnailUrl: expect.stringMatching(/^https:\/\/example\.invalid\/art\//u),
    })
  })

  it('follows a long playlist’s own shelf, never the suggestions after it', async () => {
    const [first, second] = await fixture('playlist-long-pages')
    const [short] = await fixture('playlist-pages')
    expect(collectionContinuation(first)).toBe('continuation-34')
    expect(collectionContinuation(second)).toBe('continuation-113')
    expect(collectionContinuation(short)).toBeNull()
    const { contents } = parseCollection('VLPLP0001', [first, second])
    expect(contents.summary).toBe('274 tracks')
    expect(contents.tracks.map((track) => track.videoId)).toEqual([
      'vV0013',
      'vV0021',
      'vV0029',
      'vV0090',
      'vV0097',
      'vV0108',
    ])
  })

  it('reads an album: artist from its header, no artwork per track, the album’s own list to play', async () => {
    const { contents, playlistId } = parseCollection('MPREb_X0003', await fixture('album'))
    expect(contents.summary).toBe('9 songs • Text T0869')
    expect(contents.tracks).toHaveLength(9)
    expect(contents.tracks[0]).toEqual({
      videoId: 'vV0766',
      title: 'Text T0765',
      subtitle: 'Text T0002',
      links: [{ text: 'Text T0002', browseId: 'UCX0004' }],
      durationText: '10:04',
      thumbnailUrl: null,
    })
    expect(playlistId).toBe('OLAK5uy_P0767')
  })

  it('reads an album’s header as a library row words it, its artist linked (panels.md: Names)', async () => {
    const { contents, mix } = parseCollection('MPREb_X0003', await fixture('album'))
    expect(mix).toEqual({ playlistId: 'RDAMPLP0863', params: 'params-118' })
    expect(contents).toMatchObject({
      title: 'Text T0002',
      subtitle: 'Album • Text T0002 • 2008',
      links: [{ text: 'Text T0002', browseId: 'UCX0004' }],
      thumbnailUrl: 'https://example.invalid/art/A0001',
    })
  })

  it('reads an artist’s library songs with their album, past the shuffle row', async () => {
    const { contents, playlistId } = parseCollection(
      'MPLAUCX0001',
      await fixture('library-artist-shuffle'),
    )
    expect(contents.summary).toBe('5 songs')
    expect(contents.tracks).toHaveLength(5)
    expect(contents.tracks[0]).toMatchObject({
      videoId: 'vV0006',
      title: 'Text T0005',
      subtitle: 'Text T0009',
      durationText: '1:30',
    })
    expect(playlistId).toBe('MLCAP0002')
  })

  it('reads an artist’s page: top songs with their album, played as the artist’s own mix', async () => {
    const pages = await fixture('artist-page')
    const { contents, playlistId } = parseCollection('UCX0001', pages)
    expect(contents.summary).toBe('5 songs')
    expect(contents.tracks[0]).toMatchObject({
      videoId: 'vV0008',
      title: 'Text T0007',
      subtitle: 'Text T0012',
      links: [{ text: 'Text T0012', browseId: 'MPREb_X0013' }],
    })
    expect(playlistId).toBe('RDAOP0057')
  })

  it('finds the playlist of all an artist’s songs, linked from their top songs', async () => {
    expect(artistSongsBrowseId((await fixture('artist-page'))[0])).toBe('VLP0004')
    expect(artistSongsBrowseId((await fixture('album'))[0])).toBeNull()
  })

  it('counts one song in the singular, and offers no mix of the library’s songs', async () => {
    const { contents, playlistId, mix } = parseCollection(
      'MPLAUCX0137',
      await fixture('library-artist'),
    )
    expect(mix).toBeNull()
    expect(contents.hasMix).toBe(false)
    expect(contents.summary).toBe('1 song')
    expect(playlistId).toBe('P0874')
  })
})

const header = (...runs: string[]) => ({
  musicResponsiveHeaderRenderer: { secondSubtitle: { runs: runs.map((text) => ({ text })) } },
})
const summaryOf = (page: unknown) => parseCollection('VLPL1', [page]).contents.summary

const menu = (playlistId: string, params: string) => ({
  musicResponsiveHeaderRenderer: {
    menu: {
      menuNavigationItemRenderer: {
        icon: { iconType: 'MIX' },
        navigationEndpoint: { watchPlaylistEndpoint: { playlistId, params } },
      },
    },
  },
})

describe('parseCollection', () => {
  it('skips rows without a video (unavailable songs) and plays a playlist by its own id', () => {
    const page = {
      contents: [row(null, ['Gone']), row('v1', ['One', 'Artist'], 'PLother')],
    }
    const { contents, playlistId } = parseCollection('VLPL1', [page])
    expect(contents).toEqual({
      browseId: 'VLPL1',
      title: '',
      subtitle: '',
      links: [],
      thumbnailUrl: null,
      hasMix: false,
      summary: '1 song',
      tracks: [
        {
          videoId: 'v1',
          title: 'One',
          subtitle: 'Artist',
          links: [],
          durationText: '',
          thumbnailUrl: null,
        },
      ],
    })
    expect(playlistId).toBe('PL1')
  })

  it('starts the summary at the size, past a public playlist’s views', () => {
    expect(summaryOf(header('38 views', ' • ', '42 tracks', ' • ', '2 hours'))).toBe(
      '42 tracks • 2 hours',
    )
    expect(summaryOf(header('1 song'))).toBe('1 song')
    expect(summaryOf(header('38 views'))).toBe('0 songs')
  })

  it('offers no mix whose list or params could carry anything else', () => {
    expect(parseCollection('VLPL1', [menu('RDAMPLPL1', 'wAEB')]).mix).toEqual({
      playlistId: 'RDAMPLPL1',
      params: 'wAEB',
    })
    expect(parseCollection('VLPL1', [menu('RD"x', 'wAEB')]).mix).toBeNull()
    expect(
      parseCollection('VLPL1', [menu('RDAMPLPL1', undefined as unknown as string)]).mix,
    ).toBeNull()
    expect(parseCollection('VLPL1', [menu('RDAMPLPL1', 'a"); evil()')]).mix).toBeNull()
  })

  it('has no list to play when no track names a valid one', () => {
    expect(parseCollection('MPREb_X1', [{ contents: [row('v1', ['One'])] }]).playlistId).toBeNull()
    expect(
      parseCollection('MPREb_X1', [{ contents: [row('v1', ['One'], 'x"')] }]).playlistId,
    ).toBeNull()
    expect(parseCollection('MPREb_X1', []).contents.summary).toBe('0 songs')
  })
})
