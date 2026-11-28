import { describe, expect, it } from 'vitest'
import { SCREENS } from '../test-data.ts'
import { type Desk, deskLayout } from './desk.ts'

const boxOf = (desk: Desk, name: string) =>
  desk.places.find((place) => place.screen.name === name)?.box

describe('deskLayout', () => {
  it('lays the screens out as they are arranged, as shares of the whole desk', () => {
    const desk = deskLayout(SCREENS)
    expect(desk.width).toBe(10_240)
    expect(desk.height).toBe(1_440)
    expect(boxOf(desk, 'DP-2')).toEqual({ left: 0, top: 0, width: 25, height: 100 })
    expect(boxOf(desk, 'DP-0')).toEqual({ left: 25, top: 0, width: 50, height: 100 })
    expect(boxOf(desk, 'HDMI-1')).toEqual({ left: 75, top: 0, width: 25, height: 100 })
  })

  it('takes screens stacked or offset, from their own corner', () => {
    const desk = deskLayout([
      { name: 'A', x: 0, y: 1080, width: 1920, height: 1080, primary: true },
      { name: 'B', x: 960, y: 0, width: 1920, height: 1080, primary: false },
    ])
    expect([desk.width, desk.height]).toEqual([2_880, 2_160])
    expect(boxOf(desk, 'B')).toEqual({
      left: 33.33333333333333,
      top: 0,
      width: 66.66666666666666,
      height: 50,
    })
  })

  it('is empty without screens', () => {
    expect(deskLayout([])).toEqual({ width: 0, height: 0, places: [] })
  })
})
