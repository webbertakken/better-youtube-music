import { describe, expect, it } from 'vitest'
import searchArchEnemy from './fixtures/search-arch-enemy.json' with { type: 'json' }
import searchNightwish from './fixtures/search-nightwish.json' with { type: 'json' }
import { parseSearch, parseSearchCollections } from './search.ts'

const listItem = (columns: string[], extra: Record<string, unknown> = {}) => ({
  musicResponsiveListItemRenderer: {
    flexColumns: columns.map((text) => ({
      musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text }] } },
    })),
    ...extra,
  },
})

describe('parseSearch', () => {
  it('reads a real search: the top result first, songs and videos, no artists or albums', () => {
    const results = parseSearch(searchArchEnemy)
    expect(results[0]).toMatchObject({
      videoId: 'h5nDeMvPJZE',
      kind: 'video',
      title: 'The Watcher',
      artist: 'ARCH ENEMY',
      durationText: '4:59',
    })
    expect(results.find((result) => result.videoId === 'ypg24U5I3-s')).toMatchObject({
      kind: 'song',
      title: 'The Watcher',
      artist: 'Arch Enemy',
    })
    expect(results.find((result) => result.videoId === '3pwwvMQ0MrQ')).toMatchObject({
      kind: 'video',
      artist: 'sickdrummermagazine',
      durationText: '5:05',
    })
    expect(results.some((result) => result.title === 'Deceivers')).toBe(false)
    expect(new Set(results.map((result) => result.videoId)).size).toBe(results.length)
  })

  it('links the artist a result shows, never the album beside it (panels.md: Names)', () => {
    const results = parseSearch(searchArchEnemy)
    expect(results[0]?.links).toEqual([
      { text: 'ARCH ENEMY', browseId: 'UCrflfrfvAw_s8fGcVXUtnPA' },
    ])
    const song = results.find((result) => result.videoId === 'ypg24U5I3-s')
    expect(song?.links.map((link) => link.text)).toEqual(['Arch Enemy'])
    expect(song?.links[0]?.browseId).toMatch(/^UC/u)
  })

  it('leaves the artist empty for songs listed under an artist card, which name none', () => {
    const everDream = parseSearch(searchNightwish).find((result) => result.title === 'Ever Dream')
    expect(everDream).toMatchObject({ kind: 'song', artist: '', durationText: '4:43' })
  })

  it('never takes an upload date for the artist', () => {
    const results = parseSearch({
      contents: [
        listItem(['T', 'Apr 17, 2021 • Video • 1:02'], { playlistItemData: { videoId: 'd' } }),
      ],
    })
    expect(results[0]).toMatchObject({ artist: '', durationText: '1:02' })
  })

  it('takes the video id from the play button when the item has no playlist data', () => {
    const results = parseSearch({
      contents: [
        listItem(['T', 'A'], {
          overlay: {
            musicItemThumbnailOverlayRenderer: {
              content: {
                musicPlayButtonRenderer: {
                  playNavigationEndpoint: { watchEndpoint: { videoId: 'p' } },
                },
              },
            },
          },
        }),
      ],
    })
    expect(results).toEqual([
      {
        videoId: 'p',
        kind: 'video',
        title: 'T',
        artist: 'A',
        links: [],
        durationText: null,
        thumbnailUrl: null,
      },
    ])
  })

  it('reads an item with a single column as having no artist', () => {
    const results = parseSearch({
      contents: [listItem(['Only'], { playlistItemData: { videoId: 'v' } })],
    })
    expect(results[0]).toMatchObject({ title: 'Only', artist: '' })
  })

  it('reads an item without columns as untitled', () => {
    expect(
      parseSearch({ musicResponsiveListItemRenderer: { playlistItemData: { videoId: 'v' } } })[0],
    ).toMatchObject({
      title: '',
      artist: '',
    })
  })

  it('reads a card without a subtitle or watch endpoint safely', () => {
    expect(parseSearch({ musicCardShelfRenderer: { title: { runs: [{ text: 'x' }] } } })).toEqual(
      [],
    )
    const results = parseSearch({
      musicCardShelfRenderer: {
        title: {
          runs: [{ text: 'Card', navigationEndpoint: { watchEndpoint: { videoId: 'c' } } }],
        },
      },
    })
    expect(results).toEqual([
      {
        videoId: 'c',
        kind: 'video',
        title: 'Card',
        artist: '',
        links: [],
        durationText: null,
        thumbnailUrl: null,
      },
    ])
  })

  it('is empty for an answer without results', () => {
    expect(parseSearch({})).toEqual([])
  })
})

describe('parseSearch without podcasts', () => {
  it('leaves out podcast episodes, which are no music', () => {
    const results = parseSearch(searchNightwish)
    expect(results.some((result) => result.title.startsWith('Breaking Absolutes'))).toBe(false)
    expect(results.some((result) => result.title === 'Amaranth')).toBe(true)
  })
})

const row = (browseId: string, pageType: string) => ({
  musicResponsiveListItemRenderer: {
    navigationEndpoint: {
      browseEndpoint: {
        browseId,
        browseEndpointContextSupportedConfigs: { browseEndpointContextMusicConfig: { pageType } },
      },
    },
  },
})

describe('parseSearchCollections', () => {
  it('reads the artists, albums and playlists of a real search, top card first, in rank order', () => {
    const collections = parseSearchCollections(searchNightwish)
    expect(collections[0]).toMatchObject({
      kind: 'artist',
      browseId: 'UCnDibivBAgWYKWi9qOiCNnA',
      title: 'Nightwish',
      subtitle: 'Artist • 5.55M monthly audience',
    })
    expect(collections.map((each) => `${each.kind}:${each.title}`).slice(1, 6)).toEqual([
      'playlist:Nightwish Greatest Hits',
      'album:Highest Hopes-The Best Of Nightwish',
      'album:Wishmaster',
      'album:Once',
      'artist:Floor Jansen',
    ])
    expect(collections.every((each) => each.thumbnailUrl !== null)).toBe(true)
    const album = collections.find((each) => each.title === 'Wishmaster')
    expect(album?.links).toEqual([{ text: 'Nightwish', browseId: 'UCnDibivBAgWYKWi9qOiCNnA' }])
  })

  it('leaves out profiles and podcasts, and lists each collection once', () => {
    const collections = parseSearchCollections(searchNightwish)
    expect(collections.some((each) => each.subtitle.startsWith('Profile'))).toBe(false)
    expect(collections.some((each) => each.subtitle.startsWith('Podcast'))).toBe(false)
    expect(new Set(collections.map((each) => each.browseId)).size).toBe(collections.length)
    expect(parseSearchCollections(searchArchEnemy).map((each) => each.title)).toContain('Deceivers')
  })

  it('leaves out a row whose page type and id disagree, and a card that is a song', () => {
    expect(
      parseSearchCollections({
        contents: [
          row('UCX1', 'MUSIC_PAGE_TYPE_USER_CHANNEL'),
          row('UCX2', 'MUSIC_PAGE_TYPE_ALBUM'),
          row('MPREb_X3', 'MUSIC_PAGE_TYPE_ALBUM'),
          { musicCardShelfRenderer: { title: { runs: [{ text: 'Song' }] } } },
        ],
      }).map((each) => each.browseId),
    ).toEqual(['MPREb_X3'])
  })
})
