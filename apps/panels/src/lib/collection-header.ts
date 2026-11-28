import type { Collection, CollectionContents } from '@better-youtube-music/contracts'

export type CollectionHeader = Pick<
  Collection,
  'kind' | 'title' | 'subtitle' | 'links' | 'thumbnailUrl'
>

/**
 * The pick as it was listed until its page is read; then the page's own subtitle and names, which say more
 * (an album listed by its year, or opened by its name alone). The listed artwork stays.
 */
export const headerOf = (
  selected: Collection,
  contents: CollectionContents | null,
): CollectionHeader => {
  const byPage = contents !== null && contents.subtitle !== ''
  return {
    kind: selected.kind,
    title: selected.title,
    subtitle: byPage ? contents.subtitle : selected.subtitle,
    links: byPage ? contents.links : selected.links,
    thumbnailUrl: selected.thumbnailUrl ?? contents?.thumbnailUrl ?? null,
  }
}
