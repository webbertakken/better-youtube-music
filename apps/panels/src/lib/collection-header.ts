import type { Collection, CollectionContents } from '@better-youtube-music/contracts'

export type CollectionHeader = Pick<
  Collection,
  'kind' | 'title' | 'subtitle' | 'links' | 'thumbnailUrl'
>

/** The pick as it was listed; a pick opened by name knows only its name, so its page fills in the rest once read. */
export const headerOf = (
  selected: Collection,
  contents: CollectionContents | null,
): CollectionHeader => {
  const byName = selected.subtitle === '' && contents !== null
  return {
    kind: selected.kind,
    title: selected.title,
    subtitle: byName ? contents.subtitle : selected.subtitle,
    links: byName ? contents.links : selected.links,
    thumbnailUrl: selected.thumbnailUrl ?? contents?.thumbnailUrl ?? null,
  }
}
