import { describe, expect, it } from 'vitest'
import type { BridgeMessage } from '@music-wall/contracts'
import { IDLE_PLAYER } from '@music-wall/contracts'
import { createWallState } from './wall-state.ts'

const ITEM = {
  index: 0,
  videoId: 'v',
  title: 't',
  artist: 'a',
  durationText: '1:00',
  thumbnailUrl: null,
  isCurrent: true,
}

describe('createWallState', () => {
  it('starts offline, idle and empty', () => {
    expect(createWallState().snapshot()).toEqual([
      { type: 'pear', pear: 'offline' },
      { type: 'player', player: IDLE_PLAYER },
      { type: 'queue', queue: { items: [] } },
    ])
  })

  it('tells listeners of real changes only, until they unsubscribe', () => {
    const state = createWallState()
    const heard: BridgeMessage[] = []
    const unsubscribe = state.subscribe((message) => heard.push(message))

    state.setPear('offline')
    state.setPear('online')
    state.setPlayer(IDLE_PLAYER)
    state.setPlayer({ ...IDLE_PLAYER, isPlaying: true })
    state.setQueue({ items: [] })
    state.setQueue({ items: [ITEM] })
    state.setQueue({ items: [{ ...ITEM }] })
    unsubscribe()
    state.setPear('offline')

    expect(heard).toEqual([
      { type: 'pear', pear: 'online' },
      { type: 'player', player: { ...IDLE_PLAYER, isPlaying: true } },
      { type: 'queue', queue: { items: [ITEM] } },
    ])
    expect(state.player().isPlaying).toBe(true)
  })
})
