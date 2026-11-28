import type { Command, Player } from '@better-youtube-music/contracts'

/** How far ← and → seek. */
export const SEEK_STEP_SECONDS = 10

export type KeyPress = {
  readonly key: string
  readonly ctrlKey: boolean
  readonly altKey: boolean
  readonly metaKey: boolean
  /** The focused element is a text field, where keys type rather than control. */
  readonly inTextField: boolean
}

/** The command a key press means on the wall, or `null` when it means nothing here. */
export const commandForKey = (press: KeyPress, player: Player): Command | null => {
  if (press.inTextField || press.ctrlKey || press.altKey || press.metaKey) return null
  switch (press.key) {
    case ' ':
      return { type: 'toggle-play' }
    case 'n':
    case 'N':
      return { type: 'next' }
    case 'p':
    case 'P':
      return { type: 'previous' }
    case 'ArrowRight':
      return { type: 'seek', seconds: player.positionSeconds + SEEK_STEP_SECONDS }
    case 'ArrowLeft':
      return { type: 'seek', seconds: Math.max(0, player.positionSeconds - SEEK_STEP_SECONDS) }
    default:
      return null
  }
}

/** Text fields, where every key belongs to the typing. */
export const isTextField = (element: Element | null): boolean =>
  element instanceof HTMLTextAreaElement ||
  (element instanceof HTMLInputElement && !['range', 'button', 'checkbox'].includes(element.type))
