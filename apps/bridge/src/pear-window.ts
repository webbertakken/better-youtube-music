import type { ScreenArea } from '@better-youtube-music/contracts'
import {
  type Run,
  isPearWindow,
  listWindows,
  placeWindow,
  raiseWindow,
} from '@better-youtube-music/desktop'
import type { PearWindow } from './command-runner.ts'

/** Pear's window on this desktop, moved and raised through `wmctrl`. */
export const createPearWindow = (run: Run, host: string): PearWindow => ({
  showAt: async (area: ScreenArea) => {
    const pear = (await listWindows(run, host)).find(isPearWindow)
    if (pear === undefined) return false
    await placeWindow(run, pear.id, area)
    await raiseWindow(run, pear.id)
    return true
  },
})
