import type { LyricLine } from '@better-youtube-music/contracts'

/** The last read of the video: where it was, whether it played, and when (`performance.now()`). */
export type PlaybackAnchor = {
  readonly positionMs: number
  readonly isPlaying: boolean
  readonly atMs: number
}

/** Where the video is now: the bridge reads it each second, the panel runs the clock in between. */
export const playbackAt = (anchor: PlaybackAnchor, nowMs: number): number =>
  anchor.isPlaying ? anchor.positionMs + (nowMs - anchor.atMs) : anchor.positionMs

export type LineState = 'past' | 'current' | 'future'

export const lineStateAt = (line: LyricLine, positionMs: number): LineState =>
  positionMs < line.startMs ? 'future' : positionMs < line.endMs ? 'current' : 'past'

/** The line kept in view: the current one, else the next to come, else the last; -1 without lines. */
export const followedLine = (lines: readonly LyricLine[], positionMs: number): number => {
  const coming = lines.findIndex((line) => positionMs < line.endMs)
  return coming === -1 ? lines.length - 1 : coming
}

/** A word and the time it is sung in. */
export type TimedWord = { readonly text: string; readonly startMs: number; readonly endMs: number }

/** Each word and its time: the source's, else paced over the line by length (an estimate). */
export const wordsOf = (line: LyricLine): TimedWord[] => {
  const { words } = line
  if (words !== null)
    return words.map((word, index) => ({
      text: word.text,
      startMs: word.startMs,
      endMs: words[index + 1]?.startMs ?? line.endMs,
    }))
  const pieces = line.text.match(/\S+\s*/gu) ?? []
  const letters = pieces.reduce((sum, piece) => sum + piece.trim().length, 0)
  const span = line.endMs - line.startMs
  let sung = 0
  return pieces.map((piece) => {
    const startMs = line.startMs + (span * sung) / letters
    sung += piece.trim().length
    return { text: piece, startMs, endMs: line.startMs + (span * sung) / letters }
  })
}

/** How much of a word is sung, from 0 to 1. */
export const wordFill = (word: TimedWord, positionMs: number): number =>
  word.endMs <= word.startMs
    ? Number(positionMs >= word.startMs)
    : Math.min(1, Math.max(0, (positionMs - word.startMs) / (word.endMs - word.startMs)))
