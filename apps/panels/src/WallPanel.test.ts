import { render, screen } from '@testing-library/svelte'
import { describe, expect, it, vi } from 'vitest'
import WallPanel from './WallPanel.svelte'
import { playlist, queueItem } from './test-data.ts'

describe('WallPanel', () => {
  it('lays out playlists, pinned lists and up next, left to right', () => {
    render(WallPanel, {
      queue: { items: [queueItem(0, { isCurrent: true })], autoplay: [] },
      library: { status: 'ready', playlists: [playlist('LM')] },
      pins: [playlist('PL1')],
      onCommand: vi.fn(),
    })
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(['Playlists', 'Pinned', 'Up next'])
  })
})
