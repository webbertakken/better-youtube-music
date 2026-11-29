import {
  type Collection,
  type CollectionContents,
  type CollectionKind,
  IDLE_PLAYER,
  type Player,
  type QueueItem,
  type Screen,
  type Settings,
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
  links: [],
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
  links: [],
  thumbnailUrl: `https://lh3.googleusercontent.com/${id}`,
  ...overrides,
})

export const track = (videoId: string, overrides: Partial<Track> = {}): Track => ({
  videoId,
  title: `Song ${videoId}`,
  subtitle: `Band ${videoId}`,
  links: [],
  durationText: '4:01',
  thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hq.jpg`,
  ...overrides,
})

/** A collection's contents as the bridge answers them; its page's header is empty unless given. */
export const contents = (
  browseId: string,
  tracks: readonly Track[],
  overrides: Partial<CollectionContents> = {},
): CollectionContents => ({
  browseId,
  title: '',
  subtitle: '',
  links: [],
  thumbnailUrl: null,
  hasMix: false,
  summary: `${tracks.length} songs`,
  tracks,
  ...overrides,
})

export const SCREENS: readonly Screen[] = [
  { name: 'DP-0', x: 2560, y: 0, width: 5120, height: 1440, primary: true },
  { name: 'HDMI-1', x: 7680, y: 0, width: 2560, height: 1440, primary: false },
  { name: 'DP-2', x: 0, y: 0, width: 2560, height: 1440, primary: false },
]

export const SETTINGS: Settings = {
  mode: 'half-screen',
  halfScreen: { screen: 'DP-2', side: 'left', order: 'player-first', place: 'left' },
  wholeScreen: { screen: 'DP-2', style: 'cinema' },
  multiScreen: { roles: { 'DP-2': 'player', 'HDMI-1': 'panel' } },
  stream: false,
  separateColumns: true,
}
