import type { Library, SearchResults as Found } from '@better-youtube-music/contracts'
import { render, screen, within } from '@testing-library/svelte'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SearchResults from './SearchResults.svelte'
import type { ApiResult } from './lib/bridge-api.ts'
import { collection, queueItem } from './test-data.ts'

const LIBRARY: Library = {
  status: 'ready',
  playlists: [collection('playlist', 'PL1', { title: 'Night drive' })],
  artists: [collection('artist', 'X1', { title: 'Nightwish' })],
  albums: [collection('album', 'X2', { title: 'Oceanborn' })],
}
const FOUND: Found = {
  collections: [
    collection('artist', 'UCnight', {
      title: 'Nightwish',
      subtitle: 'Artist • 5.55M monthly audience',
    }),
  ],
  tracks: [
    {
      videoId: 's1',
      kind: 'song',
      title: 'Amaranth',
      artist: 'Nightwish',
      links: [{ text: 'Nightwish', browseId: 'UCX1' }],
      durationText: '3:51',
      thumbnailUrl: 'https://i.ytimg.com/s1.jpg',
    },
    {
      videoId: 's2',
      kind: 'video',
      title: 'Nemo',
      artist: 'Nightwish',
      links: [],
      durationText: null,
      thumbnailUrl: null,
    },
  ],
}

const setup = (query: string, search: (query: string) => Promise<ApiResult<Found>>) => {
  const props = {
    query,
    order: 'a-z' as const,
    library: LIBRARY,
    pins: [collection('album', 'X2', { title: 'Oceanborn' })],
    queue: {
      items: [
        queueItem(0, { title: 'Night gone', artist: 'Earlier' }),
        queueItem(1, { isCurrent: true, title: 'Storm', artist: 'Nightwish' }),
        queueItem(2, { title: 'Calm night', artist: 'Other', thumbnailUrl: null }),
      ],
      autoplay: [],
      autoplayEnabled: null,
    },
    selected: 'VLPL1',
    onSelect: vi.fn(),
    onCommand: vi.fn(),
    search,
  }
  return { ...render(SearchResults, props), props }
}

describe('SearchResults', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows what is saved, pinned and playing at once, grouped', () => {
    setup(
      'night',
      vi.fn(async () => ({ ok: true as const, value: FOUND })),
    )
    expect(screen.getByRole('region', { name: 'Playlists' })).toHaveTextContent('Night drive')
    expect(screen.getByRole('region', { name: 'Playlists' })).toHaveTextContent('1')
    expect(screen.getByRole('region', { name: 'Artists' })).toHaveTextContent('Nightwish')
    expect(screen.queryByRole('region', { name: 'Albums' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Pinned' })).toBeNull()
    const upNext = screen.getByRole('region', { name: 'Playing' })
    expect(upNext).toHaveTextContent('Storm')
    expect(upNext).not.toHaveTextContent('Night gone')
    expect(
      within(screen.getByRole('region', { name: 'Playlists' })).getByRole('button'),
    ).toHaveAttribute('aria-current', 'true')
  })

  it('asks YouTube Music once typing settles, then lists its artists, albums and songs', async () => {
    const search = vi.fn(async () => ({ ok: true as const, value: FOUND }))
    const { props } = setup('nightwish', search)
    expect(screen.getByRole('status')).toHaveTextContent('Searching YouTube Music…')
    expect(search).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(300)
    expect(search).toHaveBeenCalledWith('nightwish')
    const found = within(screen.getByRole('region', { name: 'YouTube Music' }))
    expect(found.getByText('Artist • 5.55M monthly audience')).toBeInTheDocument()
    expect(found.getByText('Video • Nightwish')).toBeInTheDocument()
    await userEvent.click(found.getByRole('button', { name: /Artist • 5\.55M/u }))
    await userEvent.click(found.getByRole('button', { name: 'Play Amaranth by Nightwish' }))
    await userEvent.click(found.getByRole('button', { name: 'Play Nemo next' }))
    await userEvent.click(screen.getByRole('button', { name: 'Play Storm by Nightwish' }))
    expect(props.onSelect).toHaveBeenCalledWith(FOUND.collections[0])
    expect(props.onCommand.mock.calls).toEqual([
      [{ type: 'play-song', videoId: 's1' }],
      [{ type: 'enqueue', videoId: 's2', position: 'next' }],
      [{ type: 'play-queue-item', index: 1 }],
    ])
  })

  it('drops an answer for an earlier query', async () => {
    const answers = new Map<string, (result: ApiResult<Found>) => void>()
    const search = vi.fn(
      (query: string) => new Promise<ApiResult<Found>>((resolve) => answers.set(query, resolve)),
    )
    const { rerender, props } = setup('nigh', search)
    await vi.advanceTimersByTimeAsync(300)
    await rerender({ ...props, query: 'night' })
    await vi.advanceTimersByTimeAsync(300)
    answers.get('nigh')?.({ ok: true, value: FOUND })
    await vi.advanceTimersByTimeAsync(0)
    expect(screen.getByRole('status')).toHaveTextContent('Searching YouTube Music…')
    answers.get('night')?.({ ok: true, value: { tracks: [], collections: [] } })
    await vi.advanceTimersByTimeAsync(0)
    expect(screen.getByRole('status')).toHaveTextContent('YouTube Music found nothing for “night”.')
  })

  it('says when nothing saved matches, when the query is too short, and why a search failed', async () => {
    const { unmount } = setup('z', vi.fn())
    expect(screen.getByText('Nothing saved matches “z”.')).toBeInTheDocument()
    expect(screen.getByText('Type one more letter to search YouTube Music.')).toBeInTheDocument()
    unmount()
    setup(
      'zz',
      vi.fn(async () => ({ ok: false as const, error: 'YouTube Music (Pear) is not running.' })),
    )
    await vi.advanceTimersByTimeAsync(300)
    expect(screen.getByRole('status')).toHaveTextContent('YouTube Music (Pear) is not running.')
  })
})
