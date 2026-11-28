import { render, screen } from '@testing-library/svelte'
import { createRawSnippet } from 'svelte'
import { describe, expect, it } from 'vitest'
import type { Screen } from '@better-youtube-music/contracts'
import DeskMap from './DeskMap.svelte'
import { SCREENS } from './test-data.ts'

const named = createRawSnippet((each: () => Screen) => ({
  render: () => `<span>${each().name} here</span>`,
}))

describe('DeskMap', () => {
  it('lays every screen out as arranged, each with its spots and its name under it', () => {
    const { container } = render(DeskMap, { screens: SCREENS, screen: named })
    const desk = screen.getByRole('group', { name: 'Screens' })
    expect(desk.getAttribute('style')).toBe('width: min(100%, 1422.22px);')
    expect(container.querySelector('.desk')?.getAttribute('style')).toBe(
      'aspect-ratio: 10240 / 1440;',
    )
    const boxes = [...container.querySelectorAll('.screen')]
    expect(boxes.map((box) => box.textContent)).toEqual(['DP-0 here', 'HDMI-1 here', 'DP-2 here'])
    expect(boxes[0]?.getAttribute('style')).toBe(
      'left: calc(25% + 2px); top: calc(0% + 2px); width: calc(50% - 4px); height: calc(100% - 4px);',
    )
    expect([...container.querySelectorAll('.names span')].map((name) => name.textContent)).toEqual([
      'DP-0 · main',
      'HDMI-1',
      'DP-2',
    ])
  })

  it('draws nothing until the screens are known', () => {
    render(DeskMap, { screens: [], screen: named })
    expect(screen.queryByRole('group', { name: 'Screens' })).toBeNull()
  })
})
