import { describe, expect, it, vi } from 'vitest'
import { GIST_DESCRIPTION, GIST_FILE, MAX_GIST_PAGES, createGistClient } from './gist-client.ts'

type Call = { url: string; method: string; body: unknown; auth: string | null }

const setup = (
  answer: (call: Call) => { status: number; body?: unknown } | Error,
  token: string | null = 't0k',
) => {
  const calls: Call[] = []
  const fetchImpl = vi.fn(async (url: string, init: RequestInit = {}) => {
    const call = {
      url,
      method: init.method ?? 'GET',
      body: init.body === undefined ? undefined : JSON.parse(String(init.body)),
      auth: new Headers(init.headers).get('authorization'),
    }
    calls.push(call)
    const reply = answer(call)
    if (reply instanceof Error) throw reply
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
      status: reply.status,
    })
  }) as unknown as typeof fetch
  const client = createGistClient({ token: async () => token, fetchImpl })
  return { client, calls }
}

const ours = { id: 'abc', description: GIST_DESCRIPTION, files: { [GIST_FILE]: {} } }

describe('createGistClient (architecture.md: hidden)', () => {
  it('says when there is no token, calling nothing', async () => {
    const { client, calls } = setup(() => ({ status: 200 }), null)
    expect(await client.hasToken()).toBe(false)
    expect(await client.find()).toEqual({ ok: false, detail: 'no GitHub token' })
    expect(calls).toEqual([])
  })

  it('finds its gist by description and file, page by page, with the token', async () => {
    const { client, calls } = setup((call) =>
      call.url.endsWith('&page=1')
        ? {
            status: 200,
            body: Array.from({ length: 100 }, (_, index) => ({
              id: `x${index}`,
              description: 'other',
              files: {},
            })),
          }
        : { status: 200, body: [{ id: 'nope', description: GIST_DESCRIPTION, files: {} }, ours] },
    )
    expect(await client.hasToken()).toBe(true)
    expect(await client.find()).toEqual({ ok: true, value: 'abc' })
    expect(calls.map((call) => call.url)).toEqual([
      'https://api.github.com/gists?per_page=100&page=1',
      'https://api.github.com/gists?per_page=100&page=2',
    ])
    expect(calls[0]?.auth).toBe('Bearer t0k')
  })

  it('answers none past the last page, and stops at the page cap', async () => {
    const short = setup(() => ({ status: 200, body: [] }))
    expect(await short.client.find()).toEqual({ ok: true, value: null })
    const full = setup(() => ({
      status: 200,
      body: Array.from({ length: 100 }, () => ({ description: 'x' })),
    }))
    expect(await full.client.find()).toEqual({ ok: true, value: null })
    expect(full.calls).toHaveLength(MAX_GIST_PAGES)
  })

  it('creates its gist private, with the file', async () => {
    const { client, calls } = setup(() => ({ status: 201, body: { id: 'new1' } }))
    expect(await client.create('{}')).toEqual({ ok: true, value: 'new1' })
    expect(calls[0]).toMatchObject({
      method: 'POST',
      url: 'https://api.github.com/gists',
      body: {
        description: GIST_DESCRIPTION,
        public: false,
        files: { [GIST_FILE]: { content: '{}' } },
      },
    })
  })

  it('reads the file, or null when the gist or the file is gone', async () => {
    const read = setup(() => ({
      status: 200,
      body: { files: { [GIST_FILE]: { content: 'text' } } },
    }))
    expect(await read.client.read('abc')).toEqual({ ok: true, value: 'text' })
    expect(read.calls[0]?.url).toBe('https://api.github.com/gists/abc')
    const empty = setup(() => ({ status: 200, body: { files: {} } }))
    expect(await empty.client.read('abc')).toEqual({ ok: true, value: null })
    const gone = setup(() => ({ status: 404, body: { message: 'Not Found' } }))
    expect(await gone.client.read('abc')).toEqual({ ok: true, value: null })
  })

  it('writes the file', async () => {
    const { client, calls } = setup(() => ({ status: 200, body: {} }))
    expect(await client.write('abc', 'text')).toEqual({ ok: true, value: null })
    expect(calls[0]).toMatchObject({
      method: 'PATCH',
      url: 'https://api.github.com/gists/abc',
      body: { files: { [GIST_FILE]: { content: 'text' } } },
    })
  })

  it('explains a refusal or an unreachable GitHub', async () => {
    const refused = setup(() => ({ status: 403, body: { message: 'Resource not accessible' } }))
    expect(await refused.client.write('abc', 'x')).toEqual({
      ok: false,
      detail: 'GitHub answered 403: Resource not accessible',
    })
    const bare = setup(() => ({ status: 500 }))
    expect(await bare.client.create('x')).toEqual({ ok: false, detail: 'GitHub answered 500' })
    const strange = setup(() => ({ status: 201, body: { nope: true } }))
    expect(await strange.client.create('x')).toEqual({ ok: false, detail: 'GitHub answered 201' })
    const listing = setup(() => ({ status: 401, body: { message: 'Bad credentials' } }))
    expect(await listing.client.find()).toEqual({
      ok: false,
      detail: 'GitHub answered 401: Bad credentials',
    })
    const broken = setup(() => ({ status: 502 }))
    expect(await broken.client.read('abc')).toEqual({ ok: false, detail: 'GitHub answered 502' })
    const odd = setup(() => ({
      status: 200,
      body: [{ description: GIST_DESCRIPTION, files: [] }, 'x'],
    }))
    expect(await odd.client.find()).toEqual({ ok: true, value: null })
    const down = setup(() => new Error('getaddrinfo ENOTFOUND'))
    expect(await down.client.find()).toMatchObject({ ok: false })
    expect(await down.client.create('x')).toMatchObject({ ok: false })
    expect(await down.client.write('abc', 'x')).toMatchObject({ ok: false })
    expect(await down.client.read('abc')).toEqual({
      ok: false,
      detail: 'GitHub: getaddrinfo ENOTFOUND',
    })
  })
})
