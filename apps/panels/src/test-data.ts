import { IDLE_PLAYER, type Player, type QueueItem, type SearchResult } from '@music-wall/contracts'

export const SONG = {
  videoId: 'h5nDeMvPJZE',
  title: 'The Watcher',
  artist: 'ARCH ENEMY',
  album: null,
  artworkUrl: 'https://i.ytimg.com/vi/h5nDeMvPJZE/hq720.jpg',
  durationSeconds: 299,
}

export const PLAYING: Player = {
  ...IDLE_PLAYER,
  song: SONG,
  isPlaying: true,
  positionSeconds: 61,
  volume: 40,
}

export const queueItem = (index: number, overrides: Partial<QueueItem> = {}): QueueItem => ({
  index,
  videoId: `v${index}`,
  title: `Song ${index}`,
  artist: `Artist ${index}`,
  durationText: '3:0' + index,
  thumbnailUrl: `https://i.ytimg.com/vi/v${index}/hq.jpg`,
  isCurrent: false,
  ...overrides,
})

export const searchResult = (
  videoId: string,
  overrides: Partial<SearchResult> = {},
): SearchResult => ({
  videoId,
  kind: 'song',
  title: `Title ${videoId}`,
  artist: 'Nightwish',
  durationText: '4:43',
  thumbnailUrl: 'https://i.ytimg.com/x.jpg',
  ...overrides,
})
