import { describe, expect, it } from 'vitest'
import { IDLE_PLAYER } from '@better-youtube-music/contracts'
import { applyPearEvent, asLikeState, parsePearEvent, parsePlayback, toSong } from './player.ts'

const SONG_INFO = {
  title: 'The Watcher',
  artist: 'ARCH ENEMY',
  album: null,
  imageSrc: 'https://i.ytimg.com/vi/h5nDeMvPJZE/hq720.jpg',
  songDuration: 298,
  videoId: 'h5nDeMvPJZE',
}

const event = (message: object) => {
  const parsed = parsePearEvent(JSON.stringify(message))
  if (parsed === null) throw new Error('expected an event')
  return parsed
}

describe('toSong', () => {
  it('reads Pear song info', () => {
    expect(toSong(SONG_INFO)).toEqual({
      videoId: 'h5nDeMvPJZE',
      title: 'The Watcher',
      artist: 'ARCH ENEMY',
      album: null,
      artworkUrl: 'https://i.ytimg.com/vi/h5nDeMvPJZE/hq720.jpg',
      durationSeconds: 298,
    })
  })

  it('fills missing fields and rejects a song without a video id', () => {
    expect(toSong({ videoId: 'v' })).toEqual({
      videoId: 'v',
      title: '',
      artist: '',
      album: null,
      artworkUrl: null,
      durationSeconds: 0,
    })
    expect(toSong(undefined)).toBeNull()
  })
})

describe('parsePearEvent', () => {
  it('reads PLAYER_INFO as a snapshot', () => {
    expect(
      event({
        type: 'PLAYER_INFO',
        song: SONG_INFO,
        isPlaying: true,
        muted: false,
        position: 12,
        volume: 40,
        repeat: 'ALL',
        shuffle: true,
      }),
    ).toEqual({
      kind: 'snapshot',
      changes: {
        song: toSong(SONG_INFO),
        isPlaying: true,
        muted: false,
        positionSeconds: 12,
        volume: 40,
        repeat: 'ALL',
        shuffle: true,
      },
    })
  })

  it('reads VIDEO_CHANGED as a song change', () => {
    expect(event({ type: 'VIDEO_CHANGED', song: SONG_INFO, position: 0 })).toEqual({
      kind: 'song-changed',
      changes: { song: toSong(SONG_INFO), positionSeconds: 0 },
    })
  })

  it('reads every other state message as a change of what it names', () => {
    expect(event({ type: 'POSITION_CHANGED', position: 5 }).changes).toEqual({ positionSeconds: 5 })
    expect(event({ type: 'VOLUME_CHANGED', volume: 3, muted: true }).changes).toEqual({
      volume: 3,
      muted: true,
    })
    expect(event({ type: 'REPEAT_CHANGED', repeat: 'ONE' }).changes).toEqual({ repeat: 'ONE' })
    expect(event({ type: 'SHUFFLE_CHANGED', shuffle: false }).changes).toEqual({ shuffle: false })
    expect(event({ type: 'PLAYER_STATE_CHANGED', isPlaying: false }).kind).toBe('changed')
  })

  it('ignores malformed fields', () => {
    expect(
      event({
        type: 'PLAYER_STATE_CHANGED',
        isPlaying: 'yes',
        position: Number.NaN,
        repeat: 'SOMETIMES',
      }).changes,
    ).toEqual({})
  })

  it('rejects text that is not JSON, and unknown or untyped messages', () => {
    expect(parsePearEvent('{')).toBeNull()
    expect(parsePearEvent(JSON.stringify({ type: 'SOMETHING_NEW' }))).toBeNull()
    expect(parsePearEvent(JSON.stringify({}))).toBeNull()
  })
})

describe('applyPearEvent', () => {
  it('starts a snapshot from scratch but keeps the like state, which the socket never sends', () => {
    const before = { ...IDLE_PLAYER, volume: 10, shuffle: true, likeState: 'LIKE' as const }
    expect(applyPearEvent(before, event({ type: 'PLAYER_INFO', isPlaying: true }))).toEqual({
      ...IDLE_PLAYER,
      isPlaying: true,
      likeState: 'LIKE',
    })
  })

  it('changes only what a change names', () => {
    const before = { ...IDLE_PLAYER, volume: 10 }
    expect(applyPearEvent(before, event({ type: 'POSITION_CHANGED', position: 7 }))).toEqual({
      ...before,
      positionSeconds: 7,
    })
  })
})

describe('asLikeState', () => {
  it('accepts the three like states only', () => {
    expect(asLikeState('LIKE')).toBe('LIKE')
    expect(asLikeState('LOVE')).toBeNull()
    expect(asLikeState(null)).toBeNull()
  })
})

describe('parsePlayback', () => {
  it('reads the position to the millisecond and whether it plays', () => {
    expect(parsePlayback({ currentTime: 61.2504, paused: false })).toEqual({
      positionSeconds: 61.25,
      isPlaying: true,
    })
    expect(parsePlayback({ currentTime: 0, paused: true })).toEqual({
      positionSeconds: 0,
      isPlaying: false,
    })
  })

  it('is null without a video or for anything malformed', () => {
    expect(parsePlayback(null)).toBeNull()
    expect(parsePlayback({ currentTime: Number.NaN, paused: false })).toBeNull()
    expect(parsePlayback({ currentTime: 3, paused: 'no' })).toBeNull()
  })
})
