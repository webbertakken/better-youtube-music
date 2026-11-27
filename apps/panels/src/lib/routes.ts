export type Panel = 'queue' | 'controls' | 'home'

/** `#/queue` and `#/controls` are the panels; anything else is the home page that links to both. */
export const panelOf = (hash: string): Panel => {
  const route = hash.replace(/^#\/?/u, '')
  return route === 'queue' || route === 'controls' ? route : 'home'
}

/** The window title the wall command finds a panel's window by. Keep in step with apps/wall. */
export const titleOf = (panel: Panel): string =>
  panel === 'queue'
    ? 'Music wall · Queue'
    : panel === 'controls'
      ? 'Music wall · Controls'
      : 'Music wall'
