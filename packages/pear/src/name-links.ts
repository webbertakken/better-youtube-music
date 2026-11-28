import type { NameLink } from '@better-youtube-music/contracts'
import { type Json, asArray, asString, at } from './json.ts'

/** The pages a name may open, by YouTube Music's page type, and the browse id each must have. */
const NAME_PAGES: Readonly<Record<string, RegExp>> = {
  MUSIC_PAGE_TYPE_ARTIST: /^UC[\w-]{1,128}$/u,
  MUSIC_PAGE_TYPE_ALBUM: /^MPREb_[\w-]{1,128}$/u,
}

/** Whether a value is a page a name may open: an artist's page or an album. */
export const isNameBrowseId = (value: unknown): value is string =>
  typeof value === 'string' && Object.values(NAME_PAGES).some((page) => page.test(value))

const toLink = (run: Json): NameLink | null => {
  const text = asString(at(run, 'text')) ?? ''
  const endpoint = at(run, 'navigationEndpoint', 'browseEndpoint')
  const browseId = asString(at(endpoint, 'browseId'))
  const pageType = asString(
    at(
      endpoint,
      'browseEndpointContextSupportedConfigs',
      'browseEndpointContextMusicConfig',
      'pageType',
    ),
  )
  const page = NAME_PAGES[pageType ?? '']
  return text !== '' && browseId !== null && page?.test(browseId) === true
    ? { text, browseId }
    : null
}

/** The artists and albums a line of runs links, in its order; profiles and playlists are no names. */
export const nameLinks = (line: Json): NameLink[] =>
  asArray(at(line, 'runs'))
    .map(toLink)
    .filter((link): link is NameLink => link !== null)

/** The names a line links that a shorter text shows: a search result shows only the artist of its line. */
export const nameLinksWithin = (line: Json, text: string): NameLink[] =>
  nameLinks(line).filter((link) => text.includes(link.text))
