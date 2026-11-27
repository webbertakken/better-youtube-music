import { render, screen } from '@testing-library/svelte'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { SearchResult } from '@music-wall/contracts'
import SearchBox from './SearchBox.svelte'
import type { ApiResult } from './lib/bridge-api.ts'
import { searchResult } from './test-data.ts'

const deferred = () => {
  const { promise, resolve } = Promise.withResolvers<ApiResult<SearchResult[]>>()
  return { promise, resolve }
}

describe('SearchBox', () => {
  it('searches on Enter, shows that it is searching, then lists the results', async () => {
    const pending = deferred()
    const search = vi.fn(() => pending.promise)
    render(SearchBox, { search, onCommand: vi.fn() })
    await userEvent.type(
      screen.getByRole('searchbox', { name: 'Search YouTube Music' }),
      '  nightwish {Enter}',
    )
    expect(search).toHaveBeenCalledWith('nightwish')
    expect(screen.getByRole('status')).toHaveTextContent('Searching for “nightwish”…')
    pending.resolve({
      ok: true,
      value: [
        searchResult('a'),
        searchResult('b', { kind: 'video', artist: '', durationText: null, thumbnailUrl: null }),
      ],
    })
    const list = await screen.findByRole('list', { name: 'Results for nightwish' })
    expect(list).toHaveTextContent('Title a')
    expect(list).toHaveTextContent('Nightwish · Song · 4:43')
    expect(list).toHaveTextContent('Video')
  })

  it('queues a result next or at the end', async () => {
    const onCommand = vi.fn()
    render(SearchBox, { search: async () => ({ ok: true, value: [searchResult('a')] }), onCommand })
    await userEvent.type(screen.getByRole('searchbox'), 'x{Enter}')
    await userEvent.click(await screen.findByRole('button', { name: 'Play Title a next' }))
    await userEvent.click(screen.getByRole('button', { name: 'Add Title a to the queue' }))
    expect(onCommand.mock.calls).toEqual([
      [{ type: 'enqueue', videoId: 'a', position: 'next' }],
      [{ type: 'enqueue', videoId: 'a', position: 'end' }],
    ])
  })

  it('says when nothing was found, and when the search failed', async () => {
    const search = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, value: [] })
      .mockResolvedValueOnce({ ok: false, error: 'YouTube Music (Pear) is not running.' })
    render(SearchBox, { search, onCommand: vi.fn() })
    const box = screen.getByRole('searchbox')
    await userEvent.type(box, 'zzz{Enter}')
    expect(await screen.findByText('No songs or videos found for “zzz”.')).toBeInTheDocument()
    await userEvent.type(box, '{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'YouTube Music (Pear) is not running.',
    )
  })

  it('ignores an empty search', async () => {
    const search = vi.fn()
    render(SearchBox, { search, onCommand: vi.fn() })
    await userEvent.type(screen.getByRole('searchbox'), '   {Enter}')
    expect(search).not.toHaveBeenCalled()
  })

  it('closes with the close button or Escape, clearing the field and keeping focus there', async () => {
    render(SearchBox, {
      search: async () => ({ ok: true, value: [searchResult('a')] }),
      onCommand: vi.fn(),
    })
    const box = screen.getByRole('searchbox')
    await userEvent.type(box, 'x{Enter}')
    await userEvent.click(await screen.findByRole('button', { name: 'Close search' }))
    expect(screen.queryByRole('list')).toBeNull()
    expect(box).toHaveValue('')
    expect(box).toHaveFocus()
    await userEvent.type(box, 'y{Enter}')
    await screen.findByRole('list')
    await userEvent.type(box, '{Escape}')
    expect(screen.queryByRole('list')).toBeNull()
    await userEvent.type(box, 'a')
    expect(box).toHaveValue('a')
  })
})
