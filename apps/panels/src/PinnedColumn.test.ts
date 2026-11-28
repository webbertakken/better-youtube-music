import { render, screen } from '@testing-library/svelte'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import PinnedColumn from './PinnedColumn.svelte'
import { playlist } from './test-data.ts'

describe('PinnedColumn', () => {
  it('shows each pin as a tile that plays it, and unpins on request', async () => {
    const onCommand = vi.fn()
    render(PinnedColumn, {
      pins: [playlist('PL1'), playlist('PL2', { thumbnailUrl: null })],
      onCommand,
    })
    expect(screen.getByRole('heading', { name: 'Pinned' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Play List PL2' }))
    await userEvent.click(screen.getByRole('button', { name: 'Unpin List PL1' }))
    expect(onCommand.mock.calls).toEqual([
      [{ type: 'play-playlist', playlistId: 'PL2' }],
      [{ type: 'unpin-playlist', playlistId: 'PL1' }],
    ])
  })

  it('says how to pin when nothing is pinned', () => {
    render(PinnedColumn, { pins: [], onCommand: vi.fn() })
    expect(
      screen.getByText('Pin a playlist with its pin button to keep it here.'),
    ).toBeInTheDocument()
  })
})
