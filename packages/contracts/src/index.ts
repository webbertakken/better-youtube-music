/** What the bridge and the panels say to each other. Plain data and constants, no behaviour. */

export type RepeatMode = 'NONE' | 'ALL' | 'ONE'

export type LikeState = 'LIKE' | 'DISLIKE' | 'INDIFFERENT'

export type PearStatus = 'online' | 'offline'

export type Song = {
  readonly videoId: string
  readonly title: string
  readonly artist: string
  readonly album: string | null
  readonly artworkUrl: string | null
  readonly durationSeconds: number
}

export type Player = {
  readonly song: Song | null
  readonly isPlaying: boolean
  readonly positionSeconds: number
  readonly volume: number
  readonly muted: boolean
  readonly repeat: RepeatMode
  readonly shuffle: boolean
  readonly likeState: LikeState
}

/** Before Pear has said anything: nothing playing, full volume. */
export const IDLE_PLAYER: Player = {
  song: null,
  isPlaying: false,
  positionSeconds: 0,
  volume: 100,
  muted: false,
  repeat: 'NONE',
  shuffle: false,
  likeState: 'INDIFFERENT',
}

export type QueueItem = {
  /** Position in Pear's queue: the index its queue commands take. */
  readonly index: number
  readonly videoId: string
  readonly title: string
  readonly artist: string
  readonly durationText: string
  readonly thumbnailUrl: string | null
  readonly isCurrent: boolean
}

/** A song YouTube Music will autoplay once the queue runs out; it has no queue index yet. */
export type AutoplayItem = Omit<QueueItem, 'index' | 'isCurrent'>

export type Queue = {
  readonly items: readonly QueueItem[]
  readonly autoplay: readonly AutoplayItem[]
}

/** What a library shelf holds: YouTube Music's saved playlists, artists (of saved songs) and albums. */
export type CollectionKind = 'playlist' | 'artist' | 'album'

/**
 * A playlist, artist or album in the operator's library, named by its YouTube Music browse id:
 * `VL…` a playlist, `MPLAUC…` the library's songs by an artist, `UC…` an artist's page, `MPREb_…` an album.
 */
export type Collection = {
  readonly kind: CollectionKind
  readonly browseId: string
  readonly title: string
  readonly subtitle: string
  readonly thumbnailUrl: string | null
}

/** One song of a collection. `subtitle`: the artist, or the album for an artist's songs. */
export type Track = {
  readonly videoId: string
  readonly title: string
  readonly subtitle: string
  readonly durationText: string
  readonly thumbnailUrl: string | null
}

/** What a collection holds, as `GET /api/collection?browseId=` answers it. */
export type CollectionContents = {
  readonly browseId: string
  /** Its size as YouTube Music words it: "93 tracks • 6 hours", "9 songs • 52 minutes", "5 songs". */
  readonly summary: string
  readonly tracks: readonly Track[]
}

/**
 * `ready`: the library was read. `signed-out`: Pear has no Google account.
 * `unavailable`: Pear runs without its DevTools port, or the page did not answer.
 */
export type LibraryStatus = 'loading' | 'ready' | 'signed-out' | 'unavailable'

/** Before the library is first read. */
export const LOADING_LIBRARY: Library = {
  status: 'loading',
  playlists: [],
  artists: [],
  albums: [],
}

export type Library = {
  readonly status: LibraryStatus
  readonly playlists: readonly Collection[]
  readonly artists: readonly Collection[]
  readonly albums: readonly Collection[]
}

export type SearchResultKind = 'song' | 'video'

export type SearchResult = {
  readonly videoId: string
  readonly kind: SearchResultKind
  readonly title: string
  readonly artist: string
  readonly durationText: string | null
  readonly thumbnailUrl: string | null
}

/** `GET /api/search?q=`: YouTube Music's songs and videos, and the artists, albums and playlists it found. */
export type SearchResults = {
  readonly tracks: readonly SearchResult[]
  readonly collections: readonly Collection[]
}

/** Pushed by the bridge over `/ws`. A fresh socket first receives one of each. */
export type BridgeMessage =
  | { readonly type: 'pear'; readonly pear: PearStatus }
  | { readonly type: 'player'; readonly player: Player }
  | { readonly type: 'queue'; readonly queue: Queue }
  | { readonly type: 'library'; readonly library: Library }
  | { readonly type: 'pins'; readonly pins: readonly Collection[] }

/** A rectangle on the X11 screen, in pixels: where a panel asks Pear's window to stand. */
export type ScreenArea = {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export type EnqueuePosition = 'next' | 'end'

/** Sent by a panel as the body of `POST /api/commands`. */
export type Command =
  | { readonly type: 'toggle-play' }
  | { readonly type: 'next' }
  | { readonly type: 'previous' }
  | { readonly type: 'seek'; readonly seconds: number }
  | { readonly type: 'volume'; readonly volume: number }
  | { readonly type: 'toggle-mute' }
  | { readonly type: 'shuffle' }
  | { readonly type: 'cycle-repeat' }
  | { readonly type: 'like' }
  | { readonly type: 'dislike' }
  | { readonly type: 'play-queue-item'; readonly index: number }
  | { readonly type: 'remove-queue-item'; readonly index: number }
  | { readonly type: 'enqueue'; readonly videoId: string; readonly position: EnqueuePosition }
  | { readonly type: 'sign-in'; readonly area?: ScreenArea }
  | { readonly type: 'play-collection'; readonly browseId: string }
  | { readonly type: 'play-track'; readonly browseId: string; readonly videoId: string }
  | { readonly type: 'play-song'; readonly videoId: string }
  | { readonly type: 'pin-collection'; readonly browseId: string }
  | { readonly type: 'unpin-collection'; readonly browseId: string }

export const BRIDGE_PORT = 26539

/** Pear's Chromium DevTools, on loopback only: how the bridge reaches YouTube Music's own page. */
export const PEAR_DEVTOOLS_PORT = 26541
