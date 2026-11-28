import type { ArtistPage } from '@better-youtube-music/contracts'
import { render, screen, within } from '@testing-library/svelte'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import CollectionColumn from './CollectionColumn.svelte'
import type { ApiResult } from './lib/bridge-api.ts'
import { collection, track } from './test-data.ts'

const ARTIST = collection('artist', 'X0', {
  browseId: 'UCX1',
  title: 'Nightwish',
  subtitle: 'Artist • 5.55M monthly audience',
  thumbnailUrl: null,
})

const PAGE: ArtistPage = {
  about: {
    browseId: 'UCX1',
    name: 'Nightwish',
    description: null,
    audience: '5.54m monthly audience',
    thumbnailUrl: 'https://lh3.googleusercontent.com/nightwish',
  },
  songs: Array.from({ length: 9 }, (_, index) =>
    track(`s${index}`, {
      title: `Song ${index}`,
      thumbnailUrl: index === 8 ? null : `https://i.ytimg.com/vi/s${index}/hq.jpg`,
      subtitle: 'Oceanborn',
      links: [{ text: 'Oceanborn', browseId: 'MPREb_X9' }],
    }),
  ),
  albums: [
    collection('album', 'X2', { title: 'Yesterwynde', subtitle: '2024' }),
    collection('album', 'X3', { title: 'Oceanborn', subtitle: '1998' }),
  ],
  related: [
    collection('artist', 'X4', {
      browseId: 'UCX4',
      title: 'Epica',
      subtitle: '1M monthly audience',
    }),
  ],
}

const setup = (
  load: (browseId: string) => Promise<ApiResult<ArtistPage>> = async () => ({
    ok: true,
    value: PAGE,
  }),
) => {
  const onCommand = vi.fn()
  const onSelect = vi.fn()
  const view = render(CollectionColumn, {
    song: null,
    selected: ARTIST,
    pinned: false,
    onCommand,
    onSelect,
    loadArtist: load,
  })
  return { ...view, onCommand, onSelect }
}

describe('an artist page (panels.md: Artist page)', () => {
  it('opens with the name it was picked by, then their picture and audience', async () => {
    setup()
    expect(screen.getByRole('heading', { level: 2, name: 'Nightwish' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Opening Nightwish…')
    expect(await screen.findByText('5.54m monthly audience')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pin Nightwish' })).toBeNull()
  })

  it('shows 7 top songs, then the rest on Show more, and hides them again', async () => {
    setup()
    const songs = await screen.findByRole('list', { name: 'Top songs of Nightwish' })
    expect(within(songs).getAllByRole('listitem')).toHaveLength(7)
    const more = screen.getByRole('button', { name: 'Show more' })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(more)
    expect(within(songs).getAllByRole('listitem')).toHaveLength(9)
    expect(within(songs).getByText('9')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Show fewer' }))
    expect(within(songs).getAllByRole('listitem')).toHaveLength(7)
  })

  it('plays all their songs, or a song within them', async () => {
    const { onCommand } = setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Play Song 2 by Oceanborn' }))
    expect(onCommand).toHaveBeenCalledWith({ type: 'play-track', browseId: 'UCX1', videoId: 's2' })
    await userEvent.click(screen.getByRole('button', { name: 'Play Nightwish' }))
    expect(onCommand).toHaveBeenCalledWith({ type: 'play-collection', browseId: 'UCX1' })
  })

  it('lists their albums as the bridge orders them, and the artists fans might also like', async () => {
    const { onSelect } = setup()
    const albums = await screen.findByRole('list', { name: 'Albums of Nightwish' })
    expect(
      within(albums)
        .getAllByRole('button')
        .map((row) => row.getAttribute('aria-label')),
    ).toEqual(['Yesterwynde, 2024', 'Oceanborn, 1998'])
    await userEvent.click(within(albums).getByRole('button', { name: /Oceanborn/u }))
    expect(onSelect).toHaveBeenCalledWith(PAGE.albums[1])
    const related = screen.getByRole('list', { name: 'Fans might also like' })
    await userEvent.click(within(related).getByRole('button', { name: /Epica/u }))
    expect(onSelect).toHaveBeenCalledWith(PAGE.related[0])
  })

  it('leaves out an empty section, and has no Show more for 7 songs or fewer', async () => {
    setup(async () => ({
      ok: true,
      value: { ...PAGE, songs: PAGE.songs.slice(0, 7), albums: [], related: [] },
    }))
    await screen.findByRole('list', { name: 'Top songs of Nightwish' })
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Albums' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Fans might also like' })).toBeNull()
  })

  it('lists albums and related artists without songs', async () => {
    setup(async () => ({ ok: true, value: { ...PAGE, songs: [] } }))
    await screen.findByRole('list', { name: 'Albums of Nightwish' })
    expect(screen.queryByRole('heading', { name: 'Top songs' })).toBeNull()
  })

  it('says why it could not open, or that YouTube Music tells nothing', async () => {
    const { rerender } = setup(async () => ({ ok: false, error: 'the page did not answer' }))
    expect(await screen.findByText('the page did not answer')).toBeInTheDocument()
    expect(screen.getByText('Artist • 5.55M monthly audience')).toBeInTheDocument()
    await rerender({
      selected: { ...ARTIST, browseId: 'UCX7', title: 'Nobody' },
      loadArtist: async () => ({
        ok: true,
        value: { ...PAGE, songs: [], albums: [], related: [] },
      }),
    })
    expect(await screen.findByText('YouTube Music tells nothing about Nobody.')).toBeInTheDocument()
  })

  it('shows only the latest pick, whatever order the answers come in', async () => {
    const pending = new Map<string, (result: ApiResult<ArtistPage>) => void>()
    const load = (browseId: string) =>
      new Promise<ApiResult<ArtistPage>>((resolve) => pending.set(browseId, resolve))
    const { rerender } = setup(load)
    await rerender({ selected: { ...ARTIST, browseId: 'UCX4', title: 'Epica' } })
    pending.get('UCX4')?.({
      ok: true,
      value: { ...PAGE, songs: [track('e1', { title: 'Cry for the Moon' })] },
    })
    pending.get('UCX1')?.({ ok: true, value: PAGE })
    expect(await screen.findByRole('list', { name: 'Top songs of Epica' })).toBeInTheDocument()
    expect(screen.queryByText('Song 0')).toBeNull()
  })
})
