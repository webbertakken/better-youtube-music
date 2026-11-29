import { render, screen } from '@testing-library/svelte'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import PlayingList from './PlayingList.svelte'
import { OPEN_NAME } from './lib/open-name.ts'
import { queueItem } from './test-data.ts'

describe('PlayingList', () => {
  it('lists the queue, marks the current song and keeps it in view', () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
    render(PlayingList, {
      queue: {
        items: [
          queueItem(0),
          queueItem(1, { isCurrent: true }),
          queueItem(2, { thumbnailUrl: null }),
        ],
        autoplay: [],
        autoplayEnabled: null,
      },
      onCommand: vi.fn(),
    })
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
    render(PlayingList, {
      queue: { items: [queueItem(0, { isCurrent: true })], autoplay: [], autoplayEnabled: null },
      onCommand: vi.fn(),
    })
    expect(scroll).toHaveBeenCalledWith({ block: 'center', behavior: 'auto' })
    window.matchMedia = original
    scroll.mockRestore()
  })

  it('starts at the current song: what has played drops off', () => {
    render(PlayingList, {
      queue: {
        items: [queueItem(0), queueItem(1), queueItem(2, { isCurrent: true }), queueItem(3)],
        autoplay: [],
        autoplayEnabled: null,
      },
      onCommand: vi.fn(),
    })
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      expect.stringContaining('Song 2'),
      expect.stringContaining('Song 3'),
    ])
  })

  it('plays a song and removes a song by its queue index', async () => {
    const onCommand = vi.fn()
    render(PlayingList, {
      queue: { items: [queueItem(0), queueItem(4)], autoplay: [], autoplayEnabled: null },
      onCommand,
    })
    await userEvent.click(screen.getByRole('button', { name: 'Play Song 4 by Artist 4' }))
    await userEvent.click(screen.getByRole('button', { name: 'Remove Song 0 from the queue' }))
    expect(onCommand.mock.calls).toEqual([
      [{ type: 'play-queue-item', index: 4 }],
      [{ type: 'remove-queue-item', index: 0 }],
    ])
  })

  it('explains an empty queue', () => {
    render(PlayingList, {
      queue: { items: [], autoplay: [], autoplayEnabled: null },
      onCommand: vi.fn(),
    })
    expect(screen.getByText('The queue is empty. Play something to fill it.')).toBeInTheDocument()
  })

  it('lists what YouTube Music will autoplay after the queue, as plain rows', () => {
    const { videoId, title, artist, durationText } = queueItem(7)
    render(PlayingList, {
      queue: {
        items: [queueItem(0, { isCurrent: true })],
        autoplay: [
          { videoId, title, artist, links: [], durationText, thumbnailUrl: null },
          { ...queueItem(8), thumbnailUrl: 'https://i.ytimg.com/a.jpg' },
        ],
        autoplayEnabled: null,
      },
      onCommand: vi.fn(),
    })
    const autoplay = screen.getByRole('list', { name: 'Autoplay' })
    expect(autoplay).toHaveTextContent('Song 7')
    expect(autoplay.querySelectorAll('button')).toHaveLength(0)
  })

  it('opens the artists named in the queue and in autoplay (panels.md: Names)', async () => {
    const open = vi.fn()
    const nightwish = { text: 'Artist 1', browseId: 'UCX1' }
    const onCommand = vi.fn()
    render(PlayingList, {
      props: {
        queue: {
          items: [queueItem(1, { isCurrent: true, links: [nightwish] })],
          autoplay: [{ ...queueItem(2), links: [{ text: 'Artist 2', browseId: 'UCX2' }] }],
          autoplayEnabled: null,
        },
        onCommand,
      },
      context: new Map([[OPEN_NAME, open]]),
    })
    await userEvent.click(screen.getByRole('button', { name: 'Open Artist 1' }))
    expect(open).toHaveBeenCalledWith(nightwish)
    await userEvent.click(screen.getByRole('button', { name: 'Open Artist 2' }))
    expect(open).toHaveBeenLastCalledWith({ text: 'Artist 2', browseId: 'UCX2' })
    expect(onCommand).not.toHaveBeenCalled()
  })

  it('shows autoplay even when nothing is queued', () => {
    render(PlayingList, {
      queue: { items: [], autoplay: [{ ...queueItem(9) }], autoplayEnabled: null },
      onCommand: vi.fn(),
    })
    expect(screen.getByRole('list', { name: 'Autoplay' })).toHaveTextContent('Song 9')
  })

  it('turns YouTube Music’s Auto-play on and off with its switch (panels.md: Browse, Playing)', async () => {
    const onCommand = vi.fn()
    render(PlayingList, {
      queue: {
        items: [queueItem(0, { isCurrent: true })],
        autoplay: [{ ...queueItem(9) }],
        autoplayEnabled: true,
      },
      onCommand,
    })
    const toggle = screen.getByRole('switch', { name: 'Autoplay' })
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    expect(toggle).toHaveAccessibleDescription('Similar songs play once the queue ends.')
    expect(screen.getByRole('list', { name: 'Autoplay' })).toHaveTextContent('Song 9')
    await userEvent.click(toggle)
    expect(onCommand).toHaveBeenCalledWith({ type: 'set-autoplay', enabled: false })
  })

  it('steps the autoplay rows aside while Auto-play is off, and keeps the switch with an empty queue', async () => {
    const onCommand = vi.fn()
    render(PlayingList, {
      queue: { items: [], autoplay: [{ ...queueItem(9) }], autoplayEnabled: false },
      onCommand,
    })
    const toggle = screen.getByRole('switch', { name: 'Autoplay' })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(toggle).toHaveAccessibleDescription('Off: playback stops when the queue ends.')
    expect(screen.queryByRole('list', { name: 'Autoplay' })).toBeNull()
    await userEvent.click(toggle)
    expect(onCommand).toHaveBeenCalledWith({ type: 'set-autoplay', enabled: true })
  })

  it('offers no switch until the bridge has read the setting', () => {
    render(PlayingList, {
      queue: { items: [], autoplay: [], autoplayEnabled: null },
      onCommand: vi.fn(),
    })
    expect(screen.queryByRole('switch', { name: 'Autoplay' })).toBeNull()
    expect(screen.getByText('The queue is empty. Play something to fill it.')).toBeInTheDocument()
  })
})
