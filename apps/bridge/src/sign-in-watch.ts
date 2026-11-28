import type { LibraryStatus } from '@better-youtube-music/contracts'
import type { WallState } from './wall-state.ts'

/**
 * Calls `onSignedIn` each time the library goes from signed out to read: the moment a sign-in finished,
 * when Pear's window can go back to its place on the wall.
 */
export const watchSignIn = (state: WallState, onSignedIn: () => void): (() => void) => {
  let previous: LibraryStatus = state.library().status
  return state.subscribe((message) => {
    if (message.type !== 'library') return
    const next = message.library.status
    if (previous === 'signed-out' && next === 'ready') onSignedIn()
    previous = next
  })
}
