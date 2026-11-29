import type { Command } from '@better-youtube-music/contracts'
import type { Log } from '@better-youtube-music/log'
import { BRIDGE_URL } from './restore.ts'
import type { System } from './system.ts'

const TOGGLE: Command = { type: 'toggle-panel' }

const reasonOf = (status: number, text: string): string => {
  try {
    const { error } = JSON.parse(text) as { error?: unknown }
    if (typeof error === 'string') return error
  } catch {
    // Not JSON: the status says enough.
  }
  return `the bridge answered ${status}`
}

/** `better-youtube-music panel` (Super+M): the bridge shows the Cinema Panel with focus, or hides it. */
export const togglePanel = async (system: System, log: Log): Promise<boolean> => {
  // Started by the Panel key, this program may take the foreground; the bridge, which focuses the Panel, may not.
  if (system.desktop.placement === 'automatic') await system.desktop.lendFocus()
  const answer = await system.post(`${BRIDGE_URL}/api/commands`, TOGGLE)
  if (answer === null) {
    log('panel failed', { detail: 'the bridge is not running: run better-youtube-music restore' })
    return false
  }
  if (answer.status === 204) {
    log('panel ok', { detail: 'toggled' })
    return true
  }
  log('panel failed', { detail: reasonOf(answer.status, answer.text) })
  return false
}
