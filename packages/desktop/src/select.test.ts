import { afterEach, describe, expect, it, vi } from 'vitest'
import { selectDesktop } from './select.ts'
import type { Run } from './port.ts'
import type { Win32 } from './windows.ts'

const binding = vi.hoisted(() => ({ fails: false }))

vi.mock('./windows-user32.ts', () => ({
  loadWin32: (): Win32 => {
    if (binding.fails) throw new Error('user32.dll not found')
    return {} as Win32
  },
}))

const run: Run = async () => ({ code: 0, stdout: '', stderr: '' })
const quiet = () => undefined
const on = (platform: string, env: Record<string, string> = {}) =>
  selectDesktop({ platform, env, run, host: 'h', log: quiet })

afterEach(() => {
  binding.fails = false
})

describe('selectDesktop (architecture.md, Platforms: Desktop port)', () => {
  it('takes X11 on Linux, unless the session is Wayland', async () => {
    expect((await on('linux')).name).toBe('x11')
    expect((await on('linux', { XDG_SESSION_TYPE: 'x11' })).name).toBe('x11')
    expect((await on('linux', { XDG_SESSION_TYPE: 'wayland' })).placement).toBe('manual')
  })

  it('takes user32 on Windows', async () => {
    expect((await on('win32')).name).toBe('windows')
  })

  it('places windows by hand when the Windows binding cannot load, saying why', async () => {
    binding.fails = true
    const logs: unknown[] = []
    const desktop = await selectDesktop({
      platform: 'win32',
      env: {},
      run,
      host: 'h',
      log: (event, fields) => logs.push([event, fields]),
    })
    expect(desktop.name).toBe('manual')
    expect(logs).toEqual([['desktop.load.failed', { detail: 'Error: user32.dll not found' }]])
  })

  it('leaves the windows to the operator on every other platform', async () => {
    expect((await on('darwin')).name).toBe('manual')
  })
})
