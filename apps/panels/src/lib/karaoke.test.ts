import { describe, expect, it } from 'vitest'
import type { LyricLine } from '@better-youtube-music/contracts'
import { followedLine, lineStateAt, playbackAt, wordFill, wordsOf } from './karaoke.ts'

const LINES: LyricLine[] = [
  { text: 'One two', startMs: 1_000, endMs: 3_000, words: null },
  {
    text: "I've been",
    startMs: 5_000,
    endMs: 6_000,
    words: [
      { text: "I've ", startMs: 5_100 },
      { text: 'been', startMs: 5_500 },
    ],
  },
]

describe('playbackAt', () => {
  it('runs the clock on from the last read while playing, and holds it while paused', () => {
    const anchor = { positionMs: 10_000, isPlaying: true, atMs: 500 }
    expect(playbackAt(anchor, 750)).toBe(10_250)
    expect(playbackAt({ ...anchor, isPlaying: false }, 750)).toBe(10_000)
  })
})

describe('lineStateAt', () => {
  it('names each line past, current or to come; in a gap none is current', () => {
    expect(LINES.map((line) => lineStateAt(line, 1_500))).toEqual(['current', 'future'])
    expect(LINES.map((line) => lineStateAt(line, 4_000))).toEqual(['past', 'future'])
    expect(LINES.map((line) => lineStateAt(line, 6_000))).toEqual(['past', 'past'])
  })
})

describe('followedLine', () => {
  it('follows the current line, else the next to come, else the last; none before any is known', () => {
    expect(followedLine(LINES, 1_500)).toBe(0)
    expect(followedLine(LINES, 4_000)).toBe(1)
    expect(followedLine(LINES, 0)).toBe(0)
    expect(followedLine(LINES, 9_000)).toBe(1)
    expect(followedLine([], 9_000)).toBe(-1)
  })
})

describe('wordsOf', () => {
  it('times each word until the next starts, the last until its line ends', () => {
    expect(wordsOf(LINES[1] as LyricLine)).toEqual([
      { text: "I've ", startMs: 5_100, endMs: 5_500 },
      { text: 'been', startMs: 5_500, endMs: 6_000 },
    ])
  })

  it('paces untimed words over the line by their length, spaces kept with the word before', () => {
    expect(wordsOf({ text: 'a  bbb', startMs: 0, endMs: 4_000, words: null })).toEqual([
      { text: 'a  ', startMs: 0, endMs: 1_000 },
      { text: 'bbb', startMs: 1_000, endMs: 4_000 },
    ])
    expect(wordsOf({ text: ' ', startMs: 0, endMs: 1_000, words: null })).toEqual([])
  })
})

describe('wordFill', () => {
  it('fills a word from 0 to 1 as it is sung', () => {
    const word = { text: 'been', startMs: 5_500, endMs: 6_000 }
    expect(wordFill(word, 5_000)).toBe(0)
    expect(wordFill(word, 5_750)).toBe(0.5)
    expect(wordFill(word, 7_000)).toBe(1)
    expect(wordFill({ ...word, endMs: 5_500 }, 5_500)).toBe(1)
  })
})
