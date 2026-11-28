import { describe, expect, it } from 'vitest'
import { MAX_PINS, parsePins, pin, refreshPins, unpin } from './pins.ts'

const list = (playlistId: string, title = playlistId) => ({
  playlistId,
  title,
  subtitle: 'Playlist',
  thumbnailUrl: null,
})

describe('parsePins', () => {
  it('reads valid pins and drops malformed ones', () => {
    const text = JSON.stringify([
      list('PL1'),
      { playlistId: 'x' },
      list('LM'),
      { ...list('PL2'), thumbnailUrl: 'u' },
      null,
    ])
    expect(parsePins(text).map((each) => each.playlistId)).toEqual(['PL1', 'LM', 'PL2'])
  })

  it('reads no file, bad JSON or a non-list as no pins, and caps the count', () => {
    expect(parsePins(null)).toEqual([])
    expect(parsePins('{')).toEqual([])
    expect(parsePins('{}')).toEqual([])
    const many = Array.from({ length: MAX_PINS + 5 }, (_, index) => list(`PL${index}`))
    expect(parsePins(JSON.stringify(many))).toHaveLength(MAX_PINS)
  })
})

describe('pin and unpin', () => {
  it('adds at the end, once', () => {
    expect(pin([list('A1')], list('B2'))).toEqual([list('A1'), list('B2')])
    expect(pin([list('A1')], list('A1'))).toEqual([list('A1')])
  })

  it('refuses a pin past the cap', () => {
    const full = Array.from({ length: MAX_PINS }, (_, index) => list(`PL${index}`))
    expect(pin(full, list('ZZ'))).toBeNull()
  })

  it('removes by playlist id', () => {
    expect(unpin([list('A1'), list('B2')], 'A1')).toEqual([list('B2')])
  })
})

describe('refreshPins', () => {
  it('takes the library’s newer title, and keeps a pin the library no longer has', () => {
    expect(refreshPins([list('A1', 'old'), list('B2', 'gone')], [list('A1', 'new')])).toEqual([
      list('A1', 'new'),
      list('B2', 'gone'),
    ])
  })
})
