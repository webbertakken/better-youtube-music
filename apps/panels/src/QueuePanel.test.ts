import { render, screen } from '@testing-library/svelte'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import QueuePanel from './QueuePanel.svelte'
import { queueItem } from './test-data.ts'

describe('QueuePanel', () => {
  it('lists the queue, marks the current song and keeps it in view', () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
    render(QueuePanel, {
      queue: {
        items: [
          queueItem(0),
          queueItem(1, { isCurrent: true }),
          queueItem(2, { thumbnailUrl: null }),
        ],
      },
      onCommand: vi.fn(),
    })
    expect(screen.getByRole('heading', { name: 'Up next' })).toBeInTheDocument()
    expect(screen.getByText('2 songs')).toBeInTheDocument()
    const current = screen
      .getAllByRole('listitem')
      .find((item) => item.getAttribute('aria-current') === 'true')
    expect(current).toHaveTextContent('Song 1')
    expect(scroll).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' })
    scroll.mockRestore()
  })

  it('scrolls without motion when the operator asks for reduced motion', () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
    const original = window.matchMedia
    window.matchMedia = ((query: string) => ({
      ...original(query),
      matches: true,
    })) as typeof window.matchMedia
    render(QueuePanel, {
      queue: { items: [queueItem(0, { isCurrent: true })] },
      onCommand: vi.fn(),
    })
    expect(scroll).toHaveBeenCalledWith({ block: 'center', behavior: 'auto' })
    window.matchMedia = original
    scroll.mockRestore()
  })

  it('starts at the current song: what has played drops off', () => {
    render(QueuePanel, {
      queue: {
        items: [queueItem(0), queueItem(1), queueItem(2, { isCurrent: true }), queueItem(3)],
      },
      onCommand: vi.fn(),
    })
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      expect.stringContaining('Song 2'),
      expect.stringContaining('Song 3'),
    ])
    expect(screen.getByText('2 songs')).toBeInTheDocument()
  })

  it('plays a song and removes a song by its queue index', async () => {
    const onCommand = vi.fn()
    render(QueuePanel, { queue: { items: [queueItem(0), queueItem(4)] }, onCommand })
    await userEvent.click(screen.getByRole('button', { name: 'Play Song 4 by Artist 4' }))
    await userEvent.click(screen.getByRole('button', { name: 'Remove Song 0 from the queue' }))
    expect(onCommand.mock.calls).toEqual([
      [{ type: 'play-queue-item', index: 4 }],
      [{ type: 'remove-queue-item', index: 0 }],
    ])
  })

  it('counts one song in the singular, and explains an empty queue', () => {
    const { unmount } = render(QueuePanel, { queue: { items: [queueItem(0)] }, onCommand: vi.fn() })
    expect(screen.getByText('1 song')).toBeInTheDocument()
    unmount()
    render(QueuePanel, { queue: { items: [] }, onCommand: vi.fn() })
    expect(
      screen.getByText('The queue is empty. Play something in YouTube Music to fill it.'),
    ).toBeInTheDocument()
  })
})
