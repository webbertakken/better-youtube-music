import { LOADING_LIBRARY, type Library } from '@music-wall/contracts'
import { render, screen, within } from '@testing-library/svelte'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import LibraryColumn from './LibraryColumn.svelte'
import { collection } from './test-data.ts'

const LIBRARY: Library = {
  status: 'ready',
  playlists: [
    collection('playlist', 'LM', { title: 'Liked music' }),
    collection('playlist', 'PL1', { title: 'Coder eN3rgie' }),
    collection('playlist', 'PL2', { title: 'Yoga', thumbnailUrl: null }),
  ],
  artists: [collection('artist', 'X1', { title: 'Nightwish', thumbnailUrl: null })],
  albums: [
    collection('album', 'X2', { title: 'Oceanborn', thumbnailUrl: null }),
    collection('album', 'X3', { title: 'Ænima' }),
  ],
}

const titles = (): string[] =>
  within(screen.getByRole('list'))
    .getAllByRole('button')
    .map((button) => button.querySelector('.title')?.textContent ?? '')

describe('LibraryColumn', () => {
  it('shows the playlists first, A to Z, with their count', () => {
    render(LibraryColumn, { library: LIBRARY, selected: null, onSelect: vi.fn() })
    expect(screen.getByRole('heading', { name: 'Library' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Playlists' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByLabelText('3 playlists')).toHaveTextContent('3')
    expect(titles()).toEqual(['Coder eN3rgie', 'Liked music', 'Yoga'])
  })

  it('switches between playlists, artists and albums', async () => {
    render(LibraryColumn, { library: LIBRARY, selected: null, onSelect: vi.fn() })
    await userEvent.click(screen.getByRole('button', { name: 'Albums' }))
    expect(screen.getByRole('button', { name: 'Albums' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Playlists' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    expect(screen.getByRole('list', { name: 'Albums' })).toBeInTheDocument()
    expect(titles()).toEqual(['Ænima', 'Oceanborn'])
    await userEvent.click(screen.getByRole('button', { name: 'Artists' }))
    expect(titles()).toEqual(['Nightwish'])
    expect(screen.getByRole('searchbox', { name: 'Search your artists' })).toBeInTheDocument()
  })

  it('sorts Z to A on request', async () => {
    render(LibraryColumn, { library: LIBRARY, selected: null, onSelect: vi.fn() })
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sort' }), 'Z to A')
    expect(titles()).toEqual(['Yoga', 'Liked music', 'Coder eN3rgie'])
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sort' }), 'A to Z')
    expect(titles()).toEqual(['Coder eN3rgie', 'Liked music', 'Yoga'])
  })

  it('selects a row on press, and marks the selection in whichever kind holds it', async () => {
    const onSelect = vi.fn()
    const { rerender } = render(LibraryColumn, { library: LIBRARY, selected: null, onSelect })
    await userEvent.click(screen.getByRole('button', { name: /Yoga/u }))
    expect(onSelect).toHaveBeenCalledWith(LIBRARY.playlists[2])
    await rerender({ library: LIBRARY, selected: 'VLPL2', onSelect })
    expect(screen.getByRole('button', { name: /Yoga/u })).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('button', { name: /Liked music/u })).not.toHaveAttribute('aria-current')
    await userEvent.click(screen.getByRole('button', { name: 'Albums' }))
    expect(screen.queryByRole('button', { current: true })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Playlists' }))
    expect(screen.getByRole('button', { name: /Yoga/u })).toHaveAttribute('aria-current', 'true')
  })

  it('filters as you type, says when nothing matches, and clears on Escape', async () => {
    render(LibraryColumn, { library: LIBRARY, selected: null, onSelect: vi.fn() })
    const search = screen.getByRole('searchbox', { name: 'Search your playlists' })
    await userEvent.type(search, 'coder')
    expect(titles()).toEqual(['Coder eN3rgie'])
    await userEvent.type(search, ' zzz')
    expect(screen.getByRole('status')).toHaveTextContent('No playlists match “coder zzz”.')
    await userEvent.type(search, '{Escape}')
    expect(search).toHaveValue('')
    expect(titles()).toHaveLength(3)
    await userEvent.type(search, 'a{Enter}')
    expect(search).toHaveValue('a')
  })

  it.each([
    ['loading', 'Loading your library…'],
    ['signed-out', 'Sign in to YouTube Music in Pear to see your library.'],
    ['unavailable', 'Your library is out of reach. Quit Pear, then press the Wall key.'],
  ] as const)('explains a %s library', (status, text) => {
    render(LibraryColumn, {
      library: { ...LOADING_LIBRARY, status },
      selected: null,
      onSelect: vi.fn(),
    })
    expect(screen.getByRole('status')).toHaveTextContent(text)
  })

  it('keeps showing the last lists while the library is out of reach, and says when a kind is empty', async () => {
    render(LibraryColumn, {
      library: { ...LIBRARY, status: 'unavailable', artists: [] },
      selected: null,
      onSelect: vi.fn(),
    })
    expect(titles()).toHaveLength(3)
    await userEvent.click(screen.getByRole('button', { name: 'Artists' }))
    expect(screen.getByRole('status')).toHaveTextContent(
      'Your library is out of reach. Quit Pear, then press the Wall key.',
    )
  })

  it('says when there is nothing of a kind saved', async () => {
    render(LibraryColumn, {
      library: { ...LIBRARY, albums: [] },
      selected: null,
      onSelect: vi.fn(),
    })
    await userEvent.click(screen.getByRole('button', { name: 'Albums' }))
    expect(screen.getByRole('status')).toHaveTextContent('You have no albums saved yet.')
    expect(screen.queryByLabelText(/^\d+ albums$/u)).toBeNull()
  })
})
