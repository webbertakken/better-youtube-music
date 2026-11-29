import { afterEach, describe, expect, it, vi } from 'vitest'
import { MANUAL_DESKTOP, type Run, createX11Desktop } from '@better-youtube-music/desktop'
import { defaultSettings } from '@better-youtube-music/layout'
import {
  EDGE_REST_MS,
  POINTER_POLL_MS,
  VISIBILITY_SYNC_MS,
  createCinemaPanel,
} from './cinema-panel.ts'
import { createWallState } from './wall-state.ts'

const DP_2 = { name: 'DP-2', x: 0, y: 0, width: 2560, height: 1440, primary: false }
const PANEL = '0x0aa00003'
const PEAR = '0x02c00003'
const EDITOR = '0x06400007'

const answer = (stdout: string) => ({ code: 0, stdout, stderr: '' })

/** An X11 desktop as wmctrl, xprop and xdotool see it: who is stacked where, who has focus, where the pointer is. */
const desktop = () => {
  const x = {
    windows: [
      `${PEAR}  0 com.github.th-ch.youtube-music.com.github.th-ch.youtube-music  host Song`,
      `${PANEL}  0 127.0.0.1.better-youtube-music  host Better YouTube Music · Queue`,
    ],
    stacking: new Map<string, string>([[PANEL, 'below']]),
    active: EDITOR as string | null,
    pointer: 'X=10\nY=10\n',
    runs: [] as string[],
  }
  const run: Run = async (command, args) => {
    x.runs.push([command, ...args].join(' '))
    if (command === 'wmctrl' && args[0] === '-lx') return answer(x.windows.join('\n'))
    if (command === 'xprop') {
      const held = x.stacking.get(args[1] as string)
      return answer(
        held === undefined ? '' : `_NET_WM_STATE(ATOM) = _NET_WM_STATE_${held.toUpperCase()}`,
      )
    }
    if (command === 'wmctrl' && args[3] === '-b') {
      const [change, state] = (args[4] as string).split(',')
      if (change === 'add') x.stacking.set(args[2] as string, state as string)
      else x.stacking.delete(args[2] as string)
    }
    if (command === 'wmctrl' && args[1] === '-a') x.active = args[2] as string
    if (command === 'xdotool' && args[0] === 'getmouselocation') return answer(x.pointer)
    if (command === 'xdotool' && args[0] === 'getactivewindow')
      return x.active === null
        ? { code: 1, stdout: '', stderr: '' }
        : answer(`${Number.parseInt(x.active, 16)}\n`)
    return answer('')
  }
  return { x, run }
}

const setup = (mode: 'whole-screen' | 'half-screen' = 'whole-screen') => {
  const { x, run } = desktop()
  const state = createWallState()
  state.setScreens([DP_2])
  state.setSettings({ ...defaultSettings([DP_2]), mode })
  const logs: unknown[] = []
  const cinema = createCinemaPanel({
    desktop: createX11Desktop(run, 'host'),
    state,
    log: (event, fields) => logs.push([event, fields]),
  })
  return { x, state, logs, cinema }
}

const pointerAt = (x: { pointer: string }, px: number, py: number): void => {
  x.pointer = `X=${px}\nY=${py}\nSCREEN=0\nWINDOW=1\n`
}

afterEach(() => {
  vi.useRealTimers()
})

describe('cinema panel, toggle (Super+M)', () => {
  it('shows a hidden Panel over the Player with focus, remembering who had it', async () => {
    const { x, state, logs, cinema } = setup()
    expect(await cinema.toggle()).toEqual({ ok: true })
    expect(x.stacking.get(PANEL)).toBe('above')
    expect(x.active).toBe(PANEL)
    expect(state.panelVisibility()).toBe('shown')
    expect(logs).toContainEqual(['panel.shown', { by: 'shortcut', focus: true }])
  })

  it('hides a shown Panel below the Player and gives the focus back', async () => {
    const { x, state, logs, cinema } = setup()
    await cinema.toggle()
    expect(await cinema.toggle()).toEqual({ ok: true })
    expect(x.stacking.get(PANEL)).toBe('below')
    expect(x.active).toBe(EDITOR)
    expect(state.panelVisibility()).toBe('hidden')
    expect(logs).toContainEqual(['panel.hidden', { by: 'shortcut', focusReturned: true }])
  })

  it('leaves the focus alone when it moved on, or nobody had it before', async () => {
    const moved = setup()
    await moved.cinema.toggle()
    moved.x.active = PEAR
    await moved.cinema.toggle()
    expect(moved.x.active).toBe(PEAR)

    const nobody = setup()
    nobody.x.active = null
    await nobody.cinema.toggle()
    await nobody.cinema.toggle()
    expect(nobody.x.active).toBe(PANEL)
    expect(nobody.logs).toContainEqual(['panel.hidden', { by: 'shortcut', focusReturned: false }])
  })

  it('is refused outside Cinema, where the Panel always shows', async () => {
    const { x, logs, cinema } = setup('half-screen')
    expect(await cinema.toggle()).toEqual({
      ok: false,
      status: 409,
      error: 'The Panel always shows outside Cinema',
    })
    expect(x.runs).toEqual([])
    expect(logs).toContainEqual(['panel.refused', { reason: 'not cinema' }])
  })

  it('says how to open a Panel whose window is missing', async () => {
    const { x, cinema } = setup()
    x.windows = []
    expect(await cinema.toggle()).toEqual({
      ok: false,
      status: 503,
      error: 'The Panel’s window is not open: run better-youtube-music restore',
    })
  })
})

describe('cinema panel, hide after idle', () => {
  it('hides a shown Panel when the pointer is elsewhere', async () => {
    const { x, state, logs, cinema } = setup()
    await cinema.toggle()
    pointerAt(x, 100, 100)
    expect(await cinema.hide()).toEqual({ ok: true })
    expect(x.stacking.get(PANEL)).toBe('below')
    expect(state.panelVisibility()).toBe('hidden')
    expect(logs).toContainEqual(['panel.hidden', { by: 'idle', focusReturned: true }])
  })

  it('is refused while the pointer rests over the Panel', async () => {
    const { x, logs, cinema } = setup()
    await cinema.toggle()
    pointerAt(x, 100, 1439)
    expect(await cinema.hide()).toEqual({
      ok: false,
      status: 409,
      error: 'The pointer is over the Panel',
    })
    expect(x.stacking.get(PANEL)).toBe('above')
    expect(logs).toContainEqual(['panel.refused', { reason: 'pointer over the panel' }])
  })

  it('does nothing to a Panel that is already hidden', async () => {
    const { x, logs, cinema } = setup()
    expect(await cinema.hide()).toEqual({ ok: true })
    expect(x.runs.some((line) => line.includes('-b'))).toBe(false)
    expect(logs).not.toContainEqual(expect.arrayContaining(['panel.hidden']))
  })

  it('is refused outside Cinema, and without a window', async () => {
    expect(await setup('half-screen').cinema.hide()).toMatchObject({ ok: false, status: 409 })
    const missing = setup()
    missing.x.windows = []
    expect(await missing.cinema.hide()).toMatchObject({ ok: false, status: 503 })
  })
})

describe('cinema panel, the pointer at the bottom edge', () => {
  it('shows the Panel without focus once the pointer rests on the edge', async () => {
    const { x, state, logs, cinema } = setup()
    pointerAt(x, 1200, 1439)
    await cinema.tick(0)
    expect(x.stacking.get(PANEL)).toBe('below')
    await cinema.tick(EDGE_REST_MS - 1)
    expect(x.stacking.get(PANEL)).toBe('below')
    await cinema.tick(EDGE_REST_MS)
    expect(x.stacking.get(PANEL)).toBe('above')
    expect(x.active).toBe(EDITOR)
    expect(state.panelVisibility()).toBe('shown')
    expect(logs).toContainEqual(['panel.shown', { by: 'pointer', focus: false }])
  })

  it('shows again only after the pointer left the edge', async () => {
    const { x, cinema } = setup()
    pointerAt(x, 1200, 1438)
    await cinema.tick(0)
    await cinema.tick(EDGE_REST_MS)
    x.stacking.set(PANEL, 'below')
    await cinema.tick(EDGE_REST_MS * 2)
    await cinema.tick(EDGE_REST_MS * 3)
    expect(x.stacking.get(PANEL)).toBe('below')
    pointerAt(x, 1200, 900)
    await cinema.tick(EDGE_REST_MS * 4)
    pointerAt(x, 1200, 1439)
    await cinema.tick(EDGE_REST_MS * 5)
    await cinema.tick(EDGE_REST_MS * 6)
    expect(x.stacking.get(PANEL)).toBe('above')
  })

  it('leaves a Panel that is already shown alone', async () => {
    const { x, logs, cinema } = setup()
    x.stacking.set(PANEL, 'above')
    pointerAt(x, 1200, 1439)
    await cinema.tick(0)
    await cinema.tick(EDGE_REST_MS)
    expect(logs).toEqual([])
  })

  it('ignores the pointer above the edge, beside the Player, unknown, or outside Cinema', async () => {
    const { x, cinema } = setup()
    for (const [px, py] of [
      [1200, 1437],
      [2560, 1439],
      [-1, 1439],
    ] as const) {
      pointerAt(x, px, py)
      await cinema.tick(0)
      await cinema.tick(EDGE_REST_MS)
    }
    x.pointer = ''
    await cinema.tick(0)
    await cinema.tick(EDGE_REST_MS)
    expect(x.stacking.get(PANEL)).toBe('below')

    const half = setup('half-screen')
    pointerAt(half.x, 1200, 1439)
    await half.cinema.tick(0)
    await half.cinema.tick(EDGE_REST_MS)
    expect(half.x.runs).toEqual([])
  })

  it('reads the pointer once at a time', async () => {
    const { x, cinema } = setup()
    await Promise.all([cinema.tick(0), cinema.tick(1)])
    expect(x.runs.filter((line) => line.startsWith('xdotool getmouselocation'))).toHaveLength(1)
  })

  it('logs a Panel window gone when the rest ends', async () => {
    const { x, logs, cinema } = setup()
    pointerAt(x, 1200, 1439)
    await cinema.tick(0)
    x.windows = []
    await cinema.tick(EDGE_REST_MS)
    expect(logs).toContainEqual(['panel.window.missing', undefined])
  })
})

describe('cinema panel, visibility', () => {
  it('reads what X11 says: shown above, hidden otherwise, always outside Cinema', async () => {
    const { x, state, cinema } = setup()
    await cinema.sync()
    expect(state.panelVisibility()).toBe('hidden')
    x.stacking.set(PANEL, 'above')
    await cinema.sync()
    expect(state.panelVisibility()).toBe('shown')
    x.windows = []
    await cinema.sync()
    expect(state.panelVisibility()).toBe('hidden')
    state.setSettings({ ...state.settings(), mode: 'half-screen' })
    await cinema.sync()
    expect(state.panelVisibility()).toBe('always')
  })

  it('polls the pointer and syncs the visibility until stopped', async () => {
    vi.useFakeTimers()
    const { x, cinema } = setup()
    cinema.start()
    await vi.advanceTimersByTimeAsync(VISIBILITY_SYNC_MS)
    const polled = x.runs.filter((line) => line.startsWith('xdotool getmouselocation')).length
    expect(polled).toBe(Math.floor(VISIBILITY_SYNC_MS / POINTER_POLL_MS))
    expect(x.runs.filter((line) => line.startsWith('xprop'))).toHaveLength(1)
    cinema.stop()
    const before = x.runs.length
    await vi.advanceTimersByTimeAsync(VISIBILITY_SYNC_MS * 2)
    expect(x.runs).toHaveLength(before)
  })
})

describe('cinema panel, where windows are placed by hand', () => {
  it('refuses to show or hide, reads nothing, and says the Panel always shows', async () => {
    const state = createWallState()
    state.setPanelVisibility('hidden')
    const logs: unknown[] = []
    const cinema = createCinemaPanel({
      desktop: MANUAL_DESKTOP,
      state,
      log: (event, fields) => logs.push([event, fields]),
    })
    const refused = {
      ok: false,
      status: 409,
      error: 'Windows are placed by hand on this platform',
    }
    expect(await cinema.toggle()).toEqual(refused)
    expect(await cinema.hide()).toEqual(refused)
    await cinema.tick(0)
    cinema.start()
    cinema.stop()
    await cinema.sync()
    expect(state.panelVisibility()).toBe('always')
    expect(logs).toEqual([
      ['panel.refused', { reason: 'placed by hand' }],
      ['panel.refused', { reason: 'placed by hand' }],
    ])
  })
})
