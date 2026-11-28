import { describe, expect, it } from 'vitest'
import { createRestoreRunner } from './restore-runner.ts'

const controlled = () => {
  const finishes: ((code: number) => void)[] = []
  const start = () => new Promise<number>((resolve) => finishes.push(resolve))
  return { start, finishes }
}

describe('createRestoreRunner', () => {
  it('runs a restore and logs how it ended', async () => {
    const logs: unknown[] = []
    const runner = createRestoreRunner(
      async () => 1,
      (event, fields) => logs.push([event, fields]),
    )
    await runner.request()
    expect(logs).toEqual([
      ['restore.started', undefined],
      ['restore.failed', { code: 1 }],
    ])
  })

  it('serves requests made while one runs with exactly one more run', async () => {
    const { start, finishes } = controlled()
    const logs: string[] = []
    const runner = createRestoreRunner(start, (event) => logs.push(event))
    const first = runner.request()
    const second = runner.request()
    const third = runner.request()
    expect(finishes).toHaveLength(1)
    finishes[0]?.(0)
    await Promise.resolve()
    await Promise.resolve()
    expect(finishes).toHaveLength(2)
    finishes[1]?.(0)
    await Promise.all([first, second, third])
    expect(logs).toEqual(['restore.started', 'restore.done', 'restore.started', 'restore.done'])
    const later = runner.request()
    expect(finishes).toHaveLength(3)
    finishes[2]?.(0)
    await later
  })
})
