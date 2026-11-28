import { describe, expect, it } from 'vitest'
import { previewOf, toStory } from './story.ts'

describe('toStory', () => {
  it('splits paragraphs and sets Wikipedia’s licence notice apart', () => {
    expect(
      toStory(
        'Oceanborn is an album.\n\nIt sold well.\n\nFrom Wikipedia (https://x) under CC-BY-SA 3.0',
      ),
    ).toEqual({
      paragraphs: ['Oceanborn is an album.', 'It sold well.'],
      source: 'From Wikipedia (https://x) under CC-BY-SA 3.0',
    })
  })

  it('keeps a text without a notice whole', () => {
    expect(toStory('One.\n \nTwo.\n\n')).toEqual({ paragraphs: ['One.', 'Two.'], source: null })
    expect(toStory('')).toEqual({ paragraphs: [], source: null })
  })
})

describe('previewOf', () => {
  it('is null when the text fits', () => {
    expect(previewOf(['Short.'], 10)).toBeNull()
  })

  it('cuts at a word boundary with an ellipsis, or mid-word when there is none', () => {
    expect(previewOf(['one two three'], 9)).toBe('one two…')
    expect(previewOf(['abcdefghij'], 4)).toBe('abcd…')
  })
})
