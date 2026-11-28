import { describe, expect, it } from 'vitest'
import type { Settings } from '@better-youtube-music/contracts'
import { canTurnOff, roleOf, screenLabel, screenName, withRole } from './settings-view.ts'

const SETTINGS: Settings = {
  mode: 'multi-screen',
  halfScreen: { screen: 'DP-2', side: 'left', order: 'player-first', place: 'left' },
  wholeScreen: { screen: 'DP-2', style: 'cinema' },
  multiScreen: { roles: { 'DP-2': 'player', 'HDMI-1': 'panel' } },
  stream: false,
  separateColumns: true,
}

describe('withRole', () => {
  it('gives an Off screen a free role', () => {
    expect(withRole(SETTINGS, 'DP-0', 'stream').multiScreen.roles).toEqual({
      'DP-2': 'player',
      'HDMI-1': 'panel',
      'DP-0': 'stream',
    })
  })

  it('swaps with the screen that held the role', () => {
    expect(withRole(SETTINGS, 'HDMI-1', 'player').multiScreen.roles).toEqual({
      'DP-2': 'panel',
      'HDMI-1': 'player',
    })
  })

  it('moves a role to an Off screen, leaving the former holder Off', () => {
    expect(withRole(SETTINGS, 'DP-0', 'player').multiScreen.roles).toEqual({
      'HDMI-1': 'panel',
      'DP-0': 'player',
    })
  })

  it('turns a screen Off', () => {
    const streaming = withRole(SETTINGS, 'DP-0', 'stream')
    expect(withRole(streaming, 'DP-0', 'off').multiScreen.roles).toEqual(SETTINGS.multiScreen.roles)
  })
})

describe('roleOf and canTurnOff', () => {
  it('reads a screen left out as Off, and offers Off only away from the Player and the Panel', () => {
    expect(roleOf(SETTINGS, 'DP-0')).toBe('off')
    expect(canTurnOff(SETTINGS, 'DP-2')).toBe(false)
    expect(canTurnOff(SETTINGS, 'HDMI-1')).toBe(false)
    expect(canTurnOff(withRole(SETTINGS, 'DP-0', 'stream'), 'DP-0')).toBe(true)
  })
})

describe('screenLabel', () => {
  it('names a screen with its size, and marks the main one', () => {
    const screen = { name: 'DP-0', x: 2560, y: 0, width: 5120, height: 1440, primary: true }
    expect(screenLabel(screen)).toBe('DP-0 · 5120 × 1440 · main')
    expect(screenLabel({ ...screen, primary: false })).toBe('DP-0 · 5120 × 1440')
  })
})

describe('screenName', () => {
  it('names a screen, and marks the main one', () => {
    const screen = { name: 'DP-0', x: 2560, y: 0, width: 5120, height: 1440, primary: true }
    expect(screenName(screen)).toBe('DP-0 · main')
    expect(screenName({ ...screen, primary: false })).toBe('DP-0')
  })
})
