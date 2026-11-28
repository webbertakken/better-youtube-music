import { render, screen } from '@testing-library/svelte'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import PlaylistsColumn from './PlaylistsColumn.svelte'
import { playlist } from './test-data.ts'

const LIBRARY = {
  status: 'ready' as const,
  playlists: [
    playlist('LM', { title: 'Liked music' }),
    playlist('PL1', { title: 'Coder eN3rgie' }),
    playlist('PL2', { title: 'Yoga', thumbnailUrl: null }),
  ],
}

describe('PlaylistsColumn', () => {
  it('lists the library with a count, and marks pinned lists', () => {
    render(PlaylistsColumn, { library: LIBRARY, pins: [playlist('PL1')], onCommand: vi.fn() })
    expect(screen.getByRole('heading', { name: 'Playlists' })).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    expect(screen.getByRole('button', { name: 'Pin Coder eN3rgie' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', { name: 'Pin Yoga' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('plays a playlist, pins an unpinned one and unpins a pinned one', async () => {
    const onCommand = vi.fn()
    render(PlaylistsColumn, { library: LIBRARY, pins: [playlist('PL1')], onCommand })
    await userEvent.click(screen.getByRole('button', { name: 'Play Liked music' }))
    await userEvent.click(screen.getByRole('button', { name: 'Pin Yoga' }))
    await userEvent.click(screen.getByRole('button', { name: 'Pin Coder eN3rgie' }))
    expect(onCommand.mock.calls).toEqual([
      [{ type: 'play-playlist', playlistId: 'LM' }],
      [{ type: 'pin-playlist', playlistId: 'PL2' }],
      [{ type: 'unpin-playlist', playlistId: 'PL1' }],
    ])
  })

  it('filters as you type, says when nothing matches, and clears on Escape', async () => {
    render(PlaylistsColumn, { library: LIBRARY, pins: [], onCommand: vi.fn() })
    const search = screen.getByRole('searchbox', { name: 'Search your playlists' })
    await userEvent.type(search, 'coder')
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    await userEvent.type(search, ' zzz')
    expect(screen.getByRole('status')).toHaveTextContent('No playlists match “coder zzz”.')
    await userEvent.type(search, '{Escape}')
    expect(search).toHaveValue('')
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    await userEvent.type(search, 'a{Enter}')
    expect(search).toHaveValue('a')
  })

  it.each([
    ['loading', 'Loading your playlists…'],
    ['signed-out', 'Sign in to YouTube Music in Pear to see your playlists.'],
    ['unavailable', 'Your playlists are out of reach. Quit Pear, then press the Wall key.'],
  ] as const)('explains a %s library', (status, text) => {
    render(PlaylistsColumn, { library: { status, playlists: [] }, pins: [], onCommand: vi.fn() })
    expect(screen.getByRole('status')).toHaveTextContent(text)
  })

  it('keeps showing the last playlists while the library is out of reach, and says when it is empty', () => {
    const { unmount } = render(PlaylistsColumn, {
      library: { status: 'unavailable', playlists: LIBRARY.playlists },
      pins: [],
      onCommand: vi.fn(),
    })
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    unmount()
    render(PlaylistsColumn, {
      library: { status: 'ready', playlists: [] },
      pins: [],
      onCommand: vi.fn(),
    })
    expect(screen.getByRole('status')).toHaveTextContent('Your library has no playlists yet.')
  })
})
