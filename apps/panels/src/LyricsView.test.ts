import { fireEvent, render, screen } from '@testing-library/svelte'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Lyrics } from '@better-youtube-music/contracts'
import LyricsView from './LyricsView.svelte'

const TIMED: Lyrics = {
  text: "One two\nI've been",
  source: 'Source: LRCLIB',
  lines: [
    { text: 'One two', startMs: 1_000, endMs: 3_000, words: null },
    {
      text: "I've been",
      startMs: 5_000,
      endMs: 6_000,
      words: [
        { text: "I've ", startMs: 5_000 },
        { text: 'been', startMs: 5_500 },
      ],
    },
  ],
}

const show = async (props: { positionSeconds: number; isPlaying: boolean }) => {
  const onCommand = vi.fn()
  const view = render(LyricsView, {
    videoId: 'v1',
    load: async () => ({ ok: true as const, value: TIMED }),
    onCommand,
    ...props,
  })
  await vi.advanceTimersByTimeAsync(0)
  return { ...view, onCommand }
}

const line = (text: string) => screen.getByRole('button', { name: `Play from “${text}”` })
const fills = (text: string) =>
  [...line(text).querySelectorAll('.word')].map((word) =>
    (word as HTMLElement).style.getPropertyValue('--fill'),
  )

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('LyricsView, timed', () => {
  it('lights the current line, sweeps its words, and dims the lines sung', async () => {
    await show({ positionSeconds: 2.5, isPlaying: false })
    expect(line('One two')).toHaveAttribute('aria-current', 'true')
    expect(fills('One two')).toEqual(['100%', '50%'])
    expect(line("I've been")).toHaveClass('future')
    expect(line("I've been")).toHaveTextContent("I've been")
  })

  it('runs its own clock between the bridge’s reads while playing, and holds it while paused', async () => {
    const { rerender } = await show({ positionSeconds: 4.9, isPlaying: true })
    expect(line('One two')).toHaveClass('past')
    // Animation frames come every 16 ms: 400 ms is 25 of them.
    await vi.advanceTimersByTimeAsync(400)
    expect(fills("I've been")).toEqual(['60%', '0%'])
    await rerender({ positionSeconds: 5.75, isPlaying: false })
    await vi.advanceTimersByTimeAsync(1_000)
    expect(fills("I've been")).toEqual(['100%', '50%'])
  })

  it('seeks the song to a line that is pressed', async () => {
    const { onCommand } = await show({ positionSeconds: 0, isPlaying: false })
    await fireEvent.click(line("I've been"))
    expect(onCommand).toHaveBeenCalledWith({ type: 'seek', seconds: 5 })
  })

  it('keeps the line it follows in the middle, until the operator scrolls by hand for 5 s', async () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
    const { rerender } = await show({ positionSeconds: 0, isPlaying: false })
    expect(scroll).toHaveBeenLastCalledWith({ block: 'center', behavior: 'smooth' })
    expect(scroll.mock.contexts.at(-1)).toBe(line('One two'))
    await fireEvent.wheel(screen.getByRole('list'))
    await rerender({ positionSeconds: 4, isPlaying: false })
    expect(scroll).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(5_000)
    await rerender({ positionSeconds: 5.2, isPlaying: false })
    await fireEvent.touchMove(screen.getByRole('list'))
    expect(scroll).toHaveBeenCalledTimes(1)
  })

  it('lights the current line whole, without a sweep, and jumps, for reduced motion', async () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
    const original = window.matchMedia
    window.matchMedia = ((query: string) => ({
      matches: true,
      media: query,
    })) as typeof window.matchMedia
    await show({ positionSeconds: 2, isPlaying: false })
    window.matchMedia = original
    expect(line('One two').querySelectorAll('.word')).toHaveLength(0)
    expect(line('One two')).toHaveTextContent('One two')
    expect(scroll).toHaveBeenLastCalledWith({ block: 'center', behavior: 'auto' })
  })
})

describe('LyricsView, untimed', () => {
  it('shows the words as text with their source', async () => {
    render(LyricsView, {
      videoId: 'v1',
      load: async () => ({ ok: true as const, value: { ...TIMED, lines: null } }),
      positionSeconds: 0,
      isPlaying: false,
      onCommand: vi.fn(),
    })
    await vi.advanceTimersByTimeAsync(0)
    expect(screen.queryByRole('list')).toBeNull()
    expect(screen.getByText('Source: LRCLIB')).toBeInTheDocument()
  })
})
