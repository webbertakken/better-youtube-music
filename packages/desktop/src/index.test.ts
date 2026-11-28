import { describe, expect, it } from 'vitest'
import {
  isPearWindow,
  listWindows,
  parseWindows,
  placeWindow,
  raiseWindow,
  type Run,
} from './index.ts'

const recorder = (stdout = '') => {
  const runs: string[] = []
  const run: Run = async (command, args) => {
    runs.push([command, ...args].join(' '))
    return { code: 0, stdout, stderr: '' }
  }
  return { run, runs }
}

describe('parseWindows', () => {
  it('reads id, class and title, dropping the host column', () => {
    const listing = [
      '0x09800003  0 com.github.th-ch.youtube-music.com.github.th-ch.youtube-music  PCWebber The Watcher | YouTube Music',
      '0x0a000001 -1 better-youtube-music.Google-chrome  PCWebber Better YouTube Music · Queue',
      '0x0b000001  0 mpv.mpv  N/A Better YouTube Music · Camera',
      '0x0c000001  0 empty.Empty  PCWebber',
      'garbage',
    ].join('\n')
    expect(parseWindows(listing, 'PCWebber')).toEqual([
      {
        id: '0x09800003',
        wmClass: 'com.github.th-ch.youtube-music.com.github.th-ch.youtube-music',
        title: 'The Watcher | YouTube Music',
      },
      {
        id: '0x0a000001',
        wmClass: 'better-youtube-music.Google-chrome',
        title: 'Better YouTube Music · Queue',
      },
      { id: '0x0b000001', wmClass: 'mpv.mpv', title: 'N/A Better YouTube Music · Camera' },
      { id: '0x0c000001', wmClass: 'empty.Empty', title: '' },
    ])
  })
})

describe('isPearWindow', () => {
  it('knows Pear by its window class', () => {
    expect(isPearWindow({ id: '1', wmClass: 'com.github.th-ch.youtube-music.x', title: '' })).toBe(
      true,
    )
    expect(isPearWindow({ id: '2', wmClass: 'mpv.mpv', title: 'YouTube' })).toBe(false)
  })
})

describe('desktop calls', () => {
  it('lists windows with wmctrl', async () => {
    const { run } = recorder('0x01  0 a.b  host Title')
    expect(await listWindows(run, 'host')).toEqual([{ id: '0x01', wmClass: 'a.b', title: 'Title' }])
  })

  it('places a window unmaximised, undecorated and exact, and raises one', async () => {
    const { run, runs } = recorder()
    await placeWindow(run, '0x01', { x: 0, y: 720, width: 1668, height: 720 })
    await raiseWindow(run, '0x01')
    expect(runs).toEqual([
      'wmctrl -i -r 0x01 -b remove,maximized_vert,maximized_horz',
      'wmctrl -i -r 0x01 -b remove,fullscreen',
      'xprop -id 0x01 -f _MOTIF_WM_HINTS 32c -set _MOTIF_WM_HINTS 2, 0, 0, 0, 0',
      'wmctrl -i -r 0x01 -e 0,0,720,1668,720',
      'wmctrl -i -a 0x01',
    ])
  })
})
