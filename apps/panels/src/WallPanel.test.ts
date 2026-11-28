import { render, screen } from '@testing-library/svelte'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import WallPanel from './WallPanel.svelte'
import { playlist, queueItem } from './test-data.ts'

const QUEUE = { items: [queueItem(0, { isCurrent: true })], autoplay: [] }

describe('WallPanel', () => {
  it('lays out pinned lists, playlists and up next, left to right', () => {
    render(WallPanel, {
      queue: QUEUE,
      library: { status: 'ready', playlists: [playlist('LM')] },
      pins: [playlist('PL1')],
      onCommand: vi.fn(),
    })
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(['Pinned', 'Playlists', 'Up next'])
  })

  it('puts sign-in in place of pinned lists and playlists while signed out', async () => {
    const onCommand = vi.fn()
    render(WallPanel, {
      queue: QUEUE,
      library: { status: 'signed-out', playlists: [] },
      pins: [playlist('PL1')],
      onCommand,
    })
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(['Sign in to YouTube Music', 'Up next'])
    expect(screen.queryByRole('status')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(onCommand).toHaveBeenCalledWith({ type: 'sign-in' })
    expect(screen.getByRole('status')).toHaveTextContent(
      'Finish signing in in the video window, top left.',
    )
  })
})
