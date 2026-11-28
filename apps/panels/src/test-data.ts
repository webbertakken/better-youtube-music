import {
  type Collection,
  type CollectionKind,
  IDLE_PLAYER,
  type Player,
  type QueueItem,
  type Track,
} from '@better-youtube-music/contracts'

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

const PREFIX: Readonly<Record<CollectionKind, string>> = {
  playlist: 'VL',
  artist: 'MPLAUC',
  album: 'MPREb_',
}

/** A collection of the kind, its browse id the kind's prefix and `id`. */
export const collection = (
  kind: CollectionKind,
  id: string,
  overrides: Partial<Collection> = {},
): Collection => ({
  kind,
  browseId: `${PREFIX[kind]}${id}`,
  title: `${kind} ${id}`,
  subtitle: kind === 'artist' ? '3 songs' : 'Playlist • Webber',
  thumbnailUrl: `https://lh3.googleusercontent.com/${id}`,
  ...overrides,
})

export const track = (videoId: string, overrides: Partial<Track> = {}): Track => ({
  videoId,
  title: `Song ${videoId}`,
  subtitle: `Band ${videoId}`,
  durationText: '4:01',
  thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hq.jpg`,
  ...overrides,
})
