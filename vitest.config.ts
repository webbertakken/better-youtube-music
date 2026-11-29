import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: [
      'apps/bridge/src/**/*.test.ts',
      'apps/wall/src/**/*.test.ts',
      'packages/*/src/**/*.test.ts',
    ],
    environment: 'node',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['apps/bridge/src/**/*.ts', 'apps/wall/src/**/*.ts', 'packages/*/src/**/*.ts'],
      // The koffi binding runs only on Windows: the Windows end-to-end check proves it, like main.ts is proven live.
      exclude: ['**/*.test.ts', '**/main.ts', '**/fixtures/**', '**/windows-user32.ts'],
      thresholds: { lines: 100, functions: 100, branches: 100, statements: 100 },
    },
  },
})
