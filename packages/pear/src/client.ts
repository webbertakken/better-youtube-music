import { type Json, asString, at } from './json.ts'
import { PEAR_API, PEAR_ORIGIN } from './constants.ts'

export type PearFailure =
  /** Nothing answers on Pear's port: Pear is not running, or its API server is off. */
  | { readonly ok: false; readonly reason: 'offline'; readonly detail: string }
  /** Pear refused our client id: it is not in `authorizedClients`. */
  | { readonly ok: false; readonly reason: 'unauthorised'; readonly detail: string }
  /** Pear answered with an error status. */
  | {
      readonly ok: false
      readonly reason: 'http'
      readonly status: number
      readonly detail: string
    }

export type PearResult<T> = { readonly ok: true; readonly value: T } | PearFailure

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE'

export type PearClient = {
  /** Calls `/api/v1<path>`; a 204 answers `null`. Re-authenticates once on a 401. */
  readonly call: (method: HttpMethod, path: string, body?: Json) => Promise<PearResult<Json>>
  /** A valid access token, for the socket's `?token=`. */
  readonly token: () => Promise<PearResult<string>>
  /** Forgets the token, so the next call authenticates afresh. */
  readonly forgetToken: () => void
}

const HTTP_UNAUTHORISED = 401
const HTTP_NO_CONTENT = 204

const offline = (error: unknown): PearFailure => ({
  ok: false,
  reason: 'offline',
  detail: error instanceof Error ? error.message : String(error),
})

const readBody = async (response: Response): Promise<Json> => {
  if (response.status === HTTP_NO_CONTENT) return null
  const text = await response.text()
  if (text === '') return null
  return (response.headers.get('content-type') ?? '').includes('json') ? JSON.parse(text) : text
}

export const createPearClient = (clientId: string, fetchImpl: typeof fetch = fetch): PearClient => {
  let accessToken: string | null = null

  const authenticate = async (): Promise<PearResult<string>> => {
    let response: Response
    try {
      response = await fetchImpl(`${PEAR_ORIGIN}/auth/${encodeURIComponent(clientId)}`, {
        method: 'POST',
      })
    } catch (error) {
      return offline(error)
    }
    const token = response.ok ? asString(at(await readBody(response), 'accessToken')) : null
    if (token === null) {
      return {
        ok: false,
        reason: 'unauthorised',
        detail: `Pear refused the client id (${response.status})`,
      }
    }
    accessToken = token
    return { ok: true, value: token }
  }

  const token = async (): Promise<PearResult<string>> =>
    accessToken === null ? authenticate() : { ok: true, value: accessToken }

  const send = async (method: HttpMethod, path: string, body: Json, bearer: string) => {
    const init: RequestInit = { method, headers: { authorization: `Bearer ${bearer}` } }
    if (body !== undefined) {
      init.headers = { authorization: `Bearer ${bearer}`, 'content-type': 'application/json' }
      init.body = JSON.stringify(body)
    }
    return fetchImpl(`${PEAR_API}${path}`, init)
  }

  const call = async (method: HttpMethod, path: string, body?: Json): Promise<PearResult<Json>> => {
    const first = await token()
    if (!first.ok) return first
    try {
      let response = await send(method, path, body, first.value)
      if (response.status === HTTP_UNAUTHORISED) {
        const renewed = await authenticate()
        if (!renewed.ok) return renewed
        response = await send(method, path, body, renewed.value)
      }
      if (!response.ok) {
        return {
          ok: false,
          reason: 'http',
          status: response.status,
          detail: `${method} ${path} answered ${response.status}`,
        }
      }
      return { ok: true, value: await readBody(response) }
    } catch (error) {
      return offline(error)
    }
  }

  return {
    call,
    token,
    forgetToken: () => {
      accessToken = null
    },
  }
}
