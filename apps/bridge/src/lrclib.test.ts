import { describe, expect, it } from 'vitest'
import search from '../../../packages/pear/src/fixtures/lrclib-search-stargazers.json' with { type: 'json' }
import blindingLights from '../../../packages/pear/src/fixtures/lrclib-search-blinding-lights.json' with { type: 'json' }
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

const BLINDING = {
  title: 'Blinding Lights',
  artists: 'The Weeknd',
  album: null,
  durationSeconds: 200,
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

  it('prefers a recording timed word by word, then one timed by line, the album deciding within each', async () => {
    const { lrclib, logs } = setup({ ok: true, value: blindingLights })
    const song = { title: 'Blinding Lights', artists: 'The Weeknd', album: 'After Hours' }
    const words = await lrclib.find({ ...song, durationSeconds: 200 })
    expect(words?.lines?.[1]?.words?.map((word) => word.text).join('')).toBe("I've been tryna call")
    expect(words?.text).toMatch(/^Yeah\n\nI've been tryna call/u)
    const lines = await lrclib.find({ ...song, album: 'Live', durationSeconds: 263 })
    expect(lines?.lines?.[0]).toEqual({ text: 'Yeah', startMs: 35_950, endMs: 38_500, words: null })
    expect(logs).toEqual([
      ['lyrics.lrclib.found', { title: 'Blinding Lights', timing: 'words' }],
      ['lyrics.lrclib.found', { title: 'Blinding Lights', timing: 'lines' }],
    ])
  })

  it('falls back from a broken word file to its lines, and from lines to plain words', async () => {
    const broken = [
      {
        duration: 200,
        hasWordSync: true,
        lyricsfile: 'lines: [',
        syncedLyrics: '[00:01.00] One',
        plainLyrics: '',
      },
    ]
    expect(await setup({ ok: true, value: broken }).lrclib.find(BLINDING)).toMatchObject({
      text: 'One',
      lines: [{ text: 'One', startMs: 1_000, endMs: 200_000, words: null }],
    })
    const untimed = [{ duration: 200, syncedLyrics: 'no times', plainLyrics: 'Plain' }]
    expect(await setup({ ok: true, value: untimed }).lrclib.find(BLINDING)).toEqual({
      text: 'Plain',
      source: 'Source: LRCLIB',
      lines: null,
    })
  })

  it('takes the album’s recording among equally timed ones', async () => {
    const two = [
      { duration: 200, albumName: 'Other', syncedLyrics: '[00:01.00] Theirs' },
      { duration: 200, albumName: 'After Hours', syncedLyrics: '[00:01.00] Ours' },
    ]
    const found = await setup({ ok: true, value: two }).lrclib.find({
      ...BLINDING,
      album: 'After Hours',
    })
    expect(found?.text).toBe('Ours')
  })

  it('finds nothing in a record whose only words are untimed tags', async () => {
    const { lrclib, logs } = setup({
      ok: true,
      value: [{ duration: 200, syncedLyrics: '[ar: Band]' }],
    })
    expect(await lrclib.find(BLINDING)).toBeNull()
    expect(logs).toEqual([['lyrics.lrclib.none', { title: 'Blinding Lights', records: 1 }]])
  })

  it('says why when LRCLIB does not answer', async () => {
    const { lrclib, logs } = setup({ ok: false, detail: 'timeout' })
    expect(await lrclib.find(STARGAZERS)).toBeNull()
    expect(logs).toEqual([['lyrics.lrclib.failed', { title: 'Stargazers', detail: 'timeout' }]])
  })
})
