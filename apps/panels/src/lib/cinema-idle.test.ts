import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CINEMA_IDLE_MS } from '@better-youtube-music/contracts'
import { createCinemaIdle } from './cinema-idle.ts'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

const idle = () => {
  const onIdle = vi.fn()
  return { onIdle, timer: createCinemaIdle(onIdle) }
}

describe('createCinemaIdle', () => {
  it('calls for a hide after 8 s of a shown Panel without use', () => {
    const { onIdle, timer } = idle()
    timer.update({ shown: true, held: false })
    vi.advanceTimersByTime(CINEMA_IDLE_MS - 1)
    expect(onIdle).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(onIdle).toHaveBeenCalledOnce()
  })

  it('counts again from each use', () => {
    const { onIdle, timer } = idle()
    timer.update({ shown: true, held: false })
    vi.advanceTimersByTime(CINEMA_IDLE_MS - 1)
    timer.use()
    vi.advanceTimersByTime(CINEMA_IDLE_MS - 1)
    expect(onIdle).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(onIdle).toHaveBeenCalledOnce()
  })

  it('never counts while hidden, always shown, or held by the pointer or the search', () => {
    const { onIdle, timer } = idle()
    timer.use()
    timer.update({ shown: false, held: false })
    vi.advanceTimersByTime(CINEMA_IDLE_MS)
    timer.update({ shown: true, held: true })
    timer.use()
    vi.advanceTimersByTime(CINEMA_IDLE_MS)
    expect(onIdle).not.toHaveBeenCalled()
    timer.update({ shown: true, held: false })
    vi.advanceTimersByTime(CINEMA_IDLE_MS)
    expect(onIdle).toHaveBeenCalledOnce()
  })

  it('stops counting once disposed', () => {
    const { onIdle, timer } = idle()
    timer.update({ shown: true, held: false })
    timer.dispose()
    vi.advanceTimersByTime(CINEMA_IDLE_MS)
    expect(onIdle).not.toHaveBeenCalled()
  })
})
