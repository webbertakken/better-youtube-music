import { describe, expect, it } from 'vitest'
import { selectDesktop } from './select.ts'
import type { Run } from './port.ts'

const run: Run = async () => ({ code: 0, stdout: '', stderr: '' })

describe('selectDesktop (architecture.md, Platforms: Desktop port)', () => {
  it('takes X11 on Linux, unless the session is Wayland', () => {
    expect(selectDesktop({ platform: 'linux', env: {}, run, host: 'h' }).name).toBe('x11')
    expect(
      selectDesktop({ platform: 'linux', env: { XDG_SESSION_TYPE: 'x11' }, run, host: 'h' }).name,
    ).toBe('x11')
    expect(
      selectDesktop({ platform: 'linux', env: { XDG_SESSION_TYPE: 'wayland' }, run, host: 'h' })
        .placement,
    ).toBe('manual')
  })

  it('leaves the windows to the operator on every other platform', () => {
    expect(selectDesktop({ platform: 'win32', env: {}, run, host: 'h' }).name).toBe('manual')
    expect(selectDesktop({ platform: 'darwin', env: {}, run, host: 'h' }).name).toBe('manual')
  })
})
