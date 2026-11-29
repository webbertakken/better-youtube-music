import { fireEvent, render, screen, within } from '@testing-library/svelte'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CINEMA_IDLE_MS } from '@better-youtube-music/contracts'
import type { Command } from '@better-youtube-music/contracts'
import type { ApiResult } from './lib/bridge-api.ts'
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
  wall.queue = { items: [queueItem(0, { isCurrent: true })], autoplay: [], autoplayEnabled: null }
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
    expect(screen.getByRole('button', { name: 'Left half of DP-2' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('shows a failed command until the next one succeeds', async () => {
    at('#/queue')
    const send = vi
      .fn<Send>()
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

type Send = (command: Command) => Promise<ApiResult<null>>

const shown = (send: Send): void => {
  vi.useFakeTimers()
  at('#/queue')
  const wall = connection()
  wall.panelVisibility = 'shown'
  render(App, { connection: wall, send })
}

describe('App, the Cinema Panel', () => {
  const html = document.documentElement
  const hides = { type: 'hide-panel' }

  afterEach(() => {
    vi.useRealTimers()
  })

  it('asks the bridge to hide it after 8 s without use', async () => {
    const send = vi.fn(async () => ({ ok: true as const, value: null }))
    shown(send)
    await vi.advanceTimersByTimeAsync(CINEMA_IDLE_MS - 1)
    await fireEvent.pointerMove(html)
    await fireEvent.pointerLeave(html)
    await vi.advanceTimersByTimeAsync(CINEMA_IDLE_MS - 1)
    expect(send).not.toHaveBeenCalledWith(hides)
    await vi.advanceTimersByTimeAsync(1)
    expect(send).toHaveBeenCalledWith(hides)
  })

  it('counts each press, key and wheel as use', async () => {
    const send = vi.fn(async () => ({ ok: true as const, value: null }))
    shown(send)
    for (const use of [
      () => fireEvent.pointerDown(html),
      () => fireEvent.keyDown(window, { key: 'Shift' }),
      () => fireEvent.wheel(html),
    ]) {
      await vi.advanceTimersByTimeAsync(CINEMA_IDLE_MS - 1)
      await use()
    }
    expect(send).not.toHaveBeenCalledWith(hides)
  })

  it('never hides while the pointer is over it or its search holds text', async () => {
    const send = vi.fn(async () => ({ ok: true as const, value: null }))
    shown(send)
    await fireEvent.pointerEnter(html)
    await vi.advanceTimersByTimeAsync(CINEMA_IDLE_MS * 2)
    await fireEvent.input(screen.getByPlaceholderText('Search everything'), {
      target: { value: 'wargod' },
    })
    await fireEvent.pointerLeave(html)
    await vi.advanceTimersByTimeAsync(CINEMA_IDLE_MS * 2)
    expect(send).not.toHaveBeenCalledWith(hides)
    await fireEvent.input(screen.getByPlaceholderText('Search everything'), {
      target: { value: ' ' },
    })
    await vi.advanceTimersByTimeAsync(CINEMA_IDLE_MS)
    expect(send).toHaveBeenCalledWith(hides)
  })

  it('counts again after a refused hide, without an error', async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, error: 'The pointer is over the Panel' })
      .mockResolvedValue({ ok: true, value: null })
    shown(send)
    await vi.advanceTimersByTimeAsync(CINEMA_IDLE_MS)
    expect(screen.queryByRole('alert')).toBeNull()
    await vi.advanceTimersByTimeAsync(CINEMA_IDLE_MS)
    expect(send).toHaveBeenCalledTimes(2)
  })
})
