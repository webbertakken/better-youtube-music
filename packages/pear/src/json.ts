/** Safe reads from YouTube Music's deeply nested, loosely typed JSON. */

export type Json = unknown

const isRecord = (value: Json): value is Record<string, Json> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Follows a path of keys and indexes; any missing step yields `undefined`. */
export const at = (value: Json, ...path: readonly (string | number)[]): Json => {
  let current = value
  for (const step of path) {
    if (typeof step === 'number') {
      if (!Array.isArray(current)) return undefined
      current = step < 0 ? current[current.length + step] : current[step]
    } else {
      if (!isRecord(current)) return undefined
      current = current[step]
    }
  }
  return current
}

export const asString = (value: Json): string | null => (typeof value === 'string' ? value : null)

export const asArray = (value: Json): readonly Json[] => (Array.isArray(value) ? value : [])

/** Joins the `text` of every run: `{ runs: [{ text }] }` is how YouTube Music writes text. */
export const runsText = (value: Json): string =>
  asArray(at(value, 'runs'))
    .map((run) => asString(at(run, 'text')) ?? '')
    .join('')

/** The last (largest) thumbnail url of a `{ thumbnails: [...] }` list. */
export const lastThumbnailUrl = (thumbnails: Json): string | null =>
  asString(at(thumbnails, 'thumbnails', -1, 'url'))

/** Depth-first walk that yields every value stored under `key`, wherever it sits. */
export const findAll = (value: Json, key: string): Json[] => {
  const found: Json[] = []
  const walk = (node: Json): void => {
    if (Array.isArray(node)) {
      node.forEach(walk)
      return
    }
    if (!isRecord(node)) return
    for (const [name, child] of Object.entries(node)) {
      if (name === key) found.push(child)
      walk(child)
    }
  }
  walk(value)
  return found
}
