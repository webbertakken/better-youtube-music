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

describe('SettingsColumn, hidden from music (panels.md: Hide)', () => {
  it('says nothing is hidden, and how it syncs', () => {
    render(SettingsColumn, {
      settings: SETTINGS,
      screens: SCREENS,
      onCommand: vi.fn(),
      onDone: vi.fn(),
    })
    const section = within(screen.getByRole('region', { name: 'Hidden' }))
    expect(section.getByRole('status')).toHaveTextContent('Syncing with your private GitHub gist…')
    expect(section.getByText(/Nothing is hidden/u)).toBeInTheDocument()
  })

  it('lists what is hidden by title and kind, each shown again on asking', async () => {
    const onCommand = vi.fn()
    render(SettingsColumn, {
      settings: SETTINGS,
      screens: SCREENS,
      hidden: {
        playlists: [{ id: 'VLPL1', title: 'Gym' }],
        videos: [{ id: 'abcdefghijk', title: 'Nemo' }],
        sync: 'synced',
        syncDetail: null,
      },
      onCommand,
      onDone: vi.fn(),
    })
    const list = within(screen.getByRole('list', { name: 'Hidden' }))
    expect(
      list.getAllByRole('listitem').map((row) => row.textContent?.replaceAll(/\s+/gu, ' ').trim()),
    ).toEqual(['Gym Playlist Show again', 'Nemo Song or video Show again'])
    await userEvent.click(list.getByRole('button', { name: 'Show Nemo again' }))
    expect(onCommand).toHaveBeenCalledWith({ type: 'show-item', kind: 'video', id: 'abcdefghijk' })
    expect(screen.getByText('Synced with your private GitHub gist.')).toBeInTheDocument()
  })
})

describe('SettingsColumn', () => {
  it('opens with its heading focused, and closes with Done', async () => {
    const { onDone } = setup()
    expect(screen.getByRole('heading', { name: 'Settings' })).toHaveFocus()
    await userEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(onDone).toHaveBeenCalled()
  })

  it('says windows are placed by hand where the platform cannot place them, keeping the columns', async () => {
    const onCommand = vi.fn()
    render(SettingsColumn, {
      settings: SETTINGS,
      screens: [],
      placement: 'manual',
      onCommand,
      onDone: vi.fn(),
    })
    const layout = within(screen.getByRole('region', { name: 'Layout' }))
    expect(
      layout.getByText(
        'Windows are placed by hand on this platform: move the video and the panel where you like.',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Layout' })).toBeNull()
    expect(screen.queryByText('Where')).toBeNull()
    await userEvent.click(screen.getByRole('switch', { name: 'Separate columns' }))
    expect(onCommand).toHaveBeenCalledWith({
      type: 'set-settings',
      settings: { ...SETTINGS, separateColumns: !SETTINGS.separateColumns },
    })
  })

  it('waits for the bridge before showing any control', () => {
    setup(null)
    expect(screen.getByRole('status')).toHaveTextContent('Loading settings…')
    expect(screen.queryByRole('group', { name: 'Layout' })).toBeNull()
  })

  it('shows the desk for Half screen, where one press picks a screen and a half', async () => {
    const { onCommand, sent } = setup()
    const layout = screen.getByRole('group', { name: 'Layout' })
    expect(within(layout).getByRole('button', { name: 'Half screen' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.queryByRole('combobox', { name: 'Screen' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Left half of DP-2' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Bottom half of DP-2' }))
    expect(onCommand).toHaveBeenLastCalledWith({
      type: 'set-settings',
      settings: {
        ...SETTINGS,
        halfScreen: { screen: 'DP-2', side: 'bottom', order: 'player-first', place: 'left' },
      },
    })
    await userEvent.click(screen.getByRole('button', { name: 'Top half, centre, of DP-0' }))
    expect(sent().halfScreen).toEqual({
      screen: 'DP-0',
      side: 'top',
      order: 'player-first',
      place: 'centre',
    })
    await userEvent.click(within(layout).getByRole('button', { name: 'Whole screen' }))
    expect(sent().mode).toBe('whole-screen')
  })

  it('swaps the video and the panel when the half in use is pressed', async () => {
    const { sent } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Swap the video and the panel' }))
    expect(sent().halfScreen).toEqual({
      screen: 'DP-2',
      side: 'left',
      order: 'panel-first',
      place: 'left',
    })
  })

  it('shows only the chosen mode’s controls', () => {
    setup({ ...SETTINGS, mode: 'whole-screen' })
    expect(screen.queryByRole('button', { name: 'Left half of DP-2' })).toBeNull()
    expect(screen.getByText(/this panel rises over it when called/u)).toBeInTheDocument()
  })

  it('picks Whole screen’s screen on the desk, the one in use pressed', async () => {
    const { sent } = setup({ ...SETTINGS, mode: 'whole-screen' })
    expect(screen.getByRole('button', { name: 'Whole of DP-2' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', { name: 'Whole of DP-2' })).toHaveTextContent('Video')
    await userEvent.click(screen.getByRole('button', { name: 'Whole of DP-0' }))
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

  const resized = SCREENS.map((each) => ({ ...each, width: each.width / 2 }))

  it.each(['half-screen', 'whole-screen', 'multi-screen'] as const)(
    'follows the bridge while open in %s: new settings',
    async (mode) => {
      const view = render(SettingsColumn, {
        settings: { ...SETTINGS, mode },
        screens: SCREENS,
        onCommand: vi.fn(),
        onDone: vi.fn(),
      })
      await view.rerender({
        settings: { ...SETTINGS, mode, separateColumns: false },
        screens: resized,
      })
      expect(screen.getByRole('switch', { name: 'Separate columns' })).toHaveAttribute(
        'aria-checked',
        'false',
      )
    },
  )

  it.each(['half-screen', 'whole-screen'] as const)(
    'redraws the desk in %s when the screens change',
    async (mode) => {
      const view = render(SettingsColumn, {
        settings: { ...SETTINGS, mode },
        screens: SCREENS,
        onCommand: vi.fn(),
        onDone: vi.fn(),
      })
      await view.rerender({ screens: resized })
      expect(view.container.querySelector('.desk')).toHaveAttribute(
        'style',
        'aspect-ratio: 8960 / 1440;',
      )
    },
  )

  it('names resized screens with their new size in Multi-screen', async () => {
    const view = render(SettingsColumn, {
      settings: { ...SETTINGS, mode: 'multi-screen' },
      screens: SCREENS,
      onCommand: vi.fn(),
      onDone: vi.fn(),
    })
    await view.rerender({ screens: resized })
    expect(screen.getByText('DP-0 · 2560 × 1440 · main')).toBeInTheDocument()
  })

  it('offers no Multi-screen with one screen, and says why', () => {
    setup(SETTINGS, [SCREENS[2] as (typeof SCREENS)[number]])
    expect(screen.getByRole('button', { name: 'Multi-screen' })).toBeDisabled()
    expect(screen.getByText(/Multi-screen needs a second screen/u)).toBeInTheDocument()
  })

  it('turns the separate columns on and off', async () => {
    const { sent } = setup()
    const columns = screen.getByRole('switch', { name: 'Separate columns' })
    expect(columns).toHaveAttribute('aria-checked', 'true')
    await userEvent.click(columns)
    expect(sent().separateColumns).toBe(false)
  })
})
