import type { Log } from '@better-youtube-music/log'
import { type GetJson, normalise, plainTitle } from './web.ts'

/** Wikidata classes a song's item is an instance of: song, single, musical work, composition. */
export const SONG_CLASSES: ReadonlySet<string> = new Set([
  'Q7366',
  'Q134556',
  'Q105543609',
  'Q2188189',
  'Q207628',
])
/** Wikidata's search ranks the song among its namesakes; ten is where it stops being found. */
export const SEARCH_LIMIT = 10
const ITEM = /^Q\d+$/u
const WIKIDATA = 'https://www.wikidata.org/w/api.php?format=json&'
const WIKIPEDIA = 'https://en.wikipedia.org/w/api.php?format=json&formatversion=2&'
/** Wikipedia's text licence, named after every text taken from it. */
export const WIKIPEDIA_LICENCE = 'Creative Commons Attribution-ShareAlike 4.0'

export type SongQuery = {
  readonly title: string
  /** As YouTube Music writes them: "Daron Malakian and Scars On Broadway". */
  readonly artists: string
  /** The first linked artist's name, when known. */
  readonly artist: string | null
}

export type SongStories = {
  /** Wikipedia's introduction to the song, with its source and licence; null when it has no article. */
  readonly find: (song: SongQuery) => Promise<string | null>
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const field = (value: unknown, ...path: string[]): unknown =>
  path.reduce<unknown>((current, key) => (isRecord(current) ? current[key] : undefined), value)

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])

/** The item ids a claim points at: `claims.P31[].mainsnak.datavalue.value.id`. */
const claimIds = (entity: unknown, property: string): string[] =>
  list(field(entity, 'claims', property))
    .map((claim) => field(claim, 'mainsnak', 'datavalue', 'value', 'id'))
    .filter((id): id is string => typeof id === 'string' && ITEM.test(id))

type Candidate = { readonly article: string; readonly performers: readonly string[] }

/** Finds a song's English Wikipedia article through Wikidata: a song item, by this artist, with an article. */
export const createSongStories = ({
  getJson,
  log,
}: {
  readonly getJson: GetJson
  readonly log: Log
}): SongStories => {
  const read = async (url: string): Promise<unknown> => {
    const result = await getJson(url)
    if (!result.ok) throw new Error(result.detail)
    return result.value
  }

  const find = async ({ title, artists, artist }: SongQuery): Promise<string | null> => {
    const name = plainTitle(title, artists)
    try {
      const search = await read(
        `${WIKIDATA}action=wbsearchentities&language=en&type=item&limit=${SEARCH_LIMIT}&search=${encodeURIComponent(name)}`,
      )
      const ids = list(field(search, 'search'))
        .map((each) => field(each, 'id'))
        .filter((id): id is string => typeof id === 'string' && ITEM.test(id))
      if (ids.length === 0) return none(name, 'no item')
      const entities = field(
        await read(
          `${WIKIDATA}action=wbgetentities&props=claims|sitelinks&sitefilter=enwiki&ids=${ids.join('|')}`,
        ),
        'entities',
      )
      const candidates: Candidate[] = ids.flatMap((id) => {
        const entity = field(entities, id)
        const article = field(entity, 'sitelinks', 'enwiki', 'title')
        const isSong = claimIds(entity, 'P31').some((each) => SONG_CLASSES.has(each))
        return isSong && typeof article === 'string'
          ? [{ article, performers: claimIds(entity, 'P175') }]
          : []
      })
      if (candidates.length === 0) return none(name, 'no song with an article')
      const performerIds = [...new Set(candidates.flatMap((each) => each.performers))]
      const labels =
        performerIds.length === 0
          ? null
          : field(
              await read(
                `${WIKIDATA}action=wbgetentities&props=labels&languages=en&ids=${performerIds.join('|')}`,
              ),
              'entities',
            )
      const wanted = ` ${normalise(artists)} `
      const named = artist === null ? null : normalise(artist)
      const match = candidates.find((candidate) =>
        candidate.performers.some((id) => {
          const label = field(labels, id, 'labels', 'en', 'value')
          if (typeof label !== 'string') return false
          const performer = normalise(label)
          return performer === named || wanted.includes(` ${performer} `)
        }),
      )
      if (match === undefined) return none(name, 'no song by this artist')
      const pages = field(
        await read(
          `${WIKIPEDIA}action=query&prop=extracts&exintro=1&explaintext=1&redirects=1&titles=${encodeURIComponent(match.article)}`,
        ),
        'query',
        'pages',
      )
      const page = list(pages)[0]
      const extract = field(page, 'extract')
      const resolved = field(page, 'title')
      if (typeof extract !== 'string' || extract.trim() === '' || typeof resolved !== 'string')
        return none(name, 'empty article')
      const url = `https://en.wikipedia.org/wiki/${encodeURIComponent(resolved.replaceAll(' ', '_'))}`
      log('song-story.found', { title: name, article: resolved })
      return `${extract.trim()}\n\nFrom Wikipedia (${url}) under ${WIKIPEDIA_LICENCE}`
    } catch (error) {
      log('song-story.failed', { title: name, detail: (error as Error).message })
      return null
    }
  }

  const none = (title: string, reason: string): null => {
    log('song-story.none', { title, reason })
    return null
  }

  return { find }
}
