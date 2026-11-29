import { describe, expect, it } from 'vitest'
import { MANUAL_DESKTOP, type Run, createX11Desktop } from '@better-youtube-music/desktop'
import { createPearWindow } from './pear-window.ts'

const desktop = (listing: string) => {
  const runs: string[] = []
  const run: Run = async (command, args) => {
    runs.push([command, ...args].join(' '))
    return { code: 0, stdout: command === 'wmctrl' && args[0] === '-lx' ? listing : '', stderr: '' }
  }
  return { run, runs }
}

const AREA = { x: 0, y: 720, width: 1668, height: 720 }

describe('createPearWindow', () => {
  it('moves Pear’s window onto the area and raises it', async () => {
    const { run, runs } = desktop(
      '0x07  0 com.github.th-ch.youtube-music.com.github.th-ch.youtube-music  host Sign in',
    )
    expect(await createPearWindow(createX11Desktop(run, 'host')).showAt(AREA)).toBe(true)
    expect(runs.slice(1)).toEqual([
      'wmctrl -i -r 0x07 -b remove,maximized_vert,maximized_horz',
      'wmctrl -i -r 0x07 -b remove,fullscreen',
      'xprop -id 0x07 -f _MOTIF_WM_HINTS 32c -set _MOTIF_WM_HINTS 2, 0, 0, 0, 0',
      'wmctrl -i -r 0x07 -e 0,0,720,1668,720',
      'wmctrl -i -a 0x07',
    ])
  })

  it('says when Pear has no window', async () => {
    const { run, runs } = desktop('0x08  0 mpv.mpv  host A video')
    expect(await createPearWindow(createX11Desktop(run, 'host')).showAt(AREA)).toBe(false)
    expect(runs).toEqual(['wmctrl -lx'])
  })

  it('leaves Pear’s window alone where windows are placed by hand', async () => {
    expect(await createPearWindow(MANUAL_DESKTOP).showAt(AREA)).toBe(false)
  })
})
