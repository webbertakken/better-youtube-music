/** JSON from a public web API: Wikidata, Wikipedia, LRCLIB. */
export type WebRead =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly detail: string }

export type GetJson = (url: string) => Promise<WebRead>

/** Wikimedia and LRCLIB ask callers to name themselves. */
export const USER_AGENT =
  'BetterYouTubeMusic/1.0 (https://github.com/webbertakken/better-youtube-music)'

/** A public API that has not answered in this long will not. */
export const WEB_TIMEOUT_MS = 6_000

/** Ignores case, accents and punctuation: "Nightwish" matches "NIGHTWISH", "Beyoncé" matches "Beyonce". */
export const normalise = (text: string): string =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/**
 * A title as a catalogue names it, without versions and the artist: "Heidrun (Goat Remix)" is "Heidrun",
 * "Nemo - Remastered 2004" is "Nemo", and a video's "SYLOSIS - Calcified (OFFICIAL MUSIC VIDEO)" is "Calcified".
 */
export const plainTitle = (title: string, artists: string): string => {
  const parts = title
    .replace(/\s*[([][^)\]]*[)\]]/gu, '')
    .split(/\s+[-–]\s+/u)
    .map((part) => part.trim())
  const [first, ...rest] = parts as [string, ...string[]]
  const byArtist = rest.length > 0 && ` ${normalise(artists)} `.includes(` ${normalise(first)} `)
  return byArtist ? rest.join(' - ') : first
}
