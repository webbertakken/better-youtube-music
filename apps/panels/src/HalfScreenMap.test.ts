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
  it('draws the screen to scale with the half in use filled, the video first', () => {
    const { container } = show()
    const map = screen.getByRole('group', { name: 'Where on DP-2' })
    expect(map.getAttribute('style')).toContain('aspect-ratio: 2560 / 1440')
    expect(map.getAttribute('style')).toContain('width: min(100%, 355.55')
    expect(half().getAttribute('style')).toBe('left: 0%; top: 0%; width: 50%; height: 100%;')
    expect(half()).toHaveClass('vertical')
    expect(half()).not.toHaveClass('panel-first')
    expect(half()).toHaveTextContent(/^Video\s*Panel\s*Swap$/u)
    expect(container.querySelectorAll('polygon')).toHaveLength(4)
    expect(part('Left half')).toHaveAttribute('aria-pressed', 'true')
    expect(part('Top half')).toHaveAttribute('aria-pressed', 'false')
    expect(part('Left half').getAttribute('style')).toBe(
      'clip-path: polygon(0% 0%, 50% 50%, 0% 100%);',
    )
  })

  it('picks a half by its edge, and swaps the video and the panel from the half in use', async () => {
    const { onPick } = show()
    await userEvent.click(part('Bottom half'))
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
    await fireEvent.pointerEnter(part('Right half'))
    expect(preview()).toBe('left: 50%; top: 0%; width: 50%; height: 100%;')
    await fireEvent.pointerLeave(part('Right half'))
    expect(preview()).toBeNull()
    await fireEvent.focus(part('Bottom half'))
    expect(preview()).toBe('left: 0%; top: 50%; width: 100%; height: 50%;')
    await fireEvent.blur(part('Bottom half'))
    expect(preview()).toBeNull()
  })

  it('splits a wide screen’s top and bottom in three, and shows a turned-on Stream', async () => {
    const settings: Settings = {
      ...SETTINGS,
      stream: true,
      halfScreen: { screen: 'DP-0', side: 'top', order: 'player-first', place: 'centre' },
    }
    const { onPick } = show(settings, DP_0)
    expect(screen.getAllByRole('button', { name: /half/u })).toHaveLength(8)
    expect(part('Top half, centre')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Stream')).toBeInTheDocument()
    await userEvent.click(part('Bottom half, right'))
    expect(onPick).toHaveBeenLastCalledWith({
      ...settings.halfScreen,
      side: 'bottom',
      place: 'right',
    })
  })
})
