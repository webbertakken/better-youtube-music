import { describe, expect, it } from 'vitest'
import type { Screen } from '@better-youtube-music/contracts'
import { SETTINGS } from '../test-data.ts'
import {
  halfOf,
  isCurrent,
  mapZones,
  percentRect,
  picked,
  standing,
  zoneName,
} from './half-screen-map.ts'

const DP_2: Screen = { name: 'DP-2', x: 0, y: 0, width: 2560, height: 1440, primary: false }
const DP_0: Screen = { name: 'DP-0', x: 2560, y: 0, width: 5120, height: 1440, primary: true }

describe('mapZones', () => {
  it('cuts a 16:9 screen into four parts that meet in its middle', () => {
    const zones = mapZones(DP_2)
    expect(zones.map((zone) => zone.label)).toEqual([
      'Left half',
      'Right half',
      'Top half',
      'Bottom half',
    ])
    expect(zones[0]?.points).toEqual([
      [0, 0],
      [1280, 720],
      [0, 1440],
    ])
    expect(zones[2]).toMatchObject({ side: 'top', place: null })
  })

  it('splits a wide screen’s top and bottom in three, between its 16:9 ends', () => {
    const zones = mapZones(DP_0)
    expect(zones.map((zone) => zone.label)).toEqual([
      'Left half',
      'Right half',
      'Top half, left',
      'Top half, centre',
      'Top half, right',
      'Bottom half, left',
      'Bottom half, centre',
      'Bottom half, right',
    ])
    expect(zones[0]?.points).toEqual([
      [0, 0],
      [1280, 720],
      [0, 1440],
    ])
    expect(zones[3]?.points).toEqual([
      [2133, 0],
      [2987, 0],
      [2987, 720],
      [2133, 720],
    ])
    expect(zones[7]?.points).toEqual([
      [2987, 1440],
      [5120, 1440],
      [3840, 720],
      [2987, 720],
    ])
  })
})

describe('picked and isCurrent', () => {
  it('moves the half to a part’s side and place, keeping the order and the place it does not name', () => {
    const half = {
      screen: 'DP-0',
      side: 'left' as const,
      order: 'panel-first' as const,
      place: 'right' as const,
    }
    const [left, , topLeft] = mapZones(DP_0)
    expect(picked(half, topLeft!, DP_0)).toEqual({ ...half, side: 'top', place: 'left' })
    expect(picked({ ...half, side: 'top' }, left!, DP_0)).toEqual({ ...half, side: 'left' })
    expect(picked(half, mapZones(DP_2)[2]!, DP_2)).toEqual({ ...half, screen: 'DP-2', side: 'top' })
    expect(isCurrent(half, left!, { ...DP_0, name: 'DP-9' })).toBe(false)
    expect(isCurrent(half, left!, DP_0)).toBe(true)
    expect(isCurrent({ ...half, side: 'top', place: 'left' }, topLeft!, DP_0)).toBe(true)
    expect(isCurrent({ ...half, side: 'top', place: 'centre' }, topLeft!, DP_0)).toBe(false)
    const top = mapZones(DP_2)[2]!
    expect(isCurrent({ ...half, screen: 'DP-2', side: 'top' }, top, DP_2)).toBe(true)
  })
})

describe('zoneName', () => {
  it('names a part with its screen', () => {
    expect(zoneName(mapZones(DP_2)[0]!, DP_2)).toBe('Left half of DP-2')
    expect(zoneName(mapZones(DP_0)[3]!, DP_0)).toBe('Top half, centre, of DP-0')
  })
})

describe('standing and halfOf', () => {
  it('places the video, the panel and a turned-on Stream as restore would, as shares of the map', () => {
    const settings = { ...SETTINGS, stream: true }
    const stand = standing(settings, settings.halfScreen, DP_2)
    expect(stand.player).toEqual({ left: 0, top: 0, width: 50, height: 50 })
    expect(stand.panel).toEqual({ left: 0, top: 50, width: 50, height: 50 })
    expect(stand.stream).toEqual({ left: 50, top: 0, width: 50, height: 50 })
    expect(standing(SETTINGS, SETTINGS.halfScreen, DP_2).stream).toBeNull()
  })

  it('outlines the whole half a part picks', () => {
    const half = {
      ...SETTINGS.halfScreen,
      screen: 'DP-0',
      side: 'top' as const,
      place: 'centre' as const,
    }
    expect(halfOf(standing(SETTINGS, half, DP_0))).toEqual({
      left: 25,
      top: 0,
      width: 50,
      height: 50,
    })
  })

  it('reads a rect as shares of its screen', () => {
    expect(percentRect({ x: 3840, y: 720, width: 1280, height: 720 }, DP_0)).toEqual({
      left: 25,
      top: 50,
      width: 25,
      height: 50,
    })
  })
})
