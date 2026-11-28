import { SEPARATE_COLUMNS_MIN_WIDTH, type Settings } from '@better-youtube-music/contracts'

/** Whether Pinned and Playing stand as their own columns: a Panel this wide, with "Separate columns" on. */
export const separatesColumns = (settings: Settings | null, width: number): boolean =>
  settings !== null && settings.separateColumns && width >= SEPARATE_COLUMNS_MIN_WIDTH
