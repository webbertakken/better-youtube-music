import { describe, expect, it } from 'vitest'
import { SEPARATE_COLUMNS_MIN_WIDTH } from '@better-youtube-music/contracts'
import { SETTINGS } from '../test-data.ts'
import { separatesColumns } from './columns.ts'

describe('separatesColumns', () => {
  it('stands Pinned and Playing apart from 2200 px while Separate columns is on', () => {
    expect(separatesColumns(SETTINGS, SEPARATE_COLUMNS_MIN_WIDTH)).toBe(true)
    expect(separatesColumns(SETTINGS, SEPARATE_COLUMNS_MIN_WIDTH - 1)).toBe(false)
    expect(separatesColumns({ ...SETTINGS, separateColumns: false }, 5120)).toBe(false)
  })

  it('waits for the settings', () => {
    expect(separatesColumns(null, 5120)).toBe(false)
  })
})
