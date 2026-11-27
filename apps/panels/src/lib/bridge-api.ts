import type { Command, SearchResult } from '@music-wall/contracts'

export type ApiResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: string }

const errorOf = async (response: Response): Promise<string> => {
  const body: unknown = await response.json().catch(() => null)
  const reason = typeof body === 'object' && body !== null && 'reason' in body ? body.reason : null
  if (reason === 'offline') return 'YouTube Music (Pear) is not running.'
  const error = typeof body === 'object' && body !== null && 'error' in body ? body.error : null
  return typeof error === 'string' ? error : `The bridge answered ${response.status}.`
}

const UNREACHABLE = 'Music wall is not running.'

export const sendCommand = async (
  command: Command,
  fetchImpl: typeof fetch = fetch,
): Promise<ApiResult<null>> => {
  try {
    const response = await fetchImpl('/api/commands', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(command),
    })
    return response.ok ? { ok: true, value: null } : { ok: false, error: await errorOf(response) }
  } catch {
    return { ok: false, error: UNREACHABLE }
  }
}

export const search = async (
  query: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ApiResult<SearchResult[]>> => {
  try {
    const response = await fetchImpl(`/api/search?q=${encodeURIComponent(query)}`)
    if (!response.ok) return { ok: false, error: await errorOf(response) }
    const body = (await response.json()) as { results: SearchResult[] }
    return { ok: true, value: body.results }
  } catch {
    return { ok: false, error: UNREACHABLE }
  }
}
