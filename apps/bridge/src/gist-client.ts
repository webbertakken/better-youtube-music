/** The operator's private GitHub gist that holds what is hidden from music (architecture.md: hidden). */

/** How the bridge finds its gist among the operator's, and the one file it reads and writes. */
export const GIST_DESCRIPTION = 'Better YouTube Music'
export const GIST_FILE = 'hidden.json'
/** 100 gists a page: the gist is found among the first 1,000. */
export const MAX_GIST_PAGES = 10
const PAGE_SIZE = 100
const API = 'https://api.github.com'
/** GitHub answers within seconds; nothing waits on the gist longer than this. */
const TIMEOUT_MS = 10_000
const NOT_FOUND = 404

export type GistResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly detail: string }

export type GistClient = {
  readonly hasToken: () => Promise<boolean>
  /** The gist's id, or null when the operator has none yet. */
  readonly find: () => Promise<GistResult<string | null>>
  /** A new private gist holding the file; its id. */
  readonly create: (text: string) => Promise<GistResult<string>>
  /** The file's text, or null when the gist or the file is gone. */
  readonly read: (gistId: string) => Promise<GistResult<string | null>>
  readonly write: (gistId: string, text: string) => Promise<GistResult<null>>
}

export type GistClientOptions = {
  /** The gist-scoped token, read on every call; null when there is none. */
  readonly token: () => Promise<string | null>
  readonly fetchImpl?: typeof fetch
}

type Reply = { readonly status: number; readonly body: unknown }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const refusal = ({ status, body }: Reply): { ok: false; detail: string } => {
  const message =
    isRecord(body) && typeof body['message'] === 'string' ? `: ${body['message']}` : ''
  return { ok: false, detail: `GitHub answered ${status}${message}` }
}

const fileOf = (gist: unknown): unknown =>
  isRecord(gist) && isRecord(gist['files']) ? gist['files'][GIST_FILE] : undefined

export const createGistClient = ({ token, fetchImpl = fetch }: GistClientOptions): GistClient => {
  const call = async (path: string, method = 'GET', body?: unknown): Promise<GistResult<Reply>> => {
    const secret = await token()
    if (secret === null) return { ok: false, detail: 'no GitHub token' }
    try {
      const response = await fetchImpl(`${API}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${secret}`,
          accept: 'application/vnd.github+json',
          'content-type': 'application/json',
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
      return {
        ok: true,
        value: { status: response.status, body: await response.json().catch(() => null) },
      }
    } catch (error) {
      return { ok: false, detail: `GitHub: ${(error as Error).message}` }
    }
  }

  const find = async (): Promise<GistResult<string | null>> => {
    for (let page = 1; page <= MAX_GIST_PAGES; page += 1) {
      const reply = await call(`/gists?per_page=${PAGE_SIZE}&page=${page}`)
      if (!reply.ok) return reply
      if (!Array.isArray(reply.value.body)) return refusal(reply.value)
      const gists: unknown[] = reply.value.body
      const ours = gists.find(
        (gist) =>
          isRecord(gist) && gist['description'] === GIST_DESCRIPTION && fileOf(gist) !== undefined,
      )
      if (isRecord(ours) && typeof ours['id'] === 'string') return { ok: true, value: ours['id'] }
      if (gists.length < PAGE_SIZE) return { ok: true, value: null }
    }
    return { ok: true, value: null }
  }

  const create = async (text: string): Promise<GistResult<string>> => {
    const reply = await call('/gists', 'POST', {
      description: GIST_DESCRIPTION,
      public: false,
      files: { [GIST_FILE]: { content: text } },
    })
    if (!reply.ok) return reply
    const { body } = reply.value
    return isRecord(body) && typeof body['id'] === 'string'
      ? { ok: true, value: body['id'] }
      : refusal(reply.value)
  }

  const read = async (gistId: string): Promise<GistResult<string | null>> => {
    const reply = await call(`/gists/${gistId}`)
    if (!reply.ok) return reply
    if (reply.value.status === NOT_FOUND) return { ok: true, value: null }
    if (!isRecord(reply.value.body)) return refusal(reply.value)
    const file = fileOf(reply.value.body)
    return {
      ok: true,
      value: isRecord(file) && typeof file['content'] === 'string' ? file['content'] : null,
    }
  }

  const write = async (gistId: string, text: string): Promise<GistResult<null>> => {
    const reply = await call(`/gists/${gistId}`, 'PATCH', {
      files: { [GIST_FILE]: { content: text } },
    })
    if (!reply.ok) return reply
    return reply.value.status < 300 ? { ok: true, value: null } : refusal(reply.value)
  }

  return { hasToken: async () => (await token()) !== null, find, create, read, write }
}
