import { describe, expect, it } from 'vitest'
import { type ControlledDesktop, MANUAL_DESKTOP } from '@better-youtube-music/desktop'
import { togglePanel } from './panel.ts'
import type { System } from './system.ts'

const withPost = (post: System['post'], placement: 'automatic' | 'manual' = 'automatic') => {
  const logs: unknown[] = []
  const sent: unknown[] = []
  const desktop =
    placement === 'manual'
      ? MANUAL_DESKTOP
      : ({
          placement: 'automatic',
          lendFocus: async () => void sent.push('lend focus'),
        } as Pick<ControlledDesktop, 'placement' | 'lendFocus'> as ControlledDesktop)
  const system = {
    desktop,
    post: async (url: string, body: unknown) => {
      sent.push([url, body])
      return post(url, body)
    },
  } as Pick<System, 'post' | 'desktop'> as System
  return {
    system,
    logs,
    sent,
    log: (event: string, fields?: unknown) => logs.push([event, fields]),
  }
}

describe('togglePanel', () => {
  it('asks the bridge to show or hide the Cinema Panel', async () => {
    const { system, logs, sent, log } = withPost(async () => ({ status: 204, text: '' }))
    expect(await togglePanel(system, log)).toBe(true)
    expect(sent).toEqual([
      'lend focus',
      ['http://127.0.0.1:26539/api/commands', { type: 'toggle-panel' }],
    ])
    expect(logs).toEqual([['panel ok', { detail: 'toggled' }]])
  })

  it('lends no focus where windows are placed by hand, and lets the bridge refuse', async () => {
    const { system, sent, log } = withPost(async () => ({ status: 409, text: '' }), 'manual')
    expect(await togglePanel(system, log)).toBe(false)
    expect(sent).toEqual([['http://127.0.0.1:26539/api/commands', { type: 'toggle-panel' }]])
  })

  it('passes on the bridge’s reason for a refusal', async () => {
    const { system, logs, log } = withPost(async () => ({
      status: 409,
      text: JSON.stringify({ error: 'The Panel always shows outside Cinema' }),
    }))
    expect(await togglePanel(system, log)).toBe(false)
    expect(logs).toEqual([['panel failed', { detail: 'The Panel always shows outside Cinema' }]])
  })

  it('names the status when the answer has no reason', async () => {
    const { system, logs, log } = withPost(async () => ({ status: 500, text: 'oops' }))
    expect(await togglePanel(system, log)).toBe(false)
    expect(logs).toEqual([['panel failed', { detail: 'the bridge answered 500' }]])
  })

  it('says how to start a bridge that does not answer', async () => {
    const { system, logs, log } = withPost(async () => null)
    expect(await togglePanel(system, log)).toBe(false)
    expect(logs).toEqual([
      ['panel failed', { detail: 'the bridge is not running: run better-youtube-music restore' }],
    ])
  })
})
