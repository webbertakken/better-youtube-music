import { describe, expect, it } from 'vitest'
import { collectionKindOf, isPlaylistId, isVideoId, playlistIdOf } from './collection-ids.ts'

describe('collectionKindOf', () => {
  it('tells a playlist, an artist (library songs or page) and an album by their browse id', () => {
    expect(collectionKindOf('VLLM')).toBe('playlist')
    expect(collectionKindOf('VLPLe7NAU0z27etlUS65KGA1i12xef4Ds1J-')).toBe('playlist')
    expect(collectionKindOf('MPLAUCX0137')).toBe('artist')
    expect(collectionKindOf('MPREb_X0003')).toBe('album')
    expect(collectionKindOf('UCrflfrfvAw_s8fGcVXUtnPA')).toBe('artist')
  })

  it('refuses anything else: other pages, bare prefixes, injected text, non-strings', () => {
    expect(collectionKindOf('FEmusic_liked_playlists')).toBeNull()
    expect(collectionKindOf('UC')).toBeNull()
    expect(collectionKindOf('VL')).toBeNull()
    expect(collectionKindOf('VLPL1"); evil()')).toBeNull()
    expect(collectionKindOf(`VL${'x'.repeat(129)}`)).toBeNull()
    expect(collectionKindOf(5)).toBeNull()
  })
})

describe('playlistIdOf', () => {
  it('reads the playlist id behind a playlist’s browse id, and nothing from another kind', () => {
    expect(playlistIdOf('VLLM')).toBe('LM')
    expect(playlistIdOf('MPREb_X0003')).toBeNull()
  })
})

describe('isPlaylistId and isVideoId', () => {
  it('accept YouTube’s id alphabet, and nothing that could leave a string literal', () => {
    expect(isPlaylistId('OLAK5uy_P0767')).toBe(true)
    expect(isPlaylistId('L')).toBe(false)
    expect(isPlaylistId(5)).toBe(false)
    expect(isVideoId('h5nDeMvPJZE')).toBe(true)
    expect(isVideoId('x"y')).toBe(false)
    expect(isVideoId('')).toBe(false)
    expect(isVideoId(null)).toBe(false)
  })
})
