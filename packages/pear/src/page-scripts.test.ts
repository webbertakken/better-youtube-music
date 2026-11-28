import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import {
  AUTOPLAY_SCRIPT,
  LIBRARY_SCRIPT,
  SIGN_IN_SCRIPT,
  isPlaylistId,
  libraryPageScript,
  playPlaylistScript,
} from './page-scripts.ts'

/** A stand-in for YouTube Music's page: just the parts the scripts touch. */
const fakePage = (
  options: {
    signedIn?: boolean
    app?: boolean
    automix?: unknown
    links?: string[]
    hostname?: string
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
    queue: { store: { store: { getState: () => ({ queue: { automixItems: options.automix } }) } } },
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
            : null,
      querySelectorAll: (selector: string) =>
        selector === 'a' ? (options.links ?? []).map((href) => ({ href })) : [],
    },
  }
  return {
    run: (script: string) => runInNewContext(script, context) as unknown,
    fetches,
    events,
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

describe('libraryPageScript', () => {
  it('asks for the page after the token, the token spliced in as a string', async () => {
    const page = fakePage()
    const token = 'abc"); alert(1); ("'
    await page.run(libraryPageScript(token))
    expect(page.fetches).toEqual([{ path: '/browse', body: { continuation: token } }])
    expect(await fakePage({ app: false }).run(libraryPageScript('x'))).toBeNull()
  })
})

describe('AUTOPLAY_SCRIPT', () => {
  it('returns the automix items, or none', () => {
    expect(fakePage({ automix: [{ a: 1 }] }).run(AUTOPLAY_SCRIPT)).toEqual([{ a: 1 }])
    expect(fakePage().run(AUTOPLAY_SCRIPT)).toEqual([])
  })
})

describe('playPlaylistScript', () => {
  it('navigates to the playlist’s watch endpoint, as a click would', () => {
    const page = fakePage()
    expect(page.run(playPlaylistScript('PLe7NAU0z27etlUS65KGA1i12xef4Ds1J-'))).toBe(true)
    expect(page.events).toEqual([
      {
        type: 'yt-navigate',
        bubbles: true,
        detail: {
          endpoint: { watchEndpoint: { playlistId: 'PLe7NAU0z27etlUS65KGA1i12xef4Ds1J-' } },
        },
      },
    ])
    expect(fakePage({ app: false }).run(playPlaylistScript('LM'))).toBe(false)
  })

  it('refuses anything that is not a playlist id', () => {
    expect(() => playPlaylistScript('x"); evil()')).toThrow('not a playlist id')
    expect(isPlaylistId('LM')).toBe(true)
    expect(isPlaylistId('L')).toBe(false)
    expect(isPlaylistId(5)).toBe(false)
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
