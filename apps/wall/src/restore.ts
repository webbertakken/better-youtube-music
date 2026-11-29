import type { Log } from '@better-youtube-music/log'
import { BRIDGE_PORT, PEAR_DEVTOOLS_PORT, type ScreenArea } from '@better-youtube-music/contracts'
import { PEAR_ORIGIN, configurePear } from '@better-youtube-music/pear'
import type { ControlledDesktop, Stacking, WindowRole } from '@better-youtube-music/desktop'
import { type Arrangement, arrange, resolveSettingsText } from '@better-youtube-music/layout'
import {
  PROGRAM_VARIABLES,
  type Program,
  appFiles,
  pathOf,
  pearProcessProbe,
  programCandidates,
} from '@better-youtube-music/platform'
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
const CLIENT_ID_BYTES = 24
const SECRET_BYTES = 32
const PRIVATE_FILE = 0o600

/** Pear takes a few seconds to load YouTube Music and start its API server. */
export const PEAR_START_TIMEOUT_MS = 30_000
/** A new Chrome window appears within a few seconds. */
export const WINDOW_TIMEOUT_MS = 15_000
export const POLL_MS = 250
/** The files `restore` reads and writes: the platform's, and the repository's own. */
export const paths = (system: System) => {
  const files = appFiles(system.platform)
  const { join } = pathOf(system.platform.os)
  return {
    clientId: files.clientId,
    chromeProfile: files.chromeProfile,
    settings: files.settings,
    pearConfig: files.pearConfigFile,
    theme: join(system.repoRoot, 'assets', 'cinema.css'),
    panelsIndex: join(system.repoRoot, 'apps', 'panels', 'dist', 'index.html'),
  }
}

/** The first of the program's candidates that exists, or what was looked for. */
export const findProgram = async (
  system: System,
  program: Program,
): Promise<{ readonly found: string } | { readonly missing: string }> => {
  const candidates = programCandidates(system.platform, program)
  for (const candidate of candidates)
    if (await system.exists(candidate)) return { found: candidate }
  const where = candidates.length === 0 ? 'nowhere to look' : `not at ${candidates.join(', ')}`
  return { missing: `${where}: install it, or set ${PROGRAM_VARIABLES[program]} to its program` }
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

export const isPearRunning = async (system: System): Promise<boolean> => {
  const probe = pearProcessProbe(system.platform.os)
  return probe.isRunning(await system.run(probe.command, probe.args))
}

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
  if (!(await isPearRunning(system))) {
    const pear = await findProgram(system, 'pear')
    if ('missing' in pear) return failed('pear', `Pear is ${pear.missing}`)
    system.spawnDetached(pear.found, PEAR_ARGS)
  }
  return (await waitFor(system, PEAR_START_TIMEOUT_MS, pearUp))
    ? ok('pear', 'started')
    : failed('pear', `Pear's API did not answer within ${PEAR_START_TIMEOUT_MS / 1000} s`)
}

type Pm2Process = { name?: unknown; pm2_env?: { status?: unknown } }

const parseArray = (line: string): Pm2Process[] | null => {
  try {
    const value: unknown = JSON.parse(line)
    return Array.isArray(value) ? (value as Pm2Process[]) : null
  } catch {
    return null
  }
}

/** `pm2 jlist`: one JSON line, after the banner a first call prints while it spawns the daemon. */
export const parsePm2List = (stdout: string): Pm2Process[] | null =>
  stdout
    .split('\n')
    .toReversed()
    .map((line) => parseArray(line.trim()))
    .find((list) => list !== null) ?? null

export const ensureBridgeStep = async (system: System): Promise<StepOutcome> => {
  const { panelsIndex } = paths(system)
  if (!(await system.exists(panelsIndex))) {
    const build = await system.run('yarn', ['build'], system.repoRoot)
    if (build.code !== 0)
      return failed('bridge', `building the panels failed: ${build.stderr.trim()}`)
  }
  const listing = await system.run('pm2', ['jlist'])
  const processes = parsePm2List(listing.stdout)
  // Never its stdout: the list carries every process's environment.
  if (processes === null)
    return failed(
      'bridge',
      `pm2 jlist did not answer JSON (exit ${listing.code}): ${listing.stderr.trim()}`,
    )
  const status = processes.find((process) => process.name === BRIDGE_PROCESS)?.pm2_env?.status
  if (status === 'online') return ok('bridge', 'online')
  const args =
    status === undefined
      ? [
          'start',
          pathOf(system.platform.os).join(system.repoRoot, 'apps', 'bridge', 'src', 'main.ts'),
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

/**
 * Opens the Panel: the queue page in a Chrome app window of its own profile, at `area` when the platform places
 * windows. Answers why it could not.
 */
const launchPanel = async (system: System, area: ScreenArea | null): Promise<string | null> => {
  const chrome = await findProgram(system, 'chrome')
  if ('missing' in chrome) return `Chrome is ${chrome.missing}`
  const files = paths(system)
  system.spawnDetached(chrome.found, [
    `--user-data-dir=${files.chromeProfile}`,
    '--class=better-youtube-music',
    '--no-first-run',
    '--no-default-browser-check',
    ...(area === null
      ? []
      : [`--window-position=${area.x},${area.y}`, `--window-size=${area.width},${area.height}`]),
    `--app=${BRIDGE_URL}/#/queue`,
  ])
  return null
}

/** Places a role's window, opening it when missing, then stacks it: the Cinema Panel waits below the Player. */
export const roleStep = async (
  system: System,
  desktop: ControlledDesktop,
  role: WindowRole,
  area: ScreenArea,
  stacking: Stacking = 'normal',
): Promise<StepOutcome> => {
  let window = await desktop.findWindow(role)
  if (window === null) {
    // Pear is started by its own step; its window maps a moment after its API answers.
    if (role === 'panel') {
      const problem = await launchPanel(system, area)
      if (problem !== null) return failed(role, problem)
    }
    const appeared = await waitFor(system, WINDOW_TIMEOUT_MS, async () => {
      window = await desktop.findWindow(role)
      return window !== null
    })
    if (!appeared || window === null)
      return failed(role, `no window appeared within ${WINDOW_TIMEOUT_MS / 1000} s`)
  }
  await desktop.placeWindow(window, area)
  // A minimised window keeps its place unseen: bring it back (the focus returns at once).
  const minimised = await desktop.isMinimised(window)
  if (minimised) await desktop.unminimiseWindow(window)
  await desktop.stackWindow(window, stacking)
  const notes = [
    `placed at ${area.width}×${area.height}+${area.x}+${area.y}`,
    ...(minimised ? ['unminimised'] : []),
    ...(stacking === 'normal' ? [] : [`stacked ${stacking}`]),
  ]
  return ok(role, notes.join(', '))
}

/** The operator's settings against the connected screens; each part that falls back is logged. */
export const layoutStep = async (
  system: System,
  desktop: ControlledDesktop,
  log: Log,
): Promise<{ outcome: StepOutcome; arrangement: Arrangement | null }> => {
  const screens = await desktop.listScreens()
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

/**
 * Windows: the Start-menu shortcut whose hotkey, Ctrl+Alt+M, runs `panel` (Win+M is Windows' own). The script
 * writes it only when it differs, and says `present` or `created`.
 */
export const shortcutStep = async (system: System): Promise<StepOutcome> => {
  const { join } = pathOf(system.platform.os)
  const bin = join(system.repoRoot, 'bin')
  const answer = await system.run('powershell', [
    '-NoProfile',
    '-NonInteractive',
    '-ExecutionPolicy',
    'Bypass',
    '-File',
    join(bin, 'panel-shortcut.ps1'),
    '-Launcher',
    join(bin, 'better-youtube-music.cmd'),
  ])
  return answer.code === 0
    ? ok('shortcut', answer.stdout.trim())
    : failed('shortcut', `the Start-menu shortcut could not be written: ${answer.stderr.trim()}`)
}

/** How many panels the bridge has connected; null when it does not say. */
const connectedPanels = async (system: System): Promise<number | null> => {
  const text = await system.getText(`${BRIDGE_URL}/api/health`)
  try {
    const { panels } = JSON.parse(text ?? '') as { panels?: unknown }
    return typeof panels === 'number' ? panels : null
  } catch {
    return null
  }
}

/** Where windows are placed by hand: the Panel is opened when none is connected, and nothing is placed. */
export const panelByHandStep = async (system: System): Promise<StepOutcome> => {
  if (((await connectedPanels(system)) ?? 0) > 0) return ok('panel', 'open, placed by hand')
  const problem = await launchPanel(system, null)
  return problem === null ? ok('panel', 'opened, placed by hand') : failed('panel', problem)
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
  if (system.platform.os === 'win32') record(await shortcutStep(system))

  const { desktop } = system
  if (desktop.placement === 'manual') {
    record(ok('layout', 'placed by hand'))
    record(await panelByHandStep(system))
  } else {
    const { outcome: layout, arrangement } = await layoutStep(system, desktop, log)
    record(layout)
    if (arrangement !== null) {
      record(
        pear.ok
          ? await roleStep(system, desktop, 'player', arrangement.player)
          : failed('player', 'skipped: Pear is not running'),
      )
      record(
        await roleStep(
          system,
          desktop,
          'panel',
          arrangement.panel,
          arrangement.panelOnDemand ? 'below' : 'normal',
        ),
      )
    }
  }

  const failures = outcomes.filter((each) => !each.ok).length
  log(failures === 0 ? 'restored' : 'restored with failures', { failures })
  return failures === 0
}
