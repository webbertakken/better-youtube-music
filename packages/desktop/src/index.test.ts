import { describe, expect, it } from 'vitest'
import {
  isPearWindow,
  listWindows,
  parseWindows,
  placeWindow,
  raiseWindow,
  isMinimised,
  isSameWindow,
  readActiveWindow,
  readPointer,
  readStacking,
  unminimiseWindow,
  stackWindow,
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
      '0x0b000001  0 mpv.mpv  N/A Better YouTube Music · Stream',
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
      { id: '0x0b000001', wmClass: 'mpv.mpv', title: 'N/A Better YouTube Music · Stream' },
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

const state = (atoms: string) => recorder(`_NET_WM_STATE(ATOM) = ${atoms}`).run

describe('stacking', () => {
  it('stacks a window above or below the others, or back among them, without focusing it', async () => {
    const { run, runs } = recorder()
    await stackWindow(run, '0x1', 'above')
    await stackWindow(run, '0x1', 'below')
    await stackWindow(run, '0x1', 'normal')
    expect(runs).toEqual([
      'wmctrl -i -r 0x1 -b remove,below',
      'wmctrl -i -r 0x1 -b add,above',
      'wmctrl -i -r 0x1 -b remove,above',
      'wmctrl -i -r 0x1 -b add,below',
      'wmctrl -i -r 0x1 -b remove,above,below',
    ])
  })

  it('reads how a window is stacked', async () => {
    expect(await readStacking(state('_NET_WM_STATE_ABOVE, _NET_WM_STATE_FOCUSED'), '0x1')).toBe(
      'above',
    )
    expect(await readStacking(state('_NET_WM_STATE_BELOW'), '0x1')).toBe('below')
    expect(await readStacking(state(''), '0x1')).toBe('normal')
  })
})

describe('readPointer', () => {
  it('reads where the pointer is, or null when xdotool says nothing', async () => {
    const { run, runs } = recorder('X=120\nY=-4\nSCREEN=0\nWINDOW=1\n')
    expect(await readPointer(run)).toEqual({ x: 120, y: -4 })
    expect(runs).toEqual(['xdotool getmouselocation --shell'])
    expect(await readPointer(recorder('X=1\n').run)).toBeNull()
  })
})

const NO_FOCUS: Run = async () => ({ code: 1, stdout: '', stderr: 'no window' })

describe('readActiveWindow', () => {
  it('reads the focused window as wmctrl names it, or null when none has focus', async () => {
    const { run, runs } = recorder('44040195\n')
    expect(await readActiveWindow(run)).toBe('0x02a00003')
    expect(runs).toEqual(['xdotool getactivewindow'])
    expect(await readActiveWindow(NO_FOCUS)).toBeNull()
    expect(await readActiveWindow(recorder('\n').run)).toBeNull()
  })
})

describe('isSameWindow', () => {
  it('compares ids by value, whatever their padding', () => {
    expect(isSameWindow('0x2a00003', '0x02a00003')).toBe(true)
    expect(isSameWindow('0x2a00003', '0x2a00004')).toBe(false)
  })
})

describe('isMinimised', () => {
  it('reads the hidden state the window manager gives a minimised window', async () => {
    expect(
      await isMinimised(recorder('_NET_WM_STATE(ATOM) = _NET_WM_STATE_HIDDEN').run, '0x1'),
    ).toBe(true)
    expect(
      await isMinimised(recorder('_NET_WM_STATE(ATOM) = _NET_WM_STATE_ABOVE').run, '0x1'),
    ).toBe(false)
  })
})

describe('unminimiseWindow', () => {
  it('activates the window, then gives the focus back to the window that held it', async () => {
    const { run, runs } = recorder('44040195\n')
    await unminimiseWindow(run, '0x09800003')
    expect(runs).toEqual([
      'xdotool getactivewindow',
      'wmctrl -i -a 0x09800003',
      'wmctrl -i -a 0x02a00003',
    ])
  })

  it('keeps the focus on the window when it held it, or nobody did', async () => {
    const same = recorder('44040195\n')
    await unminimiseWindow(same.run, '0x2a00003')
    expect(same.runs).toEqual(['xdotool getactivewindow', 'wmctrl -i -a 0x2a00003'])
    const nobody: string[] = []
    await unminimiseWindow(async (command, args) => {
      nobody.push([command, ...args].join(' '))
      return { code: 1, stdout: '', stderr: '' }
    }, '0x1')
    expect(nobody).toEqual(['xdotool getactivewindow', 'wmctrl -i -a 0x1'])
  })
})
