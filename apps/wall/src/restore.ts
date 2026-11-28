import type { Log } from '@better-youtube-music/log'
import { join } from 'node:path'
import {
  BRIDGE_PORT,
  PANEL_WINDOW_TITLE,
  PEAR_DEVTOOLS_PORT,
  STREAM_SECRET_NAME,
} from '@better-youtube-music/contracts'
import { PEAR_ORIGIN, configurePear } from '@better-youtube-music/pear'
import { streamUrl } from './stream.ts'
import {
  type Rect,
  type Stacking,
  type WindowInfo,
  isMinimised,
  isPearWindow,
  listWindows,
  placeWindow,
  stackWindow,
  unminimiseWindow,
} from '@better-youtube-music/desktop'
import {
  type Arrangement,
  arrange,
  parseScreens,
  resolveSettingsText,
} from '@better-youtube-music/layout'
import type { System } from './system.ts'

export type StepOutcome = { readonly step: string; readonly ok: boolean; readonly detail: string }

export const BRIDGE_PROCESS = 'better-youtube-music-bridge'
export const BRIDGE_URL = `http://127.0.0.1:${BRIDGE_PORT}`
const PEAR_DEVTOOLS_ORIGIN = `http://127.0.0.1:${PEAR_DEVTOOLS_PORT}`
/** Pear's DevTools on loopback only: the bridge reads playlists and autoplay through YouTube Music's page. */
export const PEAR_ARGS = [
  `--remote-debugging-port=${PEAR_DEVTOOLS_PORT}`,
  '--remote-debugging-address=127.0.0.1',
]
const PEAR_PROCESS = 'youtube-music'
const CLIENT_ID_BYTES = 24
const SECRET_BYTES = 32
const PRIVATE_FILE = 0o600

/** Pear takes a few seconds to load YouTube Music and start its API server. */
export const PEAR_START_TIMEOUT_MS = 30_000
/** A new Chrome or mpv window appears within a few seconds. */
export const WINDOW_TIMEOUT_MS = 15_000
export const POLL_MS = 250
/** Protect answers a live stream within a second or two; a dead one never does. */
export const STREAM_PROBE_SECONDS = 8

/** The windows `restore` places: Pear is the Player, the queue panel the Panel, mpv the Stream. */
export type Role = 'player' | 'panel' | 'stream'

const ROLE_TITLES: Readonly<Record<Exclude<Role, 'player'>, string>> = {
  panel: PANEL_WINDOW_TITLE,
  stream: 'Better YouTube Music · Stream',
}

export const paths = (system: System) => {
  const config = join(system.home, '.config', 'better-youtube-music')
  return {
    clientId: join(config, 'pear-client-id'),
    chromeProfile: join(config, 'chrome'),
    settings: join(config, 'settings.json'),
    streamPlaylist: join(config, 'stream.m3u'),
    streamSecret: join(system.home, '.secrets', STREAM_SECRET_NAME),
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
  const clientId = `better-youtube-music-${system.randomHex(CLIENT_ID_BYTES)}`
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

const windowsOf = (system: System): Promise<WindowInfo[]> =>
  listWindows(system.run, system.hostname)

export const findRoleWindow = (windows: readonly WindowInfo[], role: Role): WindowInfo | null =>
  windows.find((window) =>
    role === 'player' ? isPearWindow(window) : window.title.endsWith(ROLE_TITLES[role]),
  ) ?? null

const launchRole = async (
  system: System,
  role: Exclude<Role, 'player'>,
  rect: Rect,
): Promise<StepOutcome | null> => {
  const files = paths(system)
  if (role === 'stream') {
    const secret = await system.readText(files.streamSecret)
    if (secret === null) return failed('stream', `${files.streamSecret} is missing`)
    const stream = streamUrl(secret)
    if (stream === null) return failed('stream', `${files.streamSecret} holds no Protect RTSPS url`)
    // A playlist file keeps the stream's alias out of the process list.
    await system.writeText(files.streamPlaylist, `${stream}\n`, PRIVATE_FILE)
    // mpv opens its window, then quits when the stream is refused: decode one frame first.
    const probe = await system.run('timeout', [
      String(STREAM_PROBE_SECONDS),
      'mpv',
      '--no-config',
      '--vo=null',
      '--ao=null',
      '--frames=1',
      '--rtsp-transport=tcp',
      `--playlist=${files.streamPlaylist}`,
    ])
    if (probe.code !== 0) {
      return failed(
        'stream',
        'Protect refused the stream: enable RTSP (High) for the camera in Protect and save',
      )
    }
    system.spawnDetached('mpv', [
      `--title=${ROLE_TITLES.stream}`,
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
      `--playlist=${files.streamPlaylist}`,
    ])
    return null
  }
  system.spawnDetached('google-chrome', [
    `--user-data-dir=${files.chromeProfile}`,
    '--class=better-youtube-music',
    '--no-first-run',
    '--no-default-browser-check',
    `--window-position=${rect.x},${rect.y}`,
    `--window-size=${rect.width},${rect.height}`,
    `--app=${BRIDGE_URL}/#/queue`,
  ])
  return null
}

const place = (system: System, window: WindowInfo, rect: Rect): Promise<void> =>
  placeWindow(system.run, window.id, rect)

/** Places a role's window, opening it when missing, then stacks it: the Cinema Panel waits below the Player. */
export const roleStep = async (
  system: System,
  role: Role,
  rect: Rect,
  stacking: Stacking = 'normal',
): Promise<StepOutcome> => {
  let window = findRoleWindow(await windowsOf(system), role)
  if (window === null) {
    // Pear is started by its own step; its window maps a moment after its API answers.
    const refused = role === 'player' ? null : await launchRole(system, role, rect)
    if (refused !== null) return refused
    const appeared = await waitFor(system, WINDOW_TIMEOUT_MS, async () => {
      window = findRoleWindow(await windowsOf(system), role)
      return window !== null
    })
    if (!appeared || window === null)
      return failed(role, `no window appeared within ${WINDOW_TIMEOUT_MS / 1000} s`)
  }
  await place(system, window, rect)
  // A minimised window keeps its place unseen: bring it back (the focus returns at once).
  const minimised = await isMinimised(system.run, window.id)
  if (minimised) await unminimiseWindow(system.run, window.id)
  await stackWindow(system.run, window.id, stacking)
  const notes = [
    `placed at ${rect.width}×${rect.height}+${rect.x}+${rect.y}`,
    ...(minimised ? ['unminimised'] : []),
    ...(stacking === 'normal' ? [] : [`stacked ${stacking}`]),
  ]
  return ok(role, notes.join(', '))
}

/** A Stream that is off has no window: an open one is closed. */
export const streamOffStep = async (system: System): Promise<StepOutcome> => {
  const window = findRoleWindow(await windowsOf(system), 'stream')
  if (window === null) return ok('stream', 'off')
  await system.run('wmctrl', ['-i', '-c', window.id])
  return ok('stream', 'closed')
}

/** The operator's settings against the connected screens; each part that falls back is logged. */
export const layoutStep = async (
  system: System,
  log: Log,
): Promise<{ outcome: StepOutcome; arrangement: Arrangement | null }> => {
  const screens = parseScreens((await system.run('xrandr', ['--listmonitors'])).stdout)
  const { settings, problems } = resolveSettingsText(
    await system.readText(paths(system).settings),
    screens,
  )
  problems.forEach((problem) => log('settings.invalid', problem))
  const arrangement = arrange(settings, screens)
  return arrangement === null
    ? {
        outcome: failed('layout', `${settings.mode}: its screen is not connected`),
        arrangement,
      }
    : { outcome: ok('layout', settings.mode), arrangement }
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

  const { outcome: layout, arrangement } = await layoutStep(system, log)
  record(layout)
  if (arrangement !== null) {
    record(
      pear.ok
        ? await roleStep(system, 'player', arrangement.player)
        : failed('player', 'skipped: Pear is not running'),
    )
    record(
      await roleStep(
        system,
        'panel',
        arrangement.panel,
        arrangement.panelOnDemand ? 'below' : 'normal',
      ),
    )
    record(
      arrangement.stream === null
        ? await streamOffStep(system)
        : await roleStep(
            system,
            'stream',
            arrangement.stream,
            arrangement.streamOverPlayer ? 'above' : 'normal',
          ),
    )
  }

  const failures = outcomes.filter((each) => !each.ok).length
  log(failures === 0 ? 'restored' : 'restored with failures', { failures })
  return failures === 0
}
