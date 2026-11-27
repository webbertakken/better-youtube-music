import { fireEvent, render, screen } from '@testing-library/svelte'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { IDLE_PLAYER } from '@music-wall/contracts'
import ControlsPanel from './ControlsPanel.svelte'
import { PLAYING } from './test-data.ts'

const search = vi.fn(async () => ({ ok: true as const, value: [] }))

describe('ControlsPanel', () => {
  it('shows the song, its time and every control', () => {
    render(ControlsPanel, { player: PLAYING, onCommand: vi.fn(), search })
    expect(screen.getByRole('heading', { name: 'The Watcher' })).toBeInTheDocument()
    expect(screen.getByText('ARCH ENEMY')).toBeInTheDocument()
    expect(screen.getByText('1:01')).toBeInTheDocument()
    expect(screen.getByText('4:59')).toBeInTheDocument()
    expect(screen.getByRole('slider', { name: 'Seek' })).toHaveAttribute(
      'aria-valuetext',
      '1:01 of 4:59',
    )
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mute' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Repeat: off' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    expect(screen.getByRole('slider', { name: 'Volume' })).toHaveValue('40')
  })

  it('says nothing is playing, and disables seeking', () => {
    render(ControlsPanel, { player: IDLE_PLAYER, onCommand: vi.fn(), search })
    expect(screen.getByRole('heading', { name: 'Nothing playing' })).toBeInTheDocument()
    expect(screen.getByText('Pick a song in YouTube Music or search above.')).toBeInTheDocument()
    expect(screen.getByRole('slider', { name: 'Seek' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument()
  })

  it('shows a song without artwork', () => {
    render(ControlsPanel, {
      player: { ...PLAYING, song: { ...PLAYING.song!, artworkUrl: null } },
      onCommand: vi.fn(),
      search,
    })
    expect(document.querySelector('.artwork img')).toBeNull()
  })

  it('marks shuffle, repeat, like, dislike and mute as pressed when they are on', () => {
    const { unmount } = render(ControlsPanel, {
      player: { ...PLAYING, shuffle: true, repeat: 'ALL', likeState: 'LIKE', muted: true },
      onCommand: vi.fn(),
      search,
    })
    expect(screen.getByRole('button', { name: 'Shuffle' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Repeat: all' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', { name: 'Like' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Unmute' })).toBeInTheDocument()
    unmount()
    render(ControlsPanel, {
      player: { ...PLAYING, repeat: 'ONE', likeState: 'DISLIKE' },
      onCommand: vi.fn(),
      search,
    })
    expect(screen.getByRole('button', { name: 'Repeat: one' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', { name: 'Dislike' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('sends a command for every button', async () => {
    const onCommand = vi.fn()
    render(ControlsPanel, { player: PLAYING, onCommand, search })
    for (const name of [
      'Previous',
      'Pause',
      'Next',
      'Shuffle',
      'Repeat: off',
      'Like',
      'Dislike',
      'Mute',
    ]) {
      await userEvent.click(screen.getByRole('button', { name }))
    }
    expect(onCommand.mock.calls.map(([command]) => command.type)).toEqual([
      'previous',
      'toggle-play',
      'next',
      'shuffle',
      'cycle-repeat',
      'like',
      'dislike',
      'toggle-mute',
    ])
  })

  it('shows a seek drag as it happens, and seeks once it is let go', async () => {
    const onCommand = vi.fn()
    render(ControlsPanel, { player: PLAYING, onCommand, search })
    const seek = screen.getByRole('slider', { name: 'Seek' })
    await fireEvent.input(seek, { target: { value: '200' } })
    expect(screen.getByText('3:20')).toBeInTheDocument()
    expect(onCommand).not.toHaveBeenCalled()
    await fireEvent.change(seek, { target: { value: '200' } })
    expect(onCommand).toHaveBeenCalledWith({ type: 'seek', seconds: 200 })
    expect(screen.getByText('1:01')).toBeInTheDocument()
  })

  it('sets the volume once the slider is let go', async () => {
    const onCommand = vi.fn()
    render(ControlsPanel, { player: PLAYING, onCommand, search })
    await fireEvent.change(screen.getByRole('slider', { name: 'Volume' }), {
      target: { value: '75' },
    })
    expect(onCommand).toHaveBeenCalledWith({ type: 'volume', volume: 75 })
  })
})
