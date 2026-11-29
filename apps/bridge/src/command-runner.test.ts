import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PearClient, PearResult } from '@better-youtube-music/pear'
import type { Collection } from '@better-youtube-music/contracts'
import type { CinemaOutcome } from './cinema-panel.ts'
import type { CollectionRead } from './collection-reader.ts'
import { QUEUE_SETTLE_MS, createCommandRunner } from './command-runner.ts'
import type { PageResult, PearPage } from './pear-page.ts'
import type { HiddenChange } from './hidden.ts'
import { MAX_PINS } from './pins.ts'
import type { SettingsSave } from './settings-store.ts'
import { defaultSettings } from '@better-youtube-music/layout'
import { createWallState } from './wall-state.ts'

const LIST = (browseId: string): Collection => ({
  kind: browseId.startsWith('VL') ? 'playlist' : browseId.startsWith('MPREb_') ? 'album' : 'artist',
  browseId,
  title: browseId,
  subtitle: '',
  links: [],
  thumbnailUrl: null,
})
const TRACK = (videoId: string) => ({
  videoId,
  title: videoId,
  subtitle: '',
  links: [],
  durationText: '1:00',
  thumbnailUrl: null,
})
const HEADER = { title: '', subtitle: '', links: [], thumbnailUrl: null, hasMix: true }
const ALBUM: Extract<CollectionRead, { ok: true }> = {
  ok: true,
  value: {
    contents: {
      ...HEADER,
      browseId: 'MPREb_X1',
      summary: '2 songs',
      tracks: [TRACK('v1'), TRACK('v2')],
    },
    playlistId: 'OLAK5uy_P1',
    mix: { playlistId: 'RDAMPLOLAK5uy_P1', params: 'wAEB' },
  },
}

const setup = (
  options: {
    pear?: PearResult<unknown>
    page?: PageResult
    pearWindow?: boolean
    collection?: CollectionRead
    settingsSave?: SettingsSave
    cinema?: CinemaOutcome
  } = {},
) => {
  const calls: string[] = []
  const scripts: string[] = []
  const refreshed: string[] = []
  const logs: string[] = []
  const saved: unknown[] = []
  const restores: string[] = []
  const changes: HiddenChange[] = []
  const client: PearClient = {
    call: async (method, path, body) => {
      calls.push(`${method} ${path} ${JSON.stringify(body ?? null)}`)
      return options.pear ?? { ok: true, value: null }
    },
    token: async () => ({ ok: true, value: 't' }),
    forgetToken: () => undefined,
  }
  const page: PearPage = {
    evaluate: async (expression) => {
      scripts.push(expression)
      return options.page ?? { ok: true, value: true }
    },
    close: () => undefined,
  }
  const state = createWallState()
  state.setLibrary({
    status: 'ready',
    playlists: [LIST('VLLM'), LIST('VLPL1')],
    artists: [LIST('MPLAUCX1')],
    albums: [LIST('MPREb_X1')],
  })
  const read: string[] = []
  const shown: unknown[] = []
  const panel: string[] = []
  const runner = createCommandRunner({
    client,
    page,
    collections: {
      read: async (browseId) => {
        read.push(browseId)
        return options.collection ?? ALBUM
      },
    },
    pearWindow: {
      showAt: async (area) => {
        shown.push(area)
        return options.pearWindow ?? true
      },
    },
    state,
    link: {
      refreshQueue: async () => void refreshed.push('queue'),
      refreshLikeState: async () => void refreshed.push('like'),
      refreshPosition: async () => void refreshed.push('position'),
    },
    settings: {
      save: async (value) => {
        saved.push(value)
        return options.settingsSave ?? { ok: true }
      },
    },
    restorer: { request: async () => void restores.push('restore') },
    hidden: { change: async (change) => void changes.push(change) },
    cinema: {
      toggle: async () => {
        panel.push('toggle')
        return options.cinema ?? { ok: true }
      },
      hide: async () => {
        panel.push('hide')
        return options.cinema ?? { ok: true }
      },
    },
    log: (event) => logs.push(event),
  })
  return {
    runner,
    calls,
    scripts,
    refreshed,
    logs,
    state,
    shown,
    read,
    saved,
    restores,
    panel,
    changes,
  }
}

describe('createCommandRunner, hiding', () => {
  it('hides and shows through the hidden store, answering at once (architecture.md: hidden)', async () => {
    const { runner, changes } = setup()
    expect(
      await runner.run({ type: 'hide-item', kind: 'playlist', id: 'VLPL1', title: 'Gym' }),
    ).toEqual({ ok: true })
    expect(await runner.run({ type: 'show-item', kind: 'playlist', id: 'VLPL1' })).toEqual({
      ok: true,
    })
    expect(changes).toEqual([
      { op: 'hide', kind: 'playlist', id: 'VLPL1', title: 'Gym' },
      { op: 'show', kind: 'playlist', id: 'VLPL1' },
    ])
  })
})

describe('createCommandRunner', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows, hides and idles the Cinema Panel, passing on a refusal', async () => {
    const { runner, panel } = setup()
    expect(await runner.run({ type: 'toggle-panel' })).toEqual({ ok: true })
    expect(await runner.run({ type: 'hide-panel' })).toEqual({ ok: true })
    expect(panel).toEqual(['toggle', 'hide'])
    const refusal = { ok: false, status: 409, error: 'The pointer is over the Panel' } as const
    expect(await setup({ cinema: refusal }).runner.run({ type: 'hide-panel' })).toEqual(refusal)
  })

  it('saves settings and applies them with a restore', async () => {
    const { runner, saved, restores } = setup()
    const settings = defaultSettings([])
    expect(await runner.run({ type: 'set-settings', settings })).toEqual({ ok: true })
    expect(saved).toEqual([settings])
    expect(restores).toEqual(['restore'])
  })

  it('refuses settings the store refuses, without a restore', async () => {
    const { runner, restores } = setup({ settingsSave: { ok: false, error: 'mode: unknown mode' } })
    expect(await runner.run({ type: 'set-settings', settings: defaultSettings([]) })).toEqual({
      ok: false,
      status: 400,
      error: 'mode: unknown mode',
    })
    expect(restores).toEqual([])
  })

  it('carries a Pear command to Pear’s API and re-reads what it changed', async () => {
    const { runner, calls, refreshed, logs } = setup()
    expect(await runner.run({ type: 'enqueue', videoId: 'v', position: 'end' })).toEqual({
      ok: true,
    })
    expect(await runner.run({ type: 'like' })).toEqual({ ok: true })
    expect(await runner.run({ type: 'toggle-play' })).toEqual({ ok: true })
    expect(calls).toEqual([
      'POST /queue {"videoId":"v","insertPosition":"INSERT_AT_END"}',
      'POST /like null',
      'POST /toggle-play null',
    ])
    expect(refreshed).toEqual(['queue', 'like', 'position'])
    expect(logs).toEqual(['command.done', 'command.done', 'command.done'])
  })

  it('answers 503 when Pear is down and 502 when Pear fails otherwise', async () => {
    expect(
      await setup({ pear: { ok: false, reason: 'offline', detail: 'down' } }).runner.run({
        type: 'next',
      }),
    ).toEqual({
      ok: false,
      status: 503,
      error: 'down',
      reason: 'offline',
    })
    const failed = setup({ pear: { ok: false, reason: 'http', status: 500, detail: 'boom' } })
    expect(await failed.runner.run({ type: 'next' })).toMatchObject({ status: 502 })
    expect(failed.logs).toEqual(['command.failed'])
  })

  it('turns YouTube Music’s Auto-play through its own switch, then re-reads the queue', async () => {
    const { runner, scripts, refreshed } = setup({ page: { ok: true, value: 'set' } })
    expect(await runner.run({ type: 'set-autoplay', enabled: false })).toEqual({ ok: true })
    expect(scripts[0]).toContain('#automix')
    expect(refreshed).toEqual(['queue'])
  })

  it('says why Auto-play did not turn', async () => {
    const noSwitch = setup({ page: { ok: true, value: 'no-switch' } })
    expect(await noSwitch.runner.run({ type: 'set-autoplay', enabled: true })).toEqual({
      ok: false,
      status: 503,
      error: 'YouTube Music shows no Auto-play switch: open the player in Pear',
    })
    const stuck = setup({ page: { ok: true, value: 'unchanged' } })
    expect(await stuck.runner.run({ type: 'set-autoplay', enabled: true })).toEqual({
      ok: false,
      status: 503,
      error: 'YouTube Music’s Auto-play switch did not turn',
    })
    const down = setup({ page: { ok: false, reason: 'unavailable', detail: 'no port' } })
    expect(await down.runner.run({ type: 'set-autoplay', enabled: true })).toMatchObject({
      status: 503,
      reason: 'unavailable',
    })
  })

  it('sends Pear to Google’s sign-in, and says when the page shows no link', async () => {
    const { runner, scripts } = setup({ page: { ok: true, value: 'started' } })
    expect(await runner.run({ type: 'sign-in' })).toEqual({ ok: true })
    expect(scripts[0]).toContain('ServiceLogin')
    const already = setup({ page: { ok: true, value: 'signed-in' } })
    expect(await already.runner.run({ type: 'sign-in' })).toEqual({ ok: true })
    const noLink = setup({ page: { ok: true, value: 'no-link' } })
    expect(await noLink.runner.run({ type: 'sign-in' })).toEqual({
      ok: false,
      status: 503,
      error: 'YouTube Music shows no sign-in link; open it in Pear and sign in there',
    })
    const down = setup({ page: { ok: false, reason: 'unavailable', detail: 'no port' } })
    expect(await down.runner.run({ type: 'sign-in' })).toMatchObject({
      status: 503,
      reason: 'unavailable',
    })
  })

  it('moves Pear onto the panel that asked, only when a sign-in started there', async () => {
    const area = { x: 0, y: 720, width: 1668, height: 720 }
    const started = setup({ page: { ok: true, value: 'started' } })
    expect(await started.runner.run({ type: 'sign-in', area })).toEqual({ ok: true })
    expect(started.shown).toEqual([area])
    const already = setup({ page: { ok: true, value: 'signed-in' } })
    await already.runner.run({ type: 'sign-in', area })
    expect(already.shown).toEqual([])
    const noArea = setup({ page: { ok: true, value: 'started' } })
    await noArea.runner.run({ type: 'sign-in' })
    expect(noArea.shown).toEqual([])
    const noWindow = setup({ page: { ok: true, value: 'started' }, pearWindow: false })
    expect(await noWindow.runner.run({ type: 'sign-in', area })).toEqual({ ok: true })
    expect(noWindow.logs).toContain('sign-in.window.missing')
  })

  it('plays a playlist by its own id, then re-reads the queue once it has loaded', async () => {
    const { runner, scripts, refreshed, read } = setup()
    expect(await runner.run({ type: 'play-collection', browseId: 'VLPL1' })).toEqual({ ok: true })
    expect(scripts[0]).toContain('{"playlistId":"PL1"}')
    expect(read).toEqual([])
    expect(refreshed).toEqual([])
    await vi.advanceTimersByTimeAsync(QUEUE_SETTLE_MS)
    expect(refreshed).toEqual(['queue'])
  })

  it('plays an album or artist by the list its page names, else by its first song', async () => {
    const album = setup()
    expect(await album.runner.run({ type: 'play-collection', browseId: 'MPREb_X1' })).toEqual({
      ok: true,
    })
    expect(album.read).toEqual(['MPREb_X1'])
    expect(album.scripts[0]).toContain('{"playlistId":"OLAK5uy_P1"}')
    const unlisted = setup({
      collection: { ok: true, value: { ...ALBUM.value, playlistId: null } } as CollectionRead,
    })
    await unlisted.runner.run({ type: 'play-collection', browseId: 'MPLAUCX1' })
    expect(unlisted.scripts[0]).toContain('{"videoId":"v1"}')
  })

  it('says when a collection has nothing to play, or could not be read', async () => {
    const empty = setup({
      collection: {
        ok: true,
        value: {
          contents: { ...HEADER, browseId: 'MPLAUCX1', summary: '0 songs', tracks: [] },
          playlistId: null,
          mix: null,
        },
      },
    })
    expect(await empty.runner.run({ type: 'play-collection', browseId: 'MPLAUCX1' })).toEqual({
      ok: false,
      status: 404,
      error: 'that collection has nothing to play',
    })
    const down = setup({ collection: { ok: false, reason: 'timeout', detail: 'slow' } })
    expect(await down.runner.run({ type: 'play-collection', browseId: 'MPREb_X1' })).toEqual({
      ok: false,
      status: 503,
      error: 'slow',
      reason: 'timeout',
    })
    expect(
      await down.runner.run({ type: 'play-track', browseId: 'MPREb_X1', videoId: 'v1' }),
    ).toMatchObject({ status: 503, reason: 'timeout' })
  })

  it('plays a song within its collection, so the rest of it follows', async () => {
    const { runner, scripts } = setup()
    expect(await runner.run({ type: 'play-track', browseId: 'MPREb_X1', videoId: 'v2' })).toEqual({
      ok: true,
    })
    expect(scripts[0]).toContain('{"videoId":"v2","playlistId":"OLAK5uy_P1"}')
    const unlisted = setup({
      collection: { ok: true, value: { ...ALBUM.value, playlistId: null } } as CollectionRead,
    })
    await unlisted.runner.run({ type: 'play-track', browseId: 'MPLAUCX1', videoId: 'v2' })
    expect(unlisted.scripts[0]).toContain('{"videoId":"v2"}')
  })

  it('starts a collection’s mix as its Start mix does, or says it has none (panels.md: Contents)', async () => {
    const { runner, scripts } = setup()
    expect(await runner.run({ type: 'play-mix', browseId: 'MPREb_X1' })).toEqual({ ok: true })
    expect(scripts[0]).toContain(
      'watchPlaylistEndpoint: {"playlistId":"RDAMPLOLAK5uy_P1","params":"wAEB"}',
    )
    const none = setup({ collection: { ok: true, value: { ...ALBUM.value, mix: null } } })
    expect(await none.runner.run({ type: 'play-mix', browseId: 'MPREb_X1' })).toEqual({
      ok: false,
      status: 404,
      error: 'YouTube Music offers no mix of that collection',
    })
    const down = setup({ collection: { ok: false, reason: 'timeout', detail: 'slow' } })
    expect(await down.runner.run({ type: 'play-mix', browseId: 'MPREb_X1' })).toMatchObject({
      status: 503,
    })
  })

  it('plays a song found in a search on its own, so YouTube Music’s radio follows', async () => {
    const { runner, scripts, read } = setup()
    expect(await runner.run({ type: 'play-song', videoId: 'h5nDeMvPJZE' })).toEqual({ ok: true })
    expect(scripts[0]).toContain('{"videoId":"h5nDeMvPJZE"}')
    expect(read).toEqual([])
  })

  it('refuses a song that is not in the collection', async () => {
    const { runner, scripts } = setup()
    expect(
      await runner.run({ type: 'play-track', browseId: 'MPREb_X1', videoId: 'elsewhere' }),
    ).toEqual({ ok: false, status: 404, error: 'that song is not in the collection' })
    expect(scripts).toEqual([])
  })

  it('says why playing did not start', async () => {
    expect(
      await setup({ page: { ok: false, reason: 'unavailable', detail: 'no port' } }).runner.run({
        type: 'play-collection',
        browseId: 'VLPL1',
      }),
    ).toEqual({ ok: false, status: 503, error: 'no port', reason: 'unavailable' })
    expect(
      await setup({ page: { ok: true, value: false } }).runner.run({
        type: 'play-collection',
        browseId: 'VLPL1',
      }),
    ).toEqual({
      ok: false,
      status: 503,
      error: 'YouTube Music’s page is not ready',
    })
  })

  it('pins a playlist, an artist and an album from the library, once, and unpins', async () => {
    const { runner, state } = setup()
    for (const browseId of ['VLPL1', 'MPLAUCX1', 'MPREb_X1', 'VLPL1'])
      expect(
        await runner.run({
          type: 'pin-collection',
          collection: { ...LIST(browseId), title: 'as listed' },
        }),
      ).toEqual({ ok: true })
    // The library's own listing wins over the panel's.
    expect(state.pins()).toEqual([LIST('VLPL1'), LIST('MPLAUCX1'), LIST('MPREb_X1')])
    expect(await runner.run({ type: 'unpin-collection', browseId: 'VLPL1' })).toEqual({ ok: true })
    expect(state.pins()).toEqual([LIST('MPLAUCX1'), LIST('MPREb_X1')])
  })

  it('pins what the library does not hold, as it was listed, but none past the cap (panels.md: Browse)', async () => {
    const { runner, state } = setup()
    const artist = { ...LIST('UCX9'), title: 'Nightwish', subtitle: '5.5m monthly audience' }
    expect(await runner.run({ type: 'pin-collection', collection: artist })).toEqual({ ok: true })
    expect(state.pins()).toEqual([artist])
    state.setPins(Array.from({ length: MAX_PINS }, (_, index) => LIST(`VLPX${index}`)))
    expect(await runner.run({ type: 'pin-collection', collection: LIST('VLLM') })).toEqual({
      ok: false,
      status: 409,
      error: `at most ${MAX_PINS} can be pinned`,
    })
  })
})
