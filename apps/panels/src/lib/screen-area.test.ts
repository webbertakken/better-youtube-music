import { describe, expect, it } from 'vitest'
import { screenAreaOf } from './screen-area.ts'

const element = (left: number, top: number, width: number, height: number) =>
  ({ getBoundingClientRect: () => ({ left, top, width, height }) }) as Element

describe('screenAreaOf', () => {
  it('adds the window’s screen position and frame to the element’s box', () => {
    const geometry = { screenX: 0, screenY: 1440 - 720, outerHeight: 720, innerHeight: 720 }
    expect(screenAreaOf(element(0, 0, 1667.9, 720), geometry)).toEqual({
      x: 0,
      y: 720,
      width: 1668,
      height: 720,
    })
    const framed = { screenX: 100, screenY: 50, outerHeight: 760, innerHeight: 720 }
    expect(screenAreaOf(element(10.4, 20, 800, 600), framed)).toEqual({
      x: 110,
      y: 110,
      width: 800,
      height: 600,
    })
  })

  it('is null before the element exists', () => {
    expect(
      screenAreaOf(undefined, { screenX: 0, screenY: 0, outerHeight: 720, innerHeight: 720 }),
    ).toBeNull()
  })

  it('is null for a box too small to stand a window in, and ignores a negative frame', () => {
    expect(
      screenAreaOf(element(0, 0, 150, 720), {
        screenX: 0,
        screenY: 0,
        outerHeight: 720,
        innerHeight: 720,
      }),
    ).toBeNull()
    expect(
      screenAreaOf(element(0, 0, 800, 199), {
        screenX: 0,
        screenY: 0,
        outerHeight: 0,
        innerHeight: 720,
      }),
    ).toBeNull()
  })
})
