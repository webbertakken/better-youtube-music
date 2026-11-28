import { describe, expect, it } from 'vitest'
import records from '../../../packages/pear/src/fixtures/lrclib-search-blinding-lights.json' with { type: 'json' }
import { LAST_LINE_MS, parseLrc, parseLyricsfile } from './lyric-timing.ts'

const [wordSynced, lineSynced] = records as { lyricsfile: string | null; syncedLyrics: string }[]

describe('parseLrc', () => {
  it('times each line until the next one starts, leaving out the empty ones', () => {
    expect(parseLrc(lineSynced?.syncedLyrics as string, 263_000)).toEqual([
      { text: 'Yeah', startMs: 35_950, endMs: 38_500, words: null },
      { text: "I've been tryna call", startMs: 49_930, endMs: 263_000, words: null },
    ])
  })

  it('reads lines with several times, in time order, and skips tags and stray text', () => {
    const lrc =
      '[ar: Band]\n[00:10.5]Two\nno time here\n[00:01.00][00:20.250] One\n[01:02.003] Last'
    expect(parseLrc(lrc, null)).toEqual([
      { text: 'One', startMs: 1_000, endMs: 10_500, words: null },
      { text: 'Two', startMs: 10_500, endMs: 20_250, words: null },
      { text: 'One', startMs: 20_250, endMs: 62_003, words: null },
      { text: 'Last', startMs: 62_003, endMs: 62_003 + LAST_LINE_MS, words: null },
    ])
  })

  it('ends the last line a while after it starts when the song ends before it', () => {
    expect(parseLrc('[00:30.00] Late', 20_000)).toEqual([
      { text: 'Late', startMs: 30_000, endMs: 30_000 + LAST_LINE_MS, words: null },
    ])
  })

  it('is null without a timed line', () => {
    expect(parseLrc('just words\n[00:01.00]   ', null)).toBeNull()
  })
})

describe('parseLyricsfile', () => {
  it('reads the lines and each word’s time from LRCLIB’s word-synced file', () => {
    const lines = parseLyricsfile(wordSynced?.lyricsfile as string)
    expect(lines).toHaveLength(4)
    expect(lines?.[1]).toEqual({
      text: "I've been tryna call",
      startMs: 27_100,
      endMs: 28_198,
      words: [
        { text: "I've ", startMs: 27_139 },
        { text: 'been ', startMs: 27_528 },
        { text: 'tryna ', startMs: 27_819 },
        { text: 'call', startMs: 28_130 },
      ],
    })
  })

  it('keeps lines whose words are malformed, untimed by word, and drops malformed or empty lines', () => {
    const file = [
      'lines:',
      '  - { text: One, start_ms: 1000, end_ms: 2000, words: [{ text: One, start_ms: oops }] }',
      '  - { text: "", start_ms: 2000, end_ms: 3000 }',
      '  - { text: Two, start_ms: 3000 }',
      '  - { text: Three, start_ms: 4000, end_ms: 5000, words: [] }',
      '  - 7',
    ].join('\n')
    expect(parseLyricsfile(file)).toEqual([
      { text: 'One', startMs: 1_000, endMs: 2_000, words: null },
      { text: 'Three', startMs: 4_000, endMs: 5_000, words: null },
    ])
  })

  it('is null for a file that is not YAML, has no lines, or none that hold', () => {
    expect(parseLyricsfile('lines: [unclosed')).toBeNull()
    expect(parseLyricsfile('version: 1')).toBeNull()
    expect(parseLyricsfile('lines: []')).toBeNull()
  })
})
