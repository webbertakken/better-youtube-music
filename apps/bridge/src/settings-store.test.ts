import type { Screen, Settings } from '@better-youtube-music/contracts'
import { defaultSettings, settingsText } from '@better-youtube-music/layout'
import { describe, expect, it } from 'vitest'
import { createSettingsStore } from './settings-store.ts'
import { createWallState } from './wall-state.ts'

const screen = (name: string, x: number, primary = false): Screen => ({
  name,
  x,
  y: 0,
  width: 2560,
  height: 1440,
  primary,
})
const DESK = [screen('DP-0', 2560, true), screen('HDMI-1', 7680), screen('DP-2', 0)]

type Harness = {
  state: ReturnType<typeof createWallState>
  written: string[]
  logs: unknown[]
  screens: Screen[] | null
  failWrite: boolean
  store: ReturnType<typeof createSettingsStore>
}

const setup = (text: string | null, screens: Screen[] | null = DESK): Harness => {
  const state = createWallState()
  const written: string[] = []
  const logs: unknown[] = []
  const harness: Harness = {
    state,
    written,
    logs,
    screens,
    failWrite: false,
    store: createSettingsStore({
      state,
      readFile: async () => text,
      writeFile: async (next) => {
        if (harness.failWrite) throw new Error('disk full')
        written.push(next)
      },
      listScreens: async (): Promise<Screen[] | null> => harness.screens,
      log: (event, fields) => logs.push(fields === undefined ? [event] : [event, fields]),
    }),
  }
  return harness
}

const WHOLE: Settings = { ...defaultSettings(DESK), mode: 'whole-screen' }

describe('createSettingsStore', () => {
  it('loads the screens and the stored settings', async () => {
    const { store, state, logs } = setup(settingsText(WHOLE))
    await store.load()
    expect(state.screens()).toEqual(DESK)
    expect(state.settings()).toEqual(WHOLE)
    expect(logs).toEqual([
      ['screens.changed', { screens: 'DP-0 HDMI-1 DP-2' }],
      ['settings.loaded', { mode: 'whole-screen' }],
    ])
  })

  it('loads the defaults when there is no file, and logs each part of a broken one', async () => {
    const none = setup(null)
    await none.store.load()
    expect(none.state.settings()).toEqual(defaultSettings(DESK))
    const broken = setup('{')
    await broken.store.load()
    expect(broken.logs).toContainEqual(['settings.invalid', { part: 'file', reason: 'not JSON' }])
    const wrong = setup(JSON.stringify({ ...WHOLE, separateColumns: 2 }))
    await wrong.store.load()
    expect(wrong.logs).toContainEqual([
      'settings.invalid',
      { part: 'separateColumns', reason: 'not on or off' },
    ])
  })

  it('resolves again when the screens change, and keeps what was stored', async () => {
    const half = {
      ...WHOLE,
      mode: 'half-screen' as const,
      halfScreen: {
        screen: 'HDMI-1',
        side: 'top' as const,
        order: 'player-first' as const,
        place: 'left' as const,
      },
    }
    const harness = setup(settingsText(half))
    await harness.store.load()
    harness.screens = [screen('DP-2', 0)]
    await harness.store.refreshScreens()
    expect(harness.state.settings().halfScreen).toEqual({
      screen: 'DP-2',
      side: 'left',
      order: 'player-first',
      place: 'left',
    })
    harness.screens = DESK
    await harness.store.refreshScreens()
    expect(harness.state.settings().halfScreen).toEqual({
      screen: 'HDMI-1',
      side: 'top',
      order: 'player-first',
      place: 'left',
    })
    harness.logs.length = 0
    await harness.store.refreshScreens()
    expect(harness.logs).toEqual([])
  })

  it('saves a valid change and serves it', async () => {
    const { store, state, written } = setup(null)
    await store.load()
    expect(await store.save(WHOLE)).toEqual({ ok: true })
    expect(written).toEqual([settingsText(WHOLE)])
    expect(state.settings()).toEqual(WHOLE)
  })

  it('refuses a change that breaks a rule, and saves nothing', async () => {
    const { store, written, state } = setup(null)
    await store.load()
    const roles = { 'DP-2': 'player', 'DP-0': 'player', 'HDMI-1': 'panel' }
    expect(await store.save({ ...WHOLE, multiScreen: { roles } })).toEqual({
      ok: false,
      error: 'multiScreen: two screens are the Player',
    })
    expect(written).toEqual([])
    expect(state.settings()).toEqual(defaultSettings(DESK))
  })

  it('says so when the file cannot be written', async () => {
    const harness = setup(null)
    await harness.store.load()
    harness.failWrite = true
    expect(await harness.store.save(WHOLE)).toEqual({
      ok: false,
      error: 'the settings could not be saved',
    })
    expect(harness.logs).toContainEqual(['settings.save.failed', { detail: 'Error: disk full' }])
  })
})

describe('createSettingsStore, with the screens unknown (windows placed by hand)', () => {
  it('keeps the stored layout as stored, and saves a change of columns', async () => {
    const stored: Settings = {
      ...WHOLE,
      wholeScreen: { screen: 'HDMI-9', style: 'cinema' },
      multiScreen: { roles: { 'HDMI-9': 'player' } },
    }
    const { store, state, logs, written } = setup(settingsText(stored), null)
    await store.load()
    await store.refreshScreens()
    expect(state.screens()).toEqual([])
    expect(state.settings()).toEqual(stored)
    expect(await store.save({ ...stored, separateColumns: false })).toEqual({ ok: true })
    expect(written).toEqual([settingsText({ ...stored, separateColumns: false })])
    expect(logs).toEqual([
      ['settings.loaded', { mode: 'whole-screen' }],
      ['settings.saved', { mode: 'whole-screen' }],
    ])
  })
})
