import { describe, expect, it, vi } from 'vitest'
import { createPearClient } from './client.ts'

type Reply = { status: number; body?: string; type?: string } | Error

const fakeFetch = (replies: Reply[]) => {
  const calls: { url: string; init: RequestInit | undefined }[] = []
  const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init })
    const reply = replies.shift()
    if (reply === undefined) throw new Error('no reply left')
    if (reply instanceof Error) throw reply
    return new Response(reply.status === 204 ? null : (reply.body ?? ''), {
      status: reply.status,
      headers: { 'content-type': reply.type ?? 'application/json' },
    })
  })
  return { fetchImpl: fetchImpl as unknown as typeof fetch, calls }
}

const TOKEN = (token: string) => ({ status: 200, body: JSON.stringify({ accessToken: token }) })

describe('createPearClient', () => {
  it('authenticates once with the client id, then calls with the token', async () => {
    const { fetchImpl, calls } = fakeFetch([
      TOKEN('t1'),
      { status: 200, body: '{"a":1}' },
      { status: 204 },
    ])
    const client = createPearClient('id/x', fetchImpl)
    expect(await client.call('GET', '/song')).toEqual({ ok: true, value: { a: 1 } })
    expect(await client.call('POST', '/next')).toEqual({ ok: true, value: null })
    expect(calls.map((call) => call.url)).toEqual([
      'http://127.0.0.1:26538/auth/id%2Fx',
      'http://127.0.0.1:26538/api/v1/song',
      'http://127.0.0.1:26538/api/v1/next',
    ])
    expect(calls[1]?.init?.headers).toEqual({ authorization: 'Bearer t1' })
  })

  it('sends a body as JSON', async () => {
    const { fetchImpl, calls } = fakeFetch([TOKEN('t'), { status: 204 }])
    await createPearClient('id', fetchImpl).call('POST', '/seek-to', { seconds: 3 })
    expect(calls[1]?.init).toEqual({
      method: 'POST',
      headers: { authorization: 'Bearer t', 'content-type': 'application/json' },
      body: '{"seconds":3}',
    })
  })

  it('reads text answers as text and empty answers as null', async () => {
    const { fetchImpl } = fakeFetch([
      TOKEN('t'),
      { status: 200, body: 'hi', type: 'text/plain' },
      { status: 200 },
    ])
    const client = createPearClient('id', fetchImpl)
    expect(await client.call('GET', '/a')).toEqual({ ok: true, value: 'hi' })
    expect(await client.call('GET', '/b')).toEqual({ ok: true, value: null })
    const untyped = fakeFetch([TOKEN('t')])
    const bare = vi.fn(async () => new Response(new Blob(['raw'])))
    const client2 = createPearClient('id', (async (url: string, init?: RequestInit) =>
      String(url).includes('/auth/')
        ? untyped.fetchImpl(url, init)
        : bare()) as unknown as typeof fetch)
    expect(await client2.call('GET', '/c')).toEqual({ ok: true, value: 'raw' })
  })

  it('re-authenticates once on a 401 and retries the call', async () => {
    const { fetchImpl } = fakeFetch([TOKEN('old'), { status: 401 }, TOKEN('new'), { status: 204 }])
    expect(await createPearClient('id', fetchImpl).call('POST', '/next')).toEqual({
      ok: true,
      value: null,
    })
  })

  it('fails as unauthorised when Pear refuses the client id', async () => {
    const { fetchImpl } = fakeFetch([{ status: 403 }])
    expect(await createPearClient('id', fetchImpl).call('GET', '/song')).toMatchObject({
      ok: false,
      reason: 'unauthorised',
      detail: 'Pear refused the client id (403)',
    })
  })

  it('fails as unauthorised when renewing after a 401 is refused', async () => {
    const { fetchImpl } = fakeFetch([TOKEN('old'), { status: 401 }, { status: 403 }])
    expect(await createPearClient('id', fetchImpl).call('GET', '/song')).toMatchObject({
      reason: 'unauthorised',
    })
  })

  it('fails as http with the status on an error answer', async () => {
    const { fetchImpl } = fakeFetch([TOKEN('t'), { status: 500 }])
    expect(await createPearClient('id', fetchImpl).call('GET', '/queue')).toEqual({
      ok: false,
      reason: 'http',
      status: 500,
      detail: 'GET /queue answered 500',
    })
  })

  it('fails as offline when nothing answers, on auth or on the call', async () => {
    const auth = fakeFetch([new Error('ECONNREFUSED')])
    expect(await createPearClient('id', auth.fetchImpl).call('GET', '/song')).toEqual({
      ok: false,
      reason: 'offline',
      detail: 'ECONNREFUSED',
    })
    const later = fakeFetch([TOKEN('t'), new Error('socket hang up')])
    expect(await createPearClient('id', later.fetchImpl).call('GET', '/song')).toMatchObject({
      reason: 'offline',
    })
  })

  it('describes a thrown non-error too', async () => {
    const fetchImpl = (async () => {
      throw 'down'
    }) as unknown as typeof fetch
    expect(await createPearClient('id', fetchImpl).token()).toMatchObject({
      reason: 'offline',
      detail: 'down',
    })
  })

  it('hands out the cached token, and authenticates afresh after forgetting it', async () => {
    const { fetchImpl } = fakeFetch([TOKEN('a'), TOKEN('b')])
    const client = createPearClient('id', fetchImpl)
    expect(await client.token()).toEqual({ ok: true, value: 'a' })
    expect(await client.token()).toEqual({ ok: true, value: 'a' })
    client.forgetToken()
    expect(await client.token()).toEqual({ ok: true, value: 'b' })
  })
})
