#!/usr/bin/env node
import { execFile, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { access, chmod, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir, hostname } from 'node:os'
import { dirname, join } from 'node:path'
import { formatLogLine } from '@better-youtube-music/log'
import { restore } from './restore.ts'
import type { System } from './system.ts'

const USAGE = `better-youtube-music restore   Place the Player, the Panel and the Stream by the layout in Settings, starting what is missing.`

const system: System = {
  home: homedir(),
  hostname: hostname(),
  nodePath: process.execPath,
  repoRoot: join(import.meta.dirname, '..', '..', '..'),
  run: (command, args, cwd) =>
    new Promise((resolve) => {
      execFile(
        command,
        [...args],
        { cwd, maxBuffer: 16 * 1024 * 1024 },
        (error, stdout, stderr) => {
          const code = error === null ? 0 : typeof error.code === 'number' ? error.code : 127
          resolve({ code, stdout, stderr: stderr || (error?.message ?? '') })
        },
      )
    }),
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
}

const [verb] = process.argv.slice(2)
if (verb !== 'restore') {
  console.log(USAGE)
  process.exit(verb === undefined || verb === '--help' || verb === '-h' ? 0 : 2)
}

const restored = await restore(system, (event, fields) =>
  console.log(formatLogLine('wall', event, fields)),
)
process.exit(restored ? 0 : 1)
