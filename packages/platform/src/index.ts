import { posix, win32 } from 'node:path'

/**
 * What differs per operating system, apart from window control: the folders Better YouTube Music and Pear keep
 * their files in, where Pear and Chrome are installed, and how programs are started
 * (docs/specs/003-system-architecture/architecture.md, Platforms).
 */

/** The operating systems with their own folders and programs; Node's `process.platform` names them. */
export type Os = 'linux' | 'win32' | 'darwin'

export type PlatformContext = {
  readonly os: Os
  readonly home: string
  readonly env: Readonly<Record<string, string | undefined>>
}

export type PlatformFolders = {
  /** Electron's `appData`: where Pear's own folder stands too. */
  readonly appData: string
  readonly config: string
  readonly pearConfig: string
  readonly secrets: string
}

/** Any other platform reads as Linux: Node runs Better YouTube Music on these three. */
export const osOf = (platform: string): Os =>
  platform === 'win32' || platform === 'darwin' ? platform : 'linux'

/** The platform's own path flavour: what it joins with, whatever machine computes it. */
export const pathOf = (os: Os) => (os === 'win32' ? win32 : posix)

/** Pear's Electron `productName`: its `userData` folder in app data. */
const PEAR_PRODUCT_NAME = 'YouTube Music'
const APP_FOLDER = 'better-youtube-music'

const appDataOf = ({ os, home, env }: PlatformContext): string => {
  const path = pathOf(os)
  if (os === 'win32') return env['APPDATA'] ?? path.join(home, 'AppData', 'Roaming')
  if (os === 'darwin') return path.join(home, 'Library', 'Application Support')
  return env['XDG_CONFIG_HOME'] ?? path.join(home, '.config')
}

export const platformFolders = (context: PlatformContext): PlatformFolders => {
  const path = pathOf(context.os)
  const appData = appDataOf(context)
  return {
    appData,
    config: path.join(appData, APP_FOLDER),
    pearConfig: path.join(appData, PEAR_PRODUCT_NAME),
    secrets: path.join(context.home, '.secrets'),
  }
}

export type AppFiles = {
  readonly clientId: string
  readonly chromeProfile: string
  readonly settings: string
  readonly pins: string
  readonly hidden: string
  readonly pearConfigFile: string
  readonly gistToken: string
}

/** Every file Better YouTube Music keeps, and Pear's config. */
export const appFiles = (context: PlatformContext): AppFiles => {
  const path = pathOf(context.os)
  const folders = platformFolders(context)
  return {
    clientId: path.join(folders.config, 'pear-client-id'),
    chromeProfile: path.join(folders.config, 'chrome'),
    settings: path.join(folders.config, 'settings.json'),
    pins: path.join(folders.config, 'pins.json'),
    hidden: path.join(folders.config, 'hidden.json'),
    pearConfigFile: path.join(folders.pearConfig, 'config.json'),
    gistToken: path.join(folders.secrets, 'github-gist-api-token'),
  }
}

export type Program = 'pear' | 'chrome'

/** The environment variable that names a program outright. */
export const PROGRAM_VARIABLES: Readonly<Record<Program, string>> = {
  pear: 'BETTER_YOUTUBE_MUSIC_PEAR',
  chrome: 'BETTER_YOUTUBE_MUSIC_CHROME',
}

const CHROME_ON_WINDOWS = win32.join('Google', 'Chrome', 'Application', 'chrome.exe')

const installedCandidates = (
  { os, home, env }: PlatformContext,
  program: Program,
): readonly string[] => {
  if (os === 'win32') {
    const local = env['LOCALAPPDATA'] ?? win32.join(home, 'AppData', 'Local')
    if (program === 'pear')
      return [win32.join(local, 'Programs', 'youtube-music', 'YouTube Music.exe')]
    return [local, env['PROGRAMFILES'], env['PROGRAMFILES(X86)']]
      .filter((folder): folder is string => folder !== undefined)
      .map((folder) => win32.join(folder, CHROME_ON_WINDOWS))
  }
  if (os === 'darwin') {
    return program === 'pear'
      ? ['/Applications/YouTube Music.app/Contents/MacOS/YouTube Music']
      : ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
  }
  if (program === 'pear') return [posix.join(home, '.local', 'bin', 'pear-desktop')]
  return (env['PATH'] ?? '')
    .split(':')
    .filter((folder) => folder !== '')
    .map((folder) => posix.join(folder, 'google-chrome'))
}

/** Where a program may be, in order: the first that exists is it. The environment variable, when set, alone. */
export const programCandidates = (
  context: PlatformContext,
  program: Program,
): readonly string[] => {
  const named = context.env[PROGRAM_VARIABLES[program]]
  return named === undefined || named === '' ? installedCandidates(context, program) : [named]
}

export type ProcessListing = { readonly code: number; readonly stdout: string }

export type ProcessProbe = {
  readonly command: string
  readonly args: readonly string[]
  readonly isRunning: (listing: ProcessListing) => boolean
}

const PEAR_IMAGE_ON_WINDOWS = 'YouTube Music.exe'

/** How to ask the process list whether Pear runs. */
export const pearProcessProbe = (os: Os): ProcessProbe => {
  if (os === 'win32') {
    return {
      command: 'tasklist',
      args: ['/FI', `IMAGENAME eq ${PEAR_IMAGE_ON_WINDOWS}`, '/FO', 'CSV', '/NH'],
      // tasklist exits 0 with or without a match: only its listing tells.
      isRunning: ({ code, stdout }) => code === 0 && stdout.includes(`"${PEAR_IMAGE_ON_WINDOWS}"`),
    }
  }
  return {
    command: 'pgrep',
    args: ['-x', os === 'darwin' ? PEAR_PRODUCT_NAME : 'youtube-music'],
    isRunning: ({ code }) => code === 0,
  }
}

/** On Windows these are `.cmd` shims, which only the command shell runs. */
const SHIMMED_COMMANDS: ReadonlySet<string> = new Set(['yarn', 'pm2'])

export type CommandLine = {
  readonly file: string
  readonly args: readonly string[]
  readonly shell: boolean
}

/** `cmd.exe` quoting: the whole argument in double quotes, each quote inside it doubled. */
const quoteForCmd = (arg: string): string => `"${arg.replaceAll('"', '""')}"`

/** How to start a command: directly, or (a shim on Windows) through the shell with every argument quoted. */
export const commandLine = (os: Os, command: string, args: readonly string[]): CommandLine =>
  os === 'win32' && SHIMMED_COMMANDS.has(command)
    ? { file: command, args: args.map(quoteForCmd), shell: true }
    : { file: command, args, shell: false }
