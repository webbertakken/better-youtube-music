import { describe, expect, it, vi } from 'vitest'
import { consoleLog, formatLogLine } from './index.ts'

describe('formatLogLine', () => {
  it('writes the scope, the event and each field as key=json', () => {
    expect(formatLogLine('bridge', 'pear.online', { port: 26538, reason: 'a b', ok: true })).toBe(
      '[bridge] pear.online port=26538 reason="a b" ok=true',
    )
    expect(formatLogLine('wall', 'done')).toBe('[wall] done')
  })
})

describe('consoleLog', () => {
  it('prints the formatted line', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    consoleLog('bridge')('started', { port: 1 })
    expect(spy).toHaveBeenCalledWith('[bridge] started port=1')
    spy.mockRestore()
  })
})
