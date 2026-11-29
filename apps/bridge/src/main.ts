import { chmod, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { appFiles, osOf } from '@better-youtube-music/platform'
import { BRIDGE_PORT } from '@better-youtube-music/contracts'
import { consoleLog } from '@better-youtube-music/log'
import { createPearClient } from '@better-youtube-music/pear'
import { execFile, spawn } from 'node:child_process'
import { hostname } from 'node:os'
import { type Run, selectDesktop } from '@better-youtube-music/desktop'
import { createArtistReader } from './artist-reader.ts'
import { createPlaylistIndex } from './playlist-index.ts'
import { createGistClient } from './gist-client.ts'
import { HIDDEN_SYNC_MS, createHiddenStore } from './hidden-store.ts'
import { createCollectionReader } from './collection-reader.ts'
import { createLrclib } from './lrclib.ts'
import { createNowPlayingReader } from './now-playing-reader.ts'
import { createSongStories } from './song-story.ts'
import { type GetJson, USER_AGENT, WEB_TIMEOUT_MS } from './web.ts'
import { createCinemaPanel } from './cinema-panel.ts'
import { createCommandRunner } from './command-runner.ts'
import { createPearWindow } from './pear-window.ts'
import { watchSignIn } from './sign-in-watch.ts'
import { type PearSocket, createPearLink } from './pear-link.ts'
import { type DevtoolsSocket, createPearPage } from './pear-page.ts'
import { parsePins } from './pins.ts'
import { createRestoreRunner } from './restore-runner.ts'
import { SCREENS_POLL_MS, createSettingsStore } from './settings-store.ts'
import { createBridgeServer } from './server.ts'
import { createWallState } from './wall-state.ts'

const HOST = '127.0.0.1'
const FILES = appFiles({ os: osOf(process.platform), home: homedir(), env: process.env })
const CLIENT_ID_FILE = FILES.clientId
const PINS_FILE = FILES.pins
const SETTINGS_FILE = FILES.settings
const HIDDEN_FILE = FILES.hidden
const GIST_TOKEN_FILE = FILES.gistToken
const PANELS_DIR = join(import.meta.dirname, '..', '..', 'panels', 'dist')

const log = consoleLog('bridge')

const clientId = (await readFile(CLIENT_ID_FILE, 'utf8').catch(() => '')).trim()
if (clientId === '') {
  log('client-id.missing', { file: CLIENT_ID_FILE, fix: 'run better-youtube-music restore' })
  process.exit(1)
}

/** Written whole to a temporary file and renamed, so a crash never leaves half a file; private (mode 600). */
const savePrivately = async (file: string, text: string): Promise<void> => {
  await mkdir(dirname(file), { recursive: true, mode: 0o700 })
  const temporary = `${file}.${process.pid}.tmp`
  await writeFile(temporary, text, { mode: 0o600 })
  await chmod(temporary, 0o600)
  await rename(temporary, file)
}

const run: Run = (command, args) =>
  new Promise((resolve) => {
    execFile(command, [...args], (error, stdout, stderr) => {
      resolve({ code: error === null ? 0 : 1, stdout, stderr })
    })
  })
const desktop = await selectDesktop({
  platform: process.platform,
  env: process.env,
  run,
  host: hostname(),
  log,
})
log('desktop.selected', { desktop: desktop.name })
const client = createPearClient(clientId)
const state = createWallState()
state.setPlacement(desktop.placement)
const settings = createSettingsStore({
  state,
  readFile: () => readFile(SETTINGS_FILE, 'utf8').catch(() => null),
  writeFile: (text) => savePrivately(SETTINGS_FILE, text),
  listScreens: async () => (desktop.placement === 'manual' ? null : desktop.listScreens()),
  log,
})
state.setPins(parsePins(await readFile(PINS_FILE, 'utf8').catch(() => null)))
log('pins.loaded', { pins: state.pins().length })
await settings.load()
setInterval(() => void settings.refreshScreens(), SCREENS_POLL_MS).unref()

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
const artists = createArtistReader({ page, collections, log })
const playlistIndex = createPlaylistIndex({ read: collections.readUncached, log })
/** Public web APIs (Wikidata, Wikipedia, LRCLIB): named, bounded in time, any failure explained. */
const getJson: GetJson = async (url) => {
  try {
    const response = await fetch(url, {
      headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
      signal: AbortSignal.timeout(WEB_TIMEOUT_MS),
    })
    if (!response.ok)
      return { ok: false, detail: `${new URL(url).host} answered ${response.status}` }
    return { ok: true, value: (await response.json()) as unknown }
  } catch (error) {
    return { ok: false, detail: `${new URL(url).host}: ${(error as Error).message}` }
  }
}
const nowPlaying = createNowPlayingReader({
  page,
  stories: createSongStories({ getJson, log }),
  lrclib: createLrclib({ getJson, log }),
  log,
})
/** After a sign-in or a change of Settings, the wall command puts every window back in its place. */
const WALL_MAIN = join(import.meta.dirname, '..', '..', 'wall', 'src', 'main.ts')
const restorer = createRestoreRunner(
  () =>
    new Promise((resolve) => {
      // Its `[wall]` lines land in the bridge's own log.
      // Its own Node, not bin/'s shell script: the same on every platform.
      const child = spawn(process.execPath, [WALL_MAIN, 'restore'], {
        stdio: ['ignore', 'inherit', 'inherit'],
      })
      child.on('error', (error) => {
        log('restore.spawn.failed', { detail: error.message })
        resolve(127)
      })
      child.on('exit', (code) => resolve(code ?? 1))
    }),
  log,
)
watchSignIn(state, () => {
  log('sign-in.done', { next: 'better-youtube-music restore' })
  void restorer.request()
})
/** The gist-scoped token is read on every call, so adding or replacing it needs no restart. */
const hidden = createHiddenStore({
  gist: createGistClient({
    token: () =>
      readFile(GIST_TOKEN_FILE, 'utf8').then(
        (text) => text.trim() || null,
        () => null,
      ),
  }),
  readMirror: () => readFile(HIDDEN_FILE, 'utf8'),
  writeMirror: (text) => savePrivately(HIDDEN_FILE, text),
  publish: state.setHidden,
  log,
})
void hidden.load()
setInterval(() => void hidden.sync(), HIDDEN_SYNC_MS).unref()
const cinema = createCinemaPanel({ desktop, state, log })
const runner = createCommandRunner({
  client,
  page,
  collections,
  pearWindow: createPearWindow(desktop),
  state,
  link,
  settings,
  restorer,
  cinema,
  hidden,
  log,
})

const { server, close } = createBridgeServer({
  state,
  client,
  runner,
  collections,
  artists,
  playlistIndex,
  nowPlaying,
  panelsDir: PANELS_DIR,
  allowedHosts: new Set([`${HOST}:${BRIDGE_PORT}`, `localhost:${BRIDGE_PORT}`]),
  log,
})

state.subscribe((message) => {
  if (message.type === 'pear') log('pear.status', { pear: message.pear })
  // Each library read lets the index catch up with the playlists in the background.
  if (message.type === 'library' && message.library.status === 'ready')
    void playlistIndex.refresh(message.library.playlists)
  if (message.type === 'pins') {
    savePrivately(PINS_FILE, `${JSON.stringify(message.pins, null, 2)}\n`).then(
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
  cinema.start()
})

const shutdown = (signal: string): void => {
  log('stopping', { signal })
  link.stop()
  cinema.stop()
  void close().then(() => process.exit(0))
}
process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
