import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import {
  AUTOPLAY_SCRIPT,
  LIBRARY_SCRIPT,
  PLAYBACK_SCRIPT,
  SIGN_IN_SCRIPT,
  autoplayScript,
  browseScript,
  continuationScript,
  discographyScript,
  lyricsScript,
  mixScript,
  nextScript,
  playScript,
} from './page-scripts.ts'

/** A stand-in for YouTube Music's page: just the parts the scripts touch. */
const fakePage = (
  options: {
    signedIn?: boolean
    app?: boolean
    automix?: unknown
    /** YouTube Music's Auto-play setting in its queue state. */
    autoplay?: boolean
    /** The page's Auto-play switch: whether it is on, and whether a click turns it. */
    automixSwitch?: { checked: boolean; turns: boolean }
    links?: string[]
    hostname?: string
    video?: { currentTime: number; paused: boolean }
  } = {},
) => {
  const assigned: string[] = []
  const fetches: { path: string; body: unknown }[] = []
  const events: { type: string; detail: unknown; bubbles: boolean }[] = []
  const app = {
    networkManager: {
      fetch: async (path: string, body: unknown) => {
        fetches.push({ path, body })
        return { page: fetches.length }
      },
    },
    dispatchEvent: (event: CustomEvent) => {
      events.push({ type: event.type, detail: event.detail, bubbles: event.bubbles })
      return true
    },
  }
  const queue = {
    queue: {
      store: {
        store: {
          getState: () => ({
            queue: { automixItems: options.automix, autoplay: options.autoplay },
          }),
        },
      },
    },
  }
  const clicks: string[] = []
  const automixSwitch =
    options.automixSwitch === undefined
      ? null
      : {
          get checked() {
            return options.automixSwitch?.checked
          },
          click: () => {
            clicks.push('#automix')
            const held = options.automixSwitch as { checked: boolean; turns: boolean }
            if (held.turns) held.checked = !held.checked
          },
        }
  const context = {
    CustomEvent,
    window: {
      location: {
        hostname: options.hostname ?? 'music.youtube.com',
        assign: (url: string) => assigned.push(url),
      },
      ytcfg: {
        get: (key: string) => (key === 'LOGGED_IN' ? (options.signedIn ?? true) : undefined),
      },
    },
    document: {
      querySelector: (selector: string) =>
        selector === 'ytmusic-app'
          ? options.app === false
            ? null
            : app
          : selector === '#queue'
            ? queue
            : selector === '#automix'
              ? automixSwitch
              : selector === 'video'
                ? (options.video ?? null)
                : null,
      querySelectorAll: (selector: string) =>
        selector === 'a' ? (options.links ?? []).map((href) => ({ href })) : [],
    },
  }
  return {
    run: (script: string) => runInNewContext(script, context) as unknown,
    fetches,
    events,
    clicks,
    assigned,
  }
}

describe('LIBRARY_SCRIPT', () => {
  it('reads the first library page when signed in', async () => {
    const page = fakePage()
    expect(await page.run(LIBRARY_SCRIPT)).toEqual({ signedIn: true, page: { page: 1 } })
    expect(page.fetches).toEqual([
      { path: '/browse', body: { browseId: 'FEmusic_liked_playlists' } },
    ])
  })

  it('reads nothing when signed out or when the app is missing', async () => {
    expect(await fakePage({ signedIn: false }).run(LIBRARY_SCRIPT)).toEqual({
      signedIn: false,
      page: null,
    })
    expect(await fakePage({ app: false }).run(LIBRARY_SCRIPT)).toEqual({
      signedIn: true,
      page: null,
    })
  })
})

describe('browseScript', () => {
  it('asks for a library shelf or a collection by its browse id', async () => {
    const page = fakePage()
    await page.run(browseScript('FEmusic_liked_albums'))
    await page.run(browseScript('MPLAUCX0137'))
    expect(page.fetches).toEqual([
      { path: '/browse', body: { browseId: 'FEmusic_liked_albums' } },
      { path: '/browse', body: { browseId: 'MPLAUCX0137' } },
    ])
    expect(await fakePage({ app: false }).run(browseScript('VLLM'))).toBeNull()
  })

  it('refuses any other id, so nothing else is ever spliced in', () => {
    expect(() => browseScript('VLx"); evil()')).toThrow('not a browse id')
    expect(() => browseScript('FEmusic_history')).toThrow('not a browse id')
  })
})

describe('discographyScript', () => {
  it('asks for an artist’s discography with its params (architecture.md: discography)', async () => {
    const page = fakePage()
    await page.run(discographyScript({ browseId: 'MPADUCX1', params: 'ggMIegYIARoCAQI%3D' }))
    expect(page.fetches).toEqual([
      { path: '/browse', body: { browseId: 'MPADUCX1', params: 'ggMIegYIARoCAQI%3D' } },
    ])
    expect(
      await fakePage({ app: false }).run(discographyScript({ browseId: 'MPADUCX1', params: 'p' })),
    ).toBeNull()
  })

  it('refuses anything else, so nothing else is ever spliced in', () => {
    expect(() => discographyScript({ browseId: 'UCX1', params: 'p' })).toThrow('not a discography')
    expect(() => discographyScript({ browseId: 'MPADUCX1', params: 'p"); evil()' })).toThrow(
      'not a discography',
    )
  })
})

describe('mixScript', () => {
  it('starts a collection’s mix as its Start mix does', async () => {
    const page = fakePage()
    expect(await page.run(mixScript({ playlistId: 'RDAMPLPL1', params: 'wAEB' }))).toBe(true)
    expect(page.events).toEqual([
      {
        type: 'yt-navigate',
        bubbles: true,
        detail: {
          endpoint: { watchPlaylistEndpoint: { playlistId: 'RDAMPLPL1', params: 'wAEB' } },
        },
      },
    ])
    expect(
      await fakePage({ app: false }).run(mixScript({ playlistId: 'RDAMPLPL1', params: 'wAEB' })),
    ).toBe(false)
  })

  it('refuses anything else, so nothing else is ever spliced in', () => {
    expect(() => mixScript({ playlistId: 'x"); evil()', params: 'wAEB' })).toThrow('not a mix')
  })
})

describe('nextScript', () => {
  it('asks for a song’s watch page, and refuses anything that is no video id', async () => {
    const page = fakePage()
    await page.run(nextScript('LYFdsz622wA'))
    expect(page.fetches).toEqual([{ path: '/next', body: { videoId: 'LYFdsz622wA' } }])
    expect(await fakePage({ app: false }).run(nextScript('LYFdsz622wA'))).toBeNull()
    expect(() => nextScript('x"); evil()')).toThrow('not a video id')
  })
})

describe('lyricsScript', () => {
  it('asks for a Lyrics tab, and refuses anything that is no lyrics id', async () => {
    const page = fakePage()
    await page.run(lyricsScript('MPLYt_3ZQ73QV911h-1'))
    expect(page.fetches).toEqual([{ path: '/browse', body: { browseId: 'MPLYt_3ZQ73QV911h-1' } }])
    expect(await fakePage({ app: false }).run(lyricsScript('MPLYt_x'))).toBeNull()
    expect(() => lyricsScript('MPLYt_x"); evil()')).toThrow('not a lyrics id')
  })
})

describe('continuationScript', () => {
  it('asks for the page after the token, the token spliced in as a string', async () => {
    const page = fakePage()
    const token = 'abc"); alert(1); ("'
    await page.run(continuationScript(token))
    expect(page.fetches).toEqual([{ path: '/browse', body: { continuation: token } }])
    expect(await fakePage({ app: false }).run(continuationScript('x'))).toBeNull()
  })
})

describe('PLAYBACK_SCRIPT', () => {
  it('reads where the video is and whether it plays, or null without one', () => {
    expect(fakePage({ video: { currentTime: 61.25, paused: false } }).run(PLAYBACK_SCRIPT)).toEqual(
      {
        currentTime: 61.25,
        paused: false,
      },
    )
    expect(fakePage().run(PLAYBACK_SCRIPT)).toBeNull()
  })
})

describe('AUTOPLAY_SCRIPT', () => {
  it('returns the automix items and the Auto-play setting, or none and null', () => {
    expect(fakePage({ automix: [{ a: 1 }], autoplay: false }).run(AUTOPLAY_SCRIPT)).toEqual({
      items: [{ a: 1 }],
      enabled: false,
    })
    expect(fakePage().run(AUTOPLAY_SCRIPT)).toEqual({ items: [], enabled: null })
  })
})

describe('autoplayScript (architecture.md: Bridge, set-autoplay)', () => {
  it('presses the page’s own Auto-play switch only when it differs', () => {
    const on = fakePage({ automixSwitch: { checked: true, turns: true } })
    expect(on.run(autoplayScript(false))).toBe('set')
    expect(on.clicks).toEqual(['#automix'])
    const already = fakePage({ automixSwitch: { checked: false, turns: true } })
    expect(already.run(autoplayScript(false))).toBe('set')
    expect(already.clicks).toEqual([])
  })

  it('says when the switch is missing, or did not turn', () => {
    expect(fakePage().run(autoplayScript(true))).toBe('no-switch')
    const stuck = fakePage({ automixSwitch: { checked: false, turns: false } })
    expect(stuck.run(autoplayScript(true))).toBe('unchanged')
  })
})

const navigation = (watchEndpoint: unknown) => ({
  type: 'yt-navigate',
  bubbles: true,
  detail: { endpoint: { watchEndpoint } },
})

describe('playScript', () => {
  it('navigates to a list, a song within a list, or a song, as a click would', () => {
    const page = fakePage()
    expect(page.run(playScript({ playlistId: 'PLe7NAU0z27etlUS65KGA1i12xef4Ds1J-' }))).toBe(true)
    page.run(playScript({ playlistId: 'OLAK5uy_P0767', videoId: 'vV0766' }))
    page.run(playScript({ videoId: 'vV0873' }))
    expect(page.events).toEqual([
      navigation({ playlistId: 'PLe7NAU0z27etlUS65KGA1i12xef4Ds1J-' }),
      navigation({ videoId: 'vV0766', playlistId: 'OLAK5uy_P0767' }),
      navigation({ videoId: 'vV0873' }),
    ])
    expect(fakePage({ app: false }).run(playScript({ playlistId: 'LM' }))).toBe(false)
  })

  it('refuses anything that is not a playlist or video id', () => {
    expect(() => playScript({ playlistId: 'x"); evil()' })).toThrow('not a playlist id')
    expect(() => playScript({ videoId: 'x"); evil()' })).toThrow('not a video id')
  })
})

describe('SIGN_IN_SCRIPT', () => {
  const SIGN_IN = 'https://accounts.google.com/ServiceLogin?ltmpl=music&service=youtube'

  it('follows YouTube Music’s own sign-in link', () => {
    const page = fakePage({
      signedIn: false,
      links: ['https://music.youtube.com/explore', SIGN_IN],
    })
    expect(page.run(SIGN_IN_SCRIPT)).toBe('started')
    expect(page.assigned).toEqual([SIGN_IN])
  })

  it('counts a Pear already on Google’s sign-in as started', () => {
    const page = fakePage({ signedIn: false, hostname: 'accounts.google.com' })
    expect(page.run(SIGN_IN_SCRIPT)).toBe('started')
    expect(page.assigned).toEqual([])
  })

  it('does nothing when already signed in, and says when there is no link', () => {
    const signedIn = fakePage({ links: [SIGN_IN] })
    expect(signedIn.run(SIGN_IN_SCRIPT)).toBe('signed-in')
    expect(signedIn.assigned).toEqual([])
    expect(fakePage({ signedIn: false }).run(SIGN_IN_SCRIPT)).toBe('no-link')
  })
})
