export type Panel = 'queue' | 'home'

/** `#/queue` is the wall's panel; anything else is the home page that links to it. */
export const panelOf = (hash: string): Panel =>
  hash.replace(/^#\/?/u, '') === 'queue' ? 'queue' : 'home'

/** The window title the wall command finds the panel's window by. Keep in step with apps/wall. */
export const titleOf = (panel: Panel): string =>
  panel === 'queue' ? 'Better YouTube Music · Queue' : 'Better YouTube Music'
