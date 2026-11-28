import { chmod, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { BRIDGE_PORT } from '@better-youtube-music/contracts'
import { consoleLog } from '@better-youtube-music/log'
import { createPearClient } from '@better-youtube-music/pear'
import { execFile, spawn } from 'node:child_process'
import { hostname } from 'node:os'
import type { Run } from '@better-youtube-music/desktop'
import { createCollectionReader } from './collection-reader.ts'
import { createCommandRunner } from './command-runner.ts'
import { createPearWindow } from './pear-window.ts'
import { watchSignIn } from './sign-in-watch.ts'
import { type PearSocket, createPearLink } from './pear-link.ts'
import { type DevtoolsSocket, createPearPage } from './pear-page.ts'
import { parsePins } from './pins.ts'
import { createBridgeServer } from './server.ts'
import { createWallState } from './wall-state.ts'

const HOST = '127.0.0.1'
const CONFIG_DIR = join(homedir(), '.config', 'better-youtube-music')
const CLIENT_ID_FILE = join(CONFIG_DIR, 'pear-client-id')
const PINS_FILE = join(CONFIG_DIR, 'pins.json')
const PANELS_DIR = join(import.meta.dirname, '..', '..', 'panels', 'dist')

const log = consoleLog('bridge')

const clientId = (await readFile(CLIENT_ID_FILE, 'utf8').catch(() => '')).trim()
if (clientId === '') {
  log('client-id.missing', { file: CLIENT_ID_FILE, fix: 'run better-youtube-music restore' })
  process.exit(1)
}

/** Written whole to a temporary file and renamed, so a crash never leaves half a pins file. */
const savePins = async (text: string): Promise<void> => {
  await mkdir(dirname(PINS_FILE), { recursive: true, mode: 0o700 })
  const temporary = `${PINS_FILE}.${process.pid}.tmp`
  await writeFile(temporary, text, { mode: 0o600 })
  await chmod(temporary, 0o600)
  await rename(temporary, PINS_FILE)
}

const client = createPearClient(clientId)
const state = createWallState()
state.setPins(parsePins(await readFile(PINS_FILE, 'utf8').catch(() => null)))
log('pins.loaded', { pins: state.pins().length })

// The global WebSocket carries every member these seams name; its handlers take richer events.
const page = createPearPage({
  openSocket: (url) => new WebSocket(url) as unknown as DevtoolsSocket,
  log,
})
const link = createPearLink({
  client,
  state,
  page,
  openSocket: (url) => new WebSocket(url) as unknown as PearSocket,
  log,
})
const collections = createCollectionReader({ page, log })
const run: Run = (command, args) =>
  new Promise((resolve) => {
    execFile(command, [...args], (error, stdout, stderr) => {
      resolve({ code: error === null ? 0 : 1, stdout, stderr })
    })
  })
const runner = createCommandRunner({
  client,
  page,
  collections,
  pearWindow: createPearWindow(run, hostname()),
  state,
  link,
  log,
})

/** After a sign-in, the wall command puts Pear's window back in its quarter (and everything else in place). */
const WALL_COMMAND = join(import.meta.dirname, '..', '..', '..', 'bin', 'better-youtube-music')
watchSignIn(state, () => {
  log('sign-in.done', { next: 'better-youtube-music restore' })
  const child = spawn(WALL_COMMAND, ['restore'], { detached: true, stdio: 'ignore' })
  child.on('error', (error) => log('restore.failed', { detail: error.message }))
  child.unref()
})
const { server, close } = createBridgeServer({
  state,
  client,
  runner,
  collections,
  panelsDir: PANELS_DIR,
  allowedHosts: new Set([`${HOST}:${BRIDGE_PORT}`, `localhost:${BRIDGE_PORT}`]),
  log,
})

state.subscribe((message) => {
  if (message.type === 'pear') log('pear.status', { pear: message.pear })
  if (message.type === 'pins') {
    savePins(`${JSON.stringify(message.pins, null, 2)}\n`).then(
      () => log('pins.saved', { pins: message.pins.length }),
      (error: unknown) => log('pins.save.failed', { detail: String(error) }),
    )
  }
})

server.on('error', (error) => {
  log('server.failed', { detail: error.message })
  process.exit(1)
})
server.listen(BRIDGE_PORT, HOST, () => {
  log('listening', { url: `http://${HOST}:${BRIDGE_PORT}` })
  link.start()
})

const shutdown = (signal: string): void => {
  log('stopping', { signal })
  link.stop()
  void close().then(() => process.exit(0))
}
process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
