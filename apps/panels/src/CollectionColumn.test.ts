import type { CollectionContents } from '@better-youtube-music/contracts'
import { render, screen, within } from '@testing-library/svelte'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import CollectionColumn from './CollectionColumn.svelte'
import type { ApiResult } from './lib/bridge-api.ts'
import { collection, queueItem, track } from './test-data.ts'

const QUEUE = { items: [queueItem(0, { isCurrent: true })], autoplay: [] }

const ALBUM = collection('album', 'X1', {
  title: 'Oceanborn',
  subtitle: 'Album • Nightwish • 1998',
})
const CONTENTS: CollectionContents = {
  browseId: ALBUM.browseId,
  summary: '2 songs',
  tracks: [
    track('v1', { title: 'Stargazers' }),
    track('v2', { title: 'Gethsemane', thumbnailUrl: null }),
  ],
}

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
  it('shows what plays now while nothing is picked', () => {
    render(CollectionColumn, {
      queue: QUEUE,
      onClose: vi.fn(),
      selected: null,
      pinned: false,
      onCommand: vi.fn(),
      load: vi.fn(),
    })
    expect(screen.getByRole('heading', { name: 'Playing now' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Play Song 0 by Artist 0' })).toBeInTheDocument()
  })

  it('closes the pick with its close button', async () => {
    const onClose = vi.fn()
    render(CollectionColumn, {
      queue: QUEUE,
      onClose,
      selected: ALBUM,
      pinned: false,
      onCommand: vi.fn(),
      load: vi.fn(async () => ({ ok: true as const, value: CONTENTS })),
    })
    await userEvent.click(screen.getByRole('button', { name: 'Close Oceanborn' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('opens the pick: its header while loading, then its count and songs', async () => {
    const { load, answer } = deferredLoad()
    render(CollectionColumn, {
      queue: QUEUE,
      onClose: vi.fn(),
      selected: ALBUM,
      pinned: false,
      onCommand: vi.fn(),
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
      queue: QUEUE,
      onClose: vi.fn(),
      selected: ALBUM,
      pinned: false,
      onCommand,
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
      [{ type: 'pin-collection', browseId: 'MPREb_X1' }],
      [{ type: 'unpin-collection', browseId: 'MPREb_X1' }],
    ])
  })

  it('says the size once, when the subtitle already says it', async () => {
    render(CollectionColumn, {
      queue: QUEUE,
      onClose: vi.fn(),
      selected: collection('artist', 'X7', { title: 'ABDCTN', subtitle: '2 songs' }),
      pinned: false,
      onCommand: vi.fn(),
      load: async () => ({
        ok: true,
        value: { browseId: 'MPLAUCX7', summary: '2 songs', tracks: [track('a1'), track('a2')] },
      }),
    })
    await screen.findByRole('list', { name: 'Songs in ABDCTN' })
    expect(screen.getAllByText('2 songs')).toHaveLength(1)
  })

  it('shows only the latest pick, whatever order the answers come in', async () => {
    const { load, answer } = deferredLoad()
    const other = collection('playlist', 'PL9', { title: 'Yoga' })
    const { rerender } = render(CollectionColumn, {
      queue: QUEUE,
      onClose: vi.fn(),
      selected: ALBUM,
      pinned: false,
      onCommand: vi.fn(),
      load,
    })
    await rerender({ selected: other, pinned: false, onCommand: vi.fn(), load })
    answer('VLPL9', {
      ok: true,
      value: { browseId: 'VLPL9', summary: '1 song', tracks: [track('y1')] },
    })
    answer('MPREb_X1', { ok: true, value: CONTENTS })
    expect(await screen.findByRole('list', { name: 'Songs in Yoga' })).toBeInTheDocument()
    expect(screen.queryByText('2 songs')).toBeNull()
  })

  it('says why it could not open, or that there is nothing to play', async () => {
    const { rerender } = render(CollectionColumn, {
      queue: QUEUE,
      onClose: vi.fn(),
      selected: ALBUM,
      pinned: false,
      onCommand: vi.fn(),
      load: async () => ({ ok: false, error: 'the page did not answer within 15 s' }),
    })
    expect(await screen.findByText('the page did not answer within 15 s')).toBeInTheDocument()
    await rerender({
      selected: collection('artist', 'X5', { title: 'Nobody' }),
      pinned: false,
      onCommand: vi.fn(),
      load: async () => ({
        ok: true,
        value: { browseId: 'MPLAUCX5', summary: '0 songs', tracks: [] },
      }),
    })
    expect(await screen.findByText('Nothing in Nobody can be played.')).toBeInTheDocument()
  })
})
