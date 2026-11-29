import type { Hidden, HiddenSync } from '@better-youtube-music/contracts'
import type { Log } from '@better-youtube-music/log'
import type { GistClient, GistResult } from './gist-client.ts'
import {
  type HiddenChange,
  type HiddenMirror,
  applyChanges,
  hiddenText,
  mirrorText,
  parseHiddenText,
  parseMirror,
} from './hidden.ts'

/** The gist is read this often, so a change made on another machine arrives within minutes (default). */
export const HIDDEN_SYNC_MS = 5 * 60_000

export type HiddenStore = {
  /** Reads the mirror, tells the panels, then syncs with the gist. */
  readonly load: () => Promise<void>
  /** Hides or shows at once, then syncs; a failed sync keeps the change for the next one. */
  readonly change: (change: HiddenChange) => Promise<void>
  /** Reads the gist, applies the changes not yet synced, and writes it back; one sync at a time. */
  readonly sync: () => Promise<void>
}

export type HiddenStoreOptions = {
  readonly gist: GistClient
  readonly readMirror: () => Promise<string | null>
  readonly writeMirror: (text: string) => Promise<void>
  readonly publish: (hidden: Hidden) => void
  readonly log: Log
}

export const createHiddenStore = ({
  gist,
  readMirror,
  writeMirror,
  publish,
  log,
}: HiddenStoreOptions): HiddenStore => {
  let mirror: HiddenMirror = parseMirror(null)
  /** A change waits for the mirror to be read, or the read would drop it. */
  let loaded: Promise<void> = Promise.resolve()
  let running: Promise<void> | null = null
  let again = false

  /** What the panels see: what is hidden here, the changes not yet synced included. */
  const tell = (sync: HiddenSync, syncDetail: string | null = null): void =>
    publish({ ...applyChanges(mirror.hidden, mirror.pending), sync, syncDetail })

  const save = async (): Promise<void> => {
    await writeMirror(mirrorText(mirror)).catch((error: unknown) =>
      log('hidden.mirror.failed', { detail: String(error) }),
    )
  }

  /** The gist's id: the one known, else the one found, else a new one holding what is hidden here. */
  const gistIdOf = async (): Promise<GistResult<string>> => {
    if (mirror.gistId !== null) return { ok: true, value: mirror.gistId }
    const found = await gist.find()
    if (!found.ok) return found
    if (found.value !== null) return { ok: true, value: found.value }
    const created = await gist.create(hiddenText(mirror.hidden))
    if (created.ok) log('hidden.gist.created')
    return created
  }

  const pass = async (): Promise<void> => {
    if (!(await gist.hasToken())) {
      log('hidden.sync.off')
      return tell('off')
    }
    const id = await gistIdOf()
    const remote = id.ok ? await gist.read(id.value) : id
    if (!id.ok || !remote.ok) {
      const detail = id.ok ? (remote as { detail: string }).detail : id.detail
      log('hidden.sync.failed', { detail })
      return tell('failed', detail)
    }
    if (remote.value === null) {
      // The gist or its file is gone: the next pass finds or makes another.
      mirror = { ...mirror, gistId: null }
      log('hidden.gist.missing', { gistId: id.value })
      await save()
      return tell('failed', 'the gist is gone; a new one is made on the next sync')
    }
    const applied = mirror.pending.length
    const merged = applyChanges(parseHiddenText(remote.value), mirror.pending)
    if (applied > 0) {
      const written = await gist.write(id.value, hiddenText(merged))
      if (!written.ok) {
        log('hidden.sync.failed', { detail: written.detail })
        return tell('failed', written.detail)
      }
    }
    // Changes made while this pass ran stay for the next one.
    mirror = { gistId: id.value, hidden: merged, pending: mirror.pending.slice(applied) }
    await save()
    log('hidden.synced', {
      playlists: merged.playlists.length,
      videos: merged.videos.length,
      wrote: applied,
    })
    tell(mirror.pending.length === 0 ? 'synced' : 'syncing')
  }

  const run = async (): Promise<void> => {
    do {
      again = false
      await pass()
    } while (again)
    running = null
  }

  const sync = (): Promise<void> => {
    if (running !== null) {
      again = true
      return running
    }
    running = run()
    return running
  }

  const load = async (): Promise<void> => {
    loaded = readMirror()
      .catch(() => null)
      .then((text) => {
        mirror = parseMirror(text)
        tell('syncing')
        return undefined
      })
    await loaded
    await sync()
  }

  const change = async (next: HiddenChange): Promise<void> => {
    await loaded
    mirror = { ...mirror, pending: [...mirror.pending, next] }
    await save()
    log('hidden.changed', { op: next.op, kind: next.kind })
    tell('syncing')
    await sync()
  }

  return { load, change, sync }
}
