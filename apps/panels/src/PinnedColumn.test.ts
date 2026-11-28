import { render, screen } from '@testing-library/svelte'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import PinnedColumn from './PinnedColumn.svelte'
import { collection } from './test-data.ts'

describe('PinnedColumn', () => {
  it('shows each pin as a tile that plays it, and unpins on request', async () => {
    const onCommand = vi.fn()
    render(PinnedColumn, {
      pins: [
        collection('playlist', 'PL1'),
        collection('album', 'X2', { thumbnailUrl: null }),
        collection('artist', 'X3', { thumbnailUrl: null }),
      ],
      onCommand,
    })
    await userEvent.click(screen.getByRole('button', { name: 'Play album X2' }))
    await userEvent.click(screen.getByRole('button', { name: 'Unpin playlist PL1' }))
    expect(onCommand.mock.calls).toEqual([
      [{ type: 'play-collection', browseId: 'MPREb_X2' }],
      [{ type: 'unpin-collection', browseId: 'VLPL1' }],
    ])
  })

  it('explains how to pin when nothing is pinned', () => {
    render(PinnedColumn, { pins: [], onCommand: vi.fn() })
    expect(screen.getByText('Pin a playlist, artist or album to keep it here.')).toBeInTheDocument()
  })
})
