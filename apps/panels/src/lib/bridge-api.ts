import type { Command } from '@music-wall/contracts'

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
