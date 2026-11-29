import { describe, expect, it } from 'vitest'
import { type Win32, createWindowsDesktop } from './windows.ts'

type FakeWindow = {
  title: string
  image: string | null
  visible: boolean
  style: number
  exStyle: number
  iconic: boolean
  zoomed: boolean
}

const WS_CAPTION = 0x00c00000
const WS_THICKFRAME = 0x00040000
const WS_VISIBLE = 0x10000000
const WS_EX_TOPMOST = 0x8

/** A Windows desktop as user32 sees it: windows by handle, the foreground, the cursor; every call recorded. */
const fakeWin32 = () => {
  const windows = new Map<number, FakeWindow>([
    [
      0x10,
      {
        title: '',
        image: 'C:\\Programs\\youtube-music\\YouTube Music.exe',
        visible: false,
        style: 0,
        exStyle: 0,
        iconic: false,
        zoomed: false,
      },
    ],
    [
      0x20,
      {
        title: 'Song | YouTube Music',
        image: 'C:\\Programs\\youtube-music\\YouTube Music.exe',
        visible: true,
        style: WS_VISIBLE | WS_CAPTION | WS_THICKFRAME,
        exStyle: 0,
        iconic: false,
        zoomed: true,
      },
    ],
    [
      0x30,
      {
        title: 'Better YouTube Music · Queue',
        image: 'C:\\Chrome\\chrome.exe',
        visible: true,
        style: WS_VISIBLE,
        exStyle: WS_EX_TOPMOST,
        iconic: true,
        zoomed: false,
      },
    ],
    [
      0x40,
      {
        title: 'Editor',
        image: null,
        visible: true,
        style: 0,
        exStyle: 0,
        iconic: false,
        zoomed: false,
      },
    ],
  ])
  const calls: string[] = []
  const state = {
    foreground: 0x40,
    acceptFocus: true,
    cursor: { x: 5, y: 6 } as { x: number; y: number } | null,
  }
  const window = (hwnd: number): FakeWindow => windows.get(hwnd) as FakeWindow
  const win32: Win32 = {
    monitors: () => [
      { device: '\\\\.\\DISPLAY2', x: 1920, y: 0, width: 2560, height: 1440, primary: false },
      { device: '\\\\.\\DISPLAY1', x: 0, y: 0, width: 1920, height: 1080, primary: true },
      { device: '\\\\.\\DISPLAY3', x: 0, y: -1080, width: 1920, height: 1080, primary: false },
    ],
    topWindows: () => [...windows.keys()],
    isVisible: (hwnd) => window(hwnd).visible,
    title: (hwnd) => window(hwnd).title,
    processImage: (hwnd) => window(hwnd).image,
    style: (hwnd) => window(hwnd).style,
    setStyle: (hwnd, style) => {
      calls.push(`setStyle 0x${hwnd.toString(16)} 0x${style.toString(16)}`)
      window(hwnd).style = style
    },
    exStyle: (hwnd) => window(hwnd).exStyle,
    isIconic: (hwnd) => window(hwnd).iconic,
    isZoomed: (hwnd) => window(hwnd).zoomed,
    showWindow: (hwnd, command) => {
      calls.push(`showWindow 0x${hwnd.toString(16)} ${command}`)
      return true
    },
    setWindowPos: (hwnd, after, x, y, width, height, flags) => {
      calls.push(
        `setWindowPos 0x${hwnd.toString(16)} ${after} ${x},${y},${width},${height} 0x${flags.toString(16)}`,
      )
      return true
    },
    foreground: () => state.foreground,
    setForeground: (hwnd) => {
      calls.push(`setForeground 0x${hwnd.toString(16)}`)
      if (state.acceptFocus) state.foreground = hwnd
      return state.acceptFocus
    },
    cursor: () => state.cursor,
    allowForegroundToAny: () => {
      calls.push('allowForegroundToAny')
      return state.acceptFocus
    },
    windowRect: () => ({ x: 0, y: 0, width: 0, height: 0 }),
  }
  const logs: unknown[] = []
  const desktop = createWindowsDesktop(win32, (event, fields) => logs.push([event, fields]))
  return { desktop, calls, state, logs }
}

describe('createWindowsDesktop (architecture.md, Platforms: windows)', () => {
  it('lists the monitors left to right, then top to bottom, named by their device', async () => {
    const { desktop } = fakeWin32()
    expect(desktop.name).toBe('windows')
    expect(desktop.placement).toBe('automatic')
    expect(await desktop.listScreens()).toEqual([
      { name: 'DISPLAY3', x: 0, y: -1080, width: 1920, height: 1080, primary: false },
      { name: 'DISPLAY1', x: 0, y: 0, width: 1920, height: 1080, primary: true },
      { name: 'DISPLAY2', x: 1920, y: 0, width: 2560, height: 1440, primary: false },
    ])
  })

  it('finds the Player as the visible window of Pear’s process, and the Panel by its title', async () => {
    const { desktop } = fakeWin32()
    expect(await desktop.findWindow('player')).toBe('0x20')
    expect(await desktop.findWindow('panel')).toBe('0x30')
  })

  it('finds neither when they are not open', async () => {
    const { desktop } = createEmpty()
    expect(await desktop.findWindow('player')).toBeNull()
    expect(await desktop.findWindow('panel')).toBeNull()
  })

  it('places a window restored without activation, without caption or frame, at exactly its area', async () => {
    const { desktop, calls } = fakeWin32()
    await desktop.placeWindow('0x20', { x: 0, y: 720, width: 1280, height: 720 })
    expect(calls).toEqual([
      'showWindow 0x20 4',
      `setStyle 0x20 0x${WS_VISIBLE.toString(16)}`,
      'setWindowPos 0x20 0 0,720,1280,720 0x34',
    ])
    calls.length = 0
    await desktop.placeWindow('0x40', { x: 1, y: 2, width: 3, height: 4 })
    expect(calls).toEqual(['setStyle 0x40 0x0', 'setWindowPos 0x40 0 1,2,3,4 0x34'])
  })

  it('stacks above as topmost, below as the bottom, normal as not topmost, never activating', async () => {
    const { desktop, calls } = fakeWin32()
    await desktop.stackWindow('0x30', 'above')
    await desktop.stackWindow('0x30', 'below')
    await desktop.stackWindow('0x30', 'normal')
    expect(calls).toEqual([
      'setWindowPos 0x30 -1 0,0,0,0 0x13',
      'setWindowPos 0x30 -2 0,0,0,0 0x13',
      'setWindowPos 0x30 1 0,0,0,0 0x13',
      'setWindowPos 0x30 -2 0,0,0,0 0x13',
    ])
  })

  it('reads a topmost window as above, any other as normal', async () => {
    const { desktop } = fakeWin32()
    expect(await desktop.readStacking('0x30')).toBe('above')
    expect(await desktop.readStacking('0x20')).toBe('normal')
  })

  it('tells and undoes minimised without moving the focus', async () => {
    const { desktop, calls, state } = fakeWin32()
    expect(await desktop.isMinimised('0x30')).toBe(true)
    expect(await desktop.isMinimised('0x20')).toBe(false)
    await desktop.unminimiseWindow('0x30')
    expect(calls).toEqual(['showWindow 0x30 4'])
    expect(state.foreground).toBe(0x40)
  })

  it('reads and gives the focus, logging a refusal', async () => {
    const { desktop, state, logs } = fakeWin32()
    expect(await desktop.activeWindow()).toBe('0x40')
    await desktop.focusWindow('0x30')
    expect(await desktop.activeWindow()).toBe('0x30')
    state.acceptFocus = false
    await desktop.focusWindow('0x20')
    expect(logs).toEqual([['desktop.focus.refused', { window: '0x20' }]])
    state.foreground = 0
    expect(await desktop.activeWindow()).toBeNull()
  })

  it('lends the right to take the foreground to any program, logging a refusal', async () => {
    const { desktop, calls, state, logs } = fakeWin32()
    await desktop.lendFocus()
    expect(calls).toEqual(['allowForegroundToAny'])
    state.acceptFocus = false
    await desktop.lendFocus()
    expect(logs).toEqual([['desktop.focus.lend.refused', {}]])
  })

  it('compares ids by value, and reads the pointer', async () => {
    const { desktop, state } = fakeWin32()
    expect(desktop.isSameWindow('0x030', '0x30')).toBe(true)
    expect(desktop.isSameWindow('0x30', '0x31')).toBe(false)
    expect(await desktop.readPointer()).toEqual({ x: 5, y: 6 })
    state.cursor = null
    expect(await desktop.readPointer()).toBeNull()
  })
})

const createEmpty = () => {
  const empty: Win32 = {
    monitors: () => [],
    topWindows: () => [],
    isVisible: () => false,
    title: () => '',
    processImage: () => null,
    style: () => 0,
    setStyle: () => undefined,
    exStyle: () => 0,
    isIconic: () => false,
    isZoomed: () => false,
    showWindow: () => true,
    setWindowPos: () => true,
    foreground: () => 0,
    setForeground: () => false,
    cursor: () => null,
    allowForegroundToAny: () => false,
    windowRect: () => null,
  }
  return { desktop: createWindowsDesktop(empty, () => undefined) }
}
