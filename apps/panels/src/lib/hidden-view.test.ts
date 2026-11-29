import { type Hidden, LOADING_LIBRARY, NOTHING_HIDDEN } from '@better-youtube-music/contracts'
import { describe, expect, it } from 'vitest'
import { collection, track } from '../test-data.ts'
import {
  NO_HIDDEN_IDS,
  hiddenIdsOf,
  syncText,
  visibleLibrary,
  visibleTracks,
} from './hidden-view.ts'

const HIDDEN: Hidden = {
  playlists: [{ id: 'VLP1', title: 'Gym' }],
  videos: [{ id: 'v2', title: 'Nemo' }],
  sync: 'synced',
  syncDetail: null,
}

describe('hiddenIdsOf', () => {
  it('collects what is hidden by id (panels.md: Hide from music)', () => {
    const ids = hiddenIdsOf(HIDDEN)
    expect([...ids.playlists]).toEqual(['VLP1'])
    expect([...ids.videos]).toEqual(['v2'])
    expect(NO_HIDDEN_IDS.videos.size).toBe(0)
  })
})

describe('visibleLibrary', () => {
  it('leaves hidden playlists out, and keeps the library as it is when none is', () => {
    const library = {
      ...LOADING_LIBRARY,
      playlists: [collection('playlist', 'P1'), collection('playlist', 'P2')],
    }
    expect(
      visibleLibrary(library, hiddenIdsOf(HIDDEN)).playlists.map((each) => each.browseId),
    ).toEqual(['VLP2'])
    expect(visibleLibrary(library, NO_HIDDEN_IDS)).toBe(library)
  })
})

describe('visibleTracks', () => {
  it('leaves hidden songs out, counting them', () => {
    expect(visibleTracks([track('v1'), track('v2')], hiddenIdsOf(HIDDEN))).toEqual({
      shown: [track('v1')],
      hidden: 1,
    })
  })
})

describe('syncText', () => {
  it('says how what is hidden syncs', () => {
    expect(syncText(HIDDEN)).toBe('Synced with your private GitHub gist.')
    expect(syncText(NOTHING_HIDDEN)).toBe('Syncing with your private GitHub gist…')
    expect(syncText({ ...HIDDEN, sync: 'failed', syncDetail: 'GitHub answered 503' })).toBe(
      'Not synced yet: GitHub answered 503. It tries again within 5 minutes.',
    )
    expect(syncText({ ...HIDDEN, sync: 'failed' })).toBe(
      'Not synced yet: GitHub did not answer. It tries again within 5 minutes.',
    )
    expect(syncText({ ...HIDDEN, sync: 'off' })).toBe(
      'Kept on this machine only: no GitHub token in ~/.secrets/github-gist-api-token.',
    )
  })
})
