import type { Collection } from '@better-youtube-music/contracts'
import { describe, expect, it } from 'vitest'
import type { CollectionRead } from './collection-reader.ts'
import { PLAYLIST_INDEX_TTL_MS, createPlaylistIndex } from './playlist-index.ts'

const playlist = (browseId: string): Collection => ({
  kind: 'playlist',
  browseId,
  title: browseId,
  subtitle: '',
  links: [],
  thumbnailUrl: null,
})

/** A playlist whose tracks name these artist pages (and an album, which is no artist). */
const holding = (...artists: string[]): CollectionRead => ({
  ok: true,
  value: {
    contents: {
      browseId: 'VL',
      title: '',
      subtitle: '',
      links: [],
      thumbnailUrl: null,
      hasMix: false,
      summary: '',
      tracks: artists.map((browseId, index) => ({
        videoId: `v${index}`,
        title: '',
        subtitle: '',
        links: [
          { text: 'Band', browseId },
          { text: 'Record', browseId: 'MPREb_X9' },
        ],
        durationText: '',
        thumbnailUrl: null,
      })),
    },
    playlistId: null,
    mix: null,
  },
})

const setup = (answers: Record<string, CollectionRead>) => {
  let now = 0
  const reads: string[] = []
  const logs: { event: string; fields: unknown }[] = []
  const index = createPlaylistIndex({
    read: async (browseId) => {
      reads.push(browseId)
      return answers[browseId] ?? { ok: false, reason: 'timeout', detail: 'slow' }
    },
    log: (event, fields) => logs.push({ event, fields }),
    now: () => now,
  })
  return { index, reads, logs, advance: (ms: number) => (now += ms) }
}

describe('createPlaylistIndex (architecture.md: playlist index)', () => {
  it('reads every playlist once and answers those holding an artist, in the library’s order', async () => {
    const { index, reads, logs } = setup({
      VLA: holding('UCX1', 'UCX2'),
      VLB: holding('UCX2'),
      VLC: holding('UCX1'),
    })
    expect(index.playlistsOf('UCX1')).toEqual({ browseIds: [], read: 0, total: 0 })
    await index.refresh([playlist('VLA'), playlist('VLB'), playlist('VLC')])
    expect(reads).toEqual(['VLA', 'VLB', 'VLC'])
    expect(index.playlistsOf('UCX1')).toEqual({ browseIds: ['VLA', 'VLC'], read: 3, total: 3 })
    expect(index.playlistsOf('MPREb_X9').browseIds).toEqual([])
    expect(logs.at(-1)).toEqual({
      event: 'playlist-index.done',
      fields: { read: 3, failed: 0, playlists: 3, artists: 2 },
    })
  })

  it('reads again only what is an hour old or new, and drops what left the library', async () => {
    const { index, reads, advance } = setup({
      VLA: holding('UCX1'),
      VLB: holding('UCX1'),
      VLD: holding('UCX1'),
    })
    await index.refresh([playlist('VLA'), playlist('VLB')])
    advance(PLAYLIST_INDEX_TTL_MS - 1)
    await index.refresh([playlist('VLA'), playlist('VLD')])
    expect(reads).toEqual(['VLA', 'VLB', 'VLD'])
    expect(index.playlistsOf('UCX1')).toEqual({ browseIds: ['VLA', 'VLD'], read: 2, total: 2 })
    advance(1)
    await index.refresh([playlist('VLA'), playlist('VLD')])
    expect(reads).toEqual(['VLA', 'VLB', 'VLD', 'VLA'])
  })

  it('keeps a playlist’s last answer when a read fails, and counts a first failure as read', async () => {
    const answers: Record<string, CollectionRead> = { VLA: holding('UCX1') }
    const { index, logs, advance } = setup(answers)
    await index.refresh([playlist('VLA'), playlist('VLB')])
    expect(logs[0]).toEqual({
      event: 'playlist-index.failed',
      fields: { browseId: 'VLB', reason: 'timeout', detail: 'slow' },
    })
    delete answers['VLA']
    advance(PLAYLIST_INDEX_TTL_MS)
    await index.refresh([playlist('VLA'), playlist('VLB')])
    expect(index.playlistsOf('UCX1')).toEqual({ browseIds: ['VLA'], read: 2, total: 2 })
  })

  it('runs one pass at a time; a refresh meanwhile runs once more after it', async () => {
    const { index, reads } = setup({ VLA: holding('UCX1'), VLB: holding('UCX2') })
    const first = index.refresh([playlist('VLA')])
    const second = index.refresh([playlist('VLA'), playlist('VLB')])
    const third = index.refresh([playlist('VLA'), playlist('VLB')])
    await Promise.all([first, second, third])
    expect(reads).toEqual(['VLA', 'VLB'])
    expect(index.playlistsOf('UCX2').browseIds).toEqual(['VLB'])
  })
})
