#!/usr/bin/env node
import { execFile, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { access, chmod, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir, hostname } from 'node:os'
import { dirname, join } from 'node:path'
import { type Run, selectDesktop } from '@better-youtube-music/desktop'
import { formatLogLine } from '@better-youtube-music/log'
import { commandLine, osOf } from '@better-youtube-music/platform'
import { togglePanel } from './panel.ts'
import { restore } from './restore.ts'
import type { System } from './system.ts'

const USAGE = [
  'better-youtube-music restore   Place the Player and the Panel by the layout in Settings, starting what is missing.',
  'better-youtube-music panel     In Cinema, show the Panel over the Player (with focus) or hide it again.',
].join('\n')

const os = osOf(process.platform)

/** Runs a command to completion; on Windows the `.cmd` shims go through the shell, quoted. */
const run = (command: string, args: readonly string[], cwd?: string): ReturnType<Run> =>
  new Promise((resolve) => {
    const line = commandLine(os, command, args)
    execFile(
      line.file,
      [...line.args],
      { cwd, maxBuffer: 16 * 1024 * 1024, shell: line.shell },
      (error, stdout, stderr) => {
        const code = error === null ? 0 : typeof error.code === 'number' ? error.code : 127
        resolve({ code, stdout, stderr: stderr || (error?.message ?? '') })
      },
    )
  })

const log = (event: string, fields?: Readonly<Record<string, string | number | boolean>>) =>
  console.log(formatLogLine('wall', event, fields))

const desktop = await selectDesktop({
  platform: process.platform,
  env: process.env,
  run,
  host: hostname(),
  log,
})

const system: System = {
  platform: { os, home: homedir(), env: process.env },
  desktop,
  nodePath: process.execPath,
  repoRoot: join(import.meta.dirname, '..', '..', '..'),
  run,
  spawnDetached: (command, args) => {
    const child = spawn(command, [...args], { detached: true, stdio: 'ignore' })
    child.on('error', (error) =>
      console.log(formatLogLine('wall', 'spawn.failed', { command, detail: error.message })),
    )
    child.unref()
  },
  readText: (path) => readFile(path, 'utf8').catch(() => null),
  writeText: async (path, text, mode) => {
    await mkdir(dirname(path), { recursive: true, mode: 0o700 })
    const temporary = `${path}.${process.pid}.tmp`
    await writeFile(temporary, text, { mode })
    await chmod(temporary, mode)
    await rename(temporary, path)
  },
  exists: (path) =>
    access(path).then(
      () => true,
      () => false,
    ),
  randomHex: (bytes) => randomBytes(bytes).toString('hex'),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  answers: (url) =>
    fetch(url, { signal: AbortSignal.timeout(2_000) }).then(
      (response) => {
        void response.body?.cancel()
        return true
      },
      () => false,
    ),
  getText: (url) =>
    fetch(url, { signal: AbortSignal.timeout(2_000) }).then(
      (response) => response.text(),
      () => null,
    ),
  post: (url, body) =>
    fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5_000),
    }).then(
      async (response) => ({ status: response.status, text: await response.text() }),
      () => null,
    ),
}

const [verb] = process.argv.slice(2)
if (verb === 'restore') {
  log('desktop.selected', { desktop: desktop.name })
  process.exit((await restore(system, log)) ? 0 : 1)
}
if (verb === 'panel') process.exit((await togglePanel(system, log)) ? 0 : 1)
console.log(USAGE)
process.exit(verb === undefined || verb === '--help' || verb === '-h' ? 0 : 2)
