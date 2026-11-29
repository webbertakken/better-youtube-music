import type { Hidden, Library, Track } from '@better-youtube-music/contracts'

/** What is hidden from music, by id (panels.md: Hide from music). */
export type HiddenIds = {
  readonly playlists: ReadonlySet<string>
  readonly videos: ReadonlySet<string>
}

export const NO_HIDDEN_IDS: HiddenIds = { playlists: new Set(), videos: new Set() }

export const hiddenIdsOf = (hidden: Hidden): HiddenIds => ({
  playlists: new Set(hidden.playlists.map((item) => item.id)),
  videos: new Set(hidden.videos.map((item) => item.id)),
})

/** The library without its hidden playlists; the same library when none is hidden. */
export const visibleLibrary = (library: Library, ids: HiddenIds): Library =>
  ids.playlists.size === 0
    ? library
    : {
        ...library,
        playlists: library.playlists.filter((each) => !ids.playlists.has(each.browseId)),
      }

/** The tracks shown, and how many are hidden. */
export const visibleTracks = (
  tracks: readonly Track[],
  ids: HiddenIds,
): { readonly shown: readonly Track[]; readonly hidden: number } => {
  const shown = tracks.filter((each) => !ids.videos.has(each.videoId))
  return { shown, hidden: tracks.length - shown.length }
}

/** How what is hidden syncs, in Settings' words. */
export const syncText = (hidden: Hidden): string => {
  switch (hidden.sync) {
    case 'synced':
      return 'Synced with your private GitHub gist.'
    case 'syncing':
      return 'Syncing with your private GitHub gist…'
    case 'failed':
      return `Not synced yet: ${hidden.syncDetail ?? 'GitHub did not answer'}. It tries again within 5 minutes.`
    default:
      return 'Kept on this machine only: no GitHub token in ~/.secrets/github-gist-api-token.'
  }
}
