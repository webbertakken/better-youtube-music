import type { Command } from '@better-youtube-music/contracts'

/** What Browse shows: a library shelf, the pins, or what is playing. */
export type BrowseView = 'playlist' | 'artist' | 'album' | 'pinned' | 'playing'

const STARTERS: ReadonlySet<Command['type']> = new Set([
  'play-collection',
  'play-track',
  'play-song',
  'play-mix',
])

/** Whether a command starts something playing: Play, Mix, a track's row, a search's song (panels.md: Contents). */
export const startsPlaying = (command: Command): boolean => STARTERS.has(command.type)
