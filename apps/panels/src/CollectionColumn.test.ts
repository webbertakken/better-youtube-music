import { type CollectionContents, LOADING_LIBRARY } from '@better-youtube-music/contracts'
import { render, screen, within } from '@testing-library/svelte'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import CollectionColumn from './CollectionColumn.svelte'
import { HIDDEN_IDS } from './lib/hidden-context.ts'
import type { ApiResult } from './lib/bridge-api.ts'
import { SONG, collection, contents, track } from './test-data.ts'

const ALBUM = collection('album', 'X1', {
  title: 'Oceanborn',
  subtitle: 'Album • Nightwish • 1998',
})
const CONTENTS: CollectionContents = contents(
  ALBUM.browseId,
  [track('v1', { title: 'Stargazers' }), track('v2', { title: 'Gethsemane', thumbnailUrl: null })],
  { summary: '2 songs' },
)

/** A load the test answers by hand, per browse id. */
const deferredLoad = () => {
  const pending = new Map<string, (result: ApiResult<CollectionContents>) => void>()
  const load = vi.fn(
    (browseId: string) =>
      new Promise<ApiResult<CollectionContents>>((resolve) => pending.set(browseId, resolve)),
  )
  return {
    load,
    answer: (browseId: string, result: ApiResult<CollectionContents>) =>
      pending.get(browseId)?.(result),
  }
}

describe('CollectionColumn', () => {
  it('tells about what plays now while nothing is picked', async () => {
    const loadNowPlaying = vi.fn(async () => ({ ok: false as const, error: 'later' }))
    render(CollectionColumn, {
      song: SONG,
      selected: null,
      pinned: false,
      library: LOADING_LIBRARY,
      pins: [],
      onCommand: vi.fn(),
      onSelect: vi.fn(),
      load: vi.fn(),
      loadNowPlaying,
    })
    expect(screen.getByRole('heading', { name: 'Playing now' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'The Watcher' })).toBeInTheDocument()
    expect(loadNowPlaying).toHaveBeenCalledWith('h5nDeMvPJZE')
  })

  it('opens the pick: its header while loading, then its count and songs', async () => {
    const { load, answer } = deferredLoad()
    render(CollectionColumn, {
      song: null,
      selected: ALBUM,
      pinned: false,
      library: LOADING_LIBRARY,
      pins: [],
      onCommand: vi.fn(),
      onSelect: vi.fn(),
      load,
    })
    expect(load).toHaveBeenCalledWith('MPREb_X1')
    expect(screen.getByRole('heading', { name: 'Oceanborn' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Opening Oceanborn…')
    answer('MPREb_X1', { ok: true, value: CONTENTS })
    const songs = await screen.findByRole('list', { name: 'Songs in Oceanborn' })
    expect(screen.getByText('2 songs')).toBeInTheDocument()
    expect(within(songs).getAllByRole('listitem')).toHaveLength(2)
    expect(within(songs).getByText('2')).toBeInTheDocument()
  })

  it('plays the whole collection, or a song within it, and toggles its pin', async () => {
    const onCommand = vi.fn()
    const { rerender } = render(CollectionColumn, {
      song: null,
      selected: ALBUM,
      pinned: false,
      library: LOADING_LIBRARY,
      pins: [],
      onCommand,
      onSelect: vi.fn(),
      load: async () => ({ ok: true, value: CONTENTS }),
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Play Gethsemane by Band v2' }))
    await userEvent.click(screen.getByRole('button', { name: 'Play Oceanborn' }))
    await userEvent.click(screen.getByRole('button', { name: 'Pin Oceanborn' }))
    await rerender({ selected: ALBUM, pinned: true, onCommand })
    expect(screen.getByRole('button', { name: 'Pin Oceanborn' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', { name: 'Pin Oceanborn' })).toHaveTextContent('Pinned')
    await userEvent.click(screen.getByRole('button', { name: 'Pin Oceanborn' }))
    expect(onCommand.mock.calls).toEqual([
      [{ type: 'play-track', browseId: 'MPREb_X1', videoId: 'v2' }],
      [{ type: 'play-collection', browseId: 'MPREb_X1' }],
      [
        {
          type: 'pin-collection',
          collection: {
            kind: 'album',
            browseId: 'MPREb_X1',
            title: 'Oceanborn',
            subtitle: 'Album • Nightwish • 1998',
            links: [],
            thumbnailUrl: 'https://lh3.googleusercontent.com/X1',
          },
        },
      ],
      [{ type: 'unpin-collection', browseId: 'MPREb_X1' }],
    ])
  })

  it('says the size once, when the subtitle already says it', async () => {
    render(CollectionColumn, {
      song: null,
      selected: collection('playlist', 'X7', { title: 'ABDCTN', subtitle: '2 songs' }),
      pinned: false,
      library: LOADING_LIBRARY,
      pins: [],
      onCommand: vi.fn(),
      onSelect: vi.fn(),
      load: async () => ({
        ok: true,
        value: contents('VLX7', [track('a1'), track('a2')]),
      }),
    })
    await screen.findByRole('list', { name: 'Songs in ABDCTN' })
    expect(screen.getAllByText('2 songs')).toHaveLength(1)
  })

  it('shows only the latest pick, whatever order the answers come in', async () => {
    const { load, answer } = deferredLoad()
    const other = collection('playlist', 'PL9', { title: 'Yoga' })
    const { rerender } = render(CollectionColumn, {
      song: null,
      selected: ALBUM,
      pinned: false,
      library: LOADING_LIBRARY,
      pins: [],
      onCommand: vi.fn(),
      onSelect: vi.fn(),
      load,
    })
    await rerender({ selected: other, pinned: false, onCommand: vi.fn(), load })
    answer('VLPL9', {
      ok: true,
      value: contents('VLPL9', [track('y1')], { summary: '1 song' }),
    })
    answer('MPREb_X1', { ok: true, value: CONTENTS })
    expect(await screen.findByRole('list', { name: 'Songs in Yoga' })).toBeInTheDocument()
    expect(screen.queryByText('2 songs')).toBeNull()
  })

  it('says why it could not open, or that there is nothing to play', async () => {
    const { rerender } = render(CollectionColumn, {
      song: null,
      selected: ALBUM,
      pinned: false,
      library: LOADING_LIBRARY,
      pins: [],
      onCommand: vi.fn(),
      onSelect: vi.fn(),
      load: async () => ({ ok: false, error: 'the page did not answer within 15 s' }),
    })
    expect(await screen.findByText('the page did not answer within 15 s')).toBeInTheDocument()
    await rerender({
      selected: collection('playlist', 'X5', { title: 'Nobody' }),
      pinned: false,
      library: LOADING_LIBRARY,
      pins: [],
      onCommand: vi.fn(),
      onSelect: vi.fn(),
      load: async () => ({
        ok: true,
        value: contents('VLX5', []),
      }),
    })
    expect(await screen.findByText('Nothing in Nobody can be played.')).toBeInTheDocument()
  })
})

const hiddenContext = (playlists: string[], videos: string[]) =>
  new Map([[HIDDEN_IDS, () => ({ playlists: new Set(playlists), videos: new Set(videos) })]])

describe('CollectionColumn, hidden from music (panels.md: Hide)', () => {
  const PLAYLIST = collection('playlist', 'PL1', { title: 'Mixed', subtitle: 'Playlist • Webber' })

  const renderPlaylist = (playlists: string[], videos: string[], selected = PLAYLIST) => {
    const onCommand = vi.fn()
    render(CollectionColumn, {
      props: {
        song: null,
        selected,
        pinned: false,
        library: LOADING_LIBRARY,
        pins: [],
        onCommand,
        onSelect: vi.fn(),
        load: async () => ({
          ok: true,
          value: contents(selected.browseId, [
            track('v1', { title: 'Song' }),
            track('v2', { title: 'Vlog' }),
          ]),
        }),
      },
      context: hiddenContext(playlists, videos),
    })
    return onCommand
  }

  it('leaves hidden songs out, counting them, and hides another from its row', async () => {
    const onCommand = renderPlaylist([], ['v2'])
    const songs = await screen.findByRole('list', { name: 'Songs in Mixed' })
    expect(within(songs).getAllByRole('button', { name: /^Play/u })).toHaveLength(1)
    expect(within(songs).getByText('1 hidden')).toBeInTheDocument()
    await userEvent.click(within(songs).getByRole('button', { name: 'Hide Song' }))
    expect(onCommand).toHaveBeenCalledWith({
      type: 'hide-item',
      kind: 'video',
      id: 'v1',
      title: 'Song',
    })
  })

  it('hides a playlist from its header, and shows a hidden one again', async () => {
    const onCommand = renderPlaylist([], [])
    await userEvent.click(screen.getByRole('button', { name: 'Hide Mixed' }))
    expect(onCommand).toHaveBeenCalledWith({
      type: 'hide-item',
      kind: 'playlist',
      id: 'VLPL1',
      title: 'Mixed',
    })
  })

  it('shows a hidden playlist again from its header', async () => {
    const onCommand = renderPlaylist(['VLPL1'], [])
    const toggle = screen.getByRole('button', { name: 'Hide Mixed' })
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    expect(toggle).toHaveTextContent('Hidden')
    await userEvent.click(toggle)
    expect(onCommand).toHaveBeenCalledWith({ type: 'show-item', kind: 'playlist', id: 'VLPL1' })
  })

  it('starts YouTube Music’s mix of it, when it offers one (panels.md: Contents)', async () => {
    const onCommand = vi.fn()
    render(CollectionColumn, {
      song: null,
      selected: PLAYLIST,
      pinned: false,
      library: LOADING_LIBRARY,
      pins: [],
      onCommand,
      onSelect: vi.fn(),
      load: async () => ({ ok: true, value: contents('VLPL1', [track('v1')], { hasMix: true }) }),
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Mix of Mixed' }))
    expect(onCommand).toHaveBeenCalledWith({ type: 'play-mix', browseId: 'VLPL1' })
  })

  it('offers no mix where YouTube Music has none', async () => {
    renderPlaylist([], [])
    await screen.findByRole('list', { name: 'Songs in Mixed' })
    expect(screen.queryByRole('button', { name: 'Mix of Mixed' })).toBeNull()
  })

  it('offers no hiding for an album as a whole', () => {
    renderPlaylist([], [], ALBUM)
    expect(screen.queryByRole('button', { name: 'Hide Oceanborn' })).toBeNull()
  })
})
