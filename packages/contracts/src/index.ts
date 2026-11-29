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

/**
 * An artist or album named within a line of text: the words it shows and the page it opens,
 * an artist's page (`UC…`) or an album (`MPREb_…`). A line's links come in the order its words do.
 */
export type NameLink = { readonly text: string; readonly browseId: string }

export type QueueItem = {
  /** Position in Pear's queue: the index its queue commands take. */
  readonly index: number
  readonly videoId: string
  readonly title: string
  readonly artist: string
  /** The artists and albums named in `artist`. */
  readonly links: readonly NameLink[]
  readonly durationText: string
  readonly thumbnailUrl: string | null
  readonly isCurrent: boolean
}

/** A song YouTube Music will autoplay once the queue runs out; it has no queue index yet. */
export type AutoplayItem = Omit<QueueItem, 'index' | 'isCurrent'>

export type Queue = {
  readonly items: readonly QueueItem[]
  readonly autoplay: readonly AutoplayItem[]
  /** YouTube Music's own Auto-play setting; null until its page has said. */
  readonly autoplayEnabled: boolean | null
}

/** Nothing queued, and Auto-play not read yet. */
export const EMPTY_QUEUE: Queue = { items: [], autoplay: [], autoplayEnabled: null }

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
  /** The artists and albums named in `subtitle`. */
  readonly links: readonly NameLink[]
  readonly thumbnailUrl: string | null
}

/** One song of a collection. `subtitle`: the artist, or the album for an artist's songs. */
export type Track = {
  readonly videoId: string
  readonly title: string
  readonly subtitle: string
  /** The artists and albums named in `subtitle`. */
  readonly links: readonly NameLink[]
  readonly durationText: string
  readonly thumbnailUrl: string | null
}

/** What a collection holds, as `GET /api/collection?browseId=` answers it. */
export type CollectionContents = {
  readonly browseId: string
  /** Its page's header: a pick opened by name shows these once read. */
  readonly title: string
  readonly subtitle: string
  readonly links: readonly NameLink[]
  readonly thumbnailUrl: string | null
  /** Whether YouTube Music offers a mix (its radio) of it: `play-mix` starts it. */
  readonly hasMix: boolean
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
  /** The artists and albums named in `artist`. */
  readonly links: readonly NameLink[]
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
  | { readonly type: 'settings'; readonly settings: Settings }
  | { readonly type: 'screens'; readonly screens: readonly Screen[] }
  | { readonly type: 'panel-visibility'; readonly visibility: PanelVisibility }
  | { readonly type: 'hidden'; readonly hidden: Hidden }
  | { readonly type: 'placement'; readonly placement: Placement }

/** Whether the platform places the windows (`automatic`) or leaves them to the operator (`manual`). */
export type Placement = 'automatic' | 'manual'

/** Outside Cinema the Panel always shows; in Cinema it is shown over the Player or hidden below it. */
export type PanelVisibility = 'always' | 'shown' | 'hidden'

/** In Cinema, the shown Panel hides after this long without use (docs/specs/006-wall/layouts.md). */
export const CINEMA_IDLE_MS = 8_000

/** The Panel's window title: how `restore` and the bridge find its window. */
export const PANEL_WINDOW_TITLE = 'Better YouTube Music · Queue'

/** A rectangle on the desktop, in pixels: where a window stands (a panel asks Pear's window to stand there). */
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
  /** YouTube Music's own mix of a collection, as its "Start mix" plays it. */
  | { readonly type: 'play-mix'; readonly browseId: string }
  /** Pins any playlist, artist or album, as it was listed; the library's own listing wins when it holds it. */
  | { readonly type: 'pin-collection'; readonly collection: Collection }
  | { readonly type: 'unpin-collection'; readonly browseId: string }
  | { readonly type: 'set-settings'; readonly settings: Settings }
  /** YouTube Music's own Auto-play: what plays once the queue runs out. */
  | { readonly type: 'set-autoplay'; readonly enabled: boolean }
  /** Cinema: shows the Panel over the Player with focus, or hides it (`better-youtube-music panel`, Super+M). */
  | { readonly type: 'toggle-panel' }
  /** Cinema: the Panel's page hides it after a spell without use. */
  | { readonly type: 'hide-panel' }
  /** Hides a playlist (by browse id) or a song or video (by video id) from music; `title` names it in Settings. */
  | {
      readonly type: 'hide-item'
      readonly kind: HiddenKind
      readonly id: string
      readonly title: string
    }
  | { readonly type: 'show-item'; readonly kind: HiddenKind; readonly id: string }

export const BRIDGE_PORT = 26539

/** Pear's Chromium DevTools, on loopback only: how the bridge reaches YouTube Music's own page. */
export const PEAR_DEVTOOLS_PORT = 26541

/** How Better YouTube Music takes screen space (see docs/specs/006-wall/layouts.md). */
export type LayoutMode = 'half-screen' | 'whole-screen' | 'multi-screen'

export type HalfScreenSide = 'left' | 'right' | 'top' | 'bottom'

/** Where a Top or Bottom half's 16:9 area stands on a screen wider than 16:9. */
export type HalfScreenPlace = 'left' | 'centre' | 'right'

/** Which of the two comes first in the half: above, or on the left. */
export type HalfScreenOrder = 'player-first' | 'panel-first'

/** Studio comes later. */
export type WholeScreenStyle = 'cinema'

export type ScreenRole = 'player' | 'panel' | 'off'

/** A connected monitor, as the desktop names it (on X11, `xrandr --listmonitors`). */
export type Screen = {
  readonly name: string
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly primary: boolean
}

/** The operator's layout, as `~/.config/better-youtube-music/settings.json` holds it. */
export type Settings = {
  readonly mode: LayoutMode
  readonly halfScreen: {
    readonly screen: string
    readonly side: HalfScreenSide
    readonly order: HalfScreenOrder
    readonly place: HalfScreenPlace
  }
  readonly wholeScreen: { readonly screen: string; readonly style: WholeScreenStyle }
  /** Each screen's role, by screen name; a screen left out is Off. */
  readonly multiScreen: { readonly roles: Readonly<Record<string, ScreenRole>> }
  /** Pinned and Playing as their own columns once the Panel is wide enough. */
  readonly separateColumns: boolean
}

/** From this width the Panel gives Pinned and Playing their own columns. */
export const SEPARATE_COLUMNS_MIN_WIDTH = 2200

/** Multi-screen gives the Player and the Panel a screen each. */
export const MULTI_SCREEN_MIN = 2

/** An album as its YouTube Music page tells it. `kind`: "Album", "EP", "Single". */
export type AlbumAbout = {
  readonly browseId: string
  readonly title: string
  readonly kind: string
  readonly year: string | null
  /** YouTube Music's description (often Wikipedia's), or null when it has none. */
  readonly description: string | null
  readonly artworkUrl: string | null
}

/** An artist as their YouTube Music page tells it. `audience`: "5.54m monthly audience". */
export type ArtistAbout = {
  readonly browseId: string
  readonly name: string
  readonly description: string | null
  readonly audience: string | null
  readonly thumbnailUrl: string | null
}

/** What YouTube Music tells about a song, as `GET /api/now-playing?videoId=` answers it. */
export type SongAbout = {
  readonly videoId: string
  /** A song (audio track) or a video (music video, live, cover). */
  readonly kind: 'song' | 'video'
  readonly title: string
  /** The artists as YouTube Music writes them: "Daron Malakian and Scars On Broadway". */
  readonly artists: string
  /** The artists named in `artists`. */
  readonly artistLinks: readonly NameLink[]
  readonly year: string | null
  /** A video's counts: "153k views • 1.3k likes". */
  readonly stats: string | null
  /** The album's cover when known, else the song's own artwork. */
  readonly artworkUrl: string | null
  readonly album: AlbumAbout | null
  /** The first linked artist. */
  readonly artist: ArtistAbout | null
  /** Wikipedia's introduction to the song itself, ending with its source and licence; null when it has none. */
  readonly story: string | null
}

/** A sung word, from `startMs` until the next word starts (the last: until its line ends). */
export type LyricWord = { readonly text: string; readonly startMs: number }

/** A sung line, from `startMs` until `endMs`; `words` when the source times each word, else null. */
export type LyricLine = {
  readonly text: string
  readonly startMs: number
  readonly endMs: number
  readonly words: readonly LyricWord[] | null
}

/** A song's words and their source; `lines` when the source times them (karaoke), else null. */
export type Lyrics = {
  readonly text: string
  readonly source: string
  readonly lines: readonly LyricLine[] | null
}

/**
 * An artist's YouTube Music page, as `GET /api/artist?browseId=` answers it.
 * `albums`: newest first, each subtitled with its year; `related`: subtitled with their audience.
 */
export type ArtistPage = {
  readonly about: ArtistAbout
  /** All their songs, most played first, as the collection read of the artist answers them. */
  readonly songs: readonly Track[]
  /** Whether YouTube Music offers a mix of their songs: `play-mix` of the artist starts it. */
  readonly hasMix: boolean
  readonly albums: readonly Collection[]
  readonly related: readonly Collection[]
}

/**
 * `GET /api/artist/playlists?browseId=`: the library's playlists that hold any of an artist's songs, in the
 * library's order, and how many of the library's playlists the bridge has read so far.
 */
export type ArtistPlaylists = {
  readonly browseIds: readonly string[]
  readonly read: number
  readonly total: number
}

/** What can be hidden from music: a playlist, or a song or video (docs/specs/004-interface-design/panels.md). */
export type HiddenKind = 'playlist' | 'video'

/** A hidden playlist (its browse id) or song or video (its video id), with the title Settings lists it by. */
export type HiddenItem = { readonly id: string; readonly title: string }

/**
 * How what is hidden syncs with the operator's private GitHub gist. `synced`: the gist holds it. `syncing`: a change
 * waits to be written. `failed`: the last sync failed (`syncDetail` says why), changes wait. `off`: no token.
 */
export type HiddenSync = 'synced' | 'syncing' | 'failed' | 'off'

export type Hidden = {
  readonly playlists: readonly HiddenItem[]
  readonly videos: readonly HiddenItem[]
  readonly sync: HiddenSync
  readonly syncDetail: string | null
}

/** Before the bridge has read what is hidden. */
export const NOTHING_HIDDEN: Hidden = {
  playlists: [],
  videos: [],
  sync: 'syncing',
  syncDetail: null,
}
