import { describe, expect, it } from 'vitest'
import { BRIDGE_PORT } from './index.ts'

describe('BRIDGE_PORT', () => {
  it('is the port the architecture spec names, beside Pear’s 26538', () => {
    expect(BRIDGE_PORT).toBe(26539)
  })
})
