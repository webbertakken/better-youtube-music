import type { Screen, Settings } from '@better-youtube-music/contracts'
import { describe, expect, it } from 'vitest'
import { defaultSettings, resolveSettings, resolveSettingsText, settingsText } from './settings.ts'

const screen = (name: string, x: number, primary = false): Screen => ({
  name,
  x,
  y: 0,
  width: 2560,
  height: 1440,
  primary,
})
const DESK = [screen('DP-0', 2560, true), screen('HDMI-1', 7680), screen('DP-2', 0)]

const DEFAULTS: Settings = {
  mode: 'half-screen',
  halfScreen: { screen: 'DP-2', side: 'left', order: 'player-first', place: 'left' },
  wholeScreen: { screen: 'DP-2', style: 'cinema' },
  multiScreen: { roles: { 'DP-2': 'player', 'HDMI-1': 'panel' } },
  separateColumns: true,
}

describe('defaultSettings', () => {
  it('takes DP-2 for half and whole screen, and Stage with the Panel on another screen than the primary', () => {
    expect(defaultSettings(DESK)).toEqual(DEFAULTS)
  })

  it('takes the primary screen when DP-2 is not connected, and the primary for the Panel when nothing else is', () => {
    const settings = defaultSettings([screen('HDMI-1', 0), screen('DP-0', 2560, true)])
    expect(settings.halfScreen.screen).toBe('DP-0')
    expect(settings.multiScreen.roles).toEqual({ 'DP-0': 'player', 'HDMI-1': 'panel' })
    expect(
      defaultSettings([screen('DP-2', 0), screen('DP-0', 2560, true)]).multiScreen.roles,
    ).toEqual({ 'DP-2': 'player', 'DP-0': 'panel' })
  })

  it('takes the first screen when none is primary, and DP-2 when none is connected', () => {
    expect(defaultSettings([screen('HDMI-1', 0)]).halfScreen.screen).toBe('HDMI-1')
    expect(defaultSettings([screen('HDMI-1', 0)]).multiScreen.roles).toEqual({ 'HDMI-1': 'player' })
    expect(defaultSettings([]).halfScreen.screen).toBe('DP-2')
    expect(defaultSettings([]).multiScreen.roles).toEqual({ 'DP-2': 'player' })
  })
})

const problemsOf = (value: object): readonly unknown[] =>
  resolveSettings({ ...DEFAULTS, ...value }, DESK).problems

describe('resolveSettings', () => {
  it('takes valid settings as they are', () => {
    const chosen: Settings = {
      mode: 'multi-screen',
      halfScreen: { screen: 'DP-0', side: 'bottom', order: 'panel-first', place: 'left' },
      wholeScreen: { screen: 'HDMI-1', style: 'cinema' },
      multiScreen: { roles: { 'DP-2': 'panel', 'HDMI-1': 'player' } },
      separateColumns: false,
    }
    expect(resolveSettings(chosen, DESK)).toEqual({ settings: chosen, problems: [] })
  })

  it('reads a screen stored with the retired Stream role as off, and ignores the old Stream switch', () => {
    const stored = {
      ...DEFAULTS,
      mode: 'multi-screen',
      multiScreen: { roles: { 'DP-2': 'panel', 'HDMI-1': 'player', 'DP-0': 'stream' } },
      stream: false,
    }
    expect(resolveSettings(stored, DESK)).toEqual({
      settings: {
        ...DEFAULTS,
        mode: 'multi-screen',
        multiScreen: { roles: { 'DP-2': 'panel', 'HDMI-1': 'player' } },
      },
      problems: [],
    })
  })

  it('gives the defaults, without problems, when nothing is stored', () => {
    expect(resolveSettings(undefined, DESK)).toEqual({ settings: DEFAULTS, problems: [] })
  })

  it('gives the defaults for a file that is not an object', () => {
    expect(resolveSettings([], DESK)).toEqual({
      settings: DEFAULTS,
      problems: [{ part: 'file', reason: 'not a settings object' }],
    })
  })

  it('falls back part by part, saying why', () => {
    const { settings, problems } = resolveSettings(
      {
        mode: 'quarter',
        halfScreen: { screen: 'DP-4', side: 'left', order: 'player-first', place: 'left' },
        wholeScreen: { screen: 'DP-0', style: 'studio' },
        multiScreen: { roles: { 'DP-0': 'player' } },
        separateColumns: false,
      },
      DESK,
    )
    expect(settings).toEqual({ ...DEFAULTS, separateColumns: false })
    expect(problems).toEqual([
      { part: 'mode', reason: 'unknown mode' },
      { part: 'halfScreen', reason: 'DP-4 is not connected' },
      { part: 'wholeScreen', reason: 'unknown style' },
      { part: 'multiScreen', reason: 'no screen is the Panel' },
    ])
  })

  it('takes the Player first and the left place for a stored half screen without them', () => {
    const { settings, problems } = resolveSettings(
      { ...DEFAULTS, halfScreen: { screen: 'DP-0', side: 'top' } },
      DESK,
    )
    expect(settings.halfScreen).toEqual({
      screen: 'DP-0',
      side: 'top',
      order: 'player-first',
      place: 'left',
    })
    expect(problems).toEqual([])
  })

  it('names what is wrong with a part', () => {
    expect(problemsOf({ halfScreen: null })).toEqual([
      { part: 'halfScreen', reason: 'not an object' },
    ])
    expect(problemsOf({ halfScreen: { screen: 3, side: 'left' } })).toEqual([
      { part: 'halfScreen', reason: 'screen is not a screen name' },
    ])
    expect(problemsOf({ halfScreen: { screen: 'DP-2', side: 'middle' } })).toEqual([
      { part: 'halfScreen', reason: 'unknown side' },
    ])
    expect(
      problemsOf({ halfScreen: { screen: 'DP-2', side: 'left', order: 'video-last' } }),
    ).toEqual([{ part: 'halfScreen', reason: 'unknown order' }])
    expect(
      problemsOf({
        halfScreen: { screen: 'DP-2', side: 'top', order: 'player-first', place: 'middle' },
      }),
    ).toEqual([{ part: 'halfScreen', reason: 'unknown place' }])
    expect(problemsOf({ wholeScreen: 'DP-2' })).toEqual([
      { part: 'wholeScreen', reason: 'not an object' },
    ])
    expect(problemsOf({ wholeScreen: { screen: 'DP-7', style: 'cinema' } })).toEqual([
      { part: 'wholeScreen', reason: 'DP-7 is not connected' },
    ])
    expect(problemsOf({ multiScreen: true })).toEqual([
      { part: 'multiScreen', reason: 'not an object' },
    ])
    expect(problemsOf({ separateColumns: 1 })).toEqual([
      { part: 'separateColumns', reason: 'not on or off' },
    ])
    expect(problemsOf({ multiScreen: { roles: [] } })).toEqual([
      { part: 'multiScreen', reason: 'roles is not an object' },
    ])
    expect(problemsOf({ multiScreen: { roles: { 'DP-2': 'player', 'DP-0': 'mirror' } } })).toEqual([
      { part: 'multiScreen', reason: 'DP-0 has an unknown role' },
    ])
    expect(problemsOf({ multiScreen: { roles: { 'DP-2': 'player', 'DP-9': 'panel' } } })).toEqual([
      { part: 'multiScreen', reason: 'DP-9 is not connected' },
    ])
    expect(
      problemsOf({
        multiScreen: { roles: { 'DP-2': 'player', 'DP-0': 'player', 'HDMI-1': 'panel' } },
      }),
    ).toEqual([{ part: 'multiScreen', reason: 'two screens are the Player' }])
    expect(problemsOf({ multiScreen: { roles: { 'DP-2': 'panel' } } })).toEqual([
      { part: 'multiScreen', reason: 'no screen is the Player' },
    ])
  })

  it('refuses Multi-screen with one screen, and leaves its roles incomplete then', () => {
    const alone = [screen('DP-2', 0)]
    const stored = { ...defaultSettings(alone), mode: 'multi-screen' }
    expect(resolveSettings(stored, alone)).toEqual({
      settings: defaultSettings(alone),
      problems: [{ part: 'mode', reason: 'multi-screen needs two screens' }],
    })
  })

  it('takes Off screens as left out', () => {
    const roles = { 'DP-2': 'player', 'DP-0': 'off', 'HDMI-1': 'panel' } as const
    expect(
      resolveSettings({ ...DEFAULTS, multiScreen: { roles } }, DESK).settings.multiScreen,
    ).toEqual({
      roles: { 'DP-2': 'player', 'HDMI-1': 'panel' },
    })
  })
})

describe('resolveSettingsText', () => {
  it('reads back what settingsText wrote', () => {
    const chosen = { ...DEFAULTS, mode: 'whole-screen' as const }
    expect(resolveSettingsText(settingsText(chosen), DESK)).toEqual({
      settings: chosen,
      problems: [],
    })
  })

  it('gives the defaults for no file, and for a file that is not JSON', () => {
    expect(resolveSettingsText(null, DESK)).toEqual({ settings: DEFAULTS, problems: [] })
    expect(resolveSettingsText('{', DESK)).toEqual({
      settings: DEFAULTS,
      problems: [{ part: 'file', reason: 'not JSON' }],
    })
  })
})

describe('resolveSettings with the screens unknown (architecture.md, Platforms: manual)', () => {
  it('keeps the stored layout as stored, checking only its shape', () => {
    const stored: Settings = {
      ...DEFAULTS,
      mode: 'multi-screen',
      halfScreen: { ...DEFAULTS.halfScreen, screen: 'HDMI-9' },
      multiScreen: { roles: { 'HDMI-9': 'player' } },
      separateColumns: false,
    }
    expect(resolveSettings(stored, null)).toEqual({ settings: stored, problems: [] })
    expect(resolveSettings({ ...stored, halfScreen: { screen: 3 } }, null).problems).toEqual([
      { part: 'halfScreen', reason: 'screen is not a screen name' },
    ])
  })

  it('takes the defaults without screens when nothing is stored', () => {
    expect(resolveSettingsText(null, null).settings).toEqual(defaultSettings([]))
  })
})
