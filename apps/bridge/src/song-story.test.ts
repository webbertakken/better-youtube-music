import { describe, expect, it } from 'vitest'
import entities from '../../../packages/pear/src/fixtures/wikidata-entities-nemo.json' with { type: 'json' }
import labels from '../../../packages/pear/src/fixtures/wikidata-labels-nemo.json' with { type: 'json' }
import search from '../../../packages/pear/src/fixtures/wikidata-search-nemo.json' with { type: 'json' }
import extract from '../../../packages/pear/src/fixtures/wikipedia-extract-nemo.json' with { type: 'json' }
import { createSongStories } from './song-story.ts'
import type { GetJson, WebRead } from './web.ts'

const ok = (value: unknown): WebRead => ({ ok: true, value })

/** Answers each API call from the Nemo fixtures, unless told otherwise. */
const web = (
  overrides: Partial<Record<'search' | 'entities' | 'labels' | 'extract', WebRead>> = {},
) => {
  const urls: string[] = []
  const getJson: GetJson = async (url) => {
    urls.push(url)
    if (url.includes('wbsearchentities')) return overrides.search ?? ok(search)
    if (url.includes('props=labels')) return overrides.labels ?? ok(labels)
    if (url.includes('wbgetentities')) return overrides.entities ?? ok(entities)
    return overrides.extract ?? ok(extract)
  }
  return { getJson, urls }
}

const setup = (overrides: Parameters<typeof web>[0] = {}) => {
  const { getJson, urls } = web(overrides)
  const logs: unknown[] = []
  const stories = createSongStories({ getJson, log: (event, fields) => logs.push([event, fields]) })
  return { stories, urls, logs }
}

const NEMO = { title: 'Nemo (Remastered)', artists: 'NIGHTWISH', artist: null }

/** Why the search found nothing, when one step answers otherwise. */
const reasons = async (overrides: Parameters<typeof web>[0]) => {
  const { stories, logs } = setup(overrides)
  expect(await stories.find(NEMO)).toBeNull()
  return logs.at(-1)
}

describe('createSongStories', () => {
  it('finds the song’s article through Wikidata and ends it with its source and licence', async () => {
    const { stories, urls, logs } = setup()
    const story = await stories.find(NEMO)
    expect(story).toMatch(
      /^"Nemo" is the eighth single by the Finnish symphonic metal band Nightwish/u,
    )
    expect(story).toMatch(
      /\n\nFrom Wikipedia \(https:\/\/en\.wikipedia\.org\/wiki\/Nemo_\(song\)\) under Creative Commons Attribution-ShareAlike 4\.0$/u,
    )
    expect(urls[0]).toMatch(/&search=Nemo$/u)
    expect(urls).toHaveLength(4)
    expect(logs).toContainEqual(['song-story.found', { title: 'Nemo', article: 'Nemo (song)' }])
  })

  it('matches the first linked artist’s name, or a performer within the artists', async () => {
    expect(
      await setup().stories.find({ ...NEMO, artists: 'X', artist: 'Nightwish' }),
    ).not.toBeNull()
    expect(
      await setup().stories.find({ ...NEMO, artists: 'Tarja and Nightwish', artist: null }),
    ).not.toBeNull()
  })

  it('finds nothing for another artist’s song of the same name', async () => {
    const { stories, logs } = setup()
    expect(await stories.find({ ...NEMO, artists: 'Nightwisher', artist: 'Someone' })).toBeNull()
    expect(logs).toContainEqual([
      'song-story.none',
      { title: 'Nemo', reason: 'no song by this artist' },
    ])
  })

  it('says why it found nothing at each step', async () => {
    expect(await reasons({ search: ok({ search: [{ id: 'not an id' }] }) })).toEqual([
      'song-story.none',
      { title: 'Nemo', reason: 'no item' },
    ])
    expect(await reasons({ entities: ok({ entities: {} }) })).toEqual([
      'song-story.none',
      { title: 'Nemo', reason: 'no song with an article' },
    ])
    expect(
      await reasons({
        extract: ok({ query: { pages: [{ title: 'Nemo (song)', extract: ' ' }] } }),
      }),
    ).toEqual(['song-story.none', { title: 'Nemo', reason: 'empty article' }])
    expect(await reasons({ labels: ok({ entities: {} }) })).toEqual([
      'song-story.none',
      { title: 'Nemo', reason: 'no song by this artist' },
    ])
    expect(await reasons({ search: { ok: false, detail: 'timeout' } })).toEqual([
      'song-story.failed',
      { title: 'Nemo', detail: 'timeout' },
    ])
  })

  it('reads no labels when no song names a performer', async () => {
    const bare = {
      entities: {
        Q1: {
          claims: { P31: [{ mainsnak: { datavalue: { value: { id: 'Q7366' } } } }] },
          sitelinks: { enwiki: { title: 'Nemo' } },
        },
      },
    }
    const { stories, urls } = setup({ search: ok({ search: [{ id: 'Q1' }] }), entities: ok(bare) })
    expect(await stories.find(NEMO)).toBeNull()
    expect(urls.some((url) => url.includes('props=labels'))).toBe(false)
  })
})
