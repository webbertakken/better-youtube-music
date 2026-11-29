import {
  type ArtistPage,
  type ArtistPlaylists,
  type CollectionContents,
  LOADING_LIBRARY,
  type Library,
} from '@better-youtube-music/contracts'
import { render, screen, within } from '@testing-library/svelte'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import CollectionColumn from './CollectionColumn.svelte'
import { HIDDEN_IDS } from './lib/hidden-context.ts'
import type { ApiResult } from './lib/bridge-api.ts'
import { collection, contents, track } from './test-data.ts'

const NIGHTWISH = { text: 'Nightwish', browseId: 'UCX1' }

const ARTIST = collection('artist', 'X0', {
  browseId: 'UCX1',
  title: 'Nightwish',
  subtitle: 'Artist • 5.55M monthly audience',
  thumbnailUrl: null,
})
const LIBRARY_ARTIST = collection('artist', 'X1', {
  browseId: 'MPLAUCX1',
  title: 'Nightwish',
  subtitle: '3 songs',
})

const LIBRARY: Library = {
  status: 'ready',
  playlists: [
    collection('playlist', 'P1', { title: 'Best of Nightwish' }),
    collection('playlist', 'P2', { title: 'Gym' }),
  ],
  artists: [LIBRARY_ARTIST],
  albums: [collection('album', 'A1', { title: 'Oceanborn', links: [NIGHTWISH] })],
}

const PAGE: ArtistPage = {
  about: {
    browseId: 'UCX1',
    name: 'Nightwish',
    description: 'Nightwish is a Finnish symphonic metal band.',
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
  hasMix: true,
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

const MINE = contents('MPLAUCX1', [track('m1', { title: 'Stargazers' }), track('m2')])

type Setup = {
  selected?: typeof ARTIST
  library?: Library
  pins?: readonly (typeof ARTIST)[]
  loadArtist?: (browseId: string) => Promise<ApiResult<ArtistPage>>
  load?: (browseId: string) => Promise<ApiResult<CollectionContents>>
  loadPlaylists?: (browseId: string) => Promise<ApiResult<ArtistPlaylists>>
}

const setup = ({
  selected = ARTIST,
  library = LOADING_LIBRARY,
  pins = [],
  loadArtist = async () => ({ ok: true, value: PAGE }),
  load = async () => ({ ok: true, value: MINE }),
  loadPlaylists = async () => ({ ok: true, value: { browseIds: [], read: 2, total: 2 } }),
}: Setup = {}) => {
  const onCommand = vi.fn()
  const onSelect = vi.fn()
  const view = render(CollectionColumn, {
    song: null,
    selected,
    pinned: false,
    library,
    pins,
    onCommand,
    onSelect,
    loadArtist,
    load,
    loadPlaylists,
  })
  return { ...view, onCommand, onSelect }
}

const views = () => within(screen.getByRole('group', { name: 'About Nightwish' }))

describe('an artist page (panels.md: Artist page)', () => {
  it('opens on All for an artist the library does not hold, with their picture and audience', async () => {
    setup()
    expect(screen.getByRole('heading', { level: 2, name: 'Nightwish' })).toBeInTheDocument()
    expect(views().getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('Opening Nightwish…')
    expect(await screen.findByText('5.54m monthly audience')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Pin Nightwish' }))
  })

  it('pins an artist the library does not hold, as their page shows them (panels.md: Browse)', async () => {
    const { onCommand } = setup()
    await screen.findByText('5.54m monthly audience')
    await userEvent.click(screen.getByRole('button', { name: 'Pin Nightwish' }))
    expect(onCommand).toHaveBeenCalledWith({
      type: 'pin-collection',
      collection: {
        kind: 'artist',
        browseId: 'UCX1',
        title: 'Nightwish',
        subtitle: '5.54m monthly audience',
        links: [],
        thumbnailUrl: 'https://lh3.googleusercontent.com/nightwish',
      },
    })
  })

  it('lists all their albums, then 7 top songs, the rest on Show more', async () => {
    const { onSelect } = setup()
    const albums = await screen.findByRole('list', { name: 'Albums of Nightwish' })
    expect(
      within(albums)
        .getAllByRole('button')
        .map((row) => row.getAttribute('aria-label')),
    ).toEqual(['Yesterwynde, 2024', 'Oceanborn, 1998'])
    const headings = screen.getAllByRole('heading', { level: 3 }).map((each) => each.textContent)
    expect(headings).toEqual(['Albums', 'Top songs'])
    await userEvent.click(within(albums).getByRole('button', { name: /Oceanborn/u }))
    expect(onSelect).toHaveBeenCalledWith(PAGE.albums[1])
    const songs = screen.getByRole('list', { name: 'Top songs of Nightwish' })
    expect(within(songs).getAllByRole('listitem')).toHaveLength(7)
    const more = screen.getByRole('button', { name: 'Show more' })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(more)
    expect(within(songs).getAllByRole('listitem')).toHaveLength(9)
    expect(within(songs).getByText('9')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Show fewer' }))
    expect(within(songs).getAllByRole('listitem')).toHaveLength(7)
  })

  it('leaves hidden songs out of their songs, counting them, and hides another (panels.md: Hide)', async () => {
    const onCommand = vi.fn()
    render(CollectionColumn, {
      props: {
        song: null,
        selected: ARTIST,
        pinned: false,
        library: LOADING_LIBRARY,
        pins: [],
        onCommand,
        onSelect: vi.fn(),
        loadArtist: async () => ({ ok: true, value: PAGE }),
        loadPlaylists: async () => ({ ok: true, value: { browseIds: [], read: 0, total: 0 } }),
      },
      context: new Map([
        [HIDDEN_IDS, () => ({ playlists: new Set<string>(), videos: new Set(['s0', 's1']) })],
      ]),
    })
    const songs = await screen.findByRole('list', { name: 'Top songs of Nightwish' })
    expect(within(songs).getAllByRole('listitem')[0]).toHaveTextContent('Song 2')
    expect(screen.getByText('2 hidden')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull()
    await userEvent.click(within(songs).getByRole('button', { name: 'Hide Song 2' }))
    expect(onCommand).toHaveBeenCalledWith({
      type: 'hide-item',
      kind: 'video',
      id: 's2',
      title: 'Song 2',
    })
  })

  it('plays all their songs, or a song within them', async () => {
    const { onCommand } = setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Play Song 2 by Oceanborn' }))
    expect(onCommand).toHaveBeenCalledWith({ type: 'play-track', browseId: 'UCX1', videoId: 's2' })
    await userEvent.click(screen.getByRole('button', { name: 'Play Nightwish' }))
    expect(onCommand).toHaveBeenCalledWith({ type: 'play-collection', browseId: 'UCX1' })
    await userEvent.click(screen.getByRole('button', { name: 'Mix of Nightwish' }))
    expect(onCommand).toHaveBeenCalledWith({ type: 'play-mix', browseId: 'UCX1' })
  })

  it('tells about them, and the artists fans might also like', async () => {
    const { onSelect } = setup()
    await userEvent.click(views().getByRole('button', { name: 'About' }))
    expect(
      await screen.findByText('Nightwish is a Finnish symphonic metal band.'),
    ).toBeInTheDocument()
    const related = screen.getByRole('list', { name: 'Fans might also like' })
    await userEvent.click(within(related).getByRole('button', { name: /Epica/u }))
    expect(onSelect).toHaveBeenCalledWith(PAGE.related[0])
  })

  it('opens on Mine for the library’s artist: your songs, playlists, then albums', async () => {
    const { onCommand, onSelect } = setup({ selected: LIBRARY_ARTIST, library: LIBRARY })
    expect(views().getByRole('button', { name: 'Mine' })).toHaveAttribute('aria-pressed', 'true')
    const songs = await screen.findByRole('list', { name: 'Your songs by Nightwish' })
    expect(within(songs).getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getAllByRole('heading', { level: 3 }).map((each) => each.textContent)).toEqual([
      'Your songs',
      'Your playlists',
      'Your albums',
    ])
    await userEvent.click(within(songs).getByRole('button', { name: /^Play Stargazers/u }))
    expect(onCommand).toHaveBeenCalledWith({
      type: 'play-track',
      browseId: 'MPLAUCX1',
      videoId: 'm1',
    })
    await userEvent.click(screen.getByRole('button', { name: 'Play Nightwish' }))
    expect(onCommand).toHaveBeenCalledWith({ type: 'play-collection', browseId: 'MPLAUCX1' })
    const playlists = screen.getByRole('list', { name: 'Your playlists of Nightwish' })
    await userEvent.click(within(playlists).getByRole('button', { name: /Best of Nightwish/u }))
    expect(onSelect).toHaveBeenCalledWith(LIBRARY.playlists[0])
    expect(
      within(screen.getByRole('list', { name: 'Your albums by Nightwish' })).getAllByRole(
        'listitem',
      ),
    ).toHaveLength(1)
  })

  it('pins the library’s artist, from either of its ids', async () => {
    const { onCommand } = setup({ library: LIBRARY, pins: [LIBRARY_ARTIST] })
    const pin = screen.getByRole('button', { name: 'Pin Nightwish' })
    expect(pin).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(pin)
    expect(onCommand).toHaveBeenCalledWith({ type: 'unpin-collection', browseId: 'MPLAUCX1' })
    await userEvent.click(views().getByRole('button', { name: 'All' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Play Nightwish' }))
    expect(onCommand).toHaveBeenLastCalledWith({ type: 'play-collection', browseId: 'UCX1' })
  })

  it('pins an unpinned library artist', async () => {
    const { onCommand } = setup({ library: LIBRARY })
    await userEvent.click(screen.getByRole('button', { name: 'Pin Nightwish' }))
    expect(onCommand).toHaveBeenCalledWith({ type: 'pin-collection', collection: LIBRARY_ARTIST })
  })

  it('lists saved playlists and albums of an artist whose songs the library does not hold', async () => {
    setup({ library: { ...LIBRARY, artists: [] } })
    expect(
      await screen.findByRole('heading', { level: 3, name: 'Your playlists' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 3, name: 'Your songs' })).toBeNull()
  })

  it('says your songs are opening, why they could not, and leaves out none', async () => {
    const opening = setup({ library: LIBRARY, load: () => new Promise(() => undefined) })
    expect(screen.getByText('Opening your songs by Nightwish…')).toBeInTheDocument()
    opening.unmount()
    const failing = setup({
      library: LIBRARY,
      load: async () => ({ ok: false, error: 'slow page' }),
    })
    expect(await screen.findByText('slow page')).toBeInTheDocument()
    failing.unmount()
    setup({ library: LIBRARY, load: async () => ({ ok: true, value: contents('MPLAUCX1', []) }) })
    expect(
      await screen.findByRole('heading', { level: 3, name: 'Your playlists' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 3, name: 'Your songs' })).toBeNull()
  })

  it('lists the playlists holding their songs after those by them, while saying how far the bridge has looked', async () => {
    setup({
      selected: LIBRARY_ARTIST,
      library: LIBRARY,
      loadPlaylists: async () => ({ ok: true, value: { browseIds: ['VLP2'], read: 1, total: 2 } }),
    })
    expect(
      await screen.findByText('Still looking through your playlists (1 of 2).'),
    ).toBeInTheDocument()
    const playlists = screen.getByRole('list', { name: 'Your playlists of Nightwish' })
    expect(
      within(playlists)
        .getAllByRole('button')
        .map((row) => row.getAttribute('aria-label')?.split(',')[0]),
    ).toEqual(['Best of Nightwish', 'Gym'])
  })

  it('leaves out the playlists holding their songs when the bridge cannot say', async () => {
    setup({
      selected: LIBRARY_ARTIST,
      library: LIBRARY,
      loadPlaylists: async () => ({ ok: false, error: 'down' }),
    })
    const playlists = await screen.findByRole('list', { name: 'Your playlists of Nightwish' })
    expect(within(playlists).getAllByRole('listitem')).toHaveLength(1)
    expect(screen.queryByText(/Still looking/u)).toBeNull()
  })

  it('says when the library holds nothing of theirs', async () => {
    setup()
    await userEvent.click(views().getByRole('button', { name: 'Mine' }))
    expect(screen.getByText('Nothing of Nightwish is in your library.')).toBeInTheDocument()
  })

  it('leaves out empty sections, and says when YouTube Music tells nothing', async () => {
    setup({
      loadArtist: async () => ({
        ok: true,
        value: { ...PAGE, songs: PAGE.songs.slice(0, 7), albums: [], related: [] },
      }),
    })
    await screen.findByRole('list', { name: 'Top songs of Nightwish' })
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Albums' })).toBeNull()
    await userEvent.click(views().getByRole('button', { name: 'About' }))
    expect(screen.queryByRole('heading', { name: 'Fans might also like' })).toBeNull()
    expect(screen.getByText('Nightwish is a Finnish symphonic metal band.')).toBeInTheDocument()
  })

  it('says YouTube Music tells nothing on an empty All or About', async () => {
    setup({
      loadArtist: async () => ({
        ok: true,
        value: {
          ...PAGE,
          about: { ...PAGE.about, description: null },
          songs: [],
          albums: [],
          related: [],
        },
      }),
    })
    expect(
      await screen.findByText('YouTube Music tells nothing about Nightwish.'),
    ).toBeInTheDocument()
    await userEvent.click(views().getByRole('button', { name: 'About' }))
    expect(screen.getByText('YouTube Music tells nothing about Nightwish.')).toBeInTheDocument()
  })

  it('lists albums without songs', async () => {
    setup({ loadArtist: async () => ({ ok: true, value: { ...PAGE, songs: [] } }) })
    await screen.findByRole('list', { name: 'Albums of Nightwish' })
    expect(screen.queryByRole('heading', { name: 'Top songs' })).toBeNull()
  })

  it('lists related artists without a description', async () => {
    setup({
      loadArtist: async () => ({
        ok: true,
        value: { ...PAGE, about: { ...PAGE.about, description: null } },
      }),
    })
    await userEvent.click(views().getByRole('button', { name: 'About' }))
    expect(await screen.findByRole('list', { name: 'Fans might also like' })).toBeInTheDocument()
  })

  it('says why it could not open, keeping the listed audience', async () => {
    setup({ loadArtist: async () => ({ ok: false, error: 'the page did not answer' }) })
    expect(await screen.findByText('the page did not answer')).toBeInTheDocument()
    expect(screen.getByText('Artist • 5.55M monthly audience')).toBeInTheDocument()
  })

  it('shows only the latest pick, whatever order the answers come in', async () => {
    const pending = new Map<string, (result: ApiResult<ArtistPage>) => void>()
    const loadArtist = (browseId: string) =>
      new Promise<ApiResult<ArtistPage>>((resolve) => pending.set(browseId, resolve))
    const { rerender } = setup({ loadArtist })
    await rerender({ selected: { ...ARTIST, browseId: 'UCX4', title: 'Epica' } })
    pending.get('UCX4')?.({
      ok: true,
      value: { ...PAGE, songs: [track('e1', { title: 'Cry for the Moon' })] },
    })
    pending.get('UCX1')?.({ ok: true, value: PAGE })
    expect(await screen.findByRole('list', { name: 'Top songs of Epica' })).toBeInTheDocument()
    expect(screen.queryByText('Song 0')).toBeNull()
  })

  it('drops your songs read for an earlier pick', async () => {
    const pending = new Map<string, (result: ApiResult<CollectionContents>) => void>()
    const load = (browseId: string) =>
      new Promise<ApiResult<CollectionContents>>((resolve) => pending.set(browseId, resolve))
    const other = collection('artist', 'X5', { browseId: 'MPLAUCX5', title: 'Epica' })
    const { rerender } = setup({
      selected: LIBRARY_ARTIST,
      library: { ...LIBRARY, artists: [LIBRARY_ARTIST, other] },
      load,
    })
    await rerender({ selected: other })
    pending.get('MPLAUCX1')?.({ ok: true, value: MINE })
    pending.get('MPLAUCX5')?.({
      ok: true,
      value: contents('MPLAUCX5', [track('e1', { title: 'Storm' })]),
    })
    const songs = await screen.findByRole('list', { name: 'Your songs by Epica' })
    expect(within(songs).getAllByRole('listitem')).toHaveLength(1)
  })
})
