import { PANEL_WINDOW_TITLE } from '@better-youtube-music/contracts'

export type Panel = 'queue' | 'home'

/** `#/queue` is the wall's panel; anything else is the home page that links to it. */
export const panelOf = (hash: string): Panel =>
  hash.replace(/^#\/?/u, '') === 'queue' ? 'queue' : 'home'

/** The window title `restore` and the bridge find the panel's window by. */
export const titleOf = (panel: Panel): string =>
  panel === 'queue' ? PANEL_WINDOW_TITLE : 'Better YouTube Music'
