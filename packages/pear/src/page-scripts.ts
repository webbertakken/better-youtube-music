/**
 * Expressions the bridge evaluates inside YouTube Music's page (through Pear's DevTools port).
 * Each is a fixed text; the only value ever spliced in is JSON-encoded after validation.
 */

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

/** The library page after `token`. The token is spliced in as a JSON string literal. */
export const libraryPageScript = (token: string): string => `(() => {
  const app = document.querySelector('ytmusic-app')
  return app ? app.networkManager.fetch('/browse', { continuation: ${JSON.stringify(token)} }) : null
})()`

/** The autoplay items YouTube Music has lined up after the queue. */
export const AUTOPLAY_SCRIPT = `(() => {
  const queue = document.querySelector('#queue')
  return queue?.queue?.store?.store?.getState()?.queue?.automixItems ?? []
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

const PLAYLIST_ID = /^[\w-]{2,128}$/u

export const isPlaylistId = (value: unknown): value is string =>
  typeof value === 'string' && PLAYLIST_ID.test(value)

/** Starts a playlist the way a click in YouTube Music does: a navigation to its watch endpoint. */
export const playPlaylistScript = (playlistId: string): string => {
  if (!isPlaylistId(playlistId)) throw new Error(`not a playlist id: ${playlistId}`)
  return `(() => {
  const app = document.querySelector('ytmusic-app')
  if (!app) return false
  app.dispatchEvent(new CustomEvent('yt-navigate', {
    bubbles: true,
    composed: true,
    detail: { endpoint: { watchEndpoint: { playlistId: ${JSON.stringify(playlistId)} } } },
  }))
  return true
})()`
}
