/**
 * The Windows desktop adapter, end to end, against real user32: Windows only (the CI's `windows-latest` job).
 *
 *   node scripts/windows-desktop-e2e.ts          the checks
 *   node scripts/windows-desktop-e2e.ts --list   every visible window: its title and its process, then exit
 *   node scripts/windows-desktop-e2e.ts --press-panel-key   presses Ctrl+Alt+M, as the operator would, then exit
 *
 * Opens a Chrome app window titled like the Panel, then finds, places, stacks, minimises and restores it through
 * `createWindowsDesktop`, reading each result back from user32. Every check prints `ok` or `FAILED`; any failure
 * exits 1. Chrome is closed at the end, whatever happened.
 */
import koffi from 'koffi'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { PANEL_WINDOW_TITLE, type ScreenArea } from '@better-youtube-music/contracts'
import { createWindowsDesktop } from '../packages/desktop/src/windows.ts'
import { loadWin32 } from '../packages/desktop/src/windows-user32.ts'
import { programCandidates } from '../packages/platform/src/index.ts'

const WINDOW_TIMEOUT_MS = 20_000
const SETTLE_MS = 500
const SW_MINIMIZE = 6
const AREA: ScreenArea = { x: 100, y: 80, width: 640, height: 360 }

let failures = 0
const check = (name: string, passed: boolean, detail: unknown = ''): void => {
  if (!passed) failures += 1
  console.log(`[e2e] ${name} ${passed ? 'ok' : 'FAILED'} ${JSON.stringify(detail)}`)
}
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

if (process.platform !== 'win32') {
  console.log('[e2e] skipped: Windows only')
  process.exit(0)
}

const win32 = loadWin32()
const desktop = createWindowsDesktop(win32, (event, fields) =>
  console.log(`[e2e] ${event} ${JSON.stringify(fields ?? {})}`),
)

/** Every visible top-level window, its title and its process. */
const visibleWindows = () =>
  win32
    .topWindows()
    .filter((hwnd) => win32.isVisible(hwnd))
    .map((hwnd) => ({ hwnd, title: win32.title(hwnd), image: win32.processImage(hwnd) }))

/** Ctrl+Alt+M down, then up: the Panel key, as a keyboard sends it (the app itself never sends keys). */
const pressPanelKey = (): void => {
  const keybdEvent = koffi
    .load('user32.dll')
    .func('void __stdcall keybd_event(uint8 key, uint8 scan, uint32 flags, uintptr extra)')
  const KEY_UP = 0x2
  const keys = [0x11, 0x12, 0x4d] // Ctrl, Alt, M
  keys.forEach((key) => keybdEvent(key, 0, 0, 0))
  keys.toReversed().forEach((key) => keybdEvent(key, 0, KEY_UP, 0))
}

if (process.argv.includes('--press-panel-key')) {
  pressPanelKey()
  console.log('[e2e] pressed Ctrl+Alt+M')
  process.exit(0)
}

if (process.argv.includes('--list')) {
  visibleWindows().forEach((window) => console.log(`[e2e] window ${JSON.stringify(window)}`))
  process.exit(0)
}

const screens = await desktop.listScreens()
check('screens', screens.length > 0, screens)

const chrome = programCandidates({ os: 'win32', home: homedir(), env: process.env }, 'chrome').find(
  (path) => existsSync(path),
)
if (chrome === undefined) {
  check('chrome found', false)
  process.exit(1)
}
const page = `data:text/html;charset=utf-8,<title>${encodeURIComponent(PANEL_WINDOW_TITLE)}</title><body style="background:%23123">`
const browser = spawn(
  chrome,
  [
    `--user-data-dir=${mkdtempSync(join(tmpdir(), 'bym-e2e-'))}`,
    '--no-first-run',
    '--no-default-browser-check',
    `--app=${page}`,
  ],
  { stdio: 'ignore' },
)

try {
  let id: string | null = null
  for (let waited = 0; id === null && waited < WINDOW_TIMEOUT_MS; waited += SETTLE_MS) {
    await sleep(SETTLE_MS)
    id = await desktop.findWindow('panel')
  }
  check('panel window found', id !== null, id)
  if (id === null) {
    // What the desktop holds instead: every visible top-level window, its title and its process.
    console.log(`[e2e] visible windows ${JSON.stringify(visibleWindows())}`)
    console.log(`[e2e] chrome ${chrome} exited ${String(browser.exitCode)}`)
    throw new Error('no window')
  }
  const hwnd = Number.parseInt(id, 16)

  await desktop.placeWindow(id, AREA)
  await sleep(SETTLE_MS)
  const placed = win32.windowRect(hwnd)
  check('placed exactly', JSON.stringify(placed) === JSON.stringify(AREA), placed)

  await desktop.stackWindow(id, 'above')
  check('stacked above', (await desktop.readStacking(id)) === 'above')
  await desktop.stackWindow(id, 'below')
  check('stacked below reads normal', (await desktop.readStacking(id)) === 'normal')
  await desktop.stackWindow(id, 'normal')

  win32.showWindow(hwnd, SW_MINIMIZE)
  await sleep(SETTLE_MS)
  check('minimised', await desktop.isMinimised(id))
  const focusBefore = await desktop.activeWindow()
  await desktop.unminimiseWindow(id)
  await sleep(SETTLE_MS)
  check('unminimised', !(await desktop.isMinimised(id)))
  check('focus kept on unminimise', (await desktop.activeWindow()) === focusBefore, {
    focusBefore,
  })
  check(
    'restored where it was placed',
    JSON.stringify(win32.windowRect(hwnd)) === JSON.stringify(AREA),
  )

  const pointer = await desktop.readPointer()
  check('pointer read', pointer !== null, pointer)
} catch (error) {
  check('run', false, String(error))
} finally {
  browser.kill()
}

console.log(failures === 0 ? '[e2e] passed' : `[e2e] ${failures} failed`)
process.exit(failures === 0 ? 0 : 1)
