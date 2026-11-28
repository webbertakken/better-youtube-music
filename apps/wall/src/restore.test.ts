import { describe, expect, it } from 'vitest'
import { defaultSettings, settingsText } from '@better-youtube-music/layout'
import {
  BRIDGE_PROCESS,
  PEAR_START_TIMEOUT_MS,
  WINDOW_TIMEOUT_MS,
  configurePearStep,
  ensureBridgeStep,
  ensureClientId,
  findRoleWindow,
  layoutStep,
  restore,
  roleStep,
  startPearStep,
  streamOffStep,
} from './restore.ts'
import type { CommandResult, System } from './system.ts'

const MONITORS = ' 1: +DP-2 2560/596x1440/335+0+0  DP-2'
const PEAR_WINDOW =
  '0x01  0 com.github.th-ch.youtube-music.com.github.th-ch.youtube-music  host The Watcher'
const SECRET = 'rtsps://192.168.1.1:7441/AbCdEf0123456789?enableSrtp'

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
    home: '/home/w',
    hostname: 'host',
    nodePath: '/bin/node',
    repoRoot: '/repo',
    files: new Map([
      ['/home/w/.config/better-youtube-music/pear-client-id', 'better-youtube-music-id\n'],
      ['/home/w/.secrets/unifi-protect-g4-pro-rtsps-url', SECRET],
      ['/repo/apps/panels/dist/index.html', '<html>'],
      ['/home/w/.local/bin/pear-desktop', 'bin'],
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
      if (command === 'mpv')
        system.windows.push('0x0c  0 mpv.mpv  N/A Better YouTube Music · Stream')
      if (command === 'google-chrome') {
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
    post: async () => null,
    ...overrides,
  }
  return system
}

const TOP_LEFT = { x: 0, y: 0, width: 1280, height: 720 }
const TOP_RIGHT = { x: 1280, y: 0, width: 1280, height: 720 }
const BOTTOM_LEFT = { x: 0, y: 720, width: 1280, height: 720 }
const SETTINGS_FILE = '/home/w/.config/better-youtube-music/settings.json'
const STREAM_PLAYLIST = '/home/w/.config/better-youtube-music/stream.m3u'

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
      detail: '/home/w/.local/bin/pear-desktop is missing: run ~/install.sh',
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
    listing.failCommand.set('pm2', { code: 1, stdout: 'not json', stderr: '' })
    expect(await ensureBridgeStep(listing)).toMatchObject({
      ok: false,
      detail: 'pm2 jlist did not answer JSON',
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

describe('findRoleWindow', () => {
  it('finds Pear by class and the rest by title', () => {
    const windows = [
      { id: '1', wmClass: 'com.github.th-ch.youtube-music.x', title: 'Song' },
      { id: '2', wmClass: 'mpv.mpv', title: 'N/A Better YouTube Music · Stream' },
    ]
    expect(findRoleWindow(windows, 'player')?.id).toBe('1')
    expect(findRoleWindow(windows, 'stream')?.id).toBe('2')
    expect(findRoleWindow(windows, 'panel')).toBeNull()
  })
})

describe('roleStep', () => {
  it('places an existing window: unmaximised, undecorated, exact', async () => {
    const system = fake()
    expect(await roleStep(system, 'player', TOP_LEFT)).toMatchObject({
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
    expect(await roleStep(system, 'player', TOP_LEFT)).toMatchObject({
      ok: true,
      detail: 'placed at 1280×720+0+0, unminimised',
    })
    expect(system.runs).toEqual(
      expect.arrayContaining(['wmctrl -i -a 0x01', 'wmctrl -i -a 0x02a00003']),
    )
  })

  it('stacks a window below or above the others, and says so', async () => {
    const system = fake()
    expect(await roleStep(system, 'player', TOP_LEFT, 'below')).toMatchObject({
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
    expect(await roleStep(system, 'player', TOP_LEFT)).toMatchObject({ ok: true })
    expect(system.spawned).toEqual([])
  })

  it('opens a missing panel as a Chrome app window from its own profile, then places it', async () => {
    const system = fake()
    expect(await roleStep(system, 'panel', BOTTOM_LEFT)).toMatchObject({
      ok: true,
      detail: 'placed at 1280×720+0+720',
    })
    expect(system.spawned).toEqual([
      [
        'google-chrome',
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

  it('opens the Stream in mpv from a private playlist that holds the LAN stream', async () => {
    const system = fake()
    expect(await roleStep(system, 'stream', TOP_RIGHT)).toMatchObject({ ok: true })
    expect(system.files.get(STREAM_PLAYLIST)).toBe('rtsp://192.168.1.1:7447/AbCdEf0123456789\n')
    expect(system.modes.get(STREAM_PLAYLIST)).toBe(0o600)
    const [command, ...args] = system.spawned[0] ?? []
    expect(command).toBe('mpv')
    expect(args).toContain('--geometry=1280x720+1280+0')
    expect(args.join(' ')).not.toContain('AbCdEf')
  })

  it('probes the stream before opening a window, and says how to fix a refused one', async () => {
    const system = fake()
    system.failCommand.set('timeout', { code: 2, stdout: '', stderr: '' })
    expect(await roleStep(system, 'stream', TOP_RIGHT)).toEqual({
      step: 'stream',
      ok: false,
      detail: 'Protect refused the stream: enable RTSP (High) for the camera in Protect and save',
    })
    expect(system.spawned).toEqual([])
    expect(system.runs.find((line) => line.startsWith('timeout'))).toBe(
      'timeout 8 mpv --no-config --vo=null --ao=null --frames=1 --rtsp-transport=tcp --playlist=/home/w/.config/better-youtube-music/stream.m3u',
    )
  })

  it('names what is missing for the Stream', async () => {
    const none = fake()
    none.files.delete('/home/w/.secrets/unifi-protect-g4-pro-rtsps-url')
    expect(await roleStep(none, 'stream', TOP_RIGHT)).toMatchObject({
      ok: false,
      detail: '/home/w/.secrets/unifi-protect-g4-pro-rtsps-url is missing',
    })
    const wrong = fake()
    wrong.files.set('/home/w/.secrets/unifi-protect-g4-pro-rtsps-url', 'https://x')
    expect(await roleStep(wrong, 'stream', TOP_RIGHT)).toMatchObject({
      ok: false,
      detail: '/home/w/.secrets/unifi-protect-g4-pro-rtsps-url holds no Protect RTSPS url',
    })
  })

  it('fails when Pear has no window, or a launched window never appears', async () => {
    expect(await roleStep(fake({ windows: [] }), 'player', TOP_LEFT)).toMatchObject({
      ok: false,
      detail: 'no window appeared within 15 s',
    })
    const silent = fake({ onSpawn: () => undefined })
    expect(await roleStep(silent, 'panel', BOTTOM_LEFT)).toMatchObject({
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
      'stream ok',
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

  it('places the roles by the settings, and opens a turned-on Stream', async () => {
    const system = fake({ pearRunning: false })
    const settings = {
      ...defaultSettings([]),
      halfScreen: {
        screen: 'DP-2',
        side: 'right' as const,
        order: 'player-first' as const,
        place: 'left' as const,
      },
      stream: true,
    }
    system.files.set(SETTINGS_FILE, settingsText(settings))
    const logs: string[] = []
    expect(await restore(system, (event) => logs.push(event))).toBe(true)
    expect(logs).not.toContain('settings.invalid')
    expect(system.runs).toEqual(
      expect.arrayContaining([
        'wmctrl -i -r 0x01 -e 0,1280,0,1280,720',
        'wmctrl -i -r 0x0c -e 0,0,0,1280,720',
      ]),
    )
  })
})

describe('restore, whole screen', () => {
  it('stacks the Cinema Panel below the Player and the corner Stream above it', async () => {
    const system = fake({ pearRunning: false })
    const settings = { ...defaultSettings([]), mode: 'whole-screen' as const, stream: true }
    system.files.set(SETTINGS_FILE, settingsText(settings))
    const logs: unknown[] = []
    expect(await restore(system, (event, fields) => logs.push([event, fields]))).toBe(true)
    expect(logs).toEqual(
      expect.arrayContaining([
        ['player ok', { detail: 'placed at 2560×1440+0+0' }],
        ['panel ok', { detail: 'placed at 2560×720+0+720, stacked below' }],
        ['stream ok', { detail: 'placed at 640×360+1920+0, stacked above' }],
      ]),
    )
  })
})

describe('streamOffStep', () => {
  it('closes an open Stream window, and is done when there is none', async () => {
    const system = fake()
    system.windows.push('0x0c  0 mpv.mpv  N/A Better YouTube Music · Stream')
    expect(await streamOffStep(system)).toEqual({ step: 'stream', ok: true, detail: 'closed' })
    expect(system.runs).toContain('wmctrl -i -c 0x0c')
    expect(await streamOffStep(fake())).toEqual({ step: 'stream', ok: true, detail: 'off' })
  })
})

describe('layoutStep', () => {
  it('arranges by the stored settings, logging each part that falls back', async () => {
    const system = fake()
    system.files.set(SETTINGS_FILE, JSON.stringify({ mode: 'whole-screen', stream: 'yes' }))
    const logs: unknown[] = []
    const { outcome, arrangement } = await layoutStep(system, (event, fields) =>
      logs.push([event, fields]),
    )
    expect(outcome).toEqual({ step: 'layout', ok: true, detail: 'whole-screen' })
    expect(arrangement?.player).toEqual({ x: 0, y: 0, width: 2560, height: 1440 })
    expect(logs).toContainEqual(['settings.invalid', { part: 'stream', reason: 'not on or off' }])
  })
})
