import { describe, expect, it } from 'vitest'
import { type BridgeMessage, IDLE_PLAYER, LOADING_LIBRARY } from '@better-youtube-music/contracts'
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
const LIST = {
  kind: 'playlist' as const,
  browseId: 'VLLM',
  title: 'Liked music',
  subtitle: '',
  thumbnailUrl: null,
}

describe('createWallState', () => {
  it('starts offline, idle, empty and loading the library', () => {
    expect(createWallState().snapshot()).toEqual([
      { type: 'pear', pear: 'offline' },
      { type: 'player', player: IDLE_PLAYER },
      { type: 'queue', queue: { items: [], autoplay: [] } },
      { type: 'library', library: LOADING_LIBRARY },
      { type: 'pins', pins: [] },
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
    state.setQueue({ items: [], autoplay: [] })
    state.setQueue({ items: [ITEM], autoplay: [] })
    state.setQueue({ items: [{ ...ITEM }], autoplay: [] })
    state.setLibrary({ ...LOADING_LIBRARY, status: 'ready', playlists: [LIST] })
    state.setPins([LIST])
    state.setPins([{ ...LIST }])
    unsubscribe()
    state.setPear('offline')

    expect(heard.map((message) => message.type)).toEqual([
      'pear',
      'player',
      'queue',
      'library',
      'pins',
    ])
    expect(state.player().isPlaying).toBe(true)
    expect(state.queue().items).toEqual([ITEM])
    expect(state.library().status).toBe('ready')
    expect(state.pins()).toEqual([LIST])
  })
})
