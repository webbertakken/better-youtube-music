import { describe, expect, it } from 'vitest'
import queueOneSong from './fixtures/queue-one-song.json' with { type: 'json' }
import { parseAutoplay, parseAutoplayEnabled, parseQueue } from './queue.ts'

const renderer = (overrides: Record<string, unknown> = {}) => ({
  title: { runs: [{ text: 'Title' }] },
  shortBylineText: { runs: [{ text: 'Artist' }] },
  lengthText: { runs: [{ text: '3:21' }] },
  thumbnail: { thumbnails: [{ url: 'small' }, { url: 'large' }] },
  videoId: 'vid',
  selected: false,
  ...overrides,
})

const artistRun = (text: string, browseId: string, pageType: string) => ({
  text,
  navigationEndpoint: {
    browseEndpoint: {
      browseId,
      browseEndpointContextSupportedConfigs: { browseEndpointContextMusicConfig: { pageType } },
    },
  },
})

describe('parseQueue', () => {
  it('reads a real queue from Pear', () => {
    const queue = parseQueue(queueOneSong)
    expect(queue.items).toHaveLength(1)
    expect(queue.items[0]).toMatchObject({
      index: 0,
      videoId: 'h5nDeMvPJZE',
      title: 'The Watcher',
      artist: 'ARCH ENEMY',
      links: [{ text: 'ARCH ENEMY', browseId: 'UCrflfrfvAw_s8fGcVXUtnPA' }],
      durationText: '4:59',
    })
    expect(queue.items[0]?.thumbnailUrl).toMatch(/^https:\/\/i\.ytimg\.com\//)
  })

  it('unwraps a wrapper item to its primary renderer and keeps the raw index', () => {
    const queue = parseQueue({
      items: [
        { playlistPanelVideoRenderer: renderer({ videoId: 'a' }) },
        {
          playlistPanelVideoWrapperRenderer: {
            primaryRenderer: {
              playlistPanelVideoRenderer: renderer({ videoId: 'b', selected: true }),
            },
          },
        },
      ],
    })
    expect(queue.items.map((item) => [item.index, item.videoId, item.isCurrent])).toEqual([
      [0, 'a', false],
      [1, 'b', true],
    ])
  })

  it('falls back to the first byline segment when there is no short byline', () => {
    const queue = parseQueue({
      items: [
        {
          playlistPanelVideoRenderer: renderer({
            shortBylineText: undefined,
            longBylineText: { runs: [{ text: 'Band' }, { text: ' • ' }, { text: 'Album' }] },
          }),
        },
      ],
    })
    expect(queue.items[0]?.artist).toBe('Band')
    const single = parseQueue({
      items: [
        {
          playlistPanelVideoRenderer: renderer({
            shortBylineText: undefined,
            longBylineText: { runs: [{ text: 'Solo' }] },
          }),
        },
      ],
    })
    expect(single.items[0]?.artist).toBe('Solo')
  })

  it('links the artists named before the byline’s first separator, never its album (panels.md: Names)', () => {
    const queue = parseQueue({
      items: [
        {
          playlistPanelVideoRenderer: renderer({
            shortBylineText: { runs: [{ text: 'Nightwish & Floor' }] },
            longBylineText: {
              runs: [
                artistRun('Nightwish', 'UCX0001', 'MUSIC_PAGE_TYPE_ARTIST'),
                { text: ' & ' },
                artistRun('Floor', 'UCX0002', 'MUSIC_PAGE_TYPE_ARTIST'),
                { text: ' • ' },
                artistRun('Nightwish', 'MPREb_X0003', 'MUSIC_PAGE_TYPE_ALBUM'),
              ],
            },
          }),
        },
      ],
    })
    expect(queue.items[0]?.links).toEqual([
      { text: 'Nightwish', browseId: 'UCX0001' },
      { text: 'Floor', browseId: 'UCX0002' },
    ])
  })

  it('skips items that are not songs, and items without a video id', () => {
    const queue = parseQueue({
      items: [
        { automixPreviewVideoRenderer: {} },
        { playlistPanelVideoRenderer: renderer({ videoId: 1 }) },
      ],
    })
    expect(queue.items).toEqual([])
  })

  it('reads missing text as empty and a missing thumbnail as null', () => {
    const queue = parseQueue({ items: [{ playlistPanelVideoRenderer: { videoId: 'x' } }] })
    expect(queue.items[0]).toEqual({
      index: 0,
      videoId: 'x',
      title: '',
      artist: '',
      links: [],
      durationText: '',
      thumbnailUrl: null,
      isCurrent: false,
    })
  })

  it('is empty for anything that is not a queue (Pear answers 204 without one)', () => {
    expect(parseQueue(null)).toEqual({ items: [], autoplay: [], autoplayEnabled: null })
  })
})

describe('parseAutoplay', () => {
  it('reads the songs YouTube Music will autoplay, however they are wrapped', () => {
    const automix = [
      { playlistPanelVideoRenderer: renderer({ videoId: 'a' }) },
      {
        automixPreviewVideoRenderer: {
          content: { playlistPanelVideoRenderer: renderer({ videoId: 'b' }) },
        },
      },
      { playlistPanelVideoRenderer: { title: { runs: [{ text: 'no id' }] } } },
    ]
    expect(parseAutoplay(automix)).toEqual([
      {
        videoId: 'a',
        title: 'Title',
        artist: 'Artist',
        links: [],
        durationText: '3:21',
        thumbnailUrl: 'large',
      },
      {
        videoId: 'b',
        title: 'Title',
        artist: 'Artist',
        links: [],
        durationText: '3:21',
        thumbnailUrl: 'large',
      },
    ])
    expect(parseAutoplay(null)).toEqual([])
  })
})

describe('parseAutoplayEnabled', () => {
  it('reads YouTube Music’s Auto-play setting, or null when the page did not say', () => {
    expect(parseAutoplayEnabled({ items: [], enabled: true })).toBe(true)
    expect(parseAutoplayEnabled({ items: [], enabled: false })).toBe(false)
    expect(parseAutoplayEnabled({ items: [], enabled: null })).toBeNull()
    expect(parseAutoplayEnabled([])).toBeNull()
  })
})
