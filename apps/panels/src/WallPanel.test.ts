import { fireEvent, render, screen, within } from '@testing-library/svelte'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import WallPanel from './WallPanel.svelte'
import { IDLE_PLAYER } from '@better-youtube-music/contracts'
import { PLAYING, SCREENS, SETTINGS, collection, contents, queueItem, track } from './test-data.ts'

const QUEUE = { items: [queueItem(0, { isCurrent: true })], autoplay: [], autoplayEnabled: null }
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

  it('tells Settings when windows are placed by hand', async () => {
    render(WallPanel, {
      player: IDLE_PLAYER,
      queue: QUEUE,
      library: LIBRARY,
      pins: [],
      settings: SETTINGS,
      screens: [],
      placement: 'manual',
      onCommand: vi.fn(),
    })
    await userEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect(screen.getByText(/Windows are placed by hand on this platform/u)).toBeInTheDocument()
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
      value: contents(browseId, [track('v1')], { summary: '1 song' }),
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
      value: contents(browseId, []),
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
      queue: { items: [], autoplay: [], autoplayEnabled: null },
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
      links: [],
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
      value: contents(browseId, []),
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
    expect(playlists.getAllByRole('listitem')).toHaveLength(2)
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sort' }), 'Z to A')
    expect(
      within(screen.getByRole('region', { name: 'Playlists' })).getAllByRole('listitem')[0],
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

const renderContents = (player = PLAYING) =>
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
      value: contents(browseId, []),
    }),
  })
const button = (name: string) => screen.getByRole('button', { name })

describe('WallPanel, the Contents header line', () => {
  it('toggles the lyrics, with a close button while they show', async () => {
    renderContents()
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

  it('keeps the close button at the right of the cog, and its place while there is nothing to close', async () => {
    renderContents()
    const header = button('Settings').closest('header') as HTMLElement
    const last = (): Element => header.lastElementChild as Element
    expect(last()).toHaveAttribute('aria-hidden', 'true')
    expect(last()).toBeEmptyDOMElement()
    expect(last().previousElementSibling).toBe(button('Settings'))
    await userEvent.click(button('Lyrics'))
    expect(last()).toBe(button('Close lyrics'))
    expect(last().previousElementSibling).toBe(button('Settings'))
  })

  it('closes a pick from the header line, and shows the lyrics over a pick or Settings', async () => {
    renderContents()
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
    renderContents(IDLE_PLAYER)
    expect(button('Lyrics')).toBeDisabled()
  })
})

describe('WallPanel, names (panels.md: Names)', () => {
  const ALBUM_ROW = collection('album', 'X1', {
    title: 'Oceanborn',
    subtitle: 'Album • Nightwish • 1998',
    links: [{ text: 'Nightwish', browseId: 'UCX9' }],
  })
  const ARTIST_PAGE = {
    about: {
      browseId: 'UCX9',
      name: 'Nightwish',
      description: null,
      audience: '5.54m monthly audience',
      thumbnailUrl: null,
    },
    songs: [],
    hasMix: false,
    albums: [],
    related: [],
  }

  const named = (overrides: Record<string, unknown> = {}) => {
    const loadArtist = vi.fn(async () => ({ ok: true as const, value: ARTIST_PAGE }))
    const loadCollection = vi.fn(async (browseId: string) => ({
      ok: true as const,
      value: contents(
        browseId,
        [
          track('v1', {
            title: 'Stargazers',
            subtitle: 'Nightwish',
            links: [{ text: 'Nightwish', browseId: 'UCX9' }],
          }),
        ],
        {
          subtitle: 'Album • Nightwish • 1998',
          links: [{ text: 'Nightwish', browseId: 'UCX9' }],
          thumbnailUrl: 'https://lh3.googleusercontent.com/cover',
        },
      ),
    }))
    render(WallPanel, {
      player: IDLE_PLAYER,
      queue: {
        items: [
          queueItem(0, {
            isCurrent: true,
            artist: 'Nightwish',
            links: [{ text: 'Nightwish', browseId: 'UCX9' }],
          }),
        ],
        autoplay: [],
        autoplayEnabled: null,
      },
      library: { ...LIBRARY, albums: [ALBUM_ROW] },
      pins: [],
      settings: SETTINGS,
      screens: SCREENS,
      onCommand: vi.fn(),
      loadCollection,
      loadArtist,
      search: async () => ({ ok: true as const, value: FOUND }),
      ...overrides,
    })
    return { loadArtist, loadCollection }
  }

  it('opens an artist named in a Browse row as their page, the row’s press untouched', async () => {
    const { loadArtist, loadCollection } = named()
    await userEvent.click(screen.getByRole('button', { name: 'Albums' }))
    await userEvent.click(screen.getByRole('button', { name: 'Open Nightwish' }))
    expect(screen.getByRole('heading', { level: 2, name: 'Nightwish' })).toBeInTheDocument()
    expect(await screen.findByText('5.54m monthly audience')).toBeInTheDocument()
    expect(loadArtist).toHaveBeenCalledWith('UCX9')
    expect(loadCollection).not.toHaveBeenCalled()
  })

  it('opens a library artist by name with their pin', async () => {
    named({
      library: {
        ...LIBRARY,
        albums: [ALBUM_ROW],
        artists: [collection('artist', 'X9', { browseId: 'MPLAUCX9' })],
      },
      pins: [collection('artist', 'X9', { browseId: 'MPLAUCX9' })],
    })
    await userEvent.click(screen.getByRole('button', { name: 'Albums' }))
    await userEvent.click(screen.getByRole('button', { name: 'Open Nightwish' }))
    expect(screen.getByRole('button', { name: 'Pin Nightwish' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('opens an album named in a track row, its header filled from its page', async () => {
    named()
    await userEvent.click(screen.getByRole('button', { name: 'Albums' }))
    await userEvent.click(
      screen.getByRole('button', { name: 'Oceanborn, Album • Nightwish • 1998' }),
    )
    await screen.findByRole('list', { name: 'Songs in Oceanborn' })
    await userEvent.click(
      screen.getAllByRole('button', { name: 'Open Nightwish' })[1] as HTMLElement,
    )
    expect(screen.getByRole('heading', { level: 2, name: 'Nightwish' })).toBeInTheDocument()
  })

  it('opens a name from the Playing view, and closes the search results for it', async () => {
    named()
    await userEvent.click(screen.getByRole('button', { name: 'Playing' }))
    const box = screen.getByRole('searchbox', {
      name: 'Search your library, pins, the queue and YouTube Music',
    })
    await userEvent.type(box, 'Song')
    const playing = within(screen.getByRole('region', { name: 'Playing' }))
    await userEvent.click(playing.getByRole('button', { name: 'Open Nightwish' }))
    expect(screen.queryByRole('region', { name: 'YouTube Music' })).toBeNull()
    expect(screen.getByRole('heading', { level: 2, name: 'Nightwish' })).toBeInTheDocument()
    expect(box).toHaveValue('Song')
  })
})

describe('WallPanel, hidden from music (panels.md: Hide)', () => {
  const HIDDEN = {
    playlists: [{ id: 'VLPL1', title: 'playlist PL1' }],
    videos: [{ id: 'h5nDeMvPJZE', title: 'Nemo' }],
    sync: 'synced' as const,
    syncDetail: null,
  }

  it('leaves hidden playlists out of Browse, Pinned and the search, and hidden songs out of its answer', async () => {
    const onCommand = vi.fn()
    render(WallPanel, {
      player: IDLE_PLAYER,
      queue: QUEUE,
      library: LIBRARY,
      pins: [collection('playlist', 'PL1'), collection('playlist', 'LM')],
      settings: { ...SETTINGS, separateColumns: false },
      screens: SCREENS,
      hidden: HIDDEN,
      onCommand,
      search: async () => ({
        ok: true as const,
        value: {
          ...FOUND,
          tracks: [
            ...FOUND.tracks,
            {
              ...(FOUND.tracks[0] as (typeof FOUND.tracks)[number]),
              videoId: 'other1',
              title: 'Wish',
            },
          ],
          collections: [collection('playlist', 'PL1')],
        },
      }),
    })
    expect(
      within(screen.getByRole('list', { name: 'Playlists' })).getAllByRole('listitem'),
    ).toHaveLength(1)
    const box = screen.getByRole('searchbox', {
      name: 'Search your library, pins, the queue and YouTube Music',
    })
    await userEvent.type(box, 'wi')
    const found = within(await screen.findByRole('region', { name: 'YouTube Music' }))
    await found.findByRole('button', { name: 'Play Wish by Nightwish' })
    expect(found.queryByRole('button', { name: 'Play Nemo by Nightwish' })).toBeNull()
    expect(found.queryByRole('button', { name: /playlist PL1/u })).toBeNull()
    await userEvent.click(found.getByRole('button', { name: 'Hide Wish' }))
    expect(onCommand).toHaveBeenCalledWith({
      type: 'hide-item',
      kind: 'video',
      id: 'other1',
      title: 'Wish',
    })
    expect(screen.getByRole('region', { name: 'YouTube Music' })).toBeInTheDocument()
  })

  it('lists what is hidden in Settings', async () => {
    render(WallPanel, {
      player: IDLE_PLAYER,
      queue: QUEUE,
      library: LIBRARY,
      pins: [],
      settings: SETTINGS,
      screens: SCREENS,
      hidden: HIDDEN,
      onCommand: vi.fn(),
    })
    await userEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect(screen.getByRole('button', { name: 'Show Nemo again' })).toBeInTheDocument()
  })
})

/** The Panel with a library whose playlists each hold one song. */
const playable = (settings: typeof SETTINGS = SETTINGS) => {
  const onCommand = vi.fn()
  render(WallPanel, {
    player: IDLE_PLAYER,
    queue: QUEUE,
    library: LIBRARY,
    pins: [],
    settings,
    screens: SCREENS,
    onCommand,
    loadCollection: async (browseId: string) => ({
      ok: true as const,
      value: contents(browseId, [track('v1')]),
    }),
  })
  return { onCommand }
}

/** Opens playlist PL1 from Browse and waits for its songs. */
const openPlaylist = async () => {
  const library = within(screen.getByRole('list', { name: 'Playlists' }))
  await userEvent.click(library.getByRole('button', { name: /playlist PL1/u }))
  await screen.findByRole('list', { name: 'Songs in playlist PL1' })
}
const shown = () => within(screen.getByRole('group', { name: 'Show' }))

describe('WallPanel, starting to play (panels.md: Contents)', () => {
  afterEach(() => wide(NARROW))

  it('closes the pick for Playing now and turns Browse to Playing on Play', async () => {
    const { onCommand } = playable()
    await openPlaylist()
    await userEvent.click(screen.getByRole('button', { name: 'Play playlist PL1' }))
    expect(onCommand).toHaveBeenLastCalledWith({ type: 'play-collection', browseId: 'VLPL1' })
    expect(screen.getByRole('heading', { name: 'Playing now' })).toBeInTheDocument()
    expect(shown().getByRole('button', { name: 'Playing' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('does the same for a track’s row', async () => {
    const { onCommand } = playable()
    await openPlaylist()
    await userEvent.click(screen.getByRole('button', { name: 'Play Song v1 by Band v1' }))
    expect(onCommand).toHaveBeenLastCalledWith({
      type: 'play-track',
      browseId: 'VLPL1',
      videoId: 'v1',
    })
    expect(screen.getByRole('heading', { name: 'Playing now' })).toBeInTheDocument()
    expect(shown().getByRole('button', { name: 'Playing' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('leaves Browse as it was where Playing is a column of its own', async () => {
    wide(2560)
    playable()
    await openPlaylist()
    await userEvent.click(screen.getByRole('button', { name: 'Play playlist PL1' }))
    expect(screen.getByRole('heading', { name: 'Playing now' })).toBeInTheDocument()
    expect(shown().getByRole('button', { name: 'Playlists' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('moves nothing for a command that starts nothing', async () => {
    const { onCommand } = playable()
    await openPlaylist()
    await userEvent.click(screen.getByRole('button', { name: 'Pin playlist PL1' }))
    expect(onCommand).toHaveBeenCalled()
    expect(screen.getByRole('list', { name: 'Songs in playlist PL1' })).toBeInTheDocument()
    expect(shown().getByRole('button', { name: 'Playlists' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })
})
