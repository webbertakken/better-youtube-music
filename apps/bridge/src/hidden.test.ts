import { describe, expect, it } from 'vitest'
import {
  EMPTY_HIDDEN,
  MAX_HIDDEN,
  applyChange,
  applyChanges,
  hiddenText,
  mirrorText,
  parseHiddenText,
  parseMirror,
} from './hidden.ts'

const GYM = { id: 'VLPL1', title: 'Gym' }
const NEMO = { id: 'abcdefghijk', title: 'Nemo' }

describe('applyChange (panels.md: Hide from music)', () => {
  it('hides once, at the end, taking a newer title; shows again by id', () => {
    const one = applyChange(EMPTY_HIDDEN, { op: 'hide', kind: 'playlist', ...GYM })
    const again = applyChange(one, { op: 'hide', kind: 'playlist', id: 'VLPL1', title: 'Gym 2' })
    expect(again.playlists).toEqual([{ id: 'VLPL1', title: 'Gym 2' }])
    const two = applyChange(again, { op: 'hide', kind: 'playlist', id: 'VLPL2', title: 'Yoga' })
    expect(
      applyChange(two, { op: 'hide', kind: 'playlist', id: 'VLPL2', title: 'Yoga 2' }).playlists,
    ).toEqual([
      { id: 'VLPL1', title: 'Gym 2' },
      { id: 'VLPL2', title: 'Yoga 2' },
    ])
    const both = applyChange(again, { op: 'hide', kind: 'video', ...NEMO })
    expect(both.videos).toEqual([NEMO])
    expect(applyChange(both, { op: 'show', kind: 'video', id: NEMO.id }).videos).toEqual([])
    expect(applyChange(both, { op: 'show', kind: 'playlist', id: 'VLPL9' })).toEqual(both)
  })

  it('applies changes in order', () => {
    expect(
      applyChanges(EMPTY_HIDDEN, [
        { op: 'hide', kind: 'video', ...NEMO },
        { op: 'show', kind: 'video', id: NEMO.id },
      ]),
    ).toEqual(EMPTY_HIDDEN)
  })
})

describe('hiddenText and parseHiddenText', () => {
  it('round-trips what is hidden, versioned', () => {
    const hidden = { playlists: [GYM], videos: [NEMO] }
    expect(JSON.parse(hiddenText(hidden))).toEqual({ version: 1, ...hidden })
    expect(parseHiddenText(hiddenText(hidden))).toEqual(hidden)
  })

  it('drops anything malformed, never trusting the gist', () => {
    const text = JSON.stringify({
      playlists: [
        GYM,
        { id: 'UCX1', title: 'artist' },
        { id: 'VLPL2' },
        null,
        { id: 'VLPL3', title: 'x'.repeat(301) },
      ],
      videos: [NEMO, { id: 'bad id!', title: 'x' }],
    })
    expect(parseHiddenText(text)).toEqual({ playlists: [GYM], videos: [NEMO] })
    expect(parseHiddenText('{')).toEqual(EMPTY_HIDDEN)
    expect(parseHiddenText('[]')).toEqual(EMPTY_HIDDEN)
    expect(parseHiddenText(null)).toEqual(EMPTY_HIDDEN)
  })

  it('keeps at most so many of each', () => {
    const many = Array.from({ length: MAX_HIDDEN + 1 }, (_, index) => ({
      id: `VLPL${index}`,
      title: 't',
    }))
    expect(parseHiddenText(JSON.stringify({ playlists: many, videos: [] })).playlists).toHaveLength(
      MAX_HIDDEN,
    )
  })
})

describe('mirrorText and parseMirror', () => {
  it('round-trips the gist id, what is hidden and the changes not yet synced', () => {
    const mirror = {
      gistId: 'abc123',
      hidden: { playlists: [GYM], videos: [] },
      pending: [
        { op: 'hide' as const, kind: 'playlist' as const, ...GYM },
        { op: 'show' as const, kind: 'video' as const, id: NEMO.id },
      ],
    }
    expect(parseMirror(mirrorText(mirror))).toEqual(mirror)
  })

  it('reads no file, bad JSON or malformed parts as empty, dropping bad changes', () => {
    expect(parseMirror(null)).toEqual({ gistId: null, hidden: EMPTY_HIDDEN, pending: [] })
    expect(parseMirror('{')).toEqual({ gistId: null, hidden: EMPTY_HIDDEN, pending: [] })
    expect(parseMirror('{"gistId":"abc"}')).toEqual({
      gistId: 'abc',
      hidden: EMPTY_HIDDEN,
      pending: [],
    })
    const text = JSON.stringify({
      gistId: 'g"1',
      hidden: { playlists: [GYM] },
      pending: [
        { op: 'hide', kind: 'video', id: NEMO.id, title: 'Nemo' },
        { op: 'hide', kind: 'video', id: NEMO.id },
        { op: 'show', kind: 'album', id: 'MPREb_X1' },
        { op: 'drop', kind: 'video', id: NEMO.id },
        'x',
      ],
    })
    expect(parseMirror(text)).toEqual({
      gistId: null,
      hidden: { playlists: [GYM], videos: [] },
      pending: [{ op: 'hide', kind: 'video', id: NEMO.id, title: 'Nemo' }],
    })
  })
})
