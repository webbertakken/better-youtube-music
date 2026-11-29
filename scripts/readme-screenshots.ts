/// <reference lib="dom" />
/**
 * The README's screenshots, made from the built panels with an invented library: no account, no bridge, no Pear.
 *
 *   yarn build && node scripts/readme-screenshots.ts
 *
 * Serves `apps/panels/dist`, stands in for the bridge's socket and API with the data below, and captures each view
 * at 1280×720 (the Panel's default quarter), dark, at twice the pixels, into `docs/images`. Drives the installed
 * Google Chrome (`channel: 'chrome'`), so Playwright downloads no browser.
 */
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join, normalize } from 'node:path'
import { chromium, type Page } from 'playwright'
import type {
  ArtistPage,
  BridgeMessage,
  Collection,
  CollectionContents,
  Lyrics,
  Queue,
  SearchResults,
  SongAbout,
  Track,
} from '@better-youtube-music/contracts'
import { IDLE_PLAYER } from '@better-youtube-music/contracts'

const ROOT = join(import.meta.dirname, '..')
const DIST = join(ROOT, 'apps', 'panels', 'dist')
const OUT = join(ROOT, 'docs', 'images')
const VIEWPORT = { width: 1280, height: 720 }

// ---------------------------------------------------------------- artwork

/** A small, deterministic hash: the same name always draws the same cover. */
const hash = (text: string): number =>
  [...text].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7)

/** A cover drawn from its name: two hues, a soft sun and a horizon. Invented art, no one's work. */
const art = (name: string): string => {
  const seed = hash(name)
  const hue = seed % 360
  const second = (hue + 40 + (seed % 80)) % 360
  const sun = 20 + (seed % 60)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="hsl(${hue} 70% 46%)"/><stop offset="1" stop-color="hsl(${second} 65% 18%)"/>
</linearGradient></defs>
<rect width="100" height="100" fill="url(#g)"/>
<circle cx="${sun}" cy="38" r="16" fill="hsl(${(hue + 180) % 360} 90% 80% / 0.55)"/>
<path d="M0 ${64 + (seed % 10)} Q 50 ${48 + (seed % 20)} 100 ${66 + (seed % 8)} V100 H0 Z" fill="hsl(${second} 60% 10% / 0.6)"/>
</svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

// ---------------------------------------------------------------- the invented library

const artist = (name: string, id: string) => ({ text: name, browseId: `UC${id}` })
const AURORA = artist('Aurora Vale', 'auroravale')
const ENGINES = artist('The Quiet Engines', 'quietengines')
const CORAL = artist('Coral Static', 'coralstatic')
const MIRA = artist('Mira Solen', 'mirasolen')
const LANTERNS = artist('Northbound Lanterns', 'lanterns')
const ORBIT = artist('Velvet Orbit', 'velvetorbit')

const album = (title: string, id: string, by: typeof AURORA, year: string) => ({
  text: title,
  browseId: `MPREb_${id}`,
  by,
  year,
})
const GLASS = album('Glass Horizons', 'glass', AURORA, '2024')
const TIDE = album('Low Tide Signals', 'tide', CORAL, '2023')
const MOONS = album('Paper Moons', 'moons', MIRA, '2022')
const REST = album('Engines at Rest', 'rest', ENGINES, '2021')
const NORTH = album('Due North', 'north', LANTERNS, '2020')
const VELVET = album('Slow Gravity', 'gravity', ORBIT, '2025')

const playlist = (title: string, id: string, subtitle: string): Collection => ({
  kind: 'playlist',
  browseId: `VLPL${id}`,
  title,
  subtitle,
  links: [],
  thumbnailUrl: art(title),
})

const PLAYLISTS: Collection[] = [
  playlist('Liked music', 'LM', 'Auto playlist'),
  playlist('Late Night Focus', 'late', 'Playlist • You • 42 tracks'),
  playlist('Deep Work', 'deep', 'Playlist • You • 118 tracks'),
  playlist('Synthwave Drive', 'drive', 'Playlist • You • 64 tracks'),
  playlist('Rainy Day Jazz', 'rain', 'Playlist • You • 37 tracks'),
  playlist('Sunday Slow', 'sunday', 'Playlist • You • 25 tracks'),
  playlist('Road Trip', 'road', 'Playlist • You • 88 tracks'),
  playlist('Morning Coffee', 'coffee', 'Playlist • You • 31 tracks'),
]

const artistRow = ({ text, browseId }: typeof AURORA, songs: number): Collection => ({
  kind: 'artist',
  browseId: `MPLA${browseId}`,
  title: text,
  subtitle: `${songs} songs`,
  links: [],
  thumbnailUrl: art(text),
})

const albumRow = (each: typeof GLASS): Collection => ({
  kind: 'album',
  browseId: each.browseId,
  title: each.text,
  subtitle: `Album • ${each.by.text} • ${each.year}`,
  links: [each.by],
  thumbnailUrl: art(each.text),
})

const LIBRARY = {
  status: 'ready' as const,
  playlists: PLAYLISTS,
  artists: [
    artistRow(AURORA, 24),
    artistRow(LANTERNS, 17),
    artistRow(MIRA, 12),
    artistRow(CORAL, 9),
    artistRow(ENGINES, 6),
    artistRow(ORBIT, 4),
  ],
  albums: [GLASS, VELVET, TIDE, MOONS, REST, NORTH].map(albumRow),
}

const song = (
  index: number,
  title: string,
  by: typeof AURORA,
  on: typeof GLASS,
  durationText: string,
): Track => ({
  videoId: `demo${String(index).padStart(7, '0')}`,
  title,
  subtitle: by.text,
  links: [by],
  durationText,
  thumbnailUrl: art(on.text),
})

const SONGS: Track[] = [
  song(1, 'Lighthouse Hours', AURORA, GLASS, '4:12'),
  song(2, 'Salt and Neon', CORAL, TIDE, '3:48'),
  song(3, 'Paper Moons', MIRA, MOONS, '3:31'),
  song(4, 'Idle Machines', ENGINES, REST, '5:02'),
  song(5, 'Compass Rose', LANTERNS, NORTH, '4:27'),
  song(6, 'Slow Gravity', ORBIT, VELVET, '3:59'),
  song(7, 'Glass Horizons', AURORA, GLASS, '4:44'),
  song(8, 'Undertow', CORAL, TIDE, '3:16'),
  song(9, 'Quiet Hours', MIRA, MOONS, '4:05'),
  song(10, 'Northern Static', LANTERNS, NORTH, '3:37'),
]

const NOW = SONGS[0] as Track

const QUEUE: Queue = {
  items: SONGS.slice(0, 8).map((track, index) => ({
    index,
    videoId: track.videoId,
    title: track.title,
    artist: track.subtitle,
    links: track.links,
    durationText: track.durationText,
    thumbnailUrl: track.thumbnailUrl,
    isCurrent: index === 0,
  })),
  autoplay: SONGS.slice(8).map((track) => ({
    videoId: track.videoId,
    title: track.title,
    artist: track.subtitle,
    links: track.links,
    durationText: track.durationText,
    thumbnailUrl: track.thumbnailUrl,
  })),
  autoplayEnabled: true,
}

const SCREENS = [
  { name: 'DP-2', x: 0, y: 0, width: 2560, height: 1440, primary: false },
  { name: 'DP-0', x: 2560, y: 0, width: 5120, height: 1440, primary: true },
  { name: 'HDMI-1', x: 7680, y: 0, width: 2560, height: 1440, primary: false },
]

const SETTINGS = {
  mode: 'half-screen' as const,
  halfScreen: {
    screen: 'DP-2',
    side: 'left' as const,
    order: 'player-first' as const,
    place: 'left' as const,
  },
  wholeScreen: { screen: 'DP-2', style: 'cinema' as const },
  multiScreen: { roles: { 'DP-2': 'player' as const, 'HDMI-1': 'panel' as const } },
  separateColumns: true,
}

const PLAYER = {
  ...IDLE_PLAYER,
  song: {
    videoId: NOW.videoId,
    title: NOW.title,
    artist: NOW.subtitle,
    album: GLASS.text,
    artworkUrl: NOW.thumbnailUrl,
    durationSeconds: 252,
  },
  isPlaying: true,
  positionSeconds: 31,
  volume: 60,
}

const SNAPSHOT: BridgeMessage[] = [
  { type: 'pear', pear: 'online' },
  { type: 'player', player: PLAYER },
  { type: 'queue', queue: QUEUE },
  { type: 'library', library: LIBRARY },
  { type: 'pins', pins: [PLAYLISTS[1] as Collection, albumRow(GLASS), artistRow(AURORA, 24)] },
  { type: 'settings', settings: SETTINGS },
  { type: 'screens', screens: SCREENS },
  { type: 'panel-visibility', visibility: 'always' },
  { type: 'hidden', hidden: { playlists: [], videos: [], sync: 'synced', syncDetail: null } },
]

const ABOUT: SongAbout = {
  videoId: NOW.videoId,
  kind: 'song',
  title: NOW.title,
  artists: AURORA.text,
  artistLinks: [AURORA],
  year: GLASS.year,
  stats: null,
  artworkUrl: NOW.thumbnailUrl,
  album: {
    browseId: GLASS.browseId,
    title: GLASS.text,
    kind: 'Album',
    year: GLASS.year,
    description:
      'Glass Horizons is the third album by Aurora Vale, written over one winter in a lighthouse keeper’s cottage. ' +
      'Its songs drift between tape loops, a borrowed upright piano and the sea outside the window.',
    artworkUrl: NOW.thumbnailUrl,
  },
  artist: {
    browseId: AURORA.browseId,
    name: AURORA.text,
    description:
      'Aurora Vale is an invented artist, made up for these screenshots. She writes quiet, slow-burning songs ' +
      'about coastlines, late trains and the hour before dawn.',
    audience: '1.2m monthly audience',
    thumbnailUrl: art(`${AURORA.text} banner`),
  },
  story:
    '“Lighthouse Hours” is the opening track of Glass Horizons. It was recorded live in a single take, the ' +
    'storm outside left in the mix.\n\nInvented for this README: no Wikipedia article was harmed.',
}

/** Invented words, timed for the karaoke sweep. */
const WORDS = [
  'The light goes round and round again',
  'it finds the boats, it finds the rain',
  'I keep the hours, I count the waves',
  'and every beam comes home to stay',
  'Lighthouse hours, slow and bright',
  'hold the harbour through the night',
  'Lighthouse hours, keep me near',
  'till the morning finds us here',
]

const LYRICS: Lyrics = {
  text: WORDS.join('\n'),
  source: 'Invented for this README',
  lines: WORDS.map((text, index) => {
    const startMs = 20_000 + index * 5_000
    const words = text.split(' ')
    return {
      text,
      startMs,
      endMs: startMs + 5_000,
      words: words.map((word, at) => ({
        text: at === words.length - 1 ? word : `${word} `,
        startMs: startMs + Math.round((at * 4_500) / words.length),
      })),
    }
  }),
}

const contentsOf = (browseId: string): CollectionContents => {
  const listed = [...LIBRARY.playlists, ...LIBRARY.albums].find(
    (each) => each.browseId === browseId,
  )
  return {
    browseId,
    title: listed?.title ?? '',
    subtitle: listed?.subtitle ?? '',
    links: listed?.links ?? [],
    thumbnailUrl: listed?.thumbnailUrl ?? null,
    hasMix: true,
    summary: `${SONGS.length} songs • 41 minutes`,
    tracks: SONGS,
  }
}

const relatedArtist = ({ text, browseId }: typeof AURORA, audience: string): Collection => ({
  kind: 'artist',
  browseId,
  title: text,
  subtitle: audience,
  links: [],
  thumbnailUrl: art(text),
})

const ARTIST: ArtistPage = {
  about: ABOUT.artist as ArtistPage['about'],
  songs: SONGS.filter((each) => each.subtitle === AURORA.text)
    .concat(SONGS)
    .map((track) => ({
      ...track,
      subtitle: GLASS.text,
      links: [{ text: GLASS.text, browseId: GLASS.browseId }],
    })),
  hasMix: true,
  albums: [
    { ...albumRow(GLASS), subtitle: '2024' },
    { ...albumRow({ ...GLASS, text: 'Winter Radio', browseId: 'MPREb_winter' }), subtitle: '2021' },
    { ...albumRow({ ...GLASS, text: 'Small Fires', browseId: 'MPREb_fires' }), subtitle: '2018' },
  ],
  related: [
    relatedArtist(MIRA, '840k monthly audience'),
    relatedArtist(LANTERNS, '610k monthly audience'),
    relatedArtist(CORAL, '455k monthly audience'),
    relatedArtist(ORBIT, '210k monthly audience'),
  ],
}

const SEARCH: SearchResults = {
  collections: [
    relatedArtist(AURORA, 'Artist • 1.2m monthly audience'),
    albumRow(GLASS),
    PLAYLISTS[2] as Collection,
  ],
  tracks: SONGS.slice(0, 5).map((track, index) => ({
    videoId: track.videoId,
    kind: index === 2 ? ('video' as const) : ('song' as const),
    title: track.title,
    artist: track.subtitle,
    links: track.links,
    durationText: track.durationText,
    thumbnailUrl: track.thumbnailUrl,
  })),
}

// ---------------------------------------------------------------- the stand-in bridge

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
}

/** The built panels, as the bridge serves them; any route that is no file is the SPA's. */
const serve = async (): Promise<{ readonly origin: string; readonly close: () => void }> => {
  const server = createServer((request, response) => {
    const path = normalize(new URL(request.url ?? '/', 'http://demo').pathname).replace(/^\/+/u, '')
    void readFile(join(DIST, path === '' ? 'index.html' : path))
      .catch(() => readFile(join(DIST, 'index.html')))
      .then((body) => {
        response.writeHead(200, {
          'content-type': CONTENT_TYPES[extname(path)] ?? 'text/html; charset=utf-8',
        })
        response.end(body)
        return undefined
      })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  return { origin: `http://127.0.0.1:${port}`, close: () => server.close() }
}

const API: Readonly<Record<string, (url: URL) => unknown>> = {
  '/api/collection': (url) => contentsOf(url.searchParams.get('browseId') ?? ''),
  '/api/artist': () => ARTIST,
  '/api/artist/playlists': () => ({ browseIds: ['VLPLlate', 'VLPLdeep'], read: 8, total: 8 }),
  '/api/now-playing': () => ABOUT,
  '/api/lyrics': () => LYRICS,
  '/api/search': () => SEARCH,
}

const standIn = async (page: Page): Promise<void> => {
  await page.routeWebSocket(/\/ws$/u, (socket) => {
    for (const message of SNAPSHOT) socket.send(JSON.stringify(message))
  })
  await page.route(/\/api\//u, async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/api/commands') return route.fulfill({ status: 204 })
    const answer = API[url.pathname]
    return answer === undefined
      ? route.fulfill({ status: 404, json: { error: 'no such route' } })
      : route.fulfill({ json: answer(url) })
  })
}

// ---------------------------------------------------------------- the shots

const shoot = async (page: Page, name: string): Promise<void> => {
  // Covers are data urls and fonts are local: a moment lets them paint.
  await page.waitForTimeout(600)
  // Every cover painted and nothing spilling out of its row, or the shot is not taken.
  const { images, broken, overflowing } = await page.evaluate(() => {
    const shown = [...document.images].filter((image) => image.getBoundingClientRect().width > 0)
    return {
      images: shown.length,
      broken: shown.filter((image) => !image.complete || image.naturalWidth === 0).length,
      overflowing: [...document.querySelectorAll('li, header')].filter(
        (each) => each.scrollWidth > each.clientWidth + 1,
      ).length,
    }
  })
  if (broken > 0 || overflowing > 0)
    throw new Error(`${name}: ${broken} broken covers, ${overflowing} overflowing rows`)
  await page.screenshot({ path: join(OUT, `${name}.png`) })
  console.log(`docs/images/${name}.png (${images} covers)`)
}

const main = async (): Promise<void> => {
  const { origin, close } = await serve()
  const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] })
  const page = await browser.newPage({
    viewport: VIEWPORT,
    colorScheme: 'dark',
    deviceScaleFactor: 2,
  })
  await standIn(page)
  await page.goto(`${origin}/#/queue`)

  await page.getByRole('region', { name: 'About the song' }).waitFor()
  await shoot(page, 'playing-now')

  await page.getByRole('button', { name: 'Lyrics' }).click()
  await page
    .getByRole('button', { name: /^Play from/u })
    .first()
    .waitFor()
  await page.waitForTimeout(1_500)
  await shoot(page, 'lyrics')

  await page.getByRole('button', { name: 'Close lyrics' }).click()
  await page.locator('.browse .press[aria-label^="Late Night Focus,"]').click()
  await page.getByRole('list', { name: 'Songs in Late Night Focus' }).waitFor()
  await page.locator('ol[aria-label^="Songs in"] li').nth(1).hover()
  await shoot(page, 'playlist')

  await page.getByRole('button', { name: 'Open Aurora Vale' }).first().click()
  await page
    .getByRole('group', { name: 'About Aurora Vale' })
    .getByRole('button', { name: 'All' })
    .click()
  await page.getByRole('list', { name: 'Albums of Aurora Vale' }).waitFor()
  await shoot(page, 'artist')

  await page.getByRole('searchbox').fill('aurora')
  await page
    .getByRole('region', { name: 'YouTube Music' })
    .getByRole('button', { name: 'Play Lighthouse Hours by Aurora Vale' })
    .waitFor()
  await shoot(page, 'search')

  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('heading', { name: 'Settings' }).waitFor()
  await shoot(page, 'settings')

  await browser.close()
  close()
}

await main()
