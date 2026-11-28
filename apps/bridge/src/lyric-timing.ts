import type { LyricLine, LyricWord } from '@better-youtube-music/contracts'
import { parse } from 'yaml'

/** A last line with no song end to run to is sung for this long. */
export const LAST_LINE_MS = 5_000

/** `[mm:ss.xx]`, `[mm:ss.xxx]` or `[mm:ss]`: one LRC time tag. */
const TIME_TAG = /\[(\d+):(\d{1,2}(?:\.\d{1,3})?)\]/gu

type Cue = { readonly startMs: number; readonly text: string }

const milliseconds = (minutes: string, seconds: string): number =>
  Math.round((Number(minutes) * 60 + Number(seconds)) * 1000)

/** Each line until the next starts (an empty one too: a pause); empty lines themselves are left out. */
const linesOf = (cues: readonly Cue[], songEndMs: number | null): LyricLine[] | null => {
  const sorted = cues.toSorted((one, other) => one.startMs - other.startMs)
  const lines = sorted
    .map((cue, index) => {
      const next = sorted[index + 1]?.startMs
      const end =
        next ??
        (songEndMs !== null && songEndMs > cue.startMs ? songEndMs : cue.startMs + LAST_LINE_MS)
      return { text: cue.text, startMs: cue.startMs, endMs: end, words: null }
    })
    .filter((line) => line.text !== '')
  return lines.length === 0 ? null : lines
}

/** LRC (`[00:27.14] I've been tryna call`), line by line; tags and untimed text are skipped. Null when untimed. */
export const parseLrc = (lrc: string, songEndMs: number | null): LyricLine[] | null => {
  const cues: Cue[] = []
  for (const row of lrc.split('\n')) {
    const tags = [...row.matchAll(TIME_TAG)]
    const text = row.replace(TIME_TAG, '').trim()
    for (const [, minutes, seconds] of tags)
      cues.push({ startMs: milliseconds(minutes as string, seconds as string), text })
  }
  return linesOf(cues, songEndMs)
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isTime = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0

/** A line's words, when every one has its text and time; else the line is timed as a whole. */
const wordsOf = (value: unknown): LyricWord[] | null => {
  if (!Array.isArray(value) || value.length === 0) return null
  const words = value.map((word: unknown) =>
    isRecord(word) && typeof word['text'] === 'string' && isTime(word['start_ms'])
      ? { text: word['text'], startMs: word['start_ms'] }
      : null,
  )
  return words.every((word) => word !== null) ? (words as LyricWord[]) : null
}

/** LRCLIB's `lyricsfile` (YAML): lines with their start and end, and each word's start when word-synced. */
export const parseLyricsfile = (file: string): LyricLine[] | null => {
  let document: unknown
  try {
    document = parse(file)
  } catch {
    return null
  }
  const rows = isRecord(document) && Array.isArray(document['lines']) ? document['lines'] : []
  const lines = rows.flatMap((row: unknown): LyricLine[] =>
    isRecord(row) &&
    typeof row['text'] === 'string' &&
    row['text'].trim() !== '' &&
    isTime(row['start_ms']) &&
    isTime(row['end_ms'])
      ? [
          {
            text: row['text'],
            startMs: row['start_ms'],
            endMs: row['end_ms'],
            words: wordsOf(row['words']),
          },
        ]
      : [],
  )
  return lines.length === 0 ? null : lines
}
