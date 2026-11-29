import { defaultSettings } from '@better-youtube-music/layout'
import { describe, expect, it } from 'vitest'
import {
  changesLikeState,
  changesPosition,
  changesQueue,
  isWallCommand,
  parseCommand,
  toPearCall,
} from './commands.ts'

const ok = (body: unknown) => {
  const parsed = parseCommand(body)
  if (!parsed.ok) throw new Error(parsed.error)
  return parsed.command
}

describe('parseCommand', () => {
  it('accepts every command without arguments', () => {
    for (const type of [
      'toggle-play',
      'next',
      'previous',
      'toggle-mute',
      'shuffle',
      'cycle-repeat',
      'like',
      'dislike',
    ]) {
      expect(ok({ type })).toEqual({ type })
    }
  })

  it('accepts set-autoplay with on or off only', () => {
    expect(ok({ type: 'set-autoplay', enabled: false, extra: 1 })).toEqual({
      type: 'set-autoplay',
      enabled: false,
    })
    expect(parseCommand({ type: 'set-autoplay', enabled: 'yes' })).toEqual({
      ok: false,
      error: 'set-autoplay.enabled must be true or false',
    })
  })

  it('accepts commands with valid arguments, and drops extra fields', () => {
    expect(ok({ type: 'sign-in' })).toEqual({ type: 'sign-in' })
    const area = { x: -1280, y: 720, width: 1668, height: 720 }
    expect(ok({ type: 'sign-in', area })).toEqual({ type: 'sign-in', area })
    expect(ok({ type: 'seek', seconds: 12.5, extra: 1 })).toEqual({ type: 'seek', seconds: 12.5 })
    expect(ok({ type: 'volume', volume: 0 })).toEqual({ type: 'volume', volume: 0 })
    expect(ok({ type: 'volume', volume: 100 })).toEqual({ type: 'volume', volume: 100 })
    expect(ok({ type: 'play-queue-item', index: 0 })).toEqual({ type: 'play-queue-item', index: 0 })
    expect(ok({ type: 'remove-queue-item', index: 3 })).toEqual({
      type: 'remove-queue-item',
      index: 3,
    })
    const pinned = {
      kind: 'artist',
      browseId: 'UCX1',
      title: 'Nightwish',
      subtitle: '5.5m monthly audience',
      links: [],
      thumbnailUrl: 'https://lh3.googleusercontent.com/a',
    }
    expect(ok({ type: 'pin-collection', collection: { ...pinned, extra: 1 } })).toEqual({
      type: 'pin-collection',
      collection: pinned,
    })
    for (const type of ['play-collection', 'play-mix', 'unpin-collection']) {
      expect(ok({ type, browseId: 'MPREb_X0003' })).toEqual({ type, browseId: 'MPREb_X0003' })
    }
    expect(ok({ type: 'play-song', videoId: 'h5nDeMvPJZE' })).toEqual({
      type: 'play-song',
      videoId: 'h5nDeMvPJZE',
    })
    expect(ok({ type: 'play-track', browseId: 'VLLM', videoId: 'vV0241' })).toEqual({
      type: 'play-track',
      browseId: 'VLLM',
      videoId: 'vV0241',
    })
    expect(ok({ type: 'toggle-panel' })).toEqual({ type: 'toggle-panel' })
    expect(ok({ type: 'hide-panel' })).toEqual({ type: 'hide-panel' })
    expect(ok({ type: 'set-settings', settings: { mode: 'x' } })).toEqual({
      type: 'set-settings',
      settings: { mode: 'x' },
    })
    expect(ok({ type: 'enqueue', videoId: 'h5nDeMvPJZE', position: 'next' })).toEqual({
      type: 'enqueue',
      videoId: 'h5nDeMvPJZE',
      position: 'next',
    })
  })

  it.each([
    [null, 'command.type missing'],
    [[], 'command.type missing'],
    [{ type: 3 }, 'command.type missing'],
    [{ type: 'explode' }, 'unknown command explode'],
    [{ type: 'set-settings', settings: [] }, 'set-settings.settings is not an object'],
    [{ type: 'seek', seconds: -1 }, 'seek.seconds must be a number ≥ 0'],
    [{ type: 'seek', seconds: Number.POSITIVE_INFINITY }, 'seek.seconds must be a number ≥ 0'],
    [{ type: 'seek' }, 'seek.seconds must be a number ≥ 0'],
    [{ type: 'volume', volume: 101 }, 'volume.volume must be a number from 0 to 100'],
    [{ type: 'volume', volume: -1 }, 'volume.volume must be a number from 0 to 100'],
    [{ type: 'volume', volume: Number.NaN }, 'volume.volume must be a number from 0 to 100'],
    [{ type: 'volume', volume: '5' }, 'volume.volume must be a number from 0 to 100'],
    [{ type: 'play-queue-item', index: 1.5 }, 'play-queue-item.index must be an index'],
    [{ type: 'remove-queue-item', index: -1 }, 'remove-queue-item.index must be an index'],
    [{ type: 'enqueue', videoId: '../x', position: 'next' }, 'enqueue.videoId is not a video id'],
    [{ type: 'enqueue', videoId: 5, position: 'next' }, 'enqueue.videoId is not a video id'],
    [
      { type: 'enqueue', videoId: 'abc', position: 'first' },
      'enqueue.position must be next or end',
    ],
    [
      { type: 'play-collection', browseId: 'VL"); x' },
      'play-collection.browseId is not a collection',
    ],
    [{ type: 'pin-collection' }, 'pin-collection.collection is not a collection'],
    [
      {
        type: 'pin-collection',
        collection: {
          kind: 'album',
          browseId: 'VLPL1',
          title: 't',
          subtitle: '',
          thumbnailUrl: null,
        },
      },
      'pin-collection.collection is not a collection',
    ],
    [
      {
        type: 'pin-collection',
        collection: {
          kind: 'playlist',
          browseId: 'VLPL1',
          title: 't',
          subtitle: '',
          thumbnailUrl: 'javascript:x',
        },
      },
      'pin-collection.collection is not a collection',
    ],
    [{ type: 'play-song', videoId: 'a b' }, 'play-song.videoId is not a video id'],
    [
      { type: 'play-track', browseId: 'FEmusic_home', videoId: 'v' },
      'play-track.browseId is not a collection',
    ],
    [
      { type: 'play-track', browseId: 'VLLM', videoId: '../x' },
      'play-track.videoId is not a video id',
    ],
    [
      { type: 'sign-in', area: { x: 0, y: 0, width: 100, height: 720 } },
      'sign-in.area is not a screen area',
    ],
    [
      { type: 'sign-in', area: { x: 0.5, y: 0, width: 800, height: 720 } },
      'sign-in.area is not a screen area',
    ],
    [
      { type: 'sign-in', area: { x: 0, y: 99999, width: 800, height: 720 } },
      'sign-in.area is not a screen area',
    ],
    [{ type: 'sign-in', area: { x: 0, y: 0, width: 800 } }, 'sign-in.area is not a screen area'],
    [{ type: 'sign-in', area: 'everywhere' }, 'sign-in.area is not a screen area'],
    [{ type: 'unpin-collection', browseId: 7 }, 'unpin-collection.browseId is not a collection'],
  ])('rejects %j with its reason', (body, error) => {
    expect(parseCommand(body)).toEqual({ ok: false, error })
  })
})

describe('toPearCall', () => {
  it.each([
    [{ type: 'toggle-play' }, { method: 'POST', path: '/toggle-play' }],
    [{ type: 'next' }, { method: 'POST', path: '/next' }],
    [{ type: 'previous' }, { method: 'POST', path: '/previous' }],
    [{ type: 'toggle-mute' }, { method: 'POST', path: '/toggle-mute' }],
    [{ type: 'shuffle' }, { method: 'POST', path: '/shuffle' }],
    [{ type: 'cycle-repeat' }, { method: 'POST', path: '/switch-repeat', body: { iteration: 1 } }],
    [{ type: 'like' }, { method: 'POST', path: '/like' }],
    [{ type: 'dislike' }, { method: 'POST', path: '/dislike' }],
    [
      { type: 'seek', seconds: 4 },
      { method: 'POST', path: '/seek-to', body: { seconds: 4 } },
    ],
    [
      { type: 'volume', volume: 30 },
      { method: 'POST', path: '/volume', body: { volume: 30 } },
    ],
    [
      { type: 'play-queue-item', index: 2 },
      { method: 'PATCH', path: '/queue', body: { index: 2 } },
    ],
    [
      { type: 'remove-queue-item', index: 2 },
      { method: 'DELETE', path: '/queue/2' },
    ],
    [
      { type: 'enqueue', videoId: 'v', position: 'next' },
      {
        method: 'POST',
        path: '/queue',
        body: { videoId: 'v', insertPosition: 'INSERT_AFTER_CURRENT_VIDEO' },
      },
    ],
    [
      { type: 'enqueue', videoId: 'v', position: 'end' },
      { method: 'POST', path: '/queue', body: { videoId: 'v', insertPosition: 'INSERT_AT_END' } },
    ],
  ] as const)('maps %j to its Pear call', (command, call) => {
    expect(toPearCall(command)).toEqual(call)
  })
})

describe('parseCommand, hiding (panels.md: Hide)', () => {
  it('accepts hiding a playlist or a video by its id, with its title', () => {
    expect(
      parseCommand({ type: 'hide-item', kind: 'playlist', id: 'VLPL1', title: 'Gym', x: 1 }),
    ).toEqual({
      ok: true,
      command: { type: 'hide-item', kind: 'playlist', id: 'VLPL1', title: 'Gym' },
    })
    expect(
      parseCommand({ type: 'show-item', kind: 'video', id: 'abcdefghijk', title: 'x' }),
    ).toEqual({
      ok: true,
      command: { type: 'show-item', kind: 'video', id: 'abcdefghijk' },
    })
  })

  it('refuses another kind, an id of the wrong kind, or a missing or long title', () => {
    expect(parseCommand({ type: 'hide-item', kind: 'album', id: 'MPREb_X1', title: 'x' })).toEqual({
      ok: false,
      error: 'hide-item.kind must be playlist or video',
    })
    expect(parseCommand({ type: 'show-item', kind: 'playlist', id: 'abcdefghijk' })).toEqual({
      ok: false,
      error: 'show-item.id is not a playlist',
    })
    expect(parseCommand({ type: 'hide-item', kind: 'video', id: 'abcdefghijk' })).toEqual({
      ok: false,
      error: 'hide-item.title must be a title',
    })
    expect(
      parseCommand({ type: 'hide-item', kind: 'video', id: 'abcdefghijk', title: 'x'.repeat(301) })
        .ok,
    ).toBe(false)
  })
})

describe('isWallCommand', () => {
  it('knows the commands the page or the bridge carries out', () => {
    expect(isWallCommand({ type: 'sign-in' })).toBe(true)
    expect(isWallCommand({ type: 'play-collection', browseId: 'VLLM' })).toBe(true)
    expect(isWallCommand({ type: 'play-mix', browseId: 'VLLM' })).toBe(true)
    expect(isWallCommand({ type: 'play-track', browseId: 'VLLM', videoId: 'v' })).toBe(true)
    expect(
      isWallCommand({
        type: 'pin-collection',
        collection: {
          kind: 'playlist',
          browseId: 'VLLM',
          title: '',
          subtitle: '',
          links: [],
          thumbnailUrl: null,
        },
      }),
    ).toBe(true)
    expect(isWallCommand({ type: 'unpin-collection', browseId: 'VLLM' })).toBe(true)
    expect(isWallCommand({ type: 'play-song', videoId: 'v' })).toBe(true)
    expect(isWallCommand({ type: 'set-settings', settings: defaultSettings([]) })).toBe(true)
    expect(isWallCommand({ type: 'toggle-panel' })).toBe(true)
    expect(isWallCommand({ type: 'hide-panel' })).toBe(true)
    expect(isWallCommand({ type: 'hide-item', kind: 'video', id: 'v', title: 't' })).toBe(true)
    expect(isWallCommand({ type: 'show-item', kind: 'video', id: 'v' })).toBe(true)
    expect(isWallCommand({ type: 'next' })).toBe(false)
  })
})

describe('what a command changes', () => {
  it('names the commands that change the queue', () => {
    expect(changesQueue({ type: 'enqueue', videoId: 'v', position: 'end' })).toBe(true)
    expect(changesQueue({ type: 'next' })).toBe(true)
    expect(changesQueue({ type: 'toggle-play' })).toBe(false)
  })

  it('names the commands that move the play head', () => {
    expect(changesPosition({ type: 'seek', seconds: 3 })).toBe(true)
    expect(changesPosition({ type: 'toggle-play' })).toBe(true)
    expect(changesPosition({ type: 'like' })).toBe(false)
  })

  it('names the commands that change the like state', () => {
    expect(changesLikeState({ type: 'like' })).toBe(true)
    expect(changesLikeState({ type: 'dislike' })).toBe(true)
    expect(changesLikeState({ type: 'next' })).toBe(false)
  })
})
