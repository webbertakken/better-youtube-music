import type { Hidden } from '@better-youtube-music/contracts'
import { describe, expect, it, vi } from 'vitest'
import type { GistClient, GistResult } from './gist-client.ts'
import { createHiddenStore } from './hidden-store.ts'
import { hiddenText, mirrorText, parseMirror } from './hidden.ts'

const GYM = { id: 'VLPL1', title: 'Gym' }
const NEMO = { id: 'abcdefghijk', title: 'Nemo' }
const ok = <T>(value: T): GistResult<T> => ({ ok: true, value })
const failed = { ok: false as const, detail: 'GitHub answered 503' }

type Fake = {
  token?: boolean
  found?: GistResult<string | null>
  created?: GistResult<string>
  remote?: GistResult<string | null>
  written?: GistResult<null>
  /** Holds every write until it settles. */
  writing?: Promise<void>
}

const setup = (fake: Fake = {}, mirrorFile: string | null = null) => {
  const told: Hidden[] = []
  const events: string[] = []
  const writes: { id: string; text: string }[] = []
  let file = mirrorFile
  let remote = fake.remote ?? ok(hiddenText({ playlists: [], videos: [] }))
  const gist: GistClient = {
    hasToken: async () => fake.token ?? true,
    find: async () => fake.found ?? ok('a1'),
    create: async () => fake.created ?? ok('a2'),
    read: async () => remote,
    write: async (id, text) => {
      writes.push({ id, text })
      await fake.writing
      if (fake.written === undefined || fake.written.ok) remote = ok(text)
      return fake.written ?? ok(null)
    },
  }
  const store = createHiddenStore({
    gist,
    readMirror: async () => file,
    writeMirror: async (text) => {
      file = text
    },
    publish: (hidden) => told.push(hidden),
    log: (event) => events.push(event),
  })
  return {
    store,
    told,
    events,
    writes,
    mirror: () => parseMirror(file),
    setRemote: (next: GistResult<string | null>) => (remote = next),
  }
}

describe('createHiddenStore (architecture.md: hidden)', () => {
  it('loads the mirror, finds the gist and takes what it holds', async () => {
    const { store, told, mirror } = setup({
      remote: ok(hiddenText({ playlists: [GYM], videos: [] })),
    })
    await store.load()
    expect(told[0]).toEqual({ playlists: [], videos: [], sync: 'syncing', syncDetail: null })
    expect(told.at(-1)).toEqual({ playlists: [GYM], videos: [], sync: 'synced', syncDetail: null })
    expect(mirror().gistId).toBe('a1')
  })

  it('hides at once, then writes the change into the gist as it is now', async () => {
    const { store, told, writes, events } = setup({
      remote: ok(hiddenText({ playlists: [GYM], videos: [] })),
    })
    await store.load()
    await store.change({ op: 'hide', kind: 'video', ...NEMO })
    expect(told.at(-2)).toMatchObject({ videos: [NEMO], sync: 'syncing' })
    expect(JSON.parse(writes[0]?.text ?? '')).toMatchObject({ playlists: [GYM], videos: [NEMO] })
    expect(told.at(-1)).toEqual({
      playlists: [GYM],
      videos: [NEMO],
      sync: 'synced',
      syncDetail: null,
    })
    expect(events).toContain('hidden.changed')
  })

  it('makes a private gist when there is none, from what is hidden here', async () => {
    const { store, mirror } = setup({ found: ok(null) })
    await store.load()
    expect(mirror().gistId).toBe('a2')
  })

  it('keeps a change through a failed sync, and writes it on the next', async () => {
    const fake: Fake = { written: failed }
    const { store, told, mirror } = setup(fake)
    await store.load()
    await store.change({ op: 'hide', kind: 'playlist', ...GYM })
    expect(told.at(-1)).toEqual({
      playlists: [GYM],
      videos: [],
      sync: 'failed',
      syncDetail: 'GitHub answered 503',
    })
    expect(mirror().pending).toHaveLength(1)
    fake.written = ok(null)
    await store.sync()
    expect(mirror()).toMatchObject({ pending: [], hidden: { playlists: [GYM] } })
  })

  it('says why it could not make a gist', async () => {
    const { store, told } = setup({ found: ok(null), created: failed })
    await store.load()
    expect(told.at(-1)).toMatchObject({ sync: 'failed', syncDetail: 'GitHub answered 503' })
  })

  it('keeps a change made while a write runs for the next pass', async () => {
    const { promise: writing, resolve: release } = Promise.withResolvers<void>()
    const fake: Fake = { writing }
    const { store, told, writes, mirror } = setup(fake)
    await store.load()
    const first = store.change({ op: 'hide', kind: 'playlist', ...GYM })
    await vi.waitFor(() => expect(writes).toHaveLength(1))
    const second = store.change({ op: 'hide', kind: 'video', ...NEMO })
    await new Promise((resolve) => setTimeout(resolve, 0))
    release()
    await Promise.all([first, second])
    expect(writes).toHaveLength(2)
    expect(told.some((each) => each.sync === 'syncing' && each.videos.length === 1)).toBe(true)
    expect(mirror()).toMatchObject({ pending: [], hidden: { playlists: [GYM], videos: [NEMO] } })
  })

  it('says why it could not find or read the gist', async () => {
    const lost = setup({ found: failed })
    await lost.store.load()
    expect(lost.told.at(-1)).toMatchObject({ sync: 'failed', syncDetail: 'GitHub answered 503' })
    const unread = setup({ remote: failed })
    await unread.store.load()
    expect(unread.told.at(-1)).toMatchObject({ sync: 'failed', syncDetail: 'GitHub answered 503' })
  })

  it('forgets a gist that is gone, and finds or makes another on the next sync', async () => {
    const { store, told, mirror, setRemote, events } = setup({ remote: ok(null) })
    await store.load()
    expect(told.at(-1)).toMatchObject({ sync: 'failed' })
    expect(events).toContain('hidden.gist.missing')
    expect(mirror().gistId).toBeNull()
    setRemote(ok(hiddenText({ playlists: [], videos: [] })))
    await store.sync()
    expect(told.at(-1)).toMatchObject({ sync: 'synced' })
  })

  it('works on this machine alone without a token', async () => {
    const { store, told, events } = setup({ token: false })
    await store.load()
    await store.change({ op: 'hide', kind: 'playlist', ...GYM })
    expect(told.at(-1)).toEqual({ playlists: [GYM], videos: [], sync: 'off', syncDetail: null })
    expect(events).toContain('hidden.sync.off')
  })

  it('uses the known gist, and runs one sync at a time, once more for changes meanwhile', async () => {
    const mirrorFile = mirrorText({
      gistId: 'abc',
      hidden: { playlists: [GYM], videos: [] },
      pending: [],
    })
    const { store, writes, mirror } = setup({ found: failed }, mirrorFile)
    const loading = store.load()
    const changing = store.change({ op: 'show', kind: 'playlist', id: GYM.id })
    await Promise.all([loading, changing, store.sync()])
    expect(writes.map((each) => each.id)).toEqual(['abc'])
    expect(mirror()).toMatchObject({ gistId: 'abc', pending: [], hidden: { playlists: [] } })
  })

  it('logs a mirror it could not write, and reads an unreadable mirror as empty', async () => {
    const events: string[] = []
    const store = createHiddenStore({
      gist: { hasToken: async () => false } as unknown as GistClient,
      readMirror: async () => {
        throw new Error('EACCES')
      },
      writeMirror: async () => {
        throw new Error('EROFS')
      },
      publish: () => undefined,
      log: (event) => events.push(event),
    })
    await store.load()
    await store.change({ op: 'hide', kind: 'playlist', ...GYM })
    expect(events).toContain('hidden.mirror.failed')
  })
})
