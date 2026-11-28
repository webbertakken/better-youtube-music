import { render, screen, within } from '@testing-library/svelte'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import WallPanel from './WallPanel.svelte'
import { collection, queueItem, track } from './test-data.ts'

const QUEUE = { items: [queueItem(0, { isCurrent: true })], autoplay: [] }
const LIBRARY = {
  status: 'ready' as const,
  playlists: [collection('playlist', 'LM'), collection('playlist', 'PL1')],
  artists: [],
  albums: [],
}

describe('WallPanel', () => {
  it('lays out the library, its contents, pinned and up next, left to right', () => {
    render(WallPanel, {
      queue: QUEUE,
      library: LIBRARY,
      pins: [collection('playlist', 'PL1')],
      onCommand: vi.fn(),
    })
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(['Library', 'Contents', 'Pinned', 'Up next'])
  })

  it('opens a picked collection in the second column, with its pin state', async () => {
    const loadCollection = vi.fn(async (browseId: string) => ({
      ok: true as const,
      value: { browseId, summary: '1 song', tracks: [track('v1')] },
    }))
    render(WallPanel, {
      queue: QUEUE,
      library: LIBRARY,
      pins: [collection('playlist', 'PL1')],
      onCommand: vi.fn(),
      loadCollection,
    })
    const library = within(screen.getByRole('list', { name: 'Playlists' }))
    await userEvent.click(library.getByRole('button', { name: /playlist PL1/u }))
    expect(loadCollection).toHaveBeenCalledWith('VLPL1')
    expect(await screen.findByRole('list', { name: 'Songs in playlist PL1' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pin playlist PL1' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await userEvent.click(library.getByRole('button', { name: /playlist LM/u }))
    expect(screen.getByRole('button', { name: 'Pin playlist LM' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('puts sign-in in place of the library and pinned while signed out', async () => {
    const onCommand = vi.fn()
    render(WallPanel, {
      queue: QUEUE,
      library: { status: 'signed-out', playlists: [], artists: [], albums: [] },
      pins: [collection('playlist', 'PL1')],
      onCommand,
    })
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(['Sign in to YouTube Music', 'Up next'])
    expect(screen.queryByRole('status')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(onCommand).toHaveBeenCalledWith({ type: 'sign-in' })
    expect(screen.getByRole('status')).toHaveTextContent(
      'Finish signing in in the window that opened here.',
    )
  })

  it('sends where the sign-in panel stands, so Pear’s window can stand there', async () => {
    const onCommand = vi.fn()
    const box = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockReturnValue({ left: 0, top: 0, width: 1668, height: 720 } as DOMRect)
    render(WallPanel, {
      queue: QUEUE,
      library: { status: 'signed-out', playlists: [], artists: [], albums: [] },
      pins: [],
      onCommand,
    })
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    const frame = Math.max(0, window.outerHeight - window.innerHeight)
    expect(onCommand).toHaveBeenCalledWith({
      type: 'sign-in',
      area: { x: window.screenX, y: window.screenY + frame, width: 1668, height: 720 },
    })
    box.mockRestore()
  })
})
