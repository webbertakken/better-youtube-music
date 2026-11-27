import { describe, expect, it } from 'vitest'
import { panelOf, titleOf } from './routes.ts'

describe('panelOf', () => {
  it.each([
    ['#/queue', 'queue'],
    ['#queue', 'queue'],
    ['#/controls', 'controls'],
    ['', 'home'],
    ['#/elsewhere', 'home'],
  ] as const)('reads %s as %s', (hash, panel) => {
    expect(panelOf(hash)).toBe(panel)
  })
})

describe('titleOf', () => {
  it('names each panel’s window', () => {
    expect(titleOf('queue')).toBe('Music wall · Queue')
    expect(titleOf('controls')).toBe('Music wall · Controls')
    expect(titleOf('home')).toBe('Music wall')
  })
})
