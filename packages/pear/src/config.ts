import { type Json, asArray, asString } from './json.ts'
import { PEAR_HOST, PEAR_PORT } from './constants.ts'

export type PearWishes = {
  /** The secret client id Pear issues tokens to without asking. */
  readonly clientId: string
  /** Absolute path of the cinema stylesheet Pear injects into every page. */
  readonly themePath: string
  /** Used only when Pear has no signing secret yet. */
  readonly freshSecret: string
}

export type ConfiguredPear = {
  readonly config: Record<string, Json>
  readonly changed: boolean
}

const record = (value: Json): Record<string, Json> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? { ...value } : {}

const unique = (values: readonly string[]): string[] => [...new Set(values)]

const strings = (value: Json): string[] =>
  asArray(value).filter((item): item is string => typeof item === 'string')

/**
 * Pear's own option defaults (pear-desktop 3.12.1, `src/config/defaults.ts`). Its store fills in only missing
 * top-level keys, so a config that holds `options` gets none of these: a fresh profile starts from them.
 */
export const PEAR_OPTION_DEFAULTS: Readonly<Record<string, Json>> = {
  tray: false,
  appVisible: true,
  autoUpdates: true,
  alwaysOnTop: false,
  hideMenu: false,
  hideMenuWarned: false,
  startAtLogin: false,
  disableHardwareAcceleration: false,
  removeUpgradeButton: false,
  restartOnConfigChanges: false,
  trayClickPlayPause: false,
  autoResetAppCache: false,
  resumeOnStart: true,
  likeButtons: '',
  swapLikeButtonsOrder: false,
  proxy: '',
  startingPage: '',
  overrideUserAgent: false,
  usePodcastParticipantAsArtist: false,
  themes: [],
}

/**
 * Pear's `config.json` with Better YouTube Music's wishes applied: the API server on loopback with our
 * client authorised, the cinema theme, and no self-updates. Everything else is left as it was.
 */
export const configurePear = (current: Json, wishes: PearWishes): ConfiguredPear => {
  const config = record(current)
  const plugins = record(config['plugins'])
  const apiServer = record(plugins['api-server'])
  const options =
    config['options'] === undefined ? { ...PEAR_OPTION_DEFAULTS } : record(config['options'])

  const nextApiServer = {
    ...apiServer,
    enabled: true,
    hostname: PEAR_HOST,
    port: PEAR_PORT,
    authStrategy: 'AUTH_AT_FIRST',
    secret: asString(apiServer['secret']) ?? wishes.freshSecret,
    authorizedClients: unique([...strings(apiServer['authorizedClients']), wishes.clientId]),
    useHttps: false,
  }
  const nextOptions = {
    ...options,
    themes: unique([...strings(options['themes']), wishes.themePath]),
    autoUpdates: false,
    // The in-app menu bar would take a strip off the top of the video.
    hideMenu: true,
    hideMenuWarned: true,
  }
  const next = {
    ...config,
    options: nextOptions,
    plugins: { ...plugins, 'api-server': nextApiServer },
  }
  // Spreads keep every existing key where it was, so equal text means an equal config.
  return { config: next, changed: JSON.stringify(next) !== JSON.stringify(current) }
}
