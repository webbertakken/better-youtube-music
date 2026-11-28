import { describe, expect, it, vi } from 'vitest'
import { sendCommand } from './bridge-api.ts'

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
  })
})
