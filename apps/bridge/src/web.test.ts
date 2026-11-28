import { describe, expect, it } from 'vitest'
import { normalise, plainTitle } from './web.ts'

describe('normalise', () => {
  it('ignores case, accents and punctuation', () => {
    expect(normalise('  Beyoncé — HALO!  ')).toBe('beyonce halo')
  })
})

describe('plainTitle', () => {
  it('drops versions in brackets and after a dash', () => {
    expect(plainTitle('Heidrun (Goat Remix)', 'Amon Amarth')).toBe('Heidrun')
    expect(plainTitle('Nemo - Remastered 2004', 'Nightwish')).toBe('Nemo')
  })

  it('drops the artist a video names before its title', () => {
    expect(plainTitle('SYLOSIS - Calcified (OFFICIAL MUSIC VIDEO)', 'Sylosis')).toBe('Calcified')
    expect(plainTitle('Arch Enemy – The Watcher [Live]', 'Arch Enemy and Friends')).toBe(
      'The Watcher',
    )
  })
})
