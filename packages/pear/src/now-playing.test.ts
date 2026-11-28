import { describe, expect, it } from 'vitest'
import albumAboutBare from './fixtures/album-about-bare.json' with { type: 'json' }
import albumAbout from './fixtures/album-about.json' with { type: 'json' }
import artistAboutBare from './fixtures/artist-about-bare.json' with { type: 'json' }
import artistAbout from './fixtures/artist-about.json' with { type: 'json' }
import nextSong from './fixtures/next-song.json' with { type: 'json' }
import nextVideo from './fixtures/next-video.json' with { type: 'json' }
import lyricsStargazers from './fixtures/lyrics-stargazers.json' with { type: 'json' }
import { parseAlbumAbout, parseArtistAbout, parseLyrics, parseWatchItem } from './now-playing.ts'

describe('parseWatchItem', () => {
  it('reads a song: artist, album and year from its byline', () => {
    expect(parseWatchItem(nextSong, 'LYFdsz622wA')).toEqual({
      videoId: 'LYFdsz622wA',
      kind: 'song',
      title: 'Stargazers',
      artists: 'Nightwish',
      artistLinks: [{ text: 'Nightwish', browseId: 'UCnDibivBAgWYKWi9qOiCNnA' }],
      artistBrowseId: 'UCnDibivBAgWYKWi9qOiCNnA',
      albumBrowseId: 'MPREb_3ZQ73QV911h',
      year: '1998',
      stats: null,
      artworkUrl: expect.stringMatching(/^https:\/\/yt3\.googleusercontent\.com\/.+w544-h544/u),
      durationSeconds: 269,
      lyricsBrowseId: 'MPLYt_3ZQ73QV911h-1',
    })
  })

  it('reads a video: its counts from its byline, its album from its song counterpart', () => {
    expect(parseWatchItem(nextVideo, 'LBsR70Lht28')).toMatchObject({
      videoId: 'LBsR70Lht28',
      kind: 'video',
      title: 'To My Only Son',
      artists: 'Unleashed',
      artistBrowseId: 'UCglPOfgl_ozmBFay05MwFPA',
      albumBrowseId: 'MPREb_s2YSTCDQ6MN',
      year: null,
      stats: '153k views • 1.3k likes',
    })
  })

  it('reads the counterpart when it is the one asked for', () => {
    expect(parseWatchItem(nextVideo, '8DnyZm1ouhU')).toMatchObject({
      videoId: '8DnyZm1ouhU',
      kind: 'song',
      albumBrowseId: 'MPREb_s2YSTCDQ6MN',
    })
  })

  it('reads a sparse item: no links, no counterpart, a run without text', () => {
    const sparse = {
      playlistPanelVideoRenderer: {
        videoId: 'abcdefghijk',
        title: { runs: [{ text: 'Demo' }] },
        longBylineText: { runs: [{ text: 'Someone' }, {}, { text: ' • ' }, { text: 'live' }] },
      },
    }
    expect(parseWatchItem(sparse, 'abcdefghijk')).toEqual({
      videoId: 'abcdefghijk',
      kind: 'video',
      title: 'Demo',
      artists: 'Someone',
      artistLinks: [],
      artistBrowseId: null,
      albumBrowseId: null,
      year: null,
      stats: 'live',
      artworkUrl: null,
      durationSeconds: null,
      lyricsBrowseId: null,
    })
  })

  it('is null when the page holds no such song', () => {
    expect(parseWatchItem(nextSong, 'xxxxxxxxxxx')).toBeNull()
    expect(parseWatchItem(null, 'LYFdsz622wA')).toBeNull()
  })
})

describe('parseAlbumAbout', () => {
  it('reads the kind, year, description and cover of an album', () => {
    const about = parseAlbumAbout(albumAbout, 'MPREb_3ZQ73QV911h')
    expect(about).toMatchObject({
      browseId: 'MPREb_3ZQ73QV911h',
      title: 'Oceanborn',
      kind: 'Album',
      year: '1998',
    })
    expect(about?.description).toMatch(/^Oceanborn is the second studio album by the Finnish/u)
    expect(about?.artworkUrl).toMatch(/^https:\/\/yt3\.googleusercontent\.com\//u)
  })

  it('reads an album without a description, and nothing from a page that is no album', () => {
    expect(parseAlbumAbout(albumAboutBare, 'MPREb_s2YSTCDQ6MN')).toMatchObject({
      title: 'To My Only Son',
      kind: 'EP',
      year: '2025',
      description: null,
    })
    expect(parseAlbumAbout({}, 'MPREb_X')).toBeNull()
    const yearless = { musicResponsiveHeaderRenderer: { subtitle: { runs: [{ text: 'Single' }] } } }
    expect(parseAlbumAbout(yearless, 'MPREb_X')).toMatchObject({ kind: 'Single', year: null })
  })
})

describe('parseArtistAbout', () => {
  it('reads an artist’s name, description, audience and picture', () => {
    const about = parseArtistAbout(artistAbout, 'UCnDibivBAgWYKWi9qOiCNnA')
    expect(about).toMatchObject({
      browseId: 'UCnDibivBAgWYKWi9qOiCNnA',
      name: 'Nightwish',
      audience: '5.54m monthly audience',
    })
    expect(about?.description).toMatch(/^Nightwish were formed in Kitee, Finland, in 1997/u)
    expect(about?.thumbnailUrl).toMatch(/^https:\/\//u)
  })

  it('reads an artist without a description, and nothing from a page that is no artist', () => {
    expect(parseArtistAbout(artistAboutBare, 'UCglPOfgl_ozmBFay05MwFPA')).toMatchObject({
      name: 'Unleashed',
      description: null,
      audience: null,
    })
    expect(parseArtistAbout({}, 'UCx')).toBeNull()
  })
})

describe('parseLyrics', () => {
  it('reads the lyrics and their source', () => {
    expect(parseLyrics(lyricsStargazers)).toEqual({
      text: 'A grand oasis in the vastness of gloom\nChild of dew-spangled cobweb, Mother to the Moon',
      source: 'Source: Musixmatch',
      lines: null,
    })
  })

  it('is null for a page without lyrics', () => {
    expect(
      parseLyrics({
        contents: { messageRenderer: { text: { runs: [{ text: 'Lyrics not available' }] } } },
      }),
    ).toBeNull()
  })
})
