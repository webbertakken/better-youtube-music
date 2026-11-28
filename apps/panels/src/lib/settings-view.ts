import type { Screen, ScreenRole, Settings } from '@better-youtube-music/contracts'

export const roleOf = (settings: Settings, screen: string): ScreenRole =>
  settings.multiScreen.roles[screen] ?? 'off'

/**
 * The roles with `screen` given `role`. A screen that held that role swaps: it takes `screen`'s former role,
 * so the Player and the Panel move rather than vanish.
 */
export const withRole = (settings: Settings, screen: string, role: ScreenRole): Settings => {
  const former = roleOf(settings, screen)
  const roles: Record<string, ScreenRole> = {}
  for (const [name, held] of Object.entries(settings.multiScreen.roles)) {
    const next = name === screen ? role : held === role && role !== 'off' ? former : held
    if (next !== 'off') roles[name] = next
  }
  if (role !== 'off') roles[screen] = role
  return { ...settings, multiScreen: { roles } }
}

/** The Player and the Panel must stand somewhere: their screens offer no Off. */
export const canTurnOff = (settings: Settings, screen: string): boolean => {
  const role = roleOf(settings, screen)
  return role !== 'player' && role !== 'panel'
}

/** "DP-2 · 2560 × 1440", and "main" for the primary screen. */
export const screenLabel = (screen: Screen): string =>
  `${screen.name} · ${screen.width} × ${screen.height}${screen.primary ? ' · main' : ''}`

/** "DP-0 · main": a screen's name, and "main" for the primary screen. */
export const screenName = (screen: Screen): string =>
  `${screen.name}${screen.primary ? ' · main' : ''}`
