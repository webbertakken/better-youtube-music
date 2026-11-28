import { describe, expect, it } from 'vitest'
import { panelOf, titleOf } from './routes.ts'

describe('panelOf', () => {
  it.each([
    ['#/queue', 'queue'],
    ['#queue', 'queue'],
    ['#/controls', 'home'],
    ['', 'home'],
  ] as const)('reads %s as %s', (hash, panel) => {
    expect(panelOf(hash)).toBe(panel)
  })
})

describe('titleOf', () => {
  it('names the panel’s window, which the wall finds it by', () => {
    expect(titleOf('queue')).toBe('Better YouTube Music · Queue')
    expect(titleOf('home')).toBe('Better YouTube Music')
  })
})
