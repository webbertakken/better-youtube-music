import { describe, expect, it } from 'vitest'
import {
  PROGRAM_VARIABLES,
  appFiles,
  commandLine,
  osOf,
  pathOf,
  pearProcessProbe,
  platformFolders,
  programCandidates,
  type PlatformContext,
} from './index.ts'

const linux: PlatformContext = { os: 'linux', home: '/home/ada', env: {} }
const windows: PlatformContext = {
  os: 'win32',
  home: 'C:\\Users\\Ada',
  env: {
    APPDATA: 'C:\\Users\\Ada\\AppData\\Roaming',
    LOCALAPPDATA: 'C:\\Users\\Ada\\AppData\\Local',
    PROGRAMFILES: 'C:\\Program Files',
    'PROGRAMFILES(X86)': 'C:\\Program Files (x86)',
  },
}
const macos: PlatformContext = { os: 'darwin', home: '/Users/ada', env: {} }

describe('platformFolders (architecture.md, Platforms: Folders)', () => {
  it('keeps app data in ~/.config on Linux, or where XDG_CONFIG_HOME says, as Electron does', () => {
    expect(platformFolders(linux)).toEqual({
      appData: '/home/ada/.config',
      config: '/home/ada/.config/better-youtube-music',
      pearConfig: '/home/ada/.config/YouTube Music',
      secrets: '/home/ada/.secrets',
    })
    expect(platformFolders({ ...linux, env: { XDG_CONFIG_HOME: '/data/config' } }).pearConfig).toBe(
      '/data/config/YouTube Music',
    )
  })

  it('keeps app data in %APPDATA% on Windows, else AppData\\Roaming, and secrets in the home folder', () => {
    expect(platformFolders(windows)).toEqual({
      appData: 'C:\\Users\\Ada\\AppData\\Roaming',
      config: 'C:\\Users\\Ada\\AppData\\Roaming\\better-youtube-music',
      pearConfig: 'C:\\Users\\Ada\\AppData\\Roaming\\YouTube Music',
      secrets: 'C:\\Users\\Ada\\.secrets',
    })
    expect(platformFolders({ ...windows, env: {} }).appData).toBe(
      'C:\\Users\\Ada\\AppData\\Roaming',
    )
  })

  it('keeps app data in Application Support on macOS', () => {
    expect(platformFolders(macos).config).toBe(
      '/Users/ada/Library/Application Support/better-youtube-music',
    )
  })
})

describe('osOf', () => {
  it('reads Windows and macOS as themselves, and any other platform as Linux', () => {
    expect([osOf('win32'), osOf('darwin'), osOf('linux'), osOf('freebsd')]).toEqual([
      'win32',
      'darwin',
      'linux',
      'linux',
    ])
  })
})

describe('pathOf', () => {
  it('joins with the platform’s own separator', () => {
    expect(pathOf('win32').join('C:\\repo', 'assets')).toBe('C:\\repo\\assets')
    expect(pathOf('linux').join('/repo', 'assets')).toBe('/repo/assets')
  })
})

describe('appFiles', () => {
  it('names every file Better YouTube Music keeps, in its folders', () => {
    expect(appFiles(windows)).toEqual({
      clientId: 'C:\\Users\\Ada\\AppData\\Roaming\\better-youtube-music\\pear-client-id',
      chromeProfile: 'C:\\Users\\Ada\\AppData\\Roaming\\better-youtube-music\\chrome',
      settings: 'C:\\Users\\Ada\\AppData\\Roaming\\better-youtube-music\\settings.json',
      pins: 'C:\\Users\\Ada\\AppData\\Roaming\\better-youtube-music\\pins.json',
      hidden: 'C:\\Users\\Ada\\AppData\\Roaming\\better-youtube-music\\hidden.json',
      pearConfigFile: 'C:\\Users\\Ada\\AppData\\Roaming\\YouTube Music\\config.json',
      gistToken: 'C:\\Users\\Ada\\.secrets\\github-gist-api-token',
    })
    expect(appFiles(linux).gistToken).toBe('/home/ada/.secrets/github-gist-api-token')
  })
})

describe('programCandidates (architecture.md, Platforms: Programs)', () => {
  it('finds Pear where each installer puts it', () => {
    expect(programCandidates(linux, 'pear')).toEqual(['/home/ada/.local/bin/pear-desktop'])
    expect(programCandidates(windows, 'pear')).toEqual([
      'C:\\Users\\Ada\\AppData\\Local\\Programs\\youtube-music\\YouTube Music.exe',
    ])
    expect(programCandidates({ ...windows, env: {} }, 'pear')).toEqual([
      'C:\\Users\\Ada\\AppData\\Local\\Programs\\youtube-music\\YouTube Music.exe',
    ])
    expect(programCandidates(macos, 'pear')).toEqual([
      '/Applications/YouTube Music.app/Contents/MacOS/YouTube Music',
    ])
  })

  it('finds Chrome on the PATH on Linux, under the program folders on Windows, in Applications on macOS', () => {
    expect(
      programCandidates({ ...linux, env: { PATH: '/usr/local/bin:/usr/bin' } }, 'chrome'),
    ).toEqual(['/usr/local/bin/google-chrome', '/usr/bin/google-chrome'])
    expect(programCandidates(linux, 'chrome')).toEqual([])
    expect(programCandidates(windows, 'chrome')).toEqual([
      'C:\\Users\\Ada\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    ])
    expect(programCandidates({ ...windows, env: {} }, 'chrome')).toEqual([
      'C:\\Users\\Ada\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe',
    ])
    expect(programCandidates(macos, 'chrome')).toEqual([
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ])
  })

  it('takes the program its environment variable names, and nothing else', () => {
    const named = { ...windows, env: { ...windows.env, [PROGRAM_VARIABLES.pear]: 'D:\\Pear.exe' } }
    expect(programCandidates(named, 'pear')).toEqual(['D:\\Pear.exe'])
    expect(
      programCandidates(
        { ...linux, env: { [PROGRAM_VARIABLES.chrome]: '/opt/chromium/chrome' } },
        'chrome',
      ),
    ).toEqual(['/opt/chromium/chrome'])
  })
})

describe('pearProcessProbe', () => {
  it('asks pgrep on Linux and macOS: a match exits 0', () => {
    const probe = pearProcessProbe('linux')
    expect([probe.command, ...probe.args]).toEqual(['pgrep', '-x', 'youtube-music'])
    expect(probe.isRunning({ code: 0, stdout: '4242\n' })).toBe(true)
    expect(probe.isRunning({ code: 1, stdout: '' })).toBe(false)
    expect(pearProcessProbe('darwin').args).toEqual(['-x', 'YouTube Music'])
  })

  it('asks tasklist on Windows, which exits 0 either way: its listing names the image', () => {
    const probe = pearProcessProbe('win32')
    expect([probe.command, ...probe.args]).toEqual([
      'tasklist',
      '/FI',
      'IMAGENAME eq YouTube Music.exe',
      '/FO',
      'CSV',
      '/NH',
    ])
    const listing = '"YouTube Music.exe","4242","Console","1","180,000 K"\r\n'
    expect(probe.isRunning({ code: 0, stdout: listing })).toBe(true)
    const none = 'INFO: No tasks are running which match the specified criteria.\r\n'
    expect(probe.isRunning({ code: 0, stdout: none })).toBe(false)
    expect(probe.isRunning({ code: 1, stdout: listing })).toBe(false)
  })
})

describe('commandLine', () => {
  it('runs programs directly, except the .cmd shims on Windows, which go through the shell, quoted', () => {
    expect(commandLine('linux', 'pm2', ['jlist'])).toEqual({
      file: 'pm2',
      args: ['jlist'],
      shell: false,
    })
    expect(commandLine('win32', 'tasklist', ['/NH'])).toEqual({
      file: 'tasklist',
      args: ['/NH'],
      shell: false,
    })
    expect(
      commandLine('win32', 'pm2', ['start', 'C:\\Users\\Ada Lovelace\\main.ts', 'say "hi"']),
    ).toEqual({
      file: 'pm2',
      args: ['"start"', '"C:\\Users\\Ada Lovelace\\main.ts"', '"say ""hi"""'],
      shell: true,
    })
  })
})
