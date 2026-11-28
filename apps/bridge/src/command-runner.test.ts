import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PearClient, PearResult } from '@music-wall/pear'
import { PLAYLIST_SETTLE_MS, createCommandRunner } from './command-runner.ts'
import type { PageResult, PearPage } from './pear-page.ts'
import { MAX_PINS } from './pins.ts'
import { createWallState } from './wall-state.ts'

const LIST = (playlistId: string) => ({
  playlistId,
  title: playlistId,
  subtitle: '',
  thumbnailUrl: null,
})

const setup = (
  options: { pear?: PearResult<unknown>; page?: PageResult; pearWindow?: boolean } = {},
) => {
  const calls: string[] = []
  const scripts: string[] = []
  const refreshed: string[] = []
  const logs: string[] = []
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
  state.setLibrary({ status: 'ready', playlists: [LIST('LM'), LIST('PL1')] })
  const shown: unknown[] = []
  const runner = createCommandRunner({
    client,
    page,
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
    },
    log: (event) => logs.push(event),
  })
  return { runner, calls, scripts, refreshed, logs, state, shown }
}

describe('createCommandRunner', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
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
    expect(refreshed).toEqual(['queue', 'like'])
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

  it('plays a playlist in the page, then re-reads the queue once it has loaded', async () => {
    const { runner, scripts, refreshed } = setup()
    expect(await runner.run({ type: 'play-playlist', playlistId: 'PL1' })).toEqual({ ok: true })
    expect(scripts[0]).toContain('"PL1"')
    expect(refreshed).toEqual([])
    await vi.advanceTimersByTimeAsync(PLAYLIST_SETTLE_MS)
    expect(refreshed).toEqual(['queue'])
  })

  it('says why a playlist did not start', async () => {
    expect(
      await setup({ page: { ok: false, reason: 'unavailable', detail: 'no port' } }).runner.run({
        type: 'play-playlist',
        playlistId: 'PL1',
      }),
    ).toEqual({ ok: false, status: 503, error: 'no port', reason: 'unavailable' })
    expect(
      await setup({ page: { ok: true, value: false } }).runner.run({
        type: 'play-playlist',
        playlistId: 'PL1',
      }),
    ).toEqual({
      ok: false,
      status: 503,
      error: 'YouTube Music’s page is not ready',
    })
  })

  it('pins a library playlist, once, and unpins it', async () => {
    const { runner, state } = setup()
    expect(await runner.run({ type: 'pin-playlist', playlistId: 'PL1' })).toEqual({ ok: true })
    expect(await runner.run({ type: 'pin-playlist', playlistId: 'PL1' })).toEqual({ ok: true })
    expect(state.pins()).toEqual([LIST('PL1')])
    expect(await runner.run({ type: 'unpin-playlist', playlistId: 'PL1' })).toEqual({ ok: true })
    expect(state.pins()).toEqual([])
  })

  it('refuses to pin what is not in the library, or past the cap', async () => {
    const { runner, state } = setup()
    expect(await runner.run({ type: 'pin-playlist', playlistId: 'PLmissing' })).toEqual({
      ok: false,
      status: 404,
      error: 'that playlist is not in the library',
    })
    state.setPins(Array.from({ length: MAX_PINS }, (_, index) => LIST(`PX${index}`)))
    expect(await runner.run({ type: 'pin-playlist', playlistId: 'LM' })).toEqual({
      ok: false,
      status: 409,
      error: `at most ${MAX_PINS} lists can be pinned`,
    })
  })
})
