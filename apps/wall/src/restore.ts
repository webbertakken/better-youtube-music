import type { Log } from '@music-wall/log'
import { join } from 'node:path'
import { BRIDGE_PORT, PEAR_DEVTOOLS_PORT } from '@music-wall/contracts'
import { PEAR_ORIGIN, configurePear } from '@music-wall/pear'
import { cameraStreamUrl } from './camera.ts'
import {
  type Rect,
  TILES,
  type Tile,
  WALL_OUTPUT,
  type WindowInfo,
  parseMonitor,
  parseWindows,
  tileRect,
} from './layout.ts'
import type { System } from './system.ts'

export type StepOutcome = { readonly step: string; readonly ok: boolean; readonly detail: string }

export const BRIDGE_PROCESS = 'music-wall-bridge'
export const BRIDGE_URL = `http://127.0.0.1:${BRIDGE_PORT}`
const PEAR_DEVTOOLS_ORIGIN = `http://127.0.0.1:${PEAR_DEVTOOLS_PORT}`
/** Pear's DevTools on loopback only: the bridge reads playlists and autoplay through YouTube Music's page. */
export const PEAR_ARGS = [
  `--remote-debugging-port=${PEAR_DEVTOOLS_PORT}`,
  '--remote-debugging-address=127.0.0.1',
]
const PEAR_PROCESS = 'youtube-music'
const PEAR_WM_CLASS = 'com.github.th-ch.youtube-music'
const CLIENT_ID_BYTES = 24
const SECRET_BYTES = 32
const PRIVATE_FILE = 0o600

/** Pear takes a few seconds to load YouTube Music and start its API server. */
export const PEAR_START_TIMEOUT_MS = 30_000
/** A new Chrome or mpv window appears within a few seconds. */
export const WINDOW_TIMEOUT_MS = 15_000
export const POLL_MS = 250
/** Protect answers a live stream within a second or two; a dead one never does. */
export const CAMERA_PROBE_SECONDS = 8

const PANEL_TITLES: Readonly<Record<Exclude<Tile, 'cinema'>, string>> = {
  queue: 'Music wall · Queue',
  camera: 'Music wall · Camera',
}

export const paths = (system: System) => {
  const config = join(system.home, '.config', 'music-wall')
  return {
    clientId: join(config, 'pear-client-id'),
    chromeProfile: join(config, 'chrome'),
    cameraPlaylist: join(config, 'camera.m3u'),
    cameraSecret: join(system.home, '.secrets', 'unifi-protect-g4-pro-rtsps-url'),
    pearConfig: join(system.home, '.config', 'YouTube Music', 'config.json'),
    pearBinary: join(system.home, '.local', 'bin', 'pear-desktop'),
    theme: join(system.repoRoot, 'assets', 'cinema.css'),
    panelsIndex: join(system.repoRoot, 'apps', 'panels', 'dist', 'index.html'),
  }
}

const ok = (step: string, detail: string): StepOutcome => ({ step, ok: true, detail })
const failed = (step: string, detail: string): StepOutcome => ({ step, ok: false, detail })

const waitFor = async (
  system: System,
  timeoutMs: number,
  check: () => Promise<boolean>,
): Promise<boolean> => {
  for (let waited = 0; waited <= timeoutMs; waited += POLL_MS) {
    if (await check()) return true
    await system.sleep(POLL_MS)
  }
  return false
}

export const isPearRunning = async (system: System): Promise<boolean> =>
  (await system.run('pgrep', ['-x', PEAR_PROCESS])).code === 0

export const ensureClientId = async (
  system: System,
): Promise<{ outcome: StepOutcome; clientId: string }> => {
  const { clientId: file } = paths(system)
  const existing = (await system.readText(file))?.trim() ?? ''
  if (existing !== '') return { outcome: ok('client-id', 'present'), clientId: existing }
  const clientId = `music-wall-${system.randomHex(CLIENT_ID_BYTES)}`
  await system.writeText(file, clientId, PRIVATE_FILE)
  return { outcome: ok('client-id', 'created'), clientId }
}

export const configurePearStep = async (system: System, clientId: string): Promise<StepOutcome> => {
  const { pearConfig, theme } = paths(system)
  const text = await system.readText(pearConfig)
  let current: unknown = {}
  try {
    current = text === null ? {} : JSON.parse(text)
  } catch {
    return failed('pear-config', `${pearConfig} is not JSON; fix or delete it`)
  }
  const { config, changed } = configurePear(current, {
    clientId,
    themePath: theme,
    freshSecret: system.randomHex(SECRET_BYTES),
  })
  if (!changed) return ok('pear-config', 'already configured')
  if (await isPearRunning(system)) {
    return failed(
      'pear-config',
      'Pear is running with an older config: quit Pear, then restore again',
    )
  }
  await system.writeText(pearConfig, `${JSON.stringify(config, null, '\t')}\n`, PRIVATE_FILE)
  return ok('pear-config', 'written')
}

export const startPearStep = async (system: System): Promise<StepOutcome> => {
  const pearUp = () => system.answers(`${PEAR_ORIGIN}/doc`)
  const devtoolsUp = () => system.answers(`${PEAR_DEVTOOLS_ORIGIN}/json/version`)
  if (await pearUp()) {
    return (await devtoolsUp())
      ? ok('pear', 'running')
      : failed(
          'pear',
          'Pear runs without its DevTools port, so playlists are out of reach: quit Pear, then restore again',
        )
  }
  const { pearBinary } = paths(system)
  if (!(await isPearRunning(system))) {
    if (!(await system.exists(pearBinary)))
      return failed('pear', `${pearBinary} is missing: run ~/install.sh`)
    system.spawnDetached(pearBinary, PEAR_ARGS)
  }
  return (await waitFor(system, PEAR_START_TIMEOUT_MS, pearUp))
    ? ok('pear', 'started')
    : failed('pear', `Pear's API did not answer within ${PEAR_START_TIMEOUT_MS / 1000} s`)
}

type Pm2Process = { name?: unknown; pm2_env?: { status?: unknown } }

export const ensureBridgeStep = async (system: System): Promise<StepOutcome> => {
  const { panelsIndex } = paths(system)
  if (!(await system.exists(panelsIndex))) {
    const build = await system.run('yarn', ['build'], system.repoRoot)
    if (build.code !== 0)
      return failed('bridge', `building the panels failed: ${build.stderr.trim()}`)
  }
  const listing = await system.run('pm2', ['jlist'])
  let processes: Pm2Process[] = []
  try {
    processes = JSON.parse(listing.stdout) as Pm2Process[]
  } catch {
    return failed('bridge', 'pm2 jlist did not answer JSON')
  }
  const status = processes.find((process) => process.name === BRIDGE_PROCESS)?.pm2_env?.status
  if (status === 'online') return ok('bridge', 'online')
  const args =
    status === undefined
      ? [
          'start',
          join(system.repoRoot, 'apps', 'bridge', 'src', 'main.ts'),
          '--name',
          BRIDGE_PROCESS,
          '--cwd',
          system.repoRoot,
          '--interpreter',
          system.nodePath,
          '--max-memory-restart',
          '512M',
        ]
      : ['restart', BRIDGE_PROCESS]
  const started = await system.run('pm2', args)
  if (started.code !== 0) return failed('bridge', `pm2 ${args[0]} failed: ${started.stderr.trim()}`)
  await system.run('pm2', ['save'])
  return (await waitFor(system, WINDOW_TIMEOUT_MS, () =>
    system.answers(`${BRIDGE_URL}/api/health`),
  ))
    ? ok('bridge', status === undefined ? 'started' : 'restarted')
    : failed('bridge', `the bridge did not answer; see ~/.pm2/logs/${BRIDGE_PROCESS}-error.log`)
}

const listWindows = async (system: System): Promise<WindowInfo[]> =>
  parseWindows((await system.run('wmctrl', ['-lx'])).stdout, system.hostname)

export const findTileWindow = (windows: readonly WindowInfo[], tile: Tile): WindowInfo | null =>
  windows.find((window) =>
    tile === 'cinema'
      ? window.wmClass.startsWith(PEAR_WM_CLASS)
      : window.title.endsWith(PANEL_TITLES[tile]),
  ) ?? null

const launchTile = async (
  system: System,
  tile: Exclude<Tile, 'cinema'>,
  rect: Rect,
): Promise<StepOutcome | null> => {
  const files = paths(system)
  if (tile === 'camera') {
    const secret = await system.readText(files.cameraSecret)
    if (secret === null) return failed('camera', `${files.cameraSecret} is missing`)
    const stream = cameraStreamUrl(secret)
    if (stream === null) return failed('camera', `${files.cameraSecret} holds no Protect RTSPS url`)
    // A playlist file keeps the stream's alias out of the process list.
    await system.writeText(files.cameraPlaylist, `${stream}\n`, PRIVATE_FILE)
    // mpv opens its window, then quits when the stream is refused: decode one frame first.
    const probe = await system.run('timeout', [
      String(CAMERA_PROBE_SECONDS),
      'mpv',
      '--no-config',
      '--vo=null',
      '--ao=null',
      '--frames=1',
      '--rtsp-transport=tcp',
      `--playlist=${files.cameraPlaylist}`,
    ])
    if (probe.code !== 0) {
      return failed(
        'camera',
        'Protect refused the stream: enable RTSP (High) for the camera in Protect and save',
      )
    }
    system.spawnDetached('mpv', [
      `--title=${PANEL_TITLES.camera}`,
      '--no-border',
      '--no-osc',
      '--no-audio',
      '--profile=low-latency',
      '--untimed',
      '--rtsp-transport=tcp',
      '--force-window=immediate',
      '--loop-playlist=inf',
      '--keepaspect-window=no',
      `--geometry=${rect.width}x${rect.height}+${rect.x}+${rect.y}`,
      `--playlist=${files.cameraPlaylist}`,
    ])
    return null
  }
  system.spawnDetached('google-chrome', [
    `--user-data-dir=${files.chromeProfile}`,
    '--class=music-wall',
    '--no-first-run',
    '--no-default-browser-check',
    `--window-position=${rect.x},${rect.y}`,
    `--window-size=${rect.width},${rect.height}`,
    `--app=${BRIDGE_URL}/#/${tile}`,
  ])
  return null
}

const place = async (system: System, window: WindowInfo, rect: Rect): Promise<void> => {
  await system.run('wmctrl', ['-i', '-r', window.id, '-b', 'remove,maximized_vert,maximized_horz'])
  await system.run('wmctrl', ['-i', '-r', window.id, '-b', 'remove,fullscreen'])
  // Motif hints with no decorations: the tile is the window's content, edge to edge.
  await system.run('xprop', [
    '-id',
    window.id,
    '-f',
    '_MOTIF_WM_HINTS',
    '32c',
    '-set',
    '_MOTIF_WM_HINTS',
    '2, 0, 0, 0, 0',
  ])
  await system.run('wmctrl', [
    '-i',
    '-r',
    window.id,
    '-e',
    `0,${rect.x},${rect.y},${rect.width},${rect.height}`,
  ])
}

export const tileStep = async (system: System, monitor: Rect, tile: Tile): Promise<StepOutcome> => {
  const rect = tileRect(monitor, tile)
  let window = findTileWindow(await listWindows(system), tile)
  if (window === null) {
    // Pear is started by its own step; its window maps a moment after its API answers.
    const refused = tile === 'cinema' ? null : await launchTile(system, tile, rect)
    if (refused !== null) return refused
    const appeared = await waitFor(system, WINDOW_TIMEOUT_MS, async () => {
      window = findTileWindow(await listWindows(system), tile)
      return window !== null
    })
    if (!appeared || window === null)
      return failed(tile, `no window appeared within ${WINDOW_TIMEOUT_MS / 1000} s`)
  }
  await place(system, window, rect)
  return ok(tile, `placed at ${rect.width}×${rect.height}+${rect.x}+${rect.y}`)
}

/** Brings the wall to its state from whatever state it is in. Every step runs; any failure fails the whole. */
export const restore = async (system: System, log: Log): Promise<boolean> => {
  const outcomes: StepOutcome[] = []
  const record = (outcome: StepOutcome): StepOutcome => {
    outcomes.push(outcome)
    log(`${outcome.step} ${outcome.ok ? 'ok' : 'failed'}`, { detail: outcome.detail })
    return outcome
  }

  const { outcome, clientId } = await ensureClientId(system)
  record(outcome)
  record(await configurePearStep(system, clientId))
  const pear = record(await startPearStep(system))
  record(await ensureBridgeStep(system))

  const monitor = parseMonitor((await system.run('xrandr', ['--listmonitors'])).stdout, WALL_OUTPUT)
  if (monitor === null) {
    record(failed('wall', `${WALL_OUTPUT} is not connected`))
  } else {
    for (const tile of TILES) {
      if (tile === 'cinema' && !pear.ok) record(failed(tile, 'skipped: Pear is not running'))
      else record(await tileStep(system, monitor, tile))
    }
  }

  const failures = outcomes.filter((each) => !each.ok).length
  log(failures === 0 ? 'restored' : 'restored with failures', { failures })
  return failures === 0
}
