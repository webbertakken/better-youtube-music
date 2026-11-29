import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { HttpMethod, PearClient, PearResult } from '@better-youtube-music/pear'
import {
  LIBRARY_REFRESH_MS,
  POSITION_POLL_MS,
  QUEUE_POLL_MS,
  RECONNECT_MS,
  type PearSocket,
  createPearLink,
} from './pear-link.ts'
import type { PageResult } from './pear-page.ts'
import { createWallState } from './wall-state.ts'

const fakeSocket = (): PearSocket & { closed: boolean } => {
  const socket = {
    onopen: null,
    onmessage: null,
    onclose: null,
    onerror: null,
    closed: false,
    close: () => {
      socket.closed = true
    },
  }
  return socket
}

const QUEUE = {
  items: [
    {
      playlistPanelVideoRenderer: {
        videoId: 'v',
        selected: true,
        title: { runs: [{ text: 'T' }] },
      },
    },
  ],
}

const fakeClient = (tokens: PearResult<string>[] = [{ ok: true, value: 'tok' }]) => {
  const calls: string[] = []
  const answers: Record<string, PearResult<unknown>> = {
    '/queue': { ok: true, value: QUEUE },
    '/like-state': { ok: true, value: { state: 'LIKE' } },
  }
  let forgotten = 0
  const client: PearClient = {
    call: async (method: HttpMethod, path: string) => {
      calls.push(`${method} ${path}`)
      return answers[path] ?? { ok: false, reason: 'http', status: 404, detail: 'nope' }
    },
    token: async () => tokens.shift() ?? { ok: true, value: 'tok' },
    forgetToken: () => {
      forgotten += 1
    },
  }
  return { client, calls, answers, forgotten: () => forgotten }
}

const AUTOMIX = [
  { playlistPanelVideoRenderer: { videoId: 'auto', title: { runs: [{ text: 'Auto' }] } } },
]
const tile = (browseId: string) => ({
  musicTwoRowItemRenderer: {
    title: { runs: [{ text: browseId }] },
    navigationEndpoint: { browseEndpoint: { browseId } },
  },
})
const artistRow = (browseId: string) => ({
  musicResponsiveListItemRenderer: {
    flexColumns: [
      { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: browseId }] } } },
    ],
    navigationEndpoint: { browseEndpoint: { browseId } },
  },
})
const collection = (kind: 'playlist' | 'artist' | 'album', browseId: string) => ({
  kind,
  browseId,
  title: browseId,
  subtitle: '',
  links: [],
  thumbnailUrl: null,
})

/** Answers per script: the first library page, its continuation, the other shelves and the automix items. */
const fakePage = () => {
  const answers: {
    library: PageResult
    next: PageResult[]
    artists: PageResult
    albums: PageResult
    autoplay: PageResult
    /** The page's video: where it is and whether it plays. */
    playback: PageResult
    /** Answers for a continuation token, before the generic `next` ones. */
    tokens: Map<string, PageResult>
  } = {
    library: {
      ok: true,
      value: {
        signedIn: true,
        page: {
          items: [tile('VLLM')],
          continuations: [{ nextContinuationData: { continuation: 'tok2' } }],
        },
      },
    },
    next: [{ ok: true, value: { items: [tile('VLPL1')] } }],
    artists: { ok: true, value: { items: [artistRow('MPLAUCX1')] } },
    albums: { ok: true, value: { items: [tile('MPREb_X2')] } },
    autoplay: { ok: true, value: { items: AUTOMIX, enabled: true } },
    playback: { ok: true, value: null },
    tokens: new Map(),
  }
  const scripts: string[] = []
  let closed = 0
  return {
    answers,
    scripts,
    closed: () => closed,
    page: {
      evaluate: async (expression: string): Promise<PageResult> => {
        scripts.push(expression)
        if (expression.includes("querySelector('video')")) return answers.playback
        if (expression.includes('FEmusic_liked_playlists')) return answers.library
        if (expression.includes('FEmusic_library_corpus_track_artists')) return answers.artists
        if (expression.includes('FEmusic_liked_albums')) return answers.albums
        const token = [...answers.tokens.keys()].find((each) => expression.includes(`"${each}"`))
        if (token !== undefined) return answers.tokens.get(token) as PageResult
        if (expression.includes('continuation:'))
          return answers.next.shift() ?? { ok: true, value: {} }
        return answers.autoplay
      },
      close: () => {
        closed += 1
      },
    },
  }
}

const setup = (tokens?: PearResult<string>[]) => {
  const state = createWallState()
  const pageFake = fakePage()
  const sockets: (PearSocket & { closed: boolean })[] = []
  const urls: string[] = []
  const logs: string[] = []
  const fake = fakeClient(tokens)
  const link = createPearLink({
    client: fake.client,
    state,
    page: pageFake.page,
    openSocket: (url) => {
      urls.push(url)
      const socket = fakeSocket()
      sockets.push(socket)
      return socket
    },
    log: (event) => logs.push(event),
  })
  return { state, sockets, urls, logs, link, pageFake, ...fake }
}

const flush = async () => {
  await vi.advanceTimersByTimeAsync(0)
}

/** A first page that answers in `selected` order, with YouTube Music's sort menu. */
const sortedPage = (selected: string, items: unknown[]) => ({
  items,
  musicSortFilterButtonRenderer: {
    title: { runs: [{ text: selected }] },
    items: ['Recently saved', 'A to Z', 'Z to A'].map((title, index) => ({
      musicMultiSelectMenuItemRenderer: {
        title: { runs: [{ text: title }] },
        reloadContinuationData: { continuation: `sort-${index}` },
      },
    })),
  },
})

describe('createPearLink', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('opens Pear’s socket with the token, goes online and reads the queue and like state', async () => {
    const { link, sockets, urls, state, logs } = setup([{ ok: true, value: 'a b' }])
    link.start()
    await flush()
    expect(urls).toEqual(['ws://127.0.0.1:26538/api/v1/ws?token=a%20b'])
    sockets[0]?.onopen?.()
    await flush()
    expect(state.snapshot()[0]).toEqual({ type: 'pear', pear: 'online' })
    expect(state.player().likeState).toBe('LIKE')
    expect(state.snapshot()[2]).toMatchObject({
      queue: { items: [{ videoId: 'v', isCurrent: true }] },
    })
    expect(logs).toContain('pear.online')
    link.stop()
  })

  it('applies player messages, and re-reads queue and like state when the song changes', async () => {
    const { link, sockets, state, calls } = setup()
    link.start()
    await flush()
    sockets[0]?.onopen?.()
    await flush()
    calls.length = 0
    sockets[0]?.onmessage?.({ data: JSON.stringify({ type: 'POSITION_CHANGED', position: 9 }) })
    expect(state.player().positionSeconds).toBe(9)
    expect(calls).toEqual([])
    sockets[0]?.onmessage?.({
      data: JSON.stringify({ type: 'VIDEO_CHANGED', song: { videoId: 'n' }, position: 0 }),
    })
    await flush()
    expect(state.player().song?.videoId).toBe('n')
    expect(calls).toEqual(['GET /queue', 'GET /like-state'])
    link.stop()
  })

  it('reads the autoplay items with the queue, and logs only when that starts failing', async () => {
    const { link, state, pageFake, logs } = setup()
    await link.refreshQueue()
    expect(state.queue().autoplay).toEqual([
      expect.objectContaining({ videoId: 'auto', title: 'Auto' }),
    ])
    expect(state.queue().autoplayEnabled).toBe(true)
    pageFake.answers.autoplay = { ok: false, reason: 'unavailable', detail: 'no port' }
    await link.refreshQueue()
    await link.refreshQueue()
    expect(state.queue().autoplay).toEqual([])
    expect(state.queue().autoplayEnabled).toBeNull()
    expect(logs.filter((event) => event === 'autoplay.read.failed')).toHaveLength(1)
  })

  it('reads every page of the three shelves, sets the library and refreshes the pins from it', async () => {
    const { link, state, logs } = setup()
    state.setPins([{ ...collection('playlist', 'VLPL1'), title: 'old' }])
    await link.refreshLibrary()
    expect(state.library()).toEqual({
      status: 'ready',
      playlists: [collection('playlist', 'VLLM'), collection('playlist', 'VLPL1')],
      artists: [collection('artist', 'MPLAUCX1')],
      albums: [collection('album', 'MPREb_X2')],
    })
    expect(state.pins()[0]?.title).toBe('VLPL1')
    expect(logs).toContain('library.read')
  })

  it('keeps the pages it has when a later page fails', async () => {
    const { link, state, pageFake, logs } = setup()
    pageFake.answers.next = [{ ok: false, reason: 'timeout', detail: 'slow' }]
    await link.refreshLibrary()
    expect(state.library().playlists.map((each) => each.browseId)).toEqual(['VLLM'])
    expect(logs).toContain('library.page.failed')
  })

  it('keeps the last artists and albums when their shelf fails', async () => {
    const { link, state, pageFake, logs } = setup()
    await link.refreshLibrary()
    pageFake.answers.artists = { ok: false, reason: 'timeout', detail: 'slow' }
    pageFake.answers.albums = { ok: false, reason: 'script', detail: 'threw' }
    await link.refreshLibrary()
    expect(state.library().artists.map((each) => each.browseId)).toEqual(['MPLAUCX1'])
    expect(state.library().albums.map((each) => each.browseId)).toEqual(['MPREb_X2'])
    expect(logs.filter((event) => event === 'library.shelf.failed')).toHaveLength(2)
  })

  it('stops after the page cap even if YouTube Music keeps offering more, and says so', async () => {
    const { link, pageFake, logs } = setup()
    const endless = {
      ok: true as const,
      value: { continuations: [{ nextContinuationData: { continuation: 'again' } }] },
    }
    pageFake.answers.next = Array.from({ length: 50 }, () => endless)
    pageFake.answers.artists = { ok: true, value: {} }
    pageFake.answers.albums = { ok: true, value: {} }
    await link.refreshLibrary()
    expect(pageFake.scripts.filter((script) => script.includes('continuation:'))).toHaveLength(19)
    expect(logs).toContain('library.capped')
  })

  it('reads a shelf in recently-saved order, then asks for the operator’s own order again', async () => {
    const { link, state, pageFake, logs } = setup()
    pageFake.answers.albums = { ok: true, value: sortedPage('A to Z', [tile('MPREb_A')]) }
    pageFake.answers.tokens.set('sort-0', {
      ok: true,
      value: { items: [tile('MPREb_B'), tile('MPREb_A')] },
    })
    pageFake.answers.tokens.set('sort-1', { ok: true, value: {} })
    await link.refreshLibrary()
    expect(state.library().albums.map((each) => each.browseId)).toEqual(['MPREb_B', 'MPREb_A'])
    const asked = pageFake.scripts.filter((script) => script.includes('"sort-'))
    expect(asked.map((script) => /sort-\d/u.exec(script)?.[0])).toEqual(['sort-0', 'sort-1'])
    expect(logs).toContain('library.sort.restored')
  })

  it('asks for no order when the shelf already answers recently saved', async () => {
    const { link, state, pageFake } = setup()
    pageFake.answers.albums = { ok: true, value: sortedPage('Recently saved', [tile('MPREb_A')]) }
    await link.refreshLibrary()
    expect(state.library().albums.map((each) => each.browseId)).toEqual(['MPREb_A'])
    expect(pageFake.scripts.some((script) => script.includes('"sort-'))).toBe(false)
  })

  it('says when the order could not be asked for, or not asked back', async () => {
    const { link, state, pageFake, logs } = setup()
    pageFake.answers.albums = { ok: true, value: sortedPage('A to Z', [tile('MPREb_A')]) }
    pageFake.answers.artists = {
      ok: true,
      value: sortedPage('Most songs', [artistRow('MPLAUCX1')]),
    }
    pageFake.answers.tokens.set('sort-0', { ok: false, reason: 'timeout', detail: 'slow' })
    await link.refreshLibrary()
    expect(state.library().albums.map((each) => each.browseId)).toEqual(['MPREb_A'])
    expect(logs.filter((event) => event === 'library.sort.failed')).toHaveLength(2)
    pageFake.answers.tokens.set('sort-0', { ok: true, value: {} })
    pageFake.answers.tokens.set('sort-1', { ok: false, reason: 'timeout', detail: 'slow' })
    await link.refreshLibrary()
    expect(logs).toContain('library.sort.restore.failed')
    expect(logs).toContain('library.sort.restore.missing')
    expect(logs).toContain('library.sort.missing')
  })

  it('reads the library once at a time: a read asked for meanwhile joins the running one', async () => {
    const { link, pageFake } = setup()
    await Promise.all([link.refreshLibrary(), link.refreshLibrary()])
    expect(
      pageFake.scripts.filter((script) => script.includes('FEmusic_liked_playlists')),
    ).toHaveLength(1)
    await link.refreshLibrary()
    expect(
      pageFake.scripts.filter((script) => script.includes('FEmusic_liked_playlists')),
    ).toHaveLength(2)
  })

  it('says the library is signed out or unavailable, keeping what it had', async () => {
    const { link, state, pageFake, logs } = setup()
    await link.refreshLibrary()
    pageFake.answers.library = { ok: false, reason: 'unavailable', detail: 'no port' }
    await link.refreshLibrary()
    expect(state.library()).toMatchObject({
      status: 'unavailable',
      playlists: expect.arrayContaining([expect.objectContaining({ browseId: 'VLLM' })]),
      albums: [collection('album', 'MPREb_X2')],
    })
    pageFake.answers.library = { ok: true, value: { signedIn: false, page: null } }
    await link.refreshLibrary()
    expect(state.library()).toEqual({
      status: 'signed-out',
      playlists: [],
      artists: [],
      albums: [],
    })
    expect(logs).toEqual(expect.arrayContaining(['library.read.failed', 'library.signed-out']))
  })

  it('looks at the library every poll until it is read, so a sign-in shows within seconds', async () => {
    const { link, sockets, pageFake } = setup()
    pageFake.answers.library = { ok: true, value: { signedIn: false, page: null } }
    link.start()
    await flush()
    sockets[0]?.onopen?.()
    await flush()
    const reads = () =>
      pageFake.scripts.filter((script) => script.includes('FEmusic_liked_playlists')).length
    expect(reads()).toBe(1)
    await vi.advanceTimersByTimeAsync(QUEUE_POLL_MS)
    expect(reads()).toBe(2)
    pageFake.answers.library = {
      ok: true,
      value: { signedIn: true, page: { items: [tile('VLLM')] } },
    }
    await vi.advanceTimersByTimeAsync(QUEUE_POLL_MS)
    expect(reads()).toBe(3)
    await vi.advanceTimersByTimeAsync(QUEUE_POLL_MS)
    expect(reads()).toBe(3)
    link.stop()
  })

  it('re-reads the library while online', async () => {
    const { link, sockets, pageFake } = setup()
    link.start()
    await flush()
    sockets[0]?.onopen?.()
    await flush()
    const reads = () =>
      pageFake.scripts.filter((script) => script.includes('FEmusic_liked_playlists')).length
    expect(reads()).toBe(1)
    await vi.advanceTimersByTimeAsync(LIBRARY_REFRESH_MS)
    expect(reads()).toBe(2)
    sockets[0]?.onclose?.({ code: 1006, reason: '' })
    await vi.advanceTimersByTimeAsync(LIBRARY_REFRESH_MS - RECONNECT_MS - 1)
    expect(reads()).toBe(2)
    link.stop()
    expect(pageFake.closed()).toBe(1)
  })

  it('ignores binary and unknown messages', async () => {
    const { link, sockets, state } = setup()
    link.start()
    await flush()
    const before = state.player()
    sockets[0]?.onmessage?.({ data: new Uint8Array([1]) })
    sockets[0]?.onmessage?.({ data: '{"type":"NEW"}' })
    expect(state.player()).toBe(before)
    link.stop()
  })

  it('reads the video’s position and play state every second while online, until Pear goes away', async () => {
    const { link, sockets, state, pageFake } = setup()
    link.start()
    await flush()
    sockets[0]?.onopen?.()
    await flush()
    pageFake.answers.playback = { ok: true, value: { currentTime: 83.4567, paused: false } }
    await vi.advanceTimersByTimeAsync(POSITION_POLL_MS)
    expect(state.player()).toMatchObject({ positionSeconds: 83.457, isPlaying: true })
    pageFake.answers.playback = { ok: true, value: { currentTime: 84.5, paused: true } }
    await link.refreshPosition()
    expect(state.player()).toMatchObject({ positionSeconds: 84.5, isPlaying: false })
    sockets[0]?.onclose?.({ code: 1006, reason: '' })
    pageFake.answers.playback = { ok: true, value: { currentTime: 99, paused: false } }
    await vi.advanceTimersByTimeAsync(POSITION_POLL_MS)
    expect(state.player().positionSeconds).toBe(84.5)
    link.stop()
  })

  it('keeps the position when the page has no video or fails, logging only when failing starts', async () => {
    const { link, state, pageFake, logs } = setup()
    await link.refreshPosition()
    expect(state.player().positionSeconds).toBe(0)
    pageFake.answers.playback = { ok: false, reason: 'unavailable', detail: 'no port' }
    await link.refreshPosition()
    await link.refreshPosition()
    expect(logs.filter((each) => each === 'position.read.failed')).toHaveLength(1)
    pageFake.answers.playback = { ok: true, value: { currentTime: 5, paused: false } }
    await link.refreshPosition()
    pageFake.answers.playback = { ok: false, reason: 'unavailable', detail: 'no port' }
    await link.refreshPosition()
    expect(logs.filter((each) => each === 'position.read.failed')).toHaveLength(2)
  })

  it('reads the position once at a time', async () => {
    const { link, pageFake } = setup()
    await Promise.all([link.refreshPosition(), link.refreshPosition()])
    expect(pageFake.scripts.filter((each) => each.includes("querySelector('video')"))).toHaveLength(
      1,
    )
  })

  it('polls the queue while online, and stops polling when Pear goes away', async () => {
    const { link, sockets, calls } = setup()
    link.start()
    await flush()
    sockets[0]?.onopen?.()
    await flush()
    calls.length = 0
    await vi.advanceTimersByTimeAsync(QUEUE_POLL_MS)
    expect(calls).toEqual(['GET /queue'])
    sockets[0]?.onclose?.({ code: 1006, reason: '' })
    calls.length = 0
    await vi.advanceTimersByTimeAsync(QUEUE_POLL_MS - RECONNECT_MS - 1)
    expect(calls).toEqual([])
    link.stop()
  })

  it('goes offline on close, forgets the token, logs the error and reconnects', async () => {
    const { link, sockets, state, logs, forgotten } = setup()
    link.start()
    await flush()
    sockets[0]?.onopen?.()
    sockets[0]?.onerror?.()
    sockets[0]?.onclose?.({ code: 1008, reason: 'Unauthorized' })
    expect(state.snapshot()[0]).toEqual({ type: 'pear', pear: 'offline' })
    expect(forgotten()).toBe(1)
    expect(logs).toEqual(expect.arrayContaining(['pear.socket.error', 'pear.offline']))
    await vi.advanceTimersByTimeAsync(RECONNECT_MS)
    expect(sockets).toHaveLength(2)
    link.stop()
  })

  it('stays offline and retries while there is no token', async () => {
    const { link, sockets, logs } = setup([
      { ok: false, reason: 'offline', detail: 'ECONNREFUSED' },
      { ok: false, reason: 'offline', detail: 'ECONNREFUSED' },
    ])
    link.start()
    await flush()
    expect(sockets).toHaveLength(0)
    expect(logs).toEqual(['pear.connect.failed'])
    await vi.advanceTimersByTimeAsync(RECONNECT_MS)
    expect(logs).toEqual(['pear.connect.failed', 'pear.connect.failed'])
    await vi.advanceTimersByTimeAsync(RECONNECT_MS)
    expect(sockets).toHaveLength(1)
    link.stop()
  })

  it('logs failed reads and keeps what it had; reads an unknown like state as indifferent', async () => {
    const { link, logs, answers, state } = setup()
    answers['/queue'] = { ok: false, reason: 'offline', detail: 'down' }
    answers['/like-state'] = { ok: false, reason: 'http', status: 500, detail: 'boom' }
    await link.refreshQueue()
    await link.refreshLikeState()
    expect(logs).toEqual(['queue.read.failed', 'like.read.failed'])
    state.setPlayer({ ...state.player(), likeState: 'LIKE' })
    answers['/like-state'] = { ok: true, value: null }
    await link.refreshLikeState()
    expect(state.player().likeState).toBe('INDIFFERENT')
  })

  it('stops for good: closes the socket, cancels timers and ignores a late token', async () => {
    const { link, sockets } = setup()
    link.start()
    await flush()
    sockets[0]?.onopen?.()
    link.stop()
    expect(sockets[0]?.closed).toBe(true)
    sockets[0]?.onclose?.({ code: 1000, reason: '' })
    await vi.advanceTimersByTimeAsync(RECONNECT_MS * 3)
    expect(sockets).toHaveLength(1)

    const late = setup()
    late.link.start()
    late.link.stop()
    await flush()
    expect(late.sockets).toHaveLength(0)
  })

  it('stops cleanly before anything was opened, and while a reconnect is pending', async () => {
    const { link, sockets } = setup([{ ok: false, reason: 'offline', detail: 'x' }])
    link.stop()
    link.start()
    await flush()
    link.stop()
    await vi.advanceTimersByTimeAsync(RECONNECT_MS * 2)
    expect(sockets).toHaveLength(0)
  })
})
