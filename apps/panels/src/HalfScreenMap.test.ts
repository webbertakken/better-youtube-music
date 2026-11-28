import { fireEvent, render, screen } from '@testing-library/svelte'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Screen, Settings } from '@better-youtube-music/contracts'
import HalfScreenMap from './HalfScreenMap.svelte'
import { SETTINGS } from './test-data.ts'

const DP_2: Screen = { name: 'DP-2', x: 0, y: 0, width: 2560, height: 1440, primary: false }
const DP_0: Screen = { name: 'DP-0', x: 2560, y: 0, width: 5120, height: 1440, primary: true }

const show = (settings: Settings = SETTINGS, on: Screen = DP_2) => {
  const onPick = vi.fn()
  const view = render(HalfScreenMap, { settings, screen: on, onPick })
  return { ...view, onPick }
}
const part = (name: string) => screen.getByRole('button', { name })
const half = () => part('Swap the video and the panel')

describe('HalfScreenMap', () => {
  it('fills the half in use on its screen, the video first, with a part per edge', () => {
    const { container } = show()
    expect(half().getAttribute('style')).toBe('left: 0%; top: 0%; width: 50%; height: 100%;')
    expect(half()).toHaveClass('vertical')
    expect(half()).not.toHaveClass('panel-first')
    expect(half()).toHaveTextContent(/^Video\s*Panel\s*Swap$/u)
    expect(container.querySelectorAll('polygon')).toHaveLength(4)
    expect(part('Left half of DP-2')).toHaveAttribute('aria-pressed', 'true')
    expect(part('Top half of DP-2')).toHaveAttribute('aria-pressed', 'false')
    expect(part('Left half of DP-2').getAttribute('style')).toBe(
      'clip-path: polygon(0% 0%, 50% 50%, 0% 100%);',
    )
  })

  it('picks a half by its edge, and swaps the video and the panel from the half in use', async () => {
    const { onPick } = show()
    await userEvent.click(part('Bottom half of DP-2'))
    expect(onPick).toHaveBeenLastCalledWith({ ...SETTINGS.halfScreen, side: 'bottom' })
    await userEvent.click(half())
    expect(onPick).toHaveBeenLastCalledWith({ ...SETTINGS.halfScreen, order: 'panel-first' })
  })

  it('swaps back, and lays a top half side by side, the panel first', async () => {
    const settings: Settings = {
      ...SETTINGS,
      halfScreen: { ...SETTINGS.halfScreen, side: 'top', order: 'panel-first' },
    }
    const { onPick } = show(settings)
    expect(half()).not.toHaveClass('vertical')
    expect(half()).toHaveClass('panel-first')
    await userEvent.click(half())
    expect(onPick).toHaveBeenLastCalledWith({ ...settings.halfScreen, order: 'player-first' })
  })

  it('outlines the half a part would pick while pointed at or focused', async () => {
    const { container } = show()
    const preview = () => container.querySelector('.preview')?.getAttribute('style') ?? null
    await fireEvent.pointerEnter(part('Right half of DP-2'))
    expect(preview()).toBe('left: 50%; top: 0%; width: 50%; height: 100%;')
    await fireEvent.pointerLeave(part('Right half of DP-2'))
    expect(preview()).toBeNull()
    await fireEvent.focus(part('Bottom half of DP-2'))
    expect(preview()).toBe('left: 0%; top: 50%; width: 100%; height: 50%;')
    await fireEvent.blur(part('Bottom half of DP-2'))
    expect(preview()).toBeNull()
  })

  it('offers a screen the half is not on, without a filled half, and moves the half there', async () => {
    const settings: Settings = { ...SETTINGS, stream: true }
    const { onPick } = show(settings, DP_0)
    expect(screen.queryByRole('button', { name: 'Swap the video and the panel' })).toBeNull()
    expect(screen.queryByText('Stream')).toBeNull()
    expect(screen.getAllByRole('button', { name: /of DP-0$/u })).toHaveLength(8)
    expect(part('Top half, centre, of DP-0')).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(part('Bottom half, right, of DP-0'))
    expect(onPick).toHaveBeenLastCalledWith({
      ...settings.halfScreen,
      screen: 'DP-0',
      side: 'bottom',
      place: 'right',
    })
  })

  it('shows a turned-on Stream beside the half in use', () => {
    const settings: Settings = {
      ...SETTINGS,
      stream: true,
      halfScreen: { screen: 'DP-0', side: 'top', order: 'player-first', place: 'centre' },
    }
    show(settings, DP_0)
    expect(part('Top half, centre, of DP-0')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Stream')).toBeInTheDocument()
  })
})
