import { CINEMA_IDLE_MS } from '@better-youtube-music/contracts'

/** What decides whether the Cinema Panel counts towards hiding. */
export type CinemaIdleState = {
  /** The Panel stands over the Player on demand (Cinema), and shows now. */
  readonly shown: boolean
  /** The pointer rests over the Panel, or its search holds text: never hide then. */
  readonly held: boolean
}

export type CinemaIdle = {
  readonly update: (state: CinemaIdleState) => void
  /** A pointer move, press, key or wheel: count from zero again. */
  readonly use: () => void
  readonly dispose: () => void
}

/** The shown Cinema Panel's idle count: `onIdle` once it went unused for `CINEMA_IDLE_MS`. */
export const createCinemaIdle = (onIdle: () => void): CinemaIdle => {
  let current: CinemaIdleState = { shown: false, held: false }
  let timer: ReturnType<typeof setTimeout> | null = null

  const restart = (): void => {
    if (timer !== null) clearTimeout(timer)
    timer = null
    if (current.shown && !current.held) timer = setTimeout(onIdle, CINEMA_IDLE_MS)
  }

  return {
    update: (state) => {
      current = state
      restart()
    },
    use: restart,
    dispose: () => {
      current = { shown: false, held: false }
      restart()
    },
  }
}
