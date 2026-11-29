import { describe, expect, it } from 'vitest'
import {
  type ControlledDesktop,
  MANUAL_DESKTOP,
  createX11Desktop,
} from '@better-youtube-music/desktop'
import { defaultSettings, settingsText } from '@better-youtube-music/layout'
import {
  BRIDGE_PROCESS,
  PEAR_START_TIMEOUT_MS,
  WINDOW_TIMEOUT_MS,
  configurePearStep,
  ensureBridgeStep,
  ensureClientId,
  findProgram,
  isPearRunning,
  layoutStep,
  panelByHandStep,
  shortcutStep,
  restore,
  roleStep,
  startPearStep,
} from './restore.ts'
import type { CommandResult, System } from './system.ts'

const MONITORS = ' 1: +DP-2 2560/596x1440/335+0+0  DP-2'
const PEAR_WINDOW =
  '0x01  0 com.github.th-ch.youtube-music.com.github.th-ch.youtube-music  host The Watcher'

type Fake = { -readonly [K in keyof System]: System[K] } & {
  files: Map<string, string>
  modes: Map<string, number>
  runs: string[]
  spawned: string[][]
  windows: string[]
  pm2: unknown[]
  pearUp: boolean
  devtoolsUp: boolean
  pearRunning: boolean
  bridgeUp: boolean
  failCommand: Map<string, CommandResult>
  /** Windows that appear once something is spawned. */
  onSpawn: (command: string, args: readonly string[]) => void
  slept: number
}

const fake = (overrides: Partial<Fake> = {}): Fake => {
  const system: Fake = {
    platform: { os: 'linux', home: '/home/w', env: { PATH: '/usr/bin' } },
    // Through `system.run` as it stands when called: a test may swap it.
    desktop: createX11Desktop((command, args) => system.run(command, args), 'host'),
    nodePath: '/bin/node',
    repoRoot: '/repo',
    files: new Map([
      ['/home/w/.config/better-youtube-music/pear-client-id', 'better-youtube-music-id\n'],
      ['/repo/apps/panels/dist/index.html', '<html>'],
      ['/home/w/.local/bin/pear-desktop', 'bin'],
      ['/usr/bin/google-chrome', 'bin'],
    ]),
    modes: new Map(),
    runs: [],
    spawned: [],
    windows: [PEAR_WINDOW],
    pm2: [{ name: BRIDGE_PROCESS, pm2_env: { status: 'online' } }],
    pearUp: true,
    devtoolsUp: true,
    pearRunning: true,
    bridgeUp: true,
    failCommand: new Map(),
    slept: 0,
    onSpawn: (command, args) => {
      if (command.endsWith('google-chrome')) {
        const tile = String(args.at(-1)).split('#/')[1]
        system.windows.push(
          `0x0${tile?.length}  0 better-youtube-music.Google-chrome  host Better YouTube Music · Queue`,
        )
      }
      if (command.endsWith('pear-desktop')) {
        system.pearRunning = true
        system.pearUp = true
      }
    },
    run: async (command, args) => {
      const line = [command, ...args].join(' ')
      system.runs.push(line)
      const failure = system.failCommand.get(command)
      if (failure !== undefined) return failure
      if (command === 'pgrep') return { code: system.pearRunning ? 0 : 1, stdout: '', stderr: '' }
      if (command === 'wmctrl' && args[0] === '-lx')
        return { code: 0, stdout: system.windows.join('\n'), stderr: '' }
      if (command === 'xrandr') return { code: 0, stdout: MONITORS, stderr: '' }
      if (command === 'pm2' && args[0] === 'jlist')
        return { code: 0, stdout: JSON.stringify(system.pm2), stderr: '' }
      return { code: 0, stdout: '', stderr: '' }
    },
    spawnDetached: (command, args) => {
      system.spawned.push([command, ...args])
      system.onSpawn(command, args)
    },
    readText: async (path) => system.files.get(path) ?? null,
    writeText: async (path, text, mode) => {
      system.files.set(path, text)
      system.modes.set(path, mode)
    },
    exists: async (path) => system.files.has(path),
    randomHex: (bytes) => 'f'.repeat(bytes * 2),
    sleep: async (ms) => {
      system.slept += ms
    },
    answers: async (url) =>
      url.includes(':26538')
        ? system.pearUp
        : url.includes(':26541')
          ? system.devtoolsUp
          : system.bridgeUp,
    getText: async () => null,
    post: async () => null,
    ...overrides,
  }
  return system
}

/** The fake's own X11 desktop, as `restore` takes it when the platform places windows. */
const controlled = (system: Fake): ControlledDesktop => system.desktop as ControlledDesktop

const TOP_LEFT = { x: 0, y: 0, width: 1280, height: 720 }
const BOTTOM_LEFT = { x: 0, y: 720, width: 1280, height: 720 }
const SETTINGS_FILE = '/home/w/.config/better-youtube-music/settings.json'

describe('ensureClientId', () => {
  it('keeps an existing id', async () => {
    expect(await ensureClientId(fake())).toEqual({
      outcome: { step: 'client-id', ok: true, detail: 'present' },
      clientId: 'better-youtube-music-id',
    })
  })

  it('creates a private random id when there is none', async () => {
    const system = fake()
    system.files.delete('/home/w/.config/better-youtube-music/pear-client-id')
    const { clientId, outcome } = await ensureClientId(system)
    expect(outcome.detail).toBe('created')
    expect(clientId).toBe(`better-youtube-music-${'f'.repeat(48)}`)
    expect(system.modes.get('/home/w/.config/better-youtube-music/pear-client-id')).toBe(0o600)
  })
})

describe('configurePearStep', () => {
  const PEAR_CONFIG = '/home/w/.config/YouTube Music/config.json'

  it('writes the config while Pear is stopped, privately', async () => {
    const system = fake({ pearRunning: false })
    expect(await configurePearStep(system, 'better-youtube-music-id')).toMatchObject({
      ok: true,
      detail: 'written',
    })
    const written = JSON.parse(system.files.get(PEAR_CONFIG) ?? '')
    expect(written.plugins['api-server'].authorizedClients).toEqual(['better-youtube-music-id'])
    expect(written.options.themes).toEqual(['/repo/assets/cinema.css'])
    expect(system.modes.get(PEAR_CONFIG)).toBe(0o600)
  })

  it('does nothing when the config already holds every wish', async () => {
    const system = fake({ pearRunning: false })
    await configurePearStep(system, 'better-youtube-music-id')
    expect(await configurePearStep(system, 'better-youtube-music-id')).toMatchObject({
      ok: true,
      detail: 'already configured',
    })
  })

  it('never writes while Pear runs, which would lose the edit, and says how to apply it', async () => {
    const system = fake({ pearRunning: true })
    system.files.set(PEAR_CONFIG, '{}')
    expect(await configurePearStep(system, 'better-youtube-music-id')).toEqual({
      step: 'pear-config',
      ok: false,
      detail: 'Pear is running with an older config: quit Pear, then restore again',
    })
    expect(system.files.get(PEAR_CONFIG)).toBe('{}')
  })

  it('refuses a config that is not JSON', async () => {
    const system = fake()
    system.files.set(PEAR_CONFIG, '{')
    expect(await configurePearStep(system, 'id')).toMatchObject({
      ok: false,
      detail: `${PEAR_CONFIG} is not JSON; fix or delete it`,
    })
  })
})

describe('startPearStep', () => {
  it('leaves a running Pear alone', async () => {
    const system = fake()
    expect(await startPearStep(system)).toMatchObject({ ok: true, detail: 'running' })
    expect(system.spawned).toEqual([])
  })

  it('says how to fix a Pear that runs without its DevTools port', async () => {
    expect(await startPearStep(fake({ devtoolsUp: false }))).toEqual({
      step: 'pear',
      ok: false,
      detail:
        'Pear runs without its DevTools port, so playlists are out of reach: quit Pear, then restore again',
    })
  })

  it('starts Pear and waits for its API', async () => {
    const system = fake({ pearUp: false, pearRunning: false })
    expect(await startPearStep(system)).toMatchObject({ ok: true, detail: 'started' })
    expect(system.spawned).toEqual([
      [
        '/home/w/.local/bin/pear-desktop',
        '--remote-debugging-port=26541',
        '--remote-debugging-address=127.0.0.1',
      ],
    ])
  })

  it('waits for a Pear that is still starting, without starting another', async () => {
    const system = fake({ pearUp: false, pearRunning: true })
    let polls = 0
    system.answers = async () => ++polls > 3
    expect(await startPearStep(system)).toMatchObject({ ok: true, detail: 'started' })
    expect(system.spawned).toEqual([])
  })

  it('fails when Pear is not installed, or never answers', async () => {
    const missing = fake({ pearUp: false, pearRunning: false })
    missing.files.delete('/home/w/.local/bin/pear-desktop')
    expect(await startPearStep(missing)).toMatchObject({
      ok: false,
      detail:
        'Pear is not at /home/w/.local/bin/pear-desktop: install it, or set BETTER_YOUTUBE_MUSIC_PEAR to its program',
    })
    const silent = fake({ pearUp: false, pearRunning: true })
    expect(await startPearStep(silent)).toMatchObject({
      ok: false,
      detail: "Pear's API did not answer within 30 s",
    })
    expect(silent.slept).toBeGreaterThanOrEqual(PEAR_START_TIMEOUT_MS)
  })
})

describe('ensureBridgeStep', () => {
  it('leaves an online bridge alone', async () => {
    expect(await ensureBridgeStep(fake())).toMatchObject({ ok: true, detail: 'online' })
  })

  it('builds missing panels, starts an unknown bridge with this node, and saves PM2', async () => {
    const system = fake({ pm2: [] })
    system.files.delete('/repo/apps/panels/dist/index.html')
    expect(await ensureBridgeStep(system)).toMatchObject({ ok: true, detail: 'started' })
    expect(system.runs).toContain('yarn build')
    expect(system.runs).toContain(
      'pm2 start /repo/apps/bridge/src/main.ts --name better-youtube-music-bridge --cwd /repo --interpreter /bin/node --max-memory-restart 512M',
    )
    expect(system.runs).toContain('pm2 save')
  })

  it('reads the list after the banner a first pm2 call prints while it spawns its daemon', async () => {
    const system = fake()
    const run = system.run
    system.run = async (command, args, cwd) =>
      command === 'pm2' && args[0] === 'jlist'
        ? {
            code: 0,
            stdout: `[PM2] Spawning PM2 daemon with pm2_home=C:\\pm2\n[PM2] PM2 Successfully daemonized\n${JSON.stringify(system.pm2)}\n`,
            stderr: '',
          }
        : run(command, args, cwd)
    expect(await ensureBridgeStep(system)).toMatchObject({ ok: true, detail: 'online' })
  })

  it('restarts a stopped bridge', async () => {
    const system = fake({
      pm2: [{ name: BRIDGE_PROCESS, pm2_env: { status: 'stopped' } }, { name: 'other' }],
    })
    expect(await ensureBridgeStep(system)).toMatchObject({ ok: true, detail: 'restarted' })
    expect(system.runs).toContain('pm2 restart better-youtube-music-bridge')
  })

  it('fails with the reason when building, listing, starting or answering fails', async () => {
    const build = fake()
    build.files.delete('/repo/apps/panels/dist/index.html')
    build.failCommand.set('yarn', { code: 1, stdout: '', stderr: 'boom\n' })
    expect(await ensureBridgeStep(build)).toMatchObject({
      ok: false,
      detail: 'building the panels failed: boom',
    })

    const listing = fake()
    listing.failCommand.set('pm2', {
      code: 1,
      stdout: '{"error":"not a list"}\nnot json',
      stderr: ' no daemon \n',
    })
    expect(await ensureBridgeStep(listing)).toMatchObject({
      ok: false,
      detail: 'pm2 jlist did not answer JSON (exit 1): no daemon',
    })

    const start = fake({ pm2: [] })
    const run = start.run
    start.run = async (command, args, cwd) =>
      command === 'pm2' && args[0] === 'start'
        ? { code: 1, stdout: '', stderr: 'nope' }
        : run(command, args, cwd)
    expect(await ensureBridgeStep(start)).toMatchObject({
      ok: false,
      detail: 'pm2 start failed: nope',
    })

    const silent = fake({ pm2: [], bridgeUp: false })
    expect(await ensureBridgeStep(silent)).toMatchObject({
      ok: false,
      detail: 'the bridge did not answer; see ~/.pm2/logs/better-youtube-music-bridge-error.log',
    })
  })
})

describe('roleStep', () => {
  it('places an existing window: unmaximised, undecorated, exact', async () => {
    const system = fake()
    expect(await roleStep(system, controlled(system), 'player', TOP_LEFT)).toMatchObject({
      ok: true,
      detail: 'placed at 1280×720+0+0',
    })
    expect(system.runs.filter((line) => !line.startsWith('wmctrl -lx'))).toEqual([
      'wmctrl -i -r 0x01 -b remove,maximized_vert,maximized_horz',
      'wmctrl -i -r 0x01 -b remove,fullscreen',
      'xprop -id 0x01 -f _MOTIF_WM_HINTS 32c -set _MOTIF_WM_HINTS 2, 0, 0, 0, 0',
      'wmctrl -i -r 0x01 -e 0,0,0,1280,720',
      'xprop -id 0x01 _NET_WM_STATE',
      'wmctrl -i -r 0x01 -b remove,above,below',
    ])
  })

  it('brings a minimised window back, handing the focus back to the window that held it', async () => {
    const system = fake()
    system.failCommand.set('xprop', {
      code: 0,
      stdout: '_NET_WM_STATE(ATOM) = _NET_WM_STATE_HIDDEN',
      stderr: '',
    })
    system.failCommand.set('xdotool', { code: 0, stdout: '44040195\n', stderr: '' })
    expect(await roleStep(system, controlled(system), 'player', TOP_LEFT)).toMatchObject({
      ok: true,
      detail: 'placed at 1280×720+0+0, unminimised',
    })
    expect(system.runs).toEqual(
      expect.arrayContaining(['wmctrl -i -a 0x01', 'wmctrl -i -a 0x02a00003']),
    )
  })

  it('stacks a window below or above the others, and says so', async () => {
    const system = fake()
    expect(await roleStep(system, controlled(system), 'player', TOP_LEFT, 'below')).toMatchObject({
      ok: true,
      detail: 'placed at 1280×720+0+0, stacked below',
    })
    expect(system.runs.slice(-2)).toEqual([
      'wmctrl -i -r 0x01 -b remove,above',
      'wmctrl -i -r 0x01 -b add,below',
    ])
  })

  it('waits for Pear’s window, which maps a moment after its API answers', async () => {
    const system = fake({ windows: [] })
    system.sleep = async () => {
      system.windows = [PEAR_WINDOW]
    }
    expect(await roleStep(system, controlled(system), 'player', TOP_LEFT)).toMatchObject({
      ok: true,
    })
    expect(system.spawned).toEqual([])
  })

  it('opens a missing panel as a Chrome app window from its own profile, then places it', async () => {
    const system = fake()
    expect(await roleStep(system, controlled(system), 'panel', BOTTOM_LEFT)).toMatchObject({
      ok: true,
      detail: 'placed at 1280×720+0+720',
    })
    expect(system.spawned).toEqual([
      [
        '/usr/bin/google-chrome',
        '--user-data-dir=/home/w/.config/better-youtube-music/chrome',
        '--class=better-youtube-music',
        '--no-first-run',
        '--no-default-browser-check',
        '--window-position=0,720',
        '--window-size=1280,720',
        '--app=http://127.0.0.1:26539/#/queue',
      ],
    ])
  })

  it('fails when Pear has no window, or a launched window never appears', async () => {
    const windowless = fake({ windows: [] })
    expect(await roleStep(windowless, controlled(windowless), 'player', TOP_LEFT)).toMatchObject({
      ok: false,
      detail: 'no window appeared within 15 s',
    })
    const silent = fake({ onSpawn: () => undefined })
    expect(await roleStep(silent, controlled(silent), 'panel', BOTTOM_LEFT)).toMatchObject({
      ok: false,
      detail: 'no window appeared within 15 s',
    })
    expect(silent.slept).toBeGreaterThanOrEqual(WINDOW_TIMEOUT_MS)
  })
})

describe('restore', () => {
  it('restores the whole wall and logs each step', async () => {
    // Pear stopped but answering is the moment after it was configured and started.
    const system = fake({ pearRunning: false })
    const logs: string[] = []
    expect(await restore(system, (event) => logs.push(event))).toBe(true)
    expect(logs).toEqual([
      'client-id ok',
      'pear-config ok',
      'pear ok',
      'bridge ok',
      'layout ok',
      'player ok',
      'panel ok',
      'restored',
    ])
  })

  it('carries on past a failure, skips the video without Pear, and fails overall', async () => {
    const system = fake({ pearUp: false, pearRunning: false })
    system.files.delete('/home/w/.local/bin/pear-desktop')
    const logs: string[] = []
    expect(await restore(system, (event) => logs.push(event))).toBe(false)
    expect(logs).toEqual(
      expect.arrayContaining([
        'pear failed',
        'player failed',
        'panel ok',
        'restored with failures',
      ]),
    )
  })

  it('fails when the wall screen is not connected', async () => {
    const system = fake()
    const run = system.run
    system.run = async (command, args, cwd) =>
      command === 'xrandr' ? { code: 0, stdout: '', stderr: '' } : run(command, args, cwd)
    const logs: string[] = []
    expect(await restore(system, (event) => logs.push(event))).toBe(false)
    expect(logs).toContain('layout failed')
    expect(logs).not.toContain('panel ok')
  })

  it('places the roles by the settings', async () => {
    const system = fake({ pearRunning: false })
    const settings = {
      ...defaultSettings([]),
      halfScreen: {
        screen: 'DP-2',
        side: 'right' as const,
        order: 'player-first' as const,
        place: 'left' as const,
      },
    }
    system.files.set(SETTINGS_FILE, settingsText(settings))
    const logs: string[] = []
    expect(await restore(system, (event) => logs.push(event))).toBe(true)
    expect(logs).not.toContain('settings.invalid')
    expect(system.runs).toEqual(
      expect.arrayContaining([
        'wmctrl -i -r 0x01 -e 0,1280,0,1280,720',
        'wmctrl -i -r 0x05 -e 0,1280,720,1280,720',
      ]),
    )
  })
})

describe('restore, whole screen', () => {
  it('stacks the Cinema Panel below the Player', async () => {
    const system = fake({ pearRunning: false })
    const settings = { ...defaultSettings([]), mode: 'whole-screen' as const }
    system.files.set(SETTINGS_FILE, settingsText(settings))
    const logs: unknown[] = []
    expect(await restore(system, (event, fields) => logs.push([event, fields]))).toBe(true)
    expect(logs).toEqual(
      expect.arrayContaining([
        ['player ok', { detail: 'placed at 2560×1440+0+0' }],
        ['panel ok', { detail: 'placed at 2560×720+0+720, stacked below' }],
      ]),
    )
  })
})

describe('layoutStep', () => {
  it('arranges by the stored settings, logging each part that falls back', async () => {
    const system = fake()
    system.files.set(
      SETTINGS_FILE,
      JSON.stringify({ mode: 'whole-screen', separateColumns: 'yes' }),
    )
    const logs: unknown[] = []
    const { outcome, arrangement } = await layoutStep(system, controlled(system), (event, fields) =>
      logs.push([event, fields]),
    )
    expect(outcome).toEqual({ step: 'layout', ok: true, detail: 'whole-screen' })
    expect(arrangement?.player).toEqual({ x: 0, y: 0, width: 2560, height: 1440 })
    expect(logs).toContainEqual([
      'settings.invalid',
      { part: 'separateColumns', reason: 'not on or off' },
    ])
  })
})

describe('findProgram (architecture.md, Platforms: Programs)', () => {
  it('takes the first candidate that exists, or says where it looked and which variable names it', async () => {
    expect(await findProgram(fake(), 'chrome')).toEqual({ found: '/usr/bin/google-chrome' })
    const named = fake()
    named.platform = { ...named.platform, env: { BETTER_YOUTUBE_MUSIC_CHROME: '/opt/chrome' } }
    expect(await findProgram(named, 'chrome')).toEqual({
      missing: 'not at /opt/chrome: install it, or set BETTER_YOUTUBE_MUSIC_CHROME to its program',
    })
    const pathless = fake()
    pathless.platform = { ...pathless.platform, env: {} }
    expect(await findProgram(pathless, 'chrome')).toEqual({
      missing: 'nowhere to look: install it, or set BETTER_YOUTUBE_MUSIC_CHROME to its program',
    })
  })
})

describe('isPearRunning', () => {
  it('asks the platform’s process list', async () => {
    const windows = fake()
    windows.platform = { os: 'win32', home: 'C:\\Users\\w', env: {} }
    windows.run = async (command) => ({
      code: 0,
      stdout: command === 'tasklist' ? '"YouTube Music.exe","4242"' : '',
      stderr: '',
    })
    expect(await isPearRunning(windows)).toBe(true)
    expect(await isPearRunning(fake({ pearRunning: false }))).toBe(false)
  })
})

describe('roleStep, without Chrome', () => {
  it('fails the Panel and says how to name Chrome', async () => {
    const system = fake()
    system.files.delete('/usr/bin/google-chrome')
    expect(await roleStep(system, controlled(system), 'panel', BOTTOM_LEFT)).toEqual({
      step: 'panel',
      ok: false,
      detail:
        'Chrome is not at /usr/bin/google-chrome: install it, or set BETTER_YOUTUBE_MUSIC_CHROME to its program',
    })
    expect(system.spawned).toEqual([])
  })
})

/** A machine whose windows are placed by hand, its bridge answering health with `health`. */
const byHand = (health: string | null): Fake => {
  // Pear stopped but answering: the moment after it was configured and started.
  const system = fake({ desktop: MANUAL_DESKTOP, windows: [], pearRunning: false })
  system.getText = async () => health
  return system
}

describe('restore, windows placed by hand (wall.md, Restore)', () => {
  it('opens the Panel when no Panel is connected, placing nothing', async () => {
    const system = byHand('{"ok":true,"panels":0}')
    const logs: unknown[] = []
    expect(await restore(system, (event, fields) => logs.push([event, fields]))).toBe(true)
    expect(logs).toEqual(
      expect.arrayContaining([
        ['layout ok', { detail: 'placed by hand' }],
        ['panel ok', { detail: 'opened, placed by hand' }],
      ]),
    )
    expect(system.spawned).toEqual([
      [
        '/usr/bin/google-chrome',
        '--user-data-dir=/home/w/.config/better-youtube-music/chrome',
        '--class=better-youtube-music',
        '--no-first-run',
        '--no-default-browser-check',
        '--app=http://127.0.0.1:26539/#/queue',
      ],
    ])
    expect(system.runs.some((line) => /^(wmctrl|xprop|xrandr|xdotool)/u.test(line))).toBe(false)
  })

  it('leaves an open Panel alone', async () => {
    const system = byHand('{"ok":true,"panels":1}')
    expect(await panelByHandStep(system)).toEqual({
      step: 'panel',
      ok: true,
      detail: 'open, placed by hand',
    })
    expect(system.spawned).toEqual([])
  })

  it('opens the Panel when the bridge does not say how many are connected', async () => {
    for (const health of [null, 'not json', '{"ok":true}']) {
      const system = byHand(health)
      expect((await panelByHandStep(system)).detail).toBe('opened, placed by hand')
    }
  })

  it('fails the Panel without Chrome', async () => {
    const system = byHand(null)
    system.files.delete('/usr/bin/google-chrome')
    expect(await panelByHandStep(system)).toMatchObject({ step: 'panel', ok: false })
  })
})

/** A Windows machine whose every command answers `answer`. */
const onWindows = (answer: { code: number; stdout: string; stderr: string }): Fake => {
  const system = fake({ repoRoot: 'C:\\repo' })
  system.platform = { os: 'win32', home: 'C:\\Users\\w', env: {} }
  system.run = async (command, args) => {
    system.runs.push([command, ...args].join(' '))
    return answer
  }
  return system
}

describe('shortcutStep (wall.md, Panel)', () => {
  it('keeps the Start-menu shortcut that runs the launcher with panel on Ctrl+Alt+M', async () => {
    const system = onWindows({ code: 0, stdout: 'created\r\n', stderr: '' })
    expect(await shortcutStep(system)).toEqual({ step: 'shortcut', ok: true, detail: 'created' })
    expect(system.runs).toEqual([
      'powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -File C:\\repo\\bin\\panel-shortcut.ps1 -Launcher C:\\repo\\bin\\better-youtube-music.cmd',
    ])
    const present = onWindows({ code: 0, stdout: 'present\r\n', stderr: '' })
    expect((await shortcutStep(present)).detail).toBe('present')
  })

  it('fails with what PowerShell said', async () => {
    const system = onWindows({ code: 1, stdout: '', stderr: 'Access denied\r\n' })
    expect(await shortcutStep(system)).toEqual({
      step: 'shortcut',
      ok: false,
      detail: 'the Start-menu shortcut could not be written: Access denied',
    })
  })

  it('is a step of restore on Windows only', async () => {
    const logs: string[] = []
    await restore(fake({ pearRunning: false }), (event) => logs.push(event))
    expect(logs.some((event) => event.startsWith('shortcut'))).toBe(false)
    const windows = onWindows({ code: 0, stdout: 'present', stderr: '' })
    const windowsLogs: string[] = []
    await restore(windows, (event) => windowsLogs.push(event))
    expect(windowsLogs).toContain('shortcut ok')
  })
})
