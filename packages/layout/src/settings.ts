import {
  type HalfScreenOrder,
  type HalfScreenPlace,
  type HalfScreenSide,
  type LayoutMode,
  type Screen,
  type ScreenRole,
  type Settings,
  type WholeScreenStyle,
  MULTI_SCREEN_MIN,
} from '@better-youtube-music/contracts'

/** The wall's own screen, the left one; any other connected screen can stand in. */
export const DEFAULT_SCREEN = 'DP-2'

export type SettingsPart = 'file' | keyof Settings

export type SettingsProblem = { readonly part: SettingsPart; readonly reason: string }

/** The connected screens, or null when the platform cannot tell (windows placed by hand). */
export type KnownScreens = readonly Screen[] | null

export type ResolvedSettings = {
  readonly settings: Settings
  readonly problems: readonly SettingsProblem[]
}

const MODES: readonly LayoutMode[] = ['half-screen', 'whole-screen', 'multi-screen']
const SIDES: readonly HalfScreenSide[] = ['left', 'right', 'top', 'bottom']
const ORDERS: readonly HalfScreenOrder[] = ['player-first', 'panel-first']
const PLACES: readonly HalfScreenPlace[] = ['left', 'centre', 'right']
const STYLES: readonly WholeScreenStyle[] = ['cinema']
const ROLES: readonly ScreenRole[] = ['player', 'panel', 'off']
/** A role settings once held; a screen stored with it is Off. */
const RETIRED_ROLE = 'stream'
const ROLE_NAMES: Readonly<Record<'player' | 'panel', string>> = {
  player: 'the Player',
  panel: 'the Panel',
}

/** DP-2 when connected, else the primary screen, else the first; DP-2 when none is connected. */
const homeScreen = (screens: readonly Screen[]): string =>
  (
    screens.find((each) => each.name === DEFAULT_SCREEN) ??
    screens.find((each) => each.primary) ??
    screens[0]
  )?.name ?? DEFAULT_SCREEN

/** Stage: the Player on the home screen, the Panel on the first other screen that is not the primary. */
const stage = (screens: readonly Screen[]): Record<string, ScreenRole> => {
  const player = homeScreen(screens)
  const others = screens.filter((each) => each.name !== player)
  const panel = others.find((each) => !each.primary) ?? others[0]
  return panel === undefined
    ? { [player]: 'player' }
    : { [player]: 'player', [panel.name]: 'panel' }
}

export const defaultSettings = (screens: KnownScreens): Settings => {
  const known = screens ?? []
  return {
    mode: 'half-screen',
    halfScreen: { screen: homeScreen(known), side: 'left', order: 'player-first', place: 'left' },
    wholeScreen: { screen: homeScreen(known), style: 'cinema' },
    multiScreen: { roles: stage(known) },
    separateColumns: true,
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

type PartRead<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly reason: string }

const read = <T>(value: T): PartRead<T> => ({ ok: true, value })
const refuse = <T>(reason: string): PartRead<T> => ({ ok: false, reason })

/** Unknown screens hold any name: nothing can be checked. */
const isConnected = (screens: KnownScreens, name: string): boolean =>
  screens === null || screens.some((each) => each.name === name)

/** Too few screens for Multi-screen; unknown screens are not too few. */
const tooFewForMultiScreen = (screens: KnownScreens): boolean =>
  screens !== null && screens.length < MULTI_SCREEN_MIN

const readScreen = (screens: KnownScreens, name: unknown): PartRead<string> => {
  if (typeof name !== 'string') return refuse('screen is not a screen name')
  return isConnected(screens, name) ? read(name) : refuse(`${name} is not connected`)
}

const readHalfScreen = (
  value: unknown,
  screens: KnownScreens,
): PartRead<Settings['halfScreen']> => {
  if (!isRecord(value)) return refuse('not an object')
  const screen = readScreen(screens, value['screen'])
  if (!screen.ok) return screen
  const side = value['side']
  if (!SIDES.includes(side as HalfScreenSide)) return refuse('unknown side')
  // A half screen stored without an order or a place takes the Player first, at the left.
  const order = value['order'] ?? 'player-first'
  if (!ORDERS.includes(order as HalfScreenOrder)) return refuse('unknown order')
  const place = value['place'] ?? 'left'
  if (!PLACES.includes(place as HalfScreenPlace)) return refuse('unknown place')
  return read({
    screen: screen.value,
    side: side as HalfScreenSide,
    order: order as HalfScreenOrder,
    place: place as HalfScreenPlace,
  })
}

const readWholeScreen = (
  value: unknown,
  screens: KnownScreens,
): PartRead<Settings['wholeScreen']> => {
  if (!isRecord(value)) return refuse('not an object')
  const screen = readScreen(screens, value['screen'])
  if (!screen.ok) return screen
  const style = value['style']
  return STYLES.includes(style as WholeScreenStyle)
    ? read({ screen: screen.value, style: style as WholeScreenStyle })
    : refuse('unknown style')
}

const readMultiScreen = (
  value: unknown,
  screens: KnownScreens,
): PartRead<Settings['multiScreen']> => {
  if (!isRecord(value)) return refuse('not an object')
  const roles = value['roles']
  if (!isRecord(roles)) return refuse('roles is not an object')
  const kept: Record<string, ScreenRole> = {}
  for (const [name, role] of Object.entries(roles)) {
    if (role === RETIRED_ROLE) continue
    if (!ROLES.includes(role as ScreenRole)) return refuse(`${name} has an unknown role`)
    if (!isConnected(screens, name)) return refuse(`${name} is not connected`)
    if (role !== 'off') kept[name] = role as ScreenRole
  }
  // With one screen there is no Multi-screen to complete: the mode falls back instead. Unknown screens: as stored.
  if (screens === null || tooFewForMultiScreen(screens)) return read({ roles: kept })
  const held = Object.values(kept)
  for (const role of ['player', 'panel'] as const) {
    const count = held.filter((each) => each === role).length
    if (count > 1) return refuse(`two screens are ${ROLE_NAMES[role]}`)
    if (count === 0) return refuse(`no screen is ${ROLE_NAMES[role]}`)
  }
  return read({ roles: kept })
}

const readSwitch = (value: unknown): PartRead<boolean> =>
  typeof value === 'boolean' ? read(value) : refuse('not on or off')

const readMode = (value: unknown, screens: KnownScreens): PartRead<LayoutMode> => {
  if (!MODES.includes(value as LayoutMode)) return refuse('unknown mode')
  return value === 'multi-screen' && tooFewForMultiScreen(screens)
    ? refuse('multi-screen needs two screens')
    : read(value as LayoutMode)
}

/**
 * Stored settings checked against the connected screens. A part that is missing or wrong falls back to its default
 * alone; each wrong part is a problem. Nothing stored (`undefined`) is the defaults, without problems.
 */
export const resolveSettings = (value: unknown, screens: KnownScreens): ResolvedSettings => {
  const defaults = defaultSettings(screens)
  if (value === undefined) return { settings: defaults, problems: [] }
  if (!isRecord(value))
    return { settings: defaults, problems: [{ part: 'file', reason: 'not a settings object' }] }
  const problems: SettingsProblem[] = []
  const take = <K extends keyof Settings>(part: K, result: PartRead<Settings[K]>): Settings[K] => {
    if (result.ok) return result.value
    problems.push({ part, reason: result.reason })
    return defaults[part]
  }
  const settings: Settings = {
    mode: take('mode', readMode(value['mode'], screens)),
    halfScreen: take('halfScreen', readHalfScreen(value['halfScreen'], screens)),
    wholeScreen: take('wholeScreen', readWholeScreen(value['wholeScreen'], screens)),
    multiScreen: take('multiScreen', readMultiScreen(value['multiScreen'], screens)),
    separateColumns: take('separateColumns', readSwitch(value['separateColumns'])),
  }
  return { settings, problems }
}

/** The settings file's text resolved: no file is the defaults; text that is not JSON is a `file` problem. */
export const resolveSettingsText = (
  text: string | null,
  screens: KnownScreens,
): ResolvedSettings => {
  if (text === null) return resolveSettings(undefined, screens)
  try {
    return resolveSettings(JSON.parse(text), screens)
  } catch {
    return {
      settings: defaultSettings(screens),
      problems: [{ part: 'file', reason: 'not JSON' }],
    }
  }
}

/** The settings file's text: what `resolveSettingsText` reads back. */
export const settingsText = (settings: Settings): string => `${JSON.stringify(settings, null, 2)}\n`
