import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { BRIDGE_PORT } from '@music-wall/contracts'
import { createPearClient } from '@music-wall/pear'
import { consoleLog } from '@music-wall/log'
import { type PearSocket, createPearLink } from './pear-link.ts'
import { createBridgeServer } from './server.ts'
import { createWallState } from './wall-state.ts'

const HOST = '127.0.0.1'
const CLIENT_ID_FILE = join(homedir(), '.config', 'music-wall', 'pear-client-id')
const PANELS_DIR = join(import.meta.dirname, '..', '..', 'panels', 'dist')

const log = consoleLog('bridge')

const clientId = (await readFile(CLIENT_ID_FILE, 'utf8').catch(() => '')).trim()
if (clientId === '') {
  log('client-id.missing', { file: CLIENT_ID_FILE, fix: 'run music-wall restore' })
  process.exit(1)
}

const client = createPearClient(clientId)
const state = createWallState()
// The global WebSocket carries every member PearSocket names; its handlers take richer events.
const link = createPearLink({
  client,
  state,
  openSocket: (url) => new WebSocket(url) as unknown as PearSocket,
  log,
})
const server = createBridgeServer({
  state,
  client,
  link,
  panelsDir: PANELS_DIR,
  allowedHosts: new Set([`${HOST}:${BRIDGE_PORT}`, `localhost:${BRIDGE_PORT}`]),
  log,
})

state.subscribe((message) => {
  if (message.type === 'pear') log('pear.status', { pear: message.pear })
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
  server.close(() => process.exit(0))
  server.closeAllConnections()
}
process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
