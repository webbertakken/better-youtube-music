import { render, screen, within } from '@testing-library/svelte'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App.svelte'
import { WallConnection } from './lib/wall-connection.svelte.ts'
import { PLAYING, SCREENS, SETTINGS, queueItem } from './test-data.ts'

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
  wall.queue = { items: [queueItem(0, { isCurrent: true })], autoplay: [] }
  return wall
}

const at = (hash: string) => {
  window.location.hash = hash
}

afterEach(() => {
  at('')
})

describe('App', () => {
  it('shows the home page, titled, linking to both panels', () => {
    render(App, { connection: connection(), send: vi.fn() })
    expect(screen.getByRole('navigation', { name: 'Panels' })).toBeInTheDocument()
    expect(document.title).toBe('Better YouTube Music')
  })

  it('shows the panel the hash names, follows hash changes and titles the window for the wall', async () => {
    render(App, { connection: connection(), send: vi.fn() })
    at('#/queue')
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    expect(await screen.findByRole('heading', { name: 'Browse' })).toBeInTheDocument()
    expect(document.title).toBe('Better YouTube Music · Queue')
    await userEvent.click(screen.getByRole('button', { name: 'Pinned' }))
    await userEvent.click(screen.getByRole('button', { name: 'Playing' }))
    const browse = within(screen.getByRole('region', { name: 'Browse' }))
    expect(browse.getByRole('button', { name: 'Play Song 0 by Artist 0' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect(screen.getByRole('status')).toHaveTextContent('Loading settings…')
  })

  it('hands the bridge’s settings and screens to Settings', async () => {
    const wall = connection()
    wall.settings = SETTINGS
    wall.screens = SCREENS
    at('#/queue')
    render(App, { connection: wall, send: vi.fn() })
    await userEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect(screen.getByRole('combobox', { name: 'Screen' })).toHaveValue('DP-2')
  })

  it('shows a failed command until the next one succeeds', async () => {
    at('#/queue')
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, error: 'YouTube Music (Pear) is not running.' })
      .mockResolvedValueOnce({ ok: true, value: null })
    render(App, { connection: connection(), send })
    await userEvent.keyboard('n')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'YouTube Music (Pear) is not running.',
    )
    await userEvent.keyboard('n')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('plays, pauses and seeks from the keyboard, but not while typing or held', async () => {
    at('#/queue')
    const send = vi.fn(async () => ({ ok: true as const, value: null }))
    render(App, { connection: connection(), send })
    await userEvent.keyboard(' ')
    await userEvent.keyboard('{ArrowRight}')
    await userEvent.keyboard('x')
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', repeat: true }))
    const field = document.body.appendChild(
      Object.assign(document.createElement('input'), { type: 'text' }),
    )
    field.focus()
    await userEvent.keyboard('n')
    field.remove()
    expect(send.mock.calls).toEqual([[{ type: 'toggle-play' }], [{ type: 'seek', seconds: 71 }]])
  })

  it('leaves the keyboard alone on the home page', async () => {
    const send = vi.fn()
    render(App, { connection: connection(), send })
    await userEvent.keyboard(' ')
    expect(send).not.toHaveBeenCalled()
  })
})
