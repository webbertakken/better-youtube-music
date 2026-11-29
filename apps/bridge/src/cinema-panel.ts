import type { ScreenArea } from '@better-youtube-music/contracts'
import type { Desktop, Point } from '@better-youtube-music/desktop'
import { type Arrangement, arrange } from '@better-youtube-music/layout'
import type { Log } from '@better-youtube-music/log'
import type { WallState } from './wall-state.ts'

/** How often the pointer is read in Cinema: a rest on the edge is noticed within this. */
export const POINTER_POLL_MS = 150
/** The Player's lowest pixels: the pointer pushed against the screen's bottom stands here. */
export const EDGE_BAND_PX = 2
/** Staying on the edge this long is resting there, not passing by. */
export const EDGE_REST_MS = 400
/** The desktop is the truth: `restore` and the window manager restack the Panel behind the bridge's back. */
export const VISIBILITY_SYNC_MS = 2_000

export type CinemaOutcome =
  | { readonly ok: true }
  | { readonly ok: false; readonly status: number; readonly error: string }

export type CinemaPanelOptions = {
  readonly desktop: Desktop
  readonly state: WallState
  readonly log: Log
}

export type CinemaPanel = {
  /** Super+M: shows the hidden Panel with focus, or hides the shown one. */
  readonly toggle: () => Promise<CinemaOutcome>
  /** The Panel's page saw no use: hides it, unless the pointer rests over it. */
  readonly hide: () => Promise<CinemaOutcome>
  /** One pointer read: a rest on the Player's bottom edge shows the Panel, without focus. */
  readonly tick: (now: number) => Promise<void>
  /** Reads the Panel's stacking into the shared state. */
  readonly sync: () => Promise<void>
  readonly start: () => void
  readonly stop: () => void
}

const OUTSIDE_CINEMA: CinemaOutcome = {
  ok: false,
  status: 409,
  error: 'The Panel always shows outside Cinema',
}
const NO_WINDOW: CinemaOutcome = {
  ok: false,
  status: 503,
  error: 'The Panel’s window is not open: run better-youtube-music restore',
}
const POINTER_OVER: CinemaOutcome = {
  ok: false,
  status: 409,
  error: 'The pointer is over the Panel',
}
const PLACED_BY_HAND: CinemaOutcome = {
  ok: false,
  status: 409,
  error: 'Windows are placed by hand on this platform',
}
const DONE: CinemaOutcome = { ok: true }

const inside = ({ x, y }: Point, area: ScreenArea): boolean =>
  x >= area.x && x < area.x + area.width && y >= area.y && y < area.y + area.height

const onBottomEdge = (point: Point, player: ScreenArea): boolean =>
  inside(point, { ...player, y: player.y + player.height - EDGE_BAND_PX, height: EDGE_BAND_PX })

/** Where windows are placed by hand there is no Panel on demand: it always shows, and asking is refused. */
const manualCinemaPanel = (state: WallState, log: Log): CinemaPanel => {
  const refuse = async (): Promise<CinemaOutcome> => {
    log('panel.refused', { reason: 'placed by hand' })
    return PLACED_BY_HAND
  }
  return {
    toggle: refuse,
    hide: refuse,
    tick: async () => undefined,
    sync: async () => state.setPanelVisibility('always'),
    start: () => undefined,
    stop: () => undefined,
  }
}

/**
 * The Cinema Panel: stacked below the full-screen Player while hidden, above it while shown. No window is
 * minimised, and the Panel takes focus only when Super+M asks; the focus goes back when it hides.
 */
export const createCinemaPanel = ({ desktop, state, log }: CinemaPanelOptions): CinemaPanel => {
  if (desktop.placement === 'manual') return manualCinemaPanel(state, log)
  let focusOwner: string | null = null
  let restingSince: number | null = null
  let armed = true
  let reading = false
  let timers: ReturnType<typeof setInterval>[] = []

  const cinema = (): Arrangement | null => {
    const arrangement = arrange(state.settings(), state.screens())
    return arrangement?.panelOnDemand === true ? arrangement : null
  }

  const panelWindow = (): Promise<string | null> => desktop.findWindow('panel')

  const show = async (panel: string, by: 'shortcut' | 'pointer'): Promise<void> => {
    const focus = by === 'shortcut'
    if (focus) {
      const active = await desktop.activeWindow()
      focusOwner = active !== null && !desktop.isSameWindow(active, panel) ? active : null
    }
    await desktop.stackWindow(panel, 'above')
    if (focus) await desktop.focusWindow(panel)
    state.setPanelVisibility('shown')
    log('panel.shown', { by, focus })
  }

  const hideWindow = async (panel: string, by: 'shortcut' | 'idle'): Promise<void> => {
    await desktop.stackWindow(panel, 'below')
    const owner = focusOwner
    focusOwner = null
    const active = await desktop.activeWindow()
    const focusReturned = owner !== null && active !== null && desktop.isSameWindow(active, panel)
    if (focusReturned) await desktop.focusWindow(owner)
    state.setPanelVisibility('hidden')
    log('panel.hidden', { by, focusReturned })
  }

  const refuse = (outcome: CinemaOutcome, reason: string): CinemaOutcome => {
    log('panel.refused', { reason })
    return outcome
  }

  const toggle = async (): Promise<CinemaOutcome> => {
    if (cinema() === null) return refuse(OUTSIDE_CINEMA, 'not cinema')
    const panel = await panelWindow()
    if (panel === null) return refuse(NO_WINDOW, 'no window')
    if ((await desktop.readStacking(panel)) === 'above') await hideWindow(panel, 'shortcut')
    else await show(panel, 'shortcut')
    return DONE
  }

  const hide = async (): Promise<CinemaOutcome> => {
    const arrangement = cinema()
    if (arrangement === null) return refuse(OUTSIDE_CINEMA, 'not cinema')
    const panel = await panelWindow()
    if (panel === null) return refuse(NO_WINDOW, 'no window')
    if ((await desktop.readStacking(panel)) !== 'above') return DONE
    const pointer = await desktop.readPointer()
    if (pointer !== null && inside(pointer, arrangement.panel))
      return refuse(POINTER_OVER, 'pointer over the panel')
    await hideWindow(panel, 'idle')
    return DONE
  }

  const restEnded = async (): Promise<void> => {
    const panel = await panelWindow()
    if (panel === null) return log('panel.window.missing')
    if ((await desktop.readStacking(panel)) !== 'above') await show(panel, 'pointer')
  }

  const readEdge = async (arrangement: Arrangement, now: number): Promise<void> => {
    const pointer = await desktop.readPointer()
    if (pointer === null || !onBottomEdge(pointer, arrangement.player)) {
      restingSince = null
      armed = true
      return
    }
    if (!armed) return
    restingSince ??= now
    if (now - restingSince < EDGE_REST_MS) return
    armed = false
    restingSince = null
    await restEnded()
  }

  const tick = async (now: number): Promise<void> => {
    const arrangement = cinema()
    if (arrangement === null || reading) return
    reading = true
    try {
      await readEdge(arrangement, now)
    } finally {
      reading = false
    }
  }

  const sync = async (): Promise<void> => {
    if (cinema() === null) return state.setPanelVisibility('always')
    const panel = await panelWindow()
    const shown = panel !== null && (await desktop.readStacking(panel)) === 'above'
    state.setPanelVisibility(shown ? 'shown' : 'hidden')
  }

  return {
    toggle,
    hide,
    tick,
    sync,
    start: () => {
      timers = [
        setInterval(() => void tick(Date.now()), POINTER_POLL_MS),
        setInterval(() => void sync(), VISIBILITY_SYNC_MS),
      ]
    },
    stop: () => {
      timers.forEach(clearInterval)
      timers = []
    },
  }
}
