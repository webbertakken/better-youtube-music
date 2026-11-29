import type { Screen } from '@better-youtube-music/contracts'
import { type KnownScreens, resolveSettings, settingsText } from '@better-youtube-music/layout'
import type { Log } from '@better-youtube-music/log'
import type { WallState } from './wall-state.ts'

/** The connected screens are read this often: a screen plugged in or out shows in Settings within it. */
export const SCREENS_POLL_MS = 30_000

export type SettingsStoreOptions = {
  readonly state: WallState
  /** The settings file's text, or null when there is none. */
  readonly readFile: () => Promise<string | null>
  /** Writes the settings file whole (atomically, mode 600). */
  readonly writeFile: (text: string) => Promise<void>
  /** The connected screens; null when the platform cannot tell (windows placed by hand). */
  readonly listScreens: () => Promise<Screen[] | null>
  readonly log: Log
}

export type SettingsSave = { readonly ok: true } | { readonly ok: false; readonly error: string }

export type SettingsStore = {
  readonly load: () => Promise<void>
  readonly refreshScreens: () => Promise<void>
  /** Checks a change against the connected screens, then saves it; a change that breaks a rule is refused. */
  readonly save: (value: unknown) => Promise<SettingsSave>
}

const parse = (text: string | null): unknown => {
  if (text === null) return undefined
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

/** The operator's settings: stored as written, served resolved against the screens connected now. */
export const createSettingsStore = ({
  state,
  readFile,
  writeFile,
  listScreens,
  log,
}: SettingsStoreOptions): SettingsStore => {
  let stored: unknown
  let screensUnknown = false

  const knownScreens = (): KnownScreens => (screensUnknown ? null : state.screens())

  const apply = (): void => {
    const { settings, problems } = resolveSettings(stored, knownScreens())
    problems.forEach((problem) => log('settings.invalid', problem))
    state.setSettings(settings)
  }

  /** Answers whether the screens changed. */
  const readScreens = async (): Promise<boolean> => {
    const screens = await listScreens()
    if (screens === null) {
      screensUnknown = true
      return false
    }
    const changed = JSON.stringify(screens) !== JSON.stringify(state.screens())
    if (changed) {
      log('screens.changed', { screens: screens.map((each) => each.name).join(' ') })
      state.setScreens(screens)
    }
    return changed
  }

  return {
    load: async () => {
      await readScreens()
      const text = await readFile()
      stored = parse(text)
      if (stored === null) log('settings.invalid', { part: 'file', reason: 'not JSON' })
      apply()
      log('settings.loaded', { mode: state.settings().mode })
    },
    refreshScreens: async () => {
      if (await readScreens()) apply()
    },
    save: async (value) => {
      await readScreens()
      const { settings, problems } = resolveSettings(value, knownScreens())
      const [problem] = problems
      if (problem !== undefined) {
        log('settings.refused', problem)
        return { ok: false, error: `${problem.part}: ${problem.reason}` }
      }
      try {
        await writeFile(settingsText(settings))
      } catch (error) {
        log('settings.save.failed', { detail: String(error) })
        return { ok: false, error: 'the settings could not be saved' }
      }
      stored = settings
      state.setSettings(settings)
      log('settings.saved', { mode: settings.mode })
      return { ok: true }
    },
  }
}
