import type { Screen, Settings } from '@better-youtube-music/contracts'
import { describe, expect, it } from 'vitest'
import { arrange } from './arrangement.ts'
import { defaultSettings } from './settings.ts'

const screen = (name: string, x: number, width = 2560, primary = false): Screen => ({
  name,
  x,
  y: 0,
  width,
  height: 1440,
  primary,
})
const DESK = [screen('DP-0', 2560, 5120, true), screen('HDMI-1', 7680), screen('DP-2', 0)]
const DEFAULTS = defaultSettings(DESK)
const changed = (changes: Partial<Settings>): Settings => ({ ...DEFAULTS, ...changes })
const half = (
  side: Settings['halfScreen']['side'],
  stream = false,
  order: Settings['halfScreen']['order'] = 'player-first',
) => arrange(changed({ halfScreen: { screen: 'DP-2', side, order, place: 'left' }, stream }), DESK)

const wide = (side: Settings['halfScreen']['side']) =>
  arrange(
    changed({
      halfScreen: { screen: 'DP-0', side, order: 'player-first', place: 'left' },
      stream: true,
    }),
    DESK,
  )
const placed = (side: Settings['halfScreen']['side'], place: Settings['halfScreen']['place']) =>
  arrange(changed({ halfScreen: { screen: 'DP-0', side, order: 'player-first', place } }), DESK)
const sized = (width: number, height: number) =>
  arrange(DEFAULTS, [{ ...screen('DP-2', 0, width), height }])?.player

describe('arrange, half screen', () => {
  it('puts the Player above the Panel on the left, a 1280×720 quarter each, the Stream across', () => {
    expect(half('left', true)).toEqual({
      mode: 'half-screen',
      player: { x: 0, y: 0, width: 1280, height: 720 },
      panel: { x: 0, y: 720, width: 1280, height: 720 },
      stream: { x: 1280, y: 0, width: 1280, height: 720 },
      streamOverPlayer: false,
      panelOnDemand: false,
    })
  })

  it('mirrors on the right', () => {
    expect(half('right', true)).toMatchObject({
      player: { x: 1280, y: 0 },
      panel: { x: 1280, y: 720 },
      stream: { x: 0, y: 0 },
    })
  })

  it('puts the Player left of the Panel on top, the Stream under the Player', () => {
    expect(half('top', true)).toMatchObject({
      player: { x: 0, y: 0 },
      panel: { x: 1280, y: 0 },
      stream: { x: 0, y: 720 },
    })
  })

  it('puts them along the bottom, the Stream above the Player', () => {
    expect(half('bottom', true)).toMatchObject({
      player: { x: 0, y: 720 },
      panel: { x: 1280, y: 720 },
      stream: { x: 0, y: 0 },
    })
  })

  it('puts the Panel first when asked, the Stream still beside the Player', () => {
    expect(half('left', true, 'panel-first')).toMatchObject({
      player: { x: 0, y: 720 },
      panel: { x: 0, y: 0 },
      stream: { x: 1280, y: 720 },
    })
    expect(half('right', true, 'panel-first')).toMatchObject({
      player: { x: 1280, y: 720 },
      panel: { x: 1280, y: 0 },
      stream: { x: 0, y: 720 },
    })
    expect(half('top', true, 'panel-first')).toMatchObject({
      player: { x: 1280, y: 0 },
      panel: { x: 0, y: 0 },
      stream: { x: 1280, y: 720 },
    })
    expect(half('bottom', true, 'panel-first')).toMatchObject({
      player: { x: 1280, y: 720 },
      panel: { x: 0, y: 720 },
      stream: { x: 1280, y: 0 },
    })
  })

  it('halves an ultrawide as its 16:9 area at full height: 5120×1440 as one 2K screen, at the side', () => {
    expect(wide('left')).toMatchObject({
      player: { x: 2560, y: 0, width: 1280, height: 720 },
      panel: { x: 2560, y: 720, width: 1280, height: 720 },
      stream: { x: 3840, y: 0, width: 1280, height: 720 },
    })
    expect(wide('right')).toMatchObject({
      player: { x: 6400, y: 0, width: 1280, height: 720 },
      panel: { x: 6400, y: 720 },
      stream: { x: 5120, y: 0 },
    })
    expect(wide('top')).toMatchObject({
      player: { x: 2560, y: 0, width: 1280, height: 720 },
      panel: { x: 3840, y: 0 },
      stream: { x: 2560, y: 720 },
    })
  })

  it('stands a Top or Bottom area where its place says; Left and Right keep their own edge', () => {
    expect(placed('top', 'centre')).toMatchObject({
      player: { x: 3840, y: 0, width: 1280 },
      panel: { x: 5120, y: 0 },
    })
    expect(placed('bottom', 'right')).toMatchObject({
      player: { x: 5120, y: 720 },
      panel: { x: 6400, y: 720 },
    })
    expect(placed('left', 'right')?.player.x).toBe(2560)
    expect(placed('right', 'left')?.player.x).toBe(6400)
  })

  it('sizes the quarters by the screen’s height: 3840×1080 as 1080p, 5120×2160 as 4K', () => {
    expect(sized(3840, 1080)).toEqual({ x: 0, y: 0, width: 960, height: 540 })
    expect(sized(5120, 2160)).toEqual({ x: 0, y: 0, width: 1920, height: 1080 })
    expect(sized(3840, 2160)).toEqual({ x: 0, y: 0, width: 1920, height: 1080 })
  })

  it('shows no Stream while it is off', () => {
    expect(half('left')?.stream).toBeNull()
  })

  it('offsets by the screen and gives the odd pixel to the right column and bottom row', () => {
    const odd = [{ ...screen('DP-2', 100, 2561), height: 1441 }]
    const settings = { ...defaultSettings(odd), stream: true }
    expect(arrange(settings, odd)).toMatchObject({
      player: { x: 100, y: 0, width: 1280, height: 720 },
      panel: { x: 100, y: 720, width: 1280, height: 721 },
      stream: { x: 1380, y: 0, width: 1281, height: 720 },
    })
  })
})

describe('arrange, whole screen', () => {
  it('fills the screen with the Player; the Panel stands over its bottom half on demand', () => {
    expect(arrange(changed({ mode: 'whole-screen' }), DESK)).toEqual({
      mode: 'whole-screen',
      player: { x: 0, y: 0, width: 2560, height: 1440 },
      panel: { x: 0, y: 720, width: 2560, height: 720 },
      stream: null,
      streamOverPlayer: false,
      panelOnDemand: true,
    })
  })

  it('stands the Stream over the Player as a 16:9 corner picture, a quarter of it wide, top right', () => {
    const settings = changed({
      mode: 'whole-screen',
      wholeScreen: { screen: 'DP-0', style: 'cinema' },
      stream: true,
    })
    expect(arrange(settings, DESK)).toMatchObject({
      stream: { x: 6400, y: 0, width: 1280, height: 720 },
      streamOverPlayer: true,
    })
  })
})

describe('arrange, multi-screen', () => {
  it('fills each screen with its role', () => {
    const roles = { 'DP-2': 'player', 'DP-0': 'panel', 'HDMI-1': 'stream' } as const
    expect(
      arrange(changed({ mode: 'multi-screen', multiScreen: { roles }, stream: true }), DESK),
    ).toEqual({
      mode: 'multi-screen',
      player: { x: 0, y: 0, width: 2560, height: 1440 },
      panel: { x: 2560, y: 0, width: 5120, height: 1440 },
      stream: { x: 7680, y: 0, width: 2560, height: 1440 },
      streamOverPlayer: false,
      panelOnDemand: false,
    })
  })

  it('stands a Stream with no screen as a corner picture over the Player, and shows none while off', () => {
    expect(arrange(changed({ mode: 'multi-screen', stream: true }), DESK)).toMatchObject({
      stream: { x: 1920, y: 0, width: 640, height: 360 },
      streamOverPlayer: true,
    })
    const roles = { 'DP-2': 'player', 'DP-0': 'panel', 'HDMI-1': 'stream' } as const
    expect(
      arrange(changed({ mode: 'multi-screen', multiScreen: { roles } }), DESK)?.stream,
    ).toBeNull()
  })
})

describe('arrange, without the named screen', () => {
  it('is null', () => {
    expect(arrange(DEFAULTS, [])).toBeNull()
    expect(arrange(changed({ mode: 'whole-screen' }), [])).toBeNull()
    expect(arrange(changed({ mode: 'multi-screen' }), [screen('DP-2', 0)])).toBeNull()
  })
})
