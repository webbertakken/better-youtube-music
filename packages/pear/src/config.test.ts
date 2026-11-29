import { describe, expect, it } from 'vitest'
import { configurePear } from './config.ts'

const WISHES = {
  clientId: 'better-youtube-music-abc',
  themePath: '/repo/assets/cinema.css',
  freshSecret: 'fresh',
}

describe('configurePear', () => {
  it('enables the API server on loopback, authorises the client and adds the theme', () => {
    const { config, changed } = configurePear(
      { url: 'https://music.youtube.com', options: { tray: false, autoUpdates: true } },
      WISHES,
    )
    expect(changed).toBe(true)
    expect(config).toEqual({
      url: 'https://music.youtube.com',
      options: {
        tray: false,
        autoUpdates: false,
        themes: ['/repo/assets/cinema.css'],
        hideMenu: true,
        hideMenuWarned: true,
      },
      plugins: {
        'api-server': {
          enabled: true,
          hostname: '127.0.0.1',
          port: 26538,
          authStrategy: 'AUTH_AT_FIRST',
          secret: 'fresh',
          authorizedClients: ['better-youtube-music-abc'],
          useHttps: false,
        },
      },
    })
  })

  it('keeps an existing secret, other clients, other themes and other plugins', () => {
    const { config } = configurePear(
      {
        options: { themes: ['/other.css', 7] },
        plugins: {
          'api-server': { secret: 'kept', authorizedClients: ['phone'], certPath: '' },
          lyrics: { enabled: true },
        },
      },
      WISHES,
    )
    expect(config['options']).toMatchObject({ themes: ['/other.css', '/repo/assets/cinema.css'] })
    expect(config['plugins']).toMatchObject({
      lyrics: { enabled: true },
      'api-server': {
        secret: 'kept',
        authorizedClients: ['phone', 'better-youtube-music-abc'],
        certPath: '',
      },
    })
  })

  it('reports no change when every wish is already in place', () => {
    const once = configurePear({}, WISHES).config
    expect(configurePear(once, WISHES).changed).toBe(false)
  })

  it('starts a fresh profile’s options from Pear’s own defaults, so its window shows (architecture.md: Pear)', () => {
    const { options } = configurePear({}, WISHES).config as { options: Record<string, unknown> }
    expect(options).toMatchObject({
      appVisible: true,
      resumeOnStart: true,
      tray: false,
      autoUpdates: false,
      hideMenu: true,
      themes: ['/repo/assets/cinema.css'],
    })
    const existing = configurePear({ options: { tray: true } }, WISHES).config as {
      options: Record<string, unknown>
    }
    expect(existing.options['appVisible']).toBeUndefined()
    expect(existing.options['tray']).toBe(true)
  })

  it('starts from an empty config when the file holds something else', () => {
    expect(configurePear([1, 2], WISHES).config['plugins']).toBeDefined()
  })
})
