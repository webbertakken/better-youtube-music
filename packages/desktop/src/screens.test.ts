import { describe, expect, it } from 'vitest'
import { parseScreens } from './screens.ts'

const LISTING = `Monitors: 3
 0: +*DP-0 5120/1200x1440/340+2560+0  DP-0
 1: +HDMI-1 2560/596x1440/335+7680+0  HDMI-1
 2: +DP-2 2560/596x1440/335+0+0  DP-2`

describe('parseScreens', () => {
  it('reads every connected screen with its size, position and whether it is primary, left to right', () => {
    expect(parseScreens(LISTING)).toEqual([
      { name: 'DP-2', x: 0, y: 0, width: 2560, height: 1440, primary: false },
      { name: 'DP-0', x: 2560, y: 0, width: 5120, height: 1440, primary: true },
      { name: 'HDMI-1', x: 7680, y: 0, width: 2560, height: 1440, primary: false },
    ])
  })

  it('puts a screen above another first', () => {
    const stacked = ` 0: +A 1920/1x1080/1+0+1080  A\n 1: +B 1920/1x1080/1+0+0  B`
    expect(parseScreens(stacked).map((each) => each.name)).toEqual(['B', 'A'])
  })

  it('reads no screens from an empty or failed listing', () => {
    expect(parseScreens('')).toEqual([])
    expect(parseScreens('Monitors: 0\n')).toEqual([])
  })
})
