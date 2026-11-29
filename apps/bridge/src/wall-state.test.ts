import { describe, expect, it } from 'vitest'
import {
  type BridgeMessage,
  IDLE_PLAYER,
  LOADING_LIBRARY,
  NOTHING_HIDDEN,
} from '@better-youtube-music/contracts'
import { defaultSettings } from '@better-youtube-music/layout'
import { createWallState } from './wall-state.ts'

const SCREEN = { name: 'DP-2', x: 0, y: 0, width: 2560, height: 1440, primary: false }

const ITEM = {
  index: 0,
  videoId: 'v',
  title: 't',
  artist: 'a',
  links: [],
  durationText: '1:00',
  thumbnailUrl: null,
  isCurrent: true,
}
const LIST = {
  kind: 'playlist' as const,
  browseId: 'VLLM',
  title: 'Liked music',
  subtitle: '',
  links: [],
  thumbnailUrl: null,
}

describe('createWallState', () => {
  it('starts offline, idle, empty and loading the library', () => {
    expect(createWallState().snapshot()).toEqual([
      { type: 'pear', pear: 'offline' },
      { type: 'player', player: IDLE_PLAYER },
      { type: 'queue', queue: { items: [], autoplay: [], autoplayEnabled: null } },
      { type: 'library', library: LOADING_LIBRARY },
      { type: 'pins', pins: [] },
      { type: 'settings', settings: defaultSettings([]) },
      { type: 'screens', screens: [] },
      { type: 'panel-visibility', visibility: 'always' },
      { type: 'hidden', hidden: NOTHING_HIDDEN },
      { type: 'placement', placement: 'automatic' },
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
    state.setQueue({ items: [], autoplay: [], autoplayEnabled: null })
    state.setQueue({ items: [ITEM], autoplay: [], autoplayEnabled: null })
    state.setQueue({ items: [{ ...ITEM }], autoplay: [], autoplayEnabled: null })
    state.setLibrary({ ...LOADING_LIBRARY, status: 'ready', playlists: [LIST] })
    state.setPins([LIST])
    state.setPins([{ ...LIST }])
    state.setSettings({ ...defaultSettings([]), separateColumns: false })
    state.setScreens([SCREEN])
    state.setScreens([{ ...SCREEN }])
    state.setPanelVisibility('always')
    state.setPanelVisibility('hidden')
    state.setHidden({ ...NOTHING_HIDDEN, sync: 'off' })
    state.setPlacement('automatic')
    state.setPlacement('manual')
    unsubscribe()
    state.setPear('offline')

    expect(heard.map((message) => message.type)).toEqual([
      'pear',
      'player',
      'queue',
      'library',
      'pins',
      'settings',
      'screens',
      'panel-visibility',
      'hidden',
      'placement',
    ])
    expect(state.placement()).toBe('manual')
    expect(state.hidden().sync).toBe('off')
    expect(state.panelVisibility()).toBe('hidden')
    expect(state.settings().separateColumns).toBe(false)
    expect(state.screens()).toEqual([SCREEN])
    expect(state.player().isPlaying).toBe(true)
    expect(state.queue().items).toEqual([ITEM])
    expect(state.library().status).toBe('ready')
    expect(state.pins()).toEqual([LIST])
  })
})
