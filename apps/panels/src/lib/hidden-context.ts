import { getContext, setContext } from 'svelte'
import { type HiddenIds, NO_HIDDEN_IDS } from './hidden-view.ts'

/** The context key; tests provide hidden ids under it. */
export const HIDDEN_IDS = Symbol('hidden-ids')

/** The Panel says once what is hidden; every list below it reads it by context, as it changes. */
export const provideHiddenIds = (read: () => HiddenIds): void => {
  setContext(HIDDEN_IDS, read)
}

/** What is hidden here; outside a Panel nothing is. */
export const hiddenIdsHere = (): (() => HiddenIds) =>
  getContext<(() => HiddenIds) | undefined>(HIDDEN_IDS) ?? (() => NO_HIDDEN_IDS)
