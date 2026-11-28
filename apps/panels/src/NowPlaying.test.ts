import { render, screen } from '@testing-library/svelte'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Lyrics, SongAbout } from '@better-youtube-music/contracts'
import NowPlaying from './NowPlaying.svelte'
import { OPEN_NAME } from './lib/open-name.ts'
import type { ApiResult } from './lib/bridge-api.ts'
import { SONG } from './test-data.ts'

const LONG = `${'Oceanborn is the second studio album by Nightwish. '.repeat(10)}\n\nFrom Wikipedia (https://en.wikipedia.org/wiki/Oceanborn) under CC-BY-SA 3.0`

const ABOUT: SongAbout = {
  videoId: SONG.videoId,
  kind: 'song',
  title: 'The Watcher',
  artists: 'Arch Enemy',
  artistLinks: [{ text: 'Arch Enemy', browseId: 'UCX1' }],
  year: '2022',
  stats: null,
  artworkUrl: 'https://yt3.googleusercontent.com/album=w544',
  album: {
    browseId: 'MPREb_X1',
    title: 'Deceivers',
    kind: 'Album',
    year: '2022',
    description: LONG,
    artworkUrl: 'https://yt3.googleusercontent.com/album=w544',
  },
  artist: {
    browseId: 'UCX1',
    name: 'Arch Enemy',
    description: 'A Swedish melodic death metal band.',
    audience: '1.2m monthly audience',
    thumbnailUrl: 'https://lh3.googleusercontent.com/banner',
  },
  story: null,
}

const answered = (result: ApiResult<SongAbout>) => vi.fn(async () => result)

describe('NowPlaying', () => {
  it('opens the artists and the album it names (panels.md: Names)', async () => {
    const open = vi.fn()
    render(NowPlaying, {
      props: { onCommand: vi.fn(), song: SONG, load: answered({ ok: true, value: ABOUT }) },
      context: new Map([[OPEN_NAME, open]]),
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Open Deceivers' }))
    expect(open).toHaveBeenCalledWith({ text: 'Deceivers', browseId: 'MPREb_X1' })
    await userEvent.click(screen.getByRole('button', { name: 'Open Arch Enemy' }))
    expect(open).toHaveBeenCalledWith({ text: 'Arch Enemy', browseId: 'UCX1' })
  })

  it('names no album for a song without one', async () => {
    render(NowPlaying, {
      props: {
        onCommand: vi.fn(),
        song: SONG,
        load: answered({ ok: true, value: { ...ABOUT, album: null } }),
      },
      context: new Map([[OPEN_NAME, vi.fn()]]),
    })
    expect(await screen.findByText('2022')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Open 2022/u })).toBeNull()
  })

  it('says nothing is playing, and reads nothing', () => {
    const load = answered({ ok: true, value: ABOUT })
    render(NowPlaying, { onCommand: vi.fn(), song: null, load })
    expect(screen.getByRole('status')).toHaveTextContent(
      'Nothing is playing. Play something to read about it here.',
    )
    expect(load).not.toHaveBeenCalled()
  })

  it('shows the player’s song while it reads about it', () => {
    render(NowPlaying, {
      onCommand: vi.fn(),
      song: SONG,
      load: vi.fn(() => new Promise<ApiResult<SongAbout>>(() => undefined)),
    })
    expect(screen.getByRole('heading', { name: 'The Watcher' })).toBeInTheDocument()
    expect(screen.getByText('ARCH ENEMY')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Reading about The Watcher…')
  })

  it('tells of the album and the artist, folding a long story behind Read more', async () => {
    render(NowPlaying, {
      onCommand: vi.fn(),
      song: SONG,
      load: answered({ ok: true, value: ABOUT }),
    })
    expect(await screen.findByText('Album · Deceivers · 2022')).toBeInTheDocument()
    expect(screen.getByText('Arch Enemy', { selector: '.artists' })).toBeInTheDocument()
    const album = screen.getByRole('region', { name: 'About the album' })
    expect(album).toHaveTextContent(/…/u)
    expect(album).toHaveTextContent(
      'From Wikipedia (https://en.wikipedia.org/wiki/Oceanborn) under CC-BY-SA 3.0',
    )
    const more = screen.getByRole('button', { name: 'Read more' })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(more)
    expect(screen.getByRole('button', { name: 'Show less' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    expect(album).not.toHaveTextContent(/…/u)
    const artist = screen.getByRole('region', { name: 'About Arch Enemy' })
    expect(artist).toHaveTextContent('1.2m monthly audience')
    expect(artist).toHaveTextContent('A Swedish melodic death metal band.')
    expect(screen.queryAllByRole('button', { name: 'Read more' })).toHaveLength(0)
  })

  it('tells a video by its counts, and leaves out what YouTube Music says nothing of', async () => {
    const video: SongAbout = {
      ...ABOUT,
      kind: 'video',
      stats: '2.7m views • 40k likes',
      year: null,
      artworkUrl: null,
      album: null,
      artist: { ...ABOUT.artist!, description: null, audience: null, thumbnailUrl: null },
    }
    render(NowPlaying, {
      onCommand: vi.fn(),
      song: SONG,
      load: answered({ ok: true, value: video }),
    })
    expect(await screen.findByText('Video · 2.7m views • 40k likes')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(
      'YouTube Music tells nothing more about this song.',
    )
    expect(screen.queryByRole('region')).toBeNull()
  })

  it('names the year alone without an album, and a bare video as Video', async () => {
    const bare: SongAbout = { ...ABOUT, kind: 'video', album: null, stats: null }
    render(NowPlaying, {
      onCommand: vi.fn(),
      song: SONG,
      load: answered({ ok: true, value: bare }),
    })
    expect(await screen.findByText('2022')).toBeInTheDocument()
    expect(screen.getByText('Video')).toBeInTheDocument()
  })

  it('shows an album without its year or story, and an artist without picture or audience', async () => {
    const plain: SongAbout = {
      ...ABOUT,
      year: null,
      album: { ...ABOUT.album!, year: null, description: null },
      artist: { ...ABOUT.artist!, audience: null, thumbnailUrl: null },
    }
    render(NowPlaying, {
      onCommand: vi.fn(),
      song: { ...SONG, artworkUrl: null },
      load: answered({ ok: true, value: plain }),
    })
    expect(await screen.findByText('Album · Deceivers')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'About the album' })).toBeNull()
    expect(screen.getByRole('region', { name: 'About Arch Enemy' })).toBeInTheDocument()
  })

  it('says why it could not read, and drops an answer for a song no longer playing', async () => {
    const pending: ((result: ApiResult<SongAbout>) => void)[] = []
    const load = vi.fn(() => new Promise<ApiResult<SongAbout>>((resolve) => pending.push(resolve)))
    const view = render(NowPlaying, { onCommand: vi.fn(), song: SONG, load })
    await view.rerender({ song: { ...SONG, videoId: 'other000000', title: 'Other' } })
    pending[0]?.({ ok: true, value: ABOUT })
    pending[1]?.({ ok: false, error: 'YouTube Music’s page is not ready' })
    expect(await screen.findByText('YouTube Music’s page is not ready')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Other' })).toBeInTheDocument()
  })

  it('tells the song’s own story in place of the album’s', async () => {
    const withStory: SongAbout = {
      ...ABOUT,
      story:
        '"The Watcher" is a song by Arch Enemy.\n\nFrom Wikipedia (https://en.wikipedia.org/wiki/The_Watcher) under CC BY-SA 4.0',
    }
    render(NowPlaying, {
      onCommand: vi.fn(),
      song: SONG,
      load: answered({ ok: true, value: withStory }),
    })
    const story = await screen.findByRole('region', { name: 'About the song' })
    expect(story).toHaveTextContent('"The Watcher" is a song by Arch Enemy.')
    expect(story).toHaveTextContent('From Wikipedia')
    expect(screen.queryByRole('region', { name: 'About the album' })).toBeNull()
    expect(screen.getByRole('region', { name: 'About Arch Enemy' })).toBeInTheDocument()
  })

  it('shows the lyrics in place of the info while asked, as songs change', async () => {
    const words: Lyrics = { text: 'Line one\nLine two', source: 'Source: Musixmatch', lines: null }
    const loadLyrics = vi.fn(async (videoId: string) =>
      videoId === SONG.videoId
        ? { ok: true as const, value: words }
        : { ok: true as const, value: null },
    )
    const view = render(NowPlaying, {
      onCommand: vi.fn(),
      song: SONG,
      load: answered({ ok: true, value: ABOUT }),
      loadLyrics,
    })
    await screen.findByRole('region', { name: 'About the album' })
    await view.rerender({ showLyrics: true })
    const lyrics = await screen.findByRole('region', { name: 'Lyrics' })
    expect(await screen.findByText(/Line one/u)).toBeInTheDocument()
    expect(lyrics).toHaveTextContent('Source: Musixmatch')
    expect(screen.queryByRole('region', { name: 'About the album' })).toBeNull()
    await view.rerender({ song: { ...SONG, videoId: 'other000000', title: 'Other' } })
    expect(await screen.findByText('No lyrics found for this song.')).toBeInTheDocument()
    await view.rerender({ showLyrics: false })
    expect(screen.queryByRole('region', { name: 'Lyrics' })).toBeNull()
  })

  it('says it is finding the lyrics, and why it could not', async () => {
    const pending: ((result: { ok: false; error: string }) => void)[] = []
    const loadLyrics = vi.fn(
      () => new Promise<{ ok: false; error: string }>((resolve) => pending.push(resolve)),
    )
    const view = render(NowPlaying, {
      onCommand: vi.fn(),
      song: SONG,
      load: answered({ ok: true, value: ABOUT }),
      loadLyrics,
      showLyrics: true,
    })
    expect(screen.getByText('Finding the lyrics…')).toBeInTheDocument()
    await view.rerender({ song: { ...SONG, videoId: 'other000000', title: 'Other' } })
    pending[0]?.({ ok: false, error: 'an answer for the song before' })
    pending[1]?.({ ok: false, error: 'YouTube Music’s page is not ready' })
    expect(await screen.findByText('YouTube Music’s page is not ready')).toBeInTheDocument()
    expect(screen.queryByText('an answer for the song before')).toBeNull()
  })
})
