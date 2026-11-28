import { fireEvent, render, screen, within } from '@testing-library/svelte'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import WallPanel from './WallPanel.svelte'
import { IDLE_PLAYER } from '@better-youtube-music/contracts'
import { PLAYING, SCREENS, SETTINGS, collection, queueItem, track } from './test-data.ts'

const QUEUE = { items: [queueItem(0, { isCurrent: true })], autoplay: [] }
const LIBRARY = {
  status: 'ready' as const,
  playlists: [collection('playlist', 'LM'), collection('playlist', 'PL1')],
  artists: [],
  albums: [],
}

describe('WallPanel', () => {
  it('lays out browsing on the left and what is picked beside it', () => {
    render(WallPanel, {
      player: IDLE_PLAYER,
      queue: QUEUE,
      library: LIBRARY,
      pins: [collection('playlist', 'PL1')],
      settings: SETTINGS,
      screens: SCREENS,
      onCommand: vi.fn(),
    })
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(['Browse', 'Playing now'])
  })

  it('opens Settings in place of the contents, and returns focus to the cog on Done', async () => {
    render(WallPanel, {
      player: IDLE_PLAYER,
      queue: QUEUE,
      library: LIBRARY,
      pins: [],
      settings: SETTINGS,
      screens: SCREENS,
      onCommand: vi.fn(),
    })
    const cog = screen.getByRole('button', { name: 'Settings' })
    expect(cog).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(cog)
    expect(cog).toHaveAttribute('aria-expanded', 'true')
    expect(screen.queryByRole('heading', { name: 'Playing now' })).toBeNull()
    expect(screen.getByRole('heading', { name: 'Settings' })).toHaveFocus()
    await userEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.getByRole('heading', { name: 'Playing now' })).toBeInTheDocument()
    expect(cog).toHaveFocus()
    await userEvent.click(cog)
    await userEvent.click(cog)
    expect(screen.queryByRole('heading', { name: 'Settings' })).toBeNull()
  })

  it('opens a picked collection in the second column, with its pin state', async () => {
    const loadCollection = vi.fn(async (browseId: string) => ({
      ok: true as const,
      value: { browseId, summary: '1 song', tracks: [track('v1')] },
    }))
    render(WallPanel, {
      player: IDLE_PLAYER,
      queue: QUEUE,
      library: LIBRARY,
      pins: [collection('playlist', 'PL1')],
      settings: SETTINGS,
      screens: SCREENS,
      onCommand: vi.fn(),
      loadCollection,
    })
    const library = within(screen.getByRole('list', { name: 'Playlists' }))
    await userEvent.click(library.getByRole('button', { name: /playlist PL1/u }))
    expect(loadCollection).toHaveBeenCalledWith('VLPL1')
    expect(await screen.findByRole('list', { name: 'Songs in playlist PL1' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pin playlist PL1' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Close playlist PL1' }))
    expect(screen.getByRole('heading', { name: 'Playing now' })).toBeInTheDocument()
    expect(library.getByRole('button', { name: /playlist PL1/u })).not.toHaveAttribute(
      'aria-current',
    )
    await userEvent.click(library.getByRole('button', { name: /playlist LM/u }))
    expect(screen.getByRole('button', { name: 'Pin playlist LM' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('puts sign-in in place of the whole panel while signed out', async () => {
    const onCommand = vi.fn()
    render(WallPanel, {
      player: IDLE_PLAYER,
      queue: QUEUE,
      library: { status: 'signed-out', playlists: [], artists: [], albums: [] },
      pins: [collection('playlist', 'PL1')],
      settings: SETTINGS,
      screens: SCREENS,
      onCommand,
    })
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(['Sign in to YouTube Music'])
    expect(screen.queryByRole('status')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(onCommand).toHaveBeenCalledWith({ type: 'sign-in' })
    expect(screen.getByRole('status')).toHaveTextContent(
      'Finish signing in in the window that opened here.',
    )
  })

  it('sends where the sign-in panel stands, so Pear’s window can stand there', async () => {
    const onCommand = vi.fn()
    const box = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockReturnValue({ left: 0, top: 0, width: 1668, height: 720 } as DOMRect)
    render(WallPanel, {
      player: IDLE_PLAYER,
      queue: QUEUE,
      library: { status: 'signed-out', playlists: [], artists: [], albums: [] },
      pins: [],
      settings: SETTINGS,
      screens: SCREENS,
      onCommand,
    })
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    const frame = Math.max(0, window.outerHeight - window.innerHeight)
    expect(onCommand).toHaveBeenCalledWith({
      type: 'sign-in',
      area: { x: window.screenX, y: window.screenY + frame, width: 1668, height: 720 },
    })
    box.mockRestore()
  })
})

const NARROW = window.innerWidth
const wide = (width: number) => {
  window.innerWidth = width
  window.dispatchEvent(new Event('resize'))
}
const panel = (overrides: Partial<{ settings: typeof SETTINGS | null }> = {}) =>
  render(WallPanel, {
    player: IDLE_PLAYER,
    queue: QUEUE,
    library: LIBRARY,
    pins: [collection('playlist', 'PL1')],
    settings: SETTINGS,
    screens: SCREENS,
    onCommand: vi.fn(),
    loadCollection: async (browseId: string) => ({
      ok: true as const,
      value: { browseId, summary: '', tracks: [] },
    }),
    ...overrides,
  })
const headings = () =>
  screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)

describe('WallPanel, wide', () => {
  afterEach(() => wide(NARROW))

  it('stands Pinned and Playing in their own columns from 2200 px', async () => {
    wide(2200)
    panel()
    expect(headings()).toEqual(['Browse', 'Playing now', 'Pinned', 'Playing'])
    const show = within(screen.getByRole('group', { name: 'Show' }))
    expect(show.getAllByRole('button').map((button) => button.textContent?.trim())).toEqual([
      'Playlists',
      'Artists',
      'Albums',
    ])
    const pinned = within(screen.getByRole('region', { name: 'Pinned' }))
    expect(pinned.getByLabelText('1 pinned')).toHaveTextContent('1')
    await userEvent.click(pinned.getByRole('button', { name: /PL1/u }))
    expect(screen.getByRole('heading', { level: 2, name: /PL1/u })).toBeInTheDocument()
    const playing = within(screen.getByRole('region', { name: 'Playing' }))
    expect(playing.getByLabelText('1 songs playing')).toHaveTextContent('1')
    expect(playing.getByRole('button', { name: 'Play Song 0 by Artist 0' })).toBeInTheDocument()
  })

  it('says what Pinned holds when nothing is pinned, and counts nothing playing', () => {
    wide(2560)
    render(WallPanel, {
      player: IDLE_PLAYER,
      queue: { items: [], autoplay: [] },
      library: LIBRARY,
      pins: [],
      settings: SETTINGS,
      screens: SCREENS,
      onCommand: vi.fn(),
    })
    const pinned = within(screen.getByRole('region', { name: 'Pinned' }))
    expect(pinned.getByRole('status')).toHaveTextContent(
      'Pin a playlist, artist or album to keep it here.',
    )
    expect(pinned.queryByLabelText('0 pinned')).toBeNull()
  })

  it('keeps two columns below 2200 px, with Separate columns off, and until settings arrive', async () => {
    wide(2199)
    panel()
    expect(headings()).toEqual(['Browse', 'Playing now'])
    wide(2560)
    await fireEvent(window, new Event('resize'))
    expect(headings()).toEqual(['Browse', 'Playing now', 'Pinned', 'Playing'])
  })

  it('folds Pinned and Playing back into Browse when Separate columns is off', () => {
    wide(2560)
    panel({ settings: { ...SETTINGS, separateColumns: false } })
    expect(headings()).toEqual(['Browse', 'Playing now'])
  })

  it('splits once the settings say so, not before', () => {
    wide(2560)
    panel({ settings: null })
    expect(headings()).toEqual(['Browse', 'Playing now'])
  })

  it('leaves a Browse view that moved into its own column for Playlists', async () => {
    wide(2199)
    const { rerender } = panel()
    await userEvent.click(screen.getByRole('button', { name: 'Pinned' }))
    wide(2560)
    await rerender({})
    const show = within(screen.getByRole('group', { name: 'Show' }))
    expect(show.getByRole('button', { name: 'Playlists' })).toHaveAttribute('aria-pressed', 'true')
  })
})

const FOUND = {
  tracks: [
    {
      kind: 'song' as const,
      videoId: 'h5nDeMvPJZE',
      title: 'Nemo',
      artist: 'Nightwish',
      durationText: '4:36',
      thumbnailUrl: null,
    },
  ],
  collections: [],
}

const searchable = () => {
  const onCommand = vi.fn()
  const view = render(WallPanel, {
    player: IDLE_PLAYER,
    queue: QUEUE,
    library: LIBRARY,
    pins: [],
    settings: SETTINGS,
    screens: SCREENS,
    onCommand,
    loadCollection: async (browseId: string) => ({
      ok: true as const,
      value: { browseId, summary: '', tracks: [] },
    }),
    search: async () => ({ ok: true as const, value: FOUND }),
  })
  const box = screen.getByRole('searchbox', {
    name: 'Search your library, pins, the queue and YouTube Music',
  })
  const layer = () => view.container.querySelector('.layer')
  return { ...view, onCommand, box, layer }
}

describe('WallPanel, search', () => {
  it('stands the results over every column while typing, sorted as Browse sorts', async () => {
    const { box, layer } = searchable()
    expect(layer()).toBeNull()
    await userEvent.type(box, 'pl')
    expect(layer()).not.toBeNull()
    const playlists = within(screen.getByRole('region', { name: 'Playlists' }))
    expect(playlists.getAllByRole('button').map((row) => row.textContent?.trim())).toHaveLength(2)
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sort' }), 'Z to A')
    expect(
      within(screen.getByRole('region', { name: 'Playlists' })).getAllByRole('button')[0],
    ).toHaveTextContent('playlist PL1')
  })

  it('closes on a pick and keeps the query; the field opens them again', async () => {
    const { box, layer } = searchable()
    await userEvent.type(box, 'PL1')
    await userEvent.click(
      within(screen.getByRole('region', { name: 'Playlists' })).getByRole('button'),
    )
    expect(layer()).toBeNull()
    expect(box).toHaveValue('PL1')
    expect(screen.getByRole('heading', { level: 2, name: 'playlist PL1' })).toBeInTheDocument()
    await userEvent.click(box)
    expect(layer()).not.toBeNull()
  })

  it('closes on playing a song, but not on queueing one', async () => {
    const { box, layer, onCommand } = searchable()
    await userEvent.type(box, 'nemo')
    await userEvent.click(await screen.findByRole('button', { name: 'Play Nemo next' }))
    expect(onCommand).toHaveBeenLastCalledWith({
      type: 'enqueue',
      videoId: 'h5nDeMvPJZE',
      position: 'next',
    })
    expect(layer()).not.toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Play Nemo by Nightwish' }))
    expect(onCommand).toHaveBeenLastCalledWith({ type: 'play-song', videoId: 'h5nDeMvPJZE' })
    expect(layer()).toBeNull()
  })

  it('closes on Escape keeping the query, closes when emptied, and clears for a picked view', async () => {
    const { box, layer } = searchable()
    await userEvent.type(box, 'pl{Escape}')
    expect(layer()).toBeNull()
    expect(box).toHaveValue('pl')
    await userEvent.type(box, 'a')
    expect(layer()).not.toBeNull()
    await userEvent.clear(box)
    expect(layer()).toBeNull()
    await userEvent.type(box, 'pl')
    await userEvent.click(screen.getByRole('button', { name: 'Artists' }))
    expect(box).toHaveValue('')
    expect(layer()).toBeNull()
  })
})

const contents = (player = PLAYING) =>
  render(WallPanel, {
    player,
    queue: QUEUE,
    library: LIBRARY,
    pins: [],
    settings: SETTINGS,
    screens: SCREENS,
    onCommand: vi.fn(),
    loadCollection: async (browseId: string) => ({
      ok: true as const,
      value: { browseId, summary: '', tracks: [] },
    }),
  })
const button = (name: string) => screen.getByRole('button', { name })

describe('WallPanel, the Contents header line', () => {
  it('toggles the lyrics, with a close button while they show', async () => {
    contents()
    expect(button('Lyrics')).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByRole('button', { name: /^Close/u })).toBeNull()
    await userEvent.click(button('Lyrics'))
    expect(button('Lyrics')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('region', { name: 'Lyrics' })).toBeInTheDocument()
    await userEvent.click(button('Close lyrics'))
    expect(screen.queryByRole('region', { name: 'Lyrics' })).toBeNull()
    await userEvent.click(button('Lyrics'))
    await userEvent.click(button('Lyrics'))
    expect(screen.queryByRole('region', { name: 'Lyrics' })).toBeNull()
  })

  it('closes a pick from the header line, and shows the lyrics over a pick or Settings', async () => {
    contents()
    await userEvent.click(
      within(screen.getByRole('list', { name: 'Playlists' })).getAllByRole(
        'button',
      )[0] as HTMLElement,
    )
    await userEvent.click(button('Close playlist LM'))
    expect(screen.getByRole('heading', { level: 2, name: 'Playing now' })).toBeInTheDocument()
    await userEvent.click(
      within(screen.getByRole('list', { name: 'Playlists' })).getAllByRole(
        'button',
      )[0] as HTMLElement,
    )
    expect(button('Lyrics')).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(button('Lyrics'))
    expect(screen.getByRole('region', { name: 'Lyrics' })).toBeInTheDocument()
    await userEvent.click(button('Settings'))
    expect(screen.queryByRole('button', { name: /^Close/u })).toBeNull()
    await userEvent.click(button('Lyrics'))
    expect(screen.getByRole('region', { name: 'Lyrics' })).toBeInTheDocument()
  })

  it('disables the lyrics while nothing plays', () => {
    contents(IDLE_PLAYER)
    expect(button('Lyrics')).toBeDisabled()
  })
})
