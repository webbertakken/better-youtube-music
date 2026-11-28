import { describe, expect, it } from 'vitest'
import { TILES, parseMonitor, parseWindows, tileRect } from './layout.ts'

const LISTING = `Monitors: 3
 0: +*DP-0 5120/1200x1440/340+2560+0  DP-0
 1: +DP-2 2560/596x1440/335+0+0  DP-2
 2: +HDMI-1 2560/596x1440/335+7680+0  HDMI-1`

describe('parseMonitor', () => {
  it('finds a monitor by output name', () => {
    expect(parseMonitor(LISTING, 'DP-2')).toEqual({ x: 0, y: 0, width: 2560, height: 1440 })
    expect(parseMonitor(LISTING, 'HDMI-1')).toEqual({ x: 7680, y: 0, width: 2560, height: 1440 })
  })

  it('is null when the output is not connected', () => {
    expect(parseMonitor(LISTING, 'DP-4')).toBeNull()
  })
})

describe('tileRect', () => {
  it('gives video and camera a 1280×720 quarter each, and the queue the bottom half', () => {
    const wall = { x: 0, y: 0, width: 2560, height: 1440 }
    expect(TILES.map((tile) => tileRect(wall, tile))).toEqual([
      { x: 0, y: 0, width: 1280, height: 720 },
      { x: 1280, y: 0, width: 1280, height: 720 },
      { x: 0, y: 720, width: 2560, height: 720 },
    ])
  })

  it('offsets by the monitor’s origin and gives the odd pixel to the right and bottom', () => {
    const odd = { x: 100, y: 50, width: 1001, height: 501 }
    expect(tileRect(odd, 'camera')).toEqual({ x: 600, y: 50, width: 501, height: 250 })
    expect(tileRect(odd, 'queue')).toEqual({ x: 100, y: 300, width: 1001, height: 251 })
  })
})

describe('parseWindows', () => {
  it('reads id, class and title, dropping the host column', () => {
    const listing = [
      '0x09800003  0 com.github.th-ch.youtube-music.com.github.th-ch.youtube-music  PCWebber The Watcher | YouTube Music',
      '0x0a000001 -1 music-wall.Google-chrome  PCWebber Music wall · Queue',
      '0x0b000001  0 mpv.mpv  N/A Music wall · Camera',
      '0x0c000001  0 empty.Empty  PCWebber',
      'garbage',
    ].join('\n')
    expect(parseWindows(listing, 'PCWebber')).toEqual([
      {
        id: '0x09800003',
        wmClass: 'com.github.th-ch.youtube-music.com.github.th-ch.youtube-music',
        title: 'The Watcher | YouTube Music',
      },
      { id: '0x0a000001', wmClass: 'music-wall.Google-chrome', title: 'Music wall · Queue' },
      { id: '0x0b000001', wmClass: 'mpv.mpv', title: 'N/A Music wall · Camera' },
      { id: '0x0c000001', wmClass: 'empty.Empty', title: '' },
    ])
  })
})
