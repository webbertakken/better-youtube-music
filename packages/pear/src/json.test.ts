import { describe, expect, it } from 'vitest'
import { asArray, asString, at, findAll, lastThumbnailUrl, runsText } from './json.ts'

describe('at', () => {
  it('follows keys and indexes', () => {
    expect(at({ a: [{ b: 1 }] }, 'a', 0, 'b')).toBe(1)
  })

  it('reads from the end with a negative index', () => {
    expect(at({ a: [1, 2, 3] }, 'a', -1)).toBe(3)
  })

  it('yields undefined for a missing step, a key on an array or an index on an object', () => {
    expect(at({ a: 1 }, 'b')).toBeUndefined()
    expect(at([1], 'a')).toBeUndefined()
    expect(at({ a: 1 }, 0)).toBeUndefined()
    expect(at(null, 'a')).toBeUndefined()
  })
})

describe('asString and asArray', () => {
  it('pass the right type through and reject the rest', () => {
    expect(asString('x')).toBe('x')
    expect(asString(1)).toBeNull()
    expect(asArray([1])).toEqual([1])
    expect(asArray('x')).toEqual([])
  })
})

describe('runsText', () => {
  it('joins the text of every run, skipping runs without text', () => {
    expect(runsText({ runs: [{ text: 'A' }, { bold: true }, { text: 'B' }] })).toBe('AB')
  })

  it('is empty when there are no runs', () => {
    expect(runsText(undefined)).toBe('')
  })
})

describe('lastThumbnailUrl', () => {
  it('takes the last, largest thumbnail', () => {
    expect(lastThumbnailUrl({ thumbnails: [{ url: 's' }, { url: 'l' }] })).toBe('l')
  })

  it('is null without thumbnails', () => {
    expect(lastThumbnailUrl({})).toBeNull()
  })
})

describe('findAll', () => {
  it('finds a key at every depth, inside arrays too, including nested matches', () => {
    const tree = { x: [{ k: 1 }, { y: { k: { k: 2 } } }], k: 0 }
    expect(findAll(tree, 'k')).toEqual([1, { k: 2 }, 2, 0])
  })
})
