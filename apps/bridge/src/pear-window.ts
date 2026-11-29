import type { ScreenArea } from '@better-youtube-music/contracts'
import type { Desktop } from '@better-youtube-music/desktop'
import type { PearWindow } from './command-runner.ts'

/** Pear's window, moved and raised through the desktop port; where windows are placed by hand, left alone. */
export const createPearWindow = (desktop: Desktop): PearWindow => ({
  showAt: async (area: ScreenArea) => {
    if (desktop.placement === 'manual') return false
    const pear = await desktop.findWindow('player')
    if (pear === null) return false
    await desktop.placeWindow(pear, area)
    await desktop.focusWindow(pear)
    return true
  },
})
