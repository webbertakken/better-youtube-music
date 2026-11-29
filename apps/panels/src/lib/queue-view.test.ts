import { describe, expect, it } from 'vitest'
import { queueItem } from '../test-data.ts'
import { upcomingItems } from './queue-view.ts'

describe('upcomingItems', () => {
  it('starts at the current song, or at the start when none is current', () => {
    const items = [queueItem(0), queueItem(1, { isCurrent: true }), queueItem(2)]
    expect(
      upcomingItems({ items, autoplay: [], autoplayEnabled: null }).map((item) => item.index),
    ).toEqual([1, 2])
    expect(
      upcomingItems({ items: [queueItem(0)], autoplay: [], autoplayEnabled: null }),
    ).toHaveLength(1)
  })
})
