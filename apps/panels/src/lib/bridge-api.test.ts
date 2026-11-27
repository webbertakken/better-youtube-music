import { describe, expect, it, vi } from 'vitest'
import { search, sendCommand } from './bridge-api.ts'

const answer = (status: number, body?: unknown) =>
  vi.fn(
    async () => new Response(body === undefined ? null : JSON.stringify(body), { status }),
  ) as unknown as typeof fetch

describe('sendCommand', () => {
  it('posts the command as JSON', async () => {
    const fetchImpl = answer(204)
    expect(await sendCommand({ type: 'next' }, fetchImpl)).toEqual({ ok: true, value: null })
    expect(fetchImpl).toHaveBeenCalledWith('/api/commands', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"type":"next"}',
    })
  })

  it('explains a Pear that is down, the bridge’s own error, or a bare status', async () => {
    expect(
      await sendCommand({ type: 'next' }, answer(503, { reason: 'offline', error: 'x' })),
    ).toEqual({
      ok: false,
      error: 'YouTube Music (Pear) is not running.',
    })
    expect(await sendCommand({ type: 'next' }, answer(400, { error: 'bad' }))).toEqual({
      ok: false,
      error: 'bad',
    })
    expect(await sendCommand({ type: 'next' }, answer(500))).toEqual({
      ok: false,
      error: 'The bridge answered 500.',
    })
    expect(await sendCommand({ type: 'next' }, answer(502, { error: 5 }))).toEqual({
      ok: false,
      error: 'The bridge answered 502.',
    })
  })

  it('says Music wall is not running when the bridge does not answer', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    }) as unknown as typeof fetch
    expect(await sendCommand({ type: 'next' }, fetchImpl)).toEqual({
      ok: false,
      error: 'Music wall is not running.',
    })
    expect(await search('x', fetchImpl)).toEqual({ ok: false, error: 'Music wall is not running.' })
  })
})

describe('search', () => {
  it('asks the bridge and answers its results', async () => {
    const fetchImpl = answer(200, { results: [{ videoId: 'v' }] })
    expect(await search('arch enemy', fetchImpl)).toEqual({ ok: true, value: [{ videoId: 'v' }] })
    expect(fetchImpl).toHaveBeenCalledWith('/api/search?q=arch%20enemy')
  })

  it('passes a failure on', async () => {
    expect(await search('x', answer(400, { error: 'q must be 1 to 200 characters' }))).toEqual({
      ok: false,
      error: 'q must be 1 to 200 characters',
    })
  })
})
