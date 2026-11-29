/**
 * Expressions the bridge evaluates inside YouTube Music's page (through Pear's DevTools port).
 * Each is a fixed text; the only value ever spliced in is JSON-encoded after validation.
 */

import { type DiscographyBrowse, isDiscographyBrowse } from './artist.ts'
import { collectionKindOf, isPlaylistId, isVideoId } from './collection-ids.ts'
import { type MixEndpoint, isMixEndpoint } from './collection.ts'
import { LIBRARY_BROWSE_IDS } from './library.ts'

/**
 * Whether the page is signed in, and the first library page. The page's network manager carries the
 * account's credentials, which is why this runs there rather than in the bridge.
 */
export const LIBRARY_SCRIPT = `(async () => {
  const app = document.querySelector('ytmusic-app')
  const signedIn = window.ytcfg?.get?.('LOGGED_IN') === true
  if (!app || !signedIn) return { signedIn, page: null }
  return { signedIn, page: await app.networkManager.fetch('/browse', { browseId: 'FEmusic_liked_playlists' }) }
})()`

/** A browse page: a library shelf or a collection. Only those ids are ever spliced in, JSON-encoded. */
export const browseScript = (browseId: string): string => {
  const isLibrary = Object.values(LIBRARY_BROWSE_IDS).includes(browseId)
  if (!isLibrary && collectionKindOf(browseId) === null)
    throw new Error(`not a browse id: ${browseId}`)
  return `(() => {
  const app = document.querySelector('ytmusic-app')
  return app ? app.networkManager.fetch('/browse', { browseId: ${JSON.stringify(browseId)} }) : null
})()`
}

/** An artist's discography: their Albums shelf's "More". Only a validated id and params are spliced in. */
export const discographyScript = ({ browseId, params }: DiscographyBrowse): string => {
  if (!isDiscographyBrowse(browseId, params))
    throw new Error(`not a discography: ${browseId} ${params}`)
  return `(() => {
  const app = document.querySelector('ytmusic-app')
  return app ? app.networkManager.fetch('/browse', ${JSON.stringify({ browseId, params })}) : null
})()`
}

/** The page after `token` (library or collection). The token is spliced in as a JSON string literal. */
export const continuationScript = (token: string): string => `(() => {
  const app = document.querySelector('ytmusic-app')
  return app ? app.networkManager.fetch('/browse', { continuation: ${JSON.stringify(token)} }) : null
})()`

/** Where the video is, to the millisecond, and whether it plays: Pear's own position is whole seconds, or none. */
export const PLAYBACK_SCRIPT = `(() => {
  const video = document.querySelector('video')
  return video ? { currentTime: video.currentTime, paused: video.paused } : null
})()`

/** The autoplay items YouTube Music has lined up after the queue, and whether its Auto-play is on (null: unsaid). */
export const AUTOPLAY_SCRIPT = `(() => {
  const queue = document.querySelector('#queue')?.queue?.store?.store?.getState()?.queue
  return { items: queue?.automixItems ?? [], enabled: typeof queue?.autoplay === 'boolean' ? queue.autoplay : null }
})()`

/**
 * Turns YouTube Music's Auto-play on or off through its own switch (`#automix`), pressed only when it differs, as a
 * click does. Answers `set`, `unchanged` (pressed, but it did not turn) or `no-switch`.
 */
export const autoplayScript = (enabled: boolean): string => `(() => {
  const wanted = ${JSON.stringify(enabled)}
  const toggle = document.querySelector('#automix')
  if (!toggle) return 'no-switch'
  if (toggle.checked !== wanted) toggle.click()
  return toggle.checked === wanted ? 'set' : 'unchanged'
})()`

/**
 * Sends Pear to Google's sign-in, through the link YouTube Music itself shows when signed out.
 * Answers `started` (also when Pear is on Google's sign-in already), `signed-in` (nothing to do) or `no-link`.
 */
export const SIGN_IN_SCRIPT = `(() => {
  if (window.location.hostname === 'accounts.google.com') return 'started'
  if (window.ytcfg?.get?.('LOGGED_IN') === true) return 'signed-in'
  const link = [...document.querySelectorAll('a')].find((a) => a.href.startsWith('https://accounts.google.com/ServiceLogin'))
  if (!link) return 'no-link'
  window.location.assign(link.href)
  return 'started'
})()`

/** What a click in YouTube Music plays: a list from its start, or a song within a list (or alone). */
export type WatchTarget =
  | { readonly playlistId: string; readonly videoId?: string }
  | { readonly videoId: string; readonly playlistId?: string }

/** Starts playing the way a click in YouTube Music does: a navigation to a watch endpoint of validated ids. */
export const playScript = (target: WatchTarget): string => {
  const { playlistId, videoId } = target
  if (playlistId !== undefined && !isPlaylistId(playlistId))
    throw new Error(`not a playlist id: ${playlistId}`)
  if (videoId !== undefined && !isVideoId(videoId)) throw new Error(`not a video id: ${videoId}`)
  const watchEndpoint = {
    ...(videoId === undefined ? {} : { videoId }),
    ...(playlistId === undefined ? {} : { playlistId }),
  }
  return `(() => {
  const app = document.querySelector('ytmusic-app')
  if (!app) return false
  app.dispatchEvent(new CustomEvent('yt-navigate', {
    bubbles: true,
    composed: true,
    detail: { endpoint: { watchEndpoint: ${JSON.stringify(watchEndpoint)} } },
  }))
  return true
})()`
}

/** Starts YouTube Music's mix of a collection, as its "Start mix" does. Only a validated list and params go in. */
export const mixScript = (mix: MixEndpoint): string => {
  if (!isMixEndpoint(mix)) throw new Error(`not a mix: ${JSON.stringify(mix)}`)
  const watchPlaylistEndpoint = { playlistId: mix.playlistId, params: mix.params }
  return `(() => {
  const app = document.querySelector('ytmusic-app')
  if (!app) return false
  app.dispatchEvent(new CustomEvent('yt-navigate', {
    bubbles: true,
    composed: true,
    detail: { endpoint: { watchPlaylistEndpoint: ${JSON.stringify(watchPlaylistEndpoint)} } },
  }))
  return true
})()`
}

/** YouTube Music's watch page for a song (`/next`): what it names as its album, artist and year. Read only. */
export const nextScript = (videoId: string): string => {
  if (!isVideoId(videoId)) throw new Error(`not a video id: ${videoId}`)
  return `(() => {
  const app = document.querySelector('ytmusic-app')
  return app ? app.networkManager.fetch('/next', { videoId: ${JSON.stringify(videoId)} }) : null
})()`
}

/** A Lyrics tab's id: `MPLYt_` and the id YouTube Music gives it. */
const LYRICS_ID = /^MPLYt_[\w-]+$/u

/** A watch page's Lyrics tab. Only a validated lyrics id is spliced in, JSON-encoded. */
export const lyricsScript = (browseId: string): string => {
  if (!LYRICS_ID.test(browseId)) throw new Error(`not a lyrics id: ${browseId}`)
  return `(() => {
  const app = document.querySelector('ytmusic-app')
  return app ? app.networkManager.fetch('/browse', { browseId: ${JSON.stringify(browseId)} }) : null
})()`
}
