import type { NameLink } from '@better-youtube-music/contracts'
import { getContext, setContext } from 'svelte'

/** Opens an artist's page or an album in Contents (panels.md: Names). */
export type OpenName = (link: NameLink) => void

/** The context key; tests provide an opener under it. */
export const OPEN_NAME = Symbol('open-name')

/** The Panel says once how a name opens; every line below it finds out by context. */
export const provideOpenName = (open: OpenName): void => {
  setContext(OPEN_NAME, open)
}

/** How a name opens here; a line outside a Panel (no opener) shows its names as plain words. */
export const openNameHere = (): OpenName | undefined => getContext<OpenName | undefined>(OPEN_NAME)
