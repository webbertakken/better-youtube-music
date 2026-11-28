/** How long answers are kept, and how many: the oldest is forgotten first. */
export type ReadCacheLimits = { readonly ttlMs: number; readonly max: number }

/**
 * A read that remembers each answer a while, reads once however many ask at once, and forgets a failure
 * (once told to `onFailure`), so the next ask reads again.
 */
export const cachedReads = <T extends { readonly ok: boolean }>(
  read: (key: string) => Promise<T>,
  { ttlMs, max }: ReadCacheLimits,
  onFailure: (key: string, failure: Extract<T, { readonly ok: false }>) => void,
): ((key: string) => Promise<T>) => {
  const cache = new Map<string, { readonly at: number; readonly read: Promise<T> }>()
  return (key) => {
    const hit = cache.get(key)
    if (hit !== undefined && Date.now() - hit.at < ttlMs) return hit.read
    cache.delete(key)
    const reading = read(key).then((result) => {
      if (!result.ok) {
        onFailure(key, result as Extract<T, { readonly ok: false }>)
        // A slow failure must not forget a newer read of the same key.
        if (cache.get(key)?.read === reading) cache.delete(key)
      }
      return result
    })
    cache.set(key, { at: Date.now(), read: reading })
    if (cache.size > max) cache.delete(cache.keys().next().value as string)
    return reading
  }
}
