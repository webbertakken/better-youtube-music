import { describe, expect, it } from 'vitest'
import type { Player } from '@better-youtube-music/contracts'
import { commandForKey, isTextField } from './shortcuts.ts'

const PLAYER: Player = {
  song: null,
  isPlaying: true,
  positionSeconds: 25,
  volume: 50,
  muted: false,
  repeat: 'NONE',
  shuffle: false,
  likeState: 'INDIFFERENT',
}

const press = (key: string, extra: Partial<Parameters<typeof commandForKey>[0]> = {}) => ({
  key,
  ctrlKey: false,
  altKey: false,
  metaKey: false,
  inTextField: false,
  ...extra,
})

describe('commandForKey', () => {
  it.each([
    [' ', { type: 'toggle-play' }],
    ['n', { type: 'next' }],
    ['N', { type: 'next' }],
    ['p', { type: 'previous' }],
    ['P', { type: 'previous' }],
    ['ArrowRight', { type: 'seek', seconds: 35 }],
    ['ArrowLeft', { type: 'seek', seconds: 15 }],
  ])('maps %j to its command', (key, command) => {
    expect(commandForKey(press(key), PLAYER)).toEqual(command)
  })

  it('never seeks before the start', () => {
    expect(commandForKey(press('ArrowLeft'), { ...PLAYER, positionSeconds: 4 })).toEqual({
      type: 'seek',
      seconds: 0,
    })
  })

  it('leaves other keys, modified keys and typing alone', () => {
    expect(commandForKey(press('x'), PLAYER)).toBeNull()
    expect(commandForKey(press('n', { ctrlKey: true }), PLAYER)).toBeNull()
    expect(commandForKey(press('n', { altKey: true }), PLAYER)).toBeNull()
    expect(commandForKey(press('n', { metaKey: true }), PLAYER)).toBeNull()
    expect(commandForKey(press(' ', { inTextField: true }), PLAYER)).toBeNull()
  })
})

const input = (type: string) => Object.assign(document.createElement('input'), { type })

describe('isTextField', () => {
  it('knows text inputs and text areas from sliders, buttons and the rest', () => {
    expect(isTextField(input('search'))).toBe(true)
    expect(isTextField(input('text'))).toBe(true)
    expect(isTextField(document.createElement('textarea'))).toBe(true)
    expect(isTextField(input('range'))).toBe(false)
    expect(isTextField(document.createElement('button'))).toBe(false)
    expect(isTextField(null)).toBe(false)
  })
})
