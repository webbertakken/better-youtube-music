import { render, screen } from '@testing-library/svelte'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App.svelte'
import { WallConnection } from './lib/wall-connection.svelte.ts'
import { PLAYING, queueItem } from './test-data.ts'

const connection = () => {
  const wall = new WallConnection('ws://wall/ws', () => ({
    onopen: null,
    onmessage: null,
    onclose: null,
    close: () => undefined,
  }))
  wall.link = 'open'
  wall.pear = 'online'
  wall.player = PLAYING
  wall.queue = { items: [queueItem(0, { isCurrent: true })] }
  return wall
}

const search = vi.fn(async () => ({ ok: true as const, value: [] }))

const at = (hash: string) => {
  window.location.hash = hash
}

afterEach(() => {
  at('')
})

describe('App', () => {
  it('shows the home page, titled, linking to both panels', () => {
    render(App, { connection: connection(), send: vi.fn(), search })
    expect(screen.getByRole('navigation', { name: 'Panels' })).toBeInTheDocument()
    expect(document.title).toBe('Music wall')
  })

  it('shows the panel the hash names, follows hash changes and titles the window for the wall', async () => {
    at('#/queue')
    render(App, { connection: connection(), send: vi.fn(), search })
    expect(screen.getByRole('heading', { name: 'Up next' })).toBeInTheDocument()
    expect(document.title).toBe('Music wall · Queue')
    at('#/controls')
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    expect(await screen.findByRole('heading', { name: 'The Watcher' })).toBeInTheDocument()
    expect(document.title).toBe('Music wall · Controls')
  })

  it('shows a failed command until the next one succeeds', async () => {
    at('#/controls')
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, error: 'YouTube Music (Pear) is not running.' })
      .mockResolvedValueOnce({ ok: true, value: null })
    render(App, { connection: connection(), send, search })
    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'YouTube Music (Pear) is not running.',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('plays, pauses and seeks from the keyboard, but not while typing or held', async () => {
    at('#/controls')
    const send = vi.fn(async () => ({ ok: true as const, value: null }))
    render(App, { connection: connection(), send, search })
    await userEvent.keyboard(' ')
    await userEvent.keyboard('{ArrowRight}')
    await userEvent.keyboard('x')
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', repeat: true }))
    await userEvent.click(screen.getByRole('searchbox'))
    await userEvent.keyboard('n')
    expect(send.mock.calls).toEqual([[{ type: 'toggle-play' }], [{ type: 'seek', seconds: 71 }]])
    await userEvent.keyboard('{Enter}')
    expect(search).toHaveBeenCalledWith('n')
  })

  it('leaves the keyboard alone on the home page', async () => {
    const send = vi.fn()
    render(App, { connection: connection(), send, search })
    await userEvent.keyboard(' ')
    expect(send).not.toHaveBeenCalled()
  })
})
