import { describe, expect, it } from 'vitest'
import search from '../../../packages/pear/src/fixtures/lrclib-search-stargazers.json' with { type: 'json' }
import { createLrclib } from './lrclib.ts'
import type { WebRead } from './web.ts'

const setup = (answer: WebRead = { ok: true, value: search }) => {
  const urls: string[] = []
  const logs: unknown[] = []
  const lrclib = createLrclib({
    getJson: async (url) => {
      urls.push(url)
      return answer
    },
    log: (event, fields) => logs.push([event, fields]),
  })
  return { lrclib, urls, logs }
}

const STARGAZERS = {
  title: 'Stargazers (Remastered)',
  artists: 'Nightwish',
  album: 'Vehicle Of Spirit',
  durationSeconds: 271,
}

describe('createLrclib', () => {
  it('searches by plain title and artist, and takes the recording of the same album and length', async () => {
    const { lrclib, urls } = setup()
    const lyrics = await lrclib.find(STARGAZERS)
    expect(urls).toEqual([
      'https://lrclib.net/api/search?track_name=Stargazers&artist_name=Nightwish',
    ])
    expect(lyrics?.source).toBe('Source: LRCLIB')
    expect(lyrics?.text).toMatch(/^A grand oasis in the vastness of gloom/u)
  })

  it('takes the first recording of a near length when the album differs, or when length and album are unknown', async () => {
    expect(
      await setup().lrclib.find({ ...STARGAZERS, album: 'Other', durationSeconds: 268 }),
    ).not.toBeNull()
    expect(
      await setup().lrclib.find({ ...STARGAZERS, album: null, durationSeconds: null }),
    ).not.toBeNull()
  })

  it('finds nothing for another length, an instrumental, or an empty answer', async () => {
    const { lrclib, logs } = setup()
    expect(await lrclib.find({ ...STARGAZERS, durationSeconds: 400 })).toBeNull()
    expect(logs).toEqual([['lyrics.lrclib.none', { title: 'Stargazers', records: 3 }]])
    const instrumental = [{ instrumental: true, plainLyrics: 'x', duration: 271 }]
    expect(await setup({ ok: true, value: instrumental }).lrclib.find(STARGAZERS)).toBeNull()
    expect(await setup({ ok: true, value: {} }).lrclib.find(STARGAZERS)).toBeNull()
    expect(
      await setup({ ok: true, value: [{ plainLyrics: ' ', duration: '271' }] }).lrclib.find(
        STARGAZERS,
      ),
    ).toBeNull()
  })

  it('says why when LRCLIB does not answer', async () => {
    const { lrclib, logs } = setup({ ok: false, detail: 'timeout' })
    expect(await lrclib.find(STARGAZERS)).toBeNull()
    expect(logs).toEqual([['lyrics.lrclib.failed', { title: 'Stargazers', detail: 'timeout' }]])
  })
})
