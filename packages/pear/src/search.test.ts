import { describe, expect, it } from 'vitest'
import searchArchEnemy from './fixtures/search-arch-enemy.json' with { type: 'json' }
import searchNightwish from './fixtures/search-nightwish.json' with { type: 'json' }
import { parseSearch } from './search.ts'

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
        durationText: null,
        thumbnailUrl: null,
      },
    ])
  })

  it('is empty for an answer without results', () => {
    expect(parseSearch({})).toEqual([])
  })
})
