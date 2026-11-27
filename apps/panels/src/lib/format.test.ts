import { describe, expect, it } from 'vitest'
import { formatTime } from './format.ts'

describe('formatTime', () => {
  it.each([
    [0, '0:00'],
    [9.9, '0:09'],
    [299, '4:59'],
    [3_600, '1:00:00'],
    [3_725, '1:02:05'],
    [-5, '0:00'],
    [Number.NaN, '0:00'],
  ])('writes %d seconds as %s', (seconds, text) => {
    expect(formatTime(seconds)).toBe(text)
  })
})
