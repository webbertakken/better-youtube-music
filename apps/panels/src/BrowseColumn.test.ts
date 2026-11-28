import { LOADING_LIBRARY, type Library } from '@better-youtube-music/contracts'
import { render, screen, within } from '@testing-library/svelte'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import BrowseColumn from './BrowseColumn.svelte'
import { collection, queueItem } from './test-data.ts'

const LIBRARY: Library = {
  status: 'ready',
  playlists: [
    collection('playlist', 'LM', { title: 'Liked music' }),
    collection('playlist', 'PL2', { title: 'Yoga', thumbnailUrl: null }),
    collection('playlist', 'PL1', { title: 'Coder eN3rgie' }),
  ],
  artists: [collection('artist', 'X1', { title: 'Nightwish', thumbnailUrl: null })],
  albums: [
    collection('album', 'X2', { title: 'Oceanborn', thumbnailUrl: null }),
    collection('album', 'X3', { title: 'Ænima' }),
  ],
}
const QUEUE = {
  items: [queueItem(0), queueItem(1, { isCurrent: true }), queueItem(2)],
  autoplay: [],
}

const setup = (overrides: Record<string, unknown> = {}) => {
  const props = {
    library: LIBRARY,
    pins: [collection('album', 'X2', { title: 'Oceanborn', thumbnailUrl: null })],
    queue: QUEUE,
    selected: null,
    onSelect: vi.fn(),
    onCommand: vi.fn(),
    settingsOpen: false,
    onSettings: vi.fn(),
    search: vi.fn(async () => ({ ok: true as const, value: { tracks: [], collections: [] } })),
    ...overrides,
  }
  return { ...render(BrowseColumn, props), props }
}

const titles = (): string[] =>
  within(screen.getByRole('list'))
    .getAllByRole('button')
    .map((button) => button.querySelector('.title')?.textContent ?? '')

describe('BrowseColumn', () => {
  it('shows the playlists first, A to Z, with their count', () => {
    setup()
    expect(screen.getByRole('heading', { name: 'Browse' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Playlists' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByLabelText('3 playlists')).toHaveTextContent('3')
    expect(titles()).toEqual(['Coder eN3rgie', 'Liked music', 'Yoga'])
  })

  it('switches between playlists, artists, albums, pinned and playing', async () => {
    const { props } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Albums' }))
    expect(screen.getByRole('list', { name: 'Albums' })).toBeInTheDocument()
    expect(titles()).toEqual(['Ænima', 'Oceanborn'])
    await userEvent.click(screen.getByRole('button', { name: 'Artists' }))
    expect(titles()).toEqual(['Nightwish'])
    await userEvent.click(screen.getByRole('button', { name: 'Pinned' }))
    expect(screen.getByLabelText('1 pinned')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Sort' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: /Oceanborn/u }))
    expect(props.onSelect).toHaveBeenCalledWith(props.pins[0])
    await userEvent.click(screen.getByRole('button', { name: 'Playing' }))
    expect(screen.getByLabelText('2 songs playing')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Play Song 2 by Artist 2' }))
    expect(props.onCommand).toHaveBeenCalledWith({ type: 'play-queue-item', index: 2 })
  })

  it('sorts Z to A, or as recently saved (the library’s own order)', async () => {
    setup()
    const sort = screen.getByRole('combobox', { name: 'Sort' })
    await userEvent.selectOptions(sort, 'Z to A')
    expect(titles()).toEqual(['Yoga', 'Liked music', 'Coder eN3rgie'])
    await userEvent.selectOptions(sort, 'Recently saved')
    expect(titles()).toEqual(['Liked music', 'Yoga', 'Coder eN3rgie'])
    await userEvent.selectOptions(sort, 'A to Z')
    expect(titles()).toEqual(['Coder eN3rgie', 'Liked music', 'Yoga'])
  })

  it('sorts artists and playlists by most songs; albums, which have no count, A to Z', async () => {
    const artists = [
      collection('artist', 'A1', { title: 'Amorphis', subtitle: '3 songs' }),
      collection('artist', 'A2', { title: 'Nightwish', subtitle: '14 songs' }),
    ]
    setup({ library: { ...LIBRARY, artists } })
    await userEvent.click(screen.getByRole('button', { name: 'Artists' }))
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sort' }), 'Most songs')
    expect(titles()).toEqual(['Nightwish', 'Amorphis'])
    await userEvent.click(screen.getByRole('button', { name: 'Albums' }))
    const sort = screen.getByRole('combobox', { name: 'Sort' })
    expect(within(sort).queryByRole('option', { name: 'Most songs' })).toBeNull()
    expect(sort).toHaveValue('a-z')
    expect(titles()).toEqual(['Ænima', 'Oceanborn'])
  })

  it('hides artists with fewer songs than asked, counting what shows of the whole', async () => {
    const artists = [
      collection('artist', 'A1', { title: 'Amorphis', subtitle: '1 song' }),
      collection('artist', 'A2', { title: 'Nightwish', subtitle: '14 songs' }),
    ]
    setup({ library: { ...LIBRARY, artists } })
    expect(screen.queryByRole('spinbutton', { name: /At least/u })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Artists' }))
    const least = screen.getByRole('spinbutton', { name: 'At least this many songs' })
    expect(least).toHaveValue(1)
    await userEvent.clear(least)
    await userEvent.type(least, '2')
    expect(titles()).toEqual(['Nightwish'])
    expect(screen.getByLabelText('1 of 2 artists')).toHaveTextContent('1 of 2')
    await userEvent.clear(least)
    expect(titles()).toEqual(['Amorphis', 'Nightwish'])
    await userEvent.type(least, '99')
    expect(screen.getByRole('status')).toHaveTextContent('No artist has 99 songs or more.')
  })

  it('marks the selection in whichever view holds it', async () => {
    setup({ selected: 'MPREb_X2' })
    expect(screen.queryByRole('button', { current: true })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Albums' }))
    expect(screen.getByRole('button', { name: /Oceanborn/u })).toHaveAttribute(
      'aria-current',
      'true',
    )
  })

  it('searches everything while there is a query, and leaves the search for a picked view', async () => {
    const { props } = setup()
    const box = screen.getByRole('searchbox', {
      name: 'Search your library, pins, the queue and YouTube Music',
    })
    await userEvent.type(box, 'ocean')
    expect(screen.getByRole('region', { name: 'Albums' })).toHaveTextContent('Oceanborn')
    expect(screen.getByRole('button', { name: 'Playlists' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    expect(screen.getByRole('combobox', { name: 'Sort' })).toBeInTheDocument()
    await vi.waitFor(() => expect(props.search).toHaveBeenCalledWith('ocean'))
    await userEvent.type(box, '{Escape}')
    expect(box).toHaveValue('')
    await userEvent.type(box, 'x{Enter}')
    await userEvent.click(screen.getByRole('button', { name: 'Playing' }))
    expect(box).toHaveValue('')
    expect(screen.queryByRole('region', { name: 'YouTube Music' })).toBeNull()
  })

  it.each([
    ['loading', 'Loading your library…'],
    ['signed-out', 'Sign in to YouTube Music in Pear to see your library.'],
    ['unavailable', 'Your library is out of reach. Quit Pear, then press the Wall key.'],
  ] as const)('explains a %s library', (status, text) => {
    setup({ library: { ...LOADING_LIBRARY, status } })
    expect(screen.getByRole('status')).toHaveTextContent(text)
  })

  it('keeps the last lists while out of reach, and says when a view is empty', async () => {
    setup({ library: { ...LIBRARY, status: 'unavailable', albums: [] }, pins: [] })
    expect(titles()).toHaveLength(3)
    await userEvent.click(screen.getByRole('button', { name: 'Albums' }))
    expect(screen.getByRole('status')).toHaveTextContent('Your library is out of reach.')
    await userEvent.click(screen.getByRole('button', { name: 'Pinned' }))
    expect(screen.getByRole('status')).toHaveTextContent(
      'Pin a playlist, artist or album to keep it here.',
    )
    expect(screen.queryByLabelText(/pinned$/u)).toBeNull()
  })

  it('says when there is nothing of a kind saved', async () => {
    setup({ library: { ...LIBRARY, albums: [] } })
    await userEvent.click(screen.getByRole('button', { name: 'Albums' }))
    expect(screen.getByRole('status')).toHaveTextContent('You have no albums saved yet.')
  })
})
