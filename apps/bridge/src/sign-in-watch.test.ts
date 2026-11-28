import { describe, expect, it, vi } from 'vitest'
import { watchSignIn } from './sign-in-watch.ts'
import { createWallState } from './wall-state.ts'

describe('watchSignIn', () => {
  it('fires when a signed-out library becomes read, not otherwise', () => {
    const state = createWallState()
    const onSignedIn = vi.fn()
    const stop = watchSignIn(state, onSignedIn)
    state.setLibrary({ status: 'ready', playlists: [] })
    expect(onSignedIn).not.toHaveBeenCalled()
    state.setLibrary({ status: 'signed-out', playlists: [] })
    state.setPear('online')
    state.setLibrary({ status: 'ready', playlists: [] })
    expect(onSignedIn).toHaveBeenCalledTimes(1)
    state.setLibrary({ status: 'signed-out', playlists: [] })
    stop()
    state.setLibrary({ status: 'ready', playlists: [] })
    expect(onSignedIn).toHaveBeenCalledTimes(1)
  })
})
