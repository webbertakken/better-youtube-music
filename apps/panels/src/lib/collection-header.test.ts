import type { CollectionContents } from '@better-youtube-music/contracts'
import { describe, expect, it } from 'vitest'
import { collection } from '../test-data.ts'
import { headerOf } from './collection-header.ts'
import { toPick } from './name-segments.ts'

const CONTENTS: CollectionContents = {
  browseId: 'MPREb_X1',
  title: 'Oceanborn',
  subtitle: 'Album • Nightwish • 1998',
  links: [{ text: 'Nightwish', browseId: 'UCX1' }],
  thumbnailUrl: 'https://lh3.googleusercontent.com/cover',
  summary: '10 songs',
  tracks: [],
}

describe('headerOf', () => {
  it('shows a picked row as it was listed, whatever its page says', () => {
    const row = collection('album', 'X1', { subtitle: 'Album • Band • 2000' })
    expect(headerOf(row, CONTENTS)).toEqual({
      kind: 'album',
      title: 'album X1',
      subtitle: 'Album • Band • 2000',
      links: [],
      thumbnailUrl: 'https://lh3.googleusercontent.com/X1',
    })
  })

  it('fills a pick opened by name from its page once read (panels.md: Contents)', () => {
    const named = toPick({ text: 'Oceanborn', browseId: 'MPREb_X1' })
    expect(headerOf(named, null)).toMatchObject({ subtitle: '', links: [], thumbnailUrl: null })
    expect(headerOf(named, CONTENTS)).toEqual({
      kind: 'album',
      title: 'Oceanborn',
      subtitle: 'Album • Nightwish • 1998',
      links: [{ text: 'Nightwish', browseId: 'UCX1' }],
      thumbnailUrl: 'https://lh3.googleusercontent.com/cover',
    })
  })
})
