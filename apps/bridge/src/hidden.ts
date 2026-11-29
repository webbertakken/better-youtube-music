import type { HiddenItem, HiddenKind } from '@better-youtube-music/contracts'
import { collectionKindOf, isVideoId } from '@better-youtube-music/pear'

/** What is hidden from music, as the gist and the mirror hold it (panels.md: Hide from music). */
export type HiddenSet = {
  readonly playlists: readonly HiddenItem[]
  readonly videos: readonly HiddenItem[]
}

/** A hide or a show, kept until the gist holds it. */
export type HiddenChange =
  | { readonly op: 'hide'; readonly kind: HiddenKind; readonly id: string; readonly title: string }
  | { readonly op: 'show'; readonly kind: HiddenKind; readonly id: string }

/** The gist's mirror on this machine: the gist's id, what is hidden, and the changes not yet synced. */
export type HiddenMirror = {
  readonly gistId: string | null
  readonly hidden: HiddenSet
  readonly pending: readonly HiddenChange[]
}

export const EMPTY_HIDDEN: HiddenSet = { playlists: [], videos: [] }
/** Far more than anyone hides; a gist file stays well under GitHub's 1 MB a file. */
export const MAX_HIDDEN = 5_000
/** A title is for Settings' list; longer than this is no title. */
export const MAX_HIDDEN_TITLE = 300
const FORMAT_VERSION = 1
const GIST_ID = /^[\da-f]{1,64}$/u

const LIST_OF: Readonly<Record<HiddenKind, keyof HiddenSet>> = {
  playlist: 'playlists',
  video: 'videos',
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** A playlist by its browse id (`VL…`), a song or video by its video id. */
export const isHiddenId = (kind: HiddenKind, id: unknown): id is string =>
  kind === 'playlist' ? collectionKindOf(id) === 'playlist' : isVideoId(id)

const isKind = (value: unknown): value is HiddenKind => value === 'playlist' || value === 'video'

const isTitle = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= MAX_HIDDEN_TITLE

/** What is hidden after one change: a hide comes last (or takes a newer title in place), a show leaves. */
export const applyChange = (hidden: HiddenSet, change: HiddenChange): HiddenSet => {
  const list = LIST_OF[change.kind]
  const items = hidden[list]
  if (change.op === 'show')
    return { ...hidden, [list]: items.filter((item) => item.id !== change.id) }
  const item = { id: change.id, title: change.title }
  const at = items.findIndex((each) => each.id === change.id)
  return {
    ...hidden,
    [list]: at === -1 ? [...items, item] : items.map((each, index) => (index === at ? item : each)),
  }
}

export const applyChanges = (hidden: HiddenSet, changes: readonly HiddenChange[]): HiddenSet =>
  changes.reduce(applyChange, hidden)

const itemsOf = (kind: HiddenKind, value: unknown): HiddenItem[] =>
  (Array.isArray(value) ? value : [])
    .filter(
      (item): item is HiddenItem =>
        isRecord(item) && isHiddenId(kind, item['id']) && isTitle(item['title']),
    )
    .map(({ id, title }) => ({ id, title }))
    .slice(0, MAX_HIDDEN)

const toHiddenSet = (value: unknown): HiddenSet =>
  isRecord(value)
    ? {
        playlists: itemsOf('playlist', value['playlists']),
        videos: itemsOf('video', value['videos']),
      }
    : EMPTY_HIDDEN

const parseJson = (text: string | null): unknown => {
  if (text === null) return null
  try {
    return JSON.parse(text) as unknown
  } catch {
    return null
  }
}

/** The gist's file: anything malformed is dropped, never trusted. */
export const parseHiddenText = (text: string | null): HiddenSet => toHiddenSet(parseJson(text))

export const hiddenText = (hidden: HiddenSet): string =>
  `${JSON.stringify({ version: FORMAT_VERSION, ...hidden }, null, 2)}\n`

const toChange = (value: unknown): HiddenChange | null => {
  if (!isRecord(value) || !isKind(value['kind']) || !isHiddenId(value['kind'], value['id']))
    return null
  const { kind, id } = value as { kind: HiddenKind; id: string }
  if (value['op'] === 'show') return { op: 'show', kind, id }
  return value['op'] === 'hide' && isTitle(value['title'])
    ? { op: 'hide', kind, id, title: value['title'] }
    : null
}

/** The mirror file; a missing or malformed one is empty. */
export const parseMirror = (text: string | null): HiddenMirror => {
  const value = parseJson(text)
  if (!isRecord(value)) return { gistId: null, hidden: EMPTY_HIDDEN, pending: [] }
  const gistId = value['gistId']
  return {
    gistId: typeof gistId === 'string' && GIST_ID.test(gistId) ? gistId : null,
    hidden: toHiddenSet(value['hidden']),
    pending: (Array.isArray(value['pending']) ? value['pending'] : [])
      .map(toChange)
      .filter((change): change is HiddenChange => change !== null),
  }
}

export const mirrorText = (mirror: HiddenMirror): string => `${JSON.stringify(mirror, null, 2)}\n`
