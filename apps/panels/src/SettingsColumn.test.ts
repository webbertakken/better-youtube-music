import { render, screen, within } from '@testing-library/svelte'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Settings } from '@better-youtube-music/contracts'
import SettingsColumn from './SettingsColumn.svelte'
import { SCREENS, SETTINGS } from './test-data.ts'

const setup = (settings: Settings | null = SETTINGS, screens = SCREENS) => {
  const onCommand = vi.fn()
  const onDone = vi.fn()
  render(SettingsColumn, { settings, screens, onCommand, onDone })
  const sent = (): Settings => onCommand.mock.lastCall?.[0].settings
  return { onCommand, onDone, sent }
}

const roleGroup = (name: string) => within(screen.getByRole('group', { name: `Role of ${name}` }))

describe('SettingsColumn', () => {
  it('opens with its heading focused, and closes with Done', async () => {
    const { onDone } = setup()
    expect(screen.getByRole('heading', { name: 'Settings' })).toHaveFocus()
    await userEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(onDone).toHaveBeenCalled()
  })

  it('waits for the bridge before showing any control', () => {
    setup(null)
    expect(screen.getByRole('status')).toHaveTextContent('Loading settings…')
    expect(screen.queryByRole('group', { name: 'Layout' })).toBeNull()
  })

  it('shows Half screen’s screen and side, and applies each change at once', async () => {
    const { onCommand, sent } = setup()
    const layout = screen.getByRole('group', { name: 'Layout' })
    expect(within(layout).getByRole('button', { name: 'Half screen' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('combobox', { name: 'Screen' })).toHaveValue('DP-2')
    expect(screen.getByRole('option', { name: 'DP-0 · 5120 × 1440 · main' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Bottom' }))
    expect(onCommand).toHaveBeenLastCalledWith({
      type: 'set-settings',
      settings: {
        ...SETTINGS,
        halfScreen: { screen: 'DP-2', side: 'bottom', order: 'player-first', place: 'left' },
      },
    })
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Screen' }), 'HDMI-1')
    expect(sent().halfScreen).toEqual({
      screen: 'HDMI-1',
      side: 'left',
      order: 'player-first',
      place: 'left',
    })
    await userEvent.click(within(layout).getByRole('button', { name: 'Whole screen' }))
    expect(sent().mode).toBe('whole-screen')
  })

  it('orders the video and the panel in the half, in words that follow the side', async () => {
    const { sent } = setup()
    const order = within(screen.getByRole('group', { name: 'Order' }))
    expect(order.getByRole('button', { name: 'Video above' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await userEvent.click(order.getByRole('button', { name: 'Panel above' }))
    expect(sent().halfScreen).toEqual({
      screen: 'DP-2',
      side: 'left',
      order: 'panel-first',
      place: 'left',
    })
  })

  it('names the order left and right for a top or bottom half', () => {
    setup({
      ...SETTINGS,
      halfScreen: { screen: 'DP-2', side: 'top', order: 'panel-first', place: 'left' },
    })
    const order = within(screen.getByRole('group', { name: 'Order' }))
    expect(order.getByRole('button', { name: 'Video left' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    expect(order.getByRole('button', { name: 'Panel left' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('shows only the chosen mode’s controls', () => {
    setup({ ...SETTINGS, mode: 'whole-screen' })
    expect(screen.queryByRole('group', { name: 'Side' })).toBeNull()
    expect(screen.getByText(/this panel rises over it when called/u)).toBeInTheDocument()
  })

  it('picks Whole screen’s screen', async () => {
    const { sent } = setup({ ...SETTINGS, mode: 'whole-screen' })
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Screen' }), 'DP-0')
    expect(sent().wholeScreen).toEqual({ screen: 'DP-0', style: 'cinema' })
  })

  it('gives each screen a role, swapping a held one; the Player and the Panel cannot be turned Off', async () => {
    const { sent } = setup({ ...SETTINGS, mode: 'multi-screen' })
    expect(screen.getByText('DP-0 · 5120 × 1440 · main')).toBeInTheDocument()
    expect(roleGroup('DP-2').getByRole('button', { name: 'Player' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(roleGroup('DP-2').getByRole('button', { name: 'Off' })).toBeDisabled()
    expect(roleGroup('DP-0').getByRole('button', { name: 'Off' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await userEvent.click(roleGroup('HDMI-1').getByRole('button', { name: 'Player' }))
    expect(sent().multiScreen.roles).toEqual({ 'DP-2': 'panel', 'HDMI-1': 'player' })
  })

  it.each(['half-screen', 'whole-screen', 'multi-screen'] as const)(
    'follows the bridge while open in %s: new settings and resized screens',
    async (mode) => {
      const view = render(SettingsColumn, {
        settings: { ...SETTINGS, mode },
        screens: SCREENS,
        onCommand: vi.fn(),
        onDone: vi.fn(),
      })
      const resized = SCREENS.map((each) => ({ ...each, width: each.width / 2 }))
      await view.rerender({ settings: { ...SETTINGS, mode, stream: true }, screens: resized })
      expect(screen.getByRole('switch', { name: 'Stream' })).toHaveAttribute('aria-checked', 'true')
      expect(screen.getAllByText(/DP-0 · 2560 × 1440 · main/u).length).toBeGreaterThan(0)
    },
  )

  it('offers no Multi-screen with one screen, and says why', () => {
    setup(SETTINGS, [SCREENS[2] as (typeof SCREENS)[number]])
    expect(screen.getByRole('button', { name: 'Multi-screen' })).toBeDisabled()
    expect(screen.getByText(/Multi-screen needs a second screen/u)).toBeInTheDocument()
  })

  it('turns the Stream and the separate columns on and off, naming the Stream’s source file', async () => {
    const { sent } = setup()
    const stream = screen.getByRole('switch', { name: 'Stream' })
    expect(stream).toHaveAttribute('aria-checked', 'false')
    expect(stream).toHaveAccessibleDescription(/~\/.secrets\/unifi-protect-g4-pro-rtsps-url/u)
    await userEvent.click(stream)
    expect(sent().stream).toBe(true)
    const columns = screen.getByRole('switch', { name: 'Separate columns' })
    expect(columns).toHaveAttribute('aria-checked', 'true')
    await userEvent.click(columns)
    expect(sent().separateColumns).toBe(false)
  })
})
