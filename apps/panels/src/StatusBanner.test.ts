import { render, screen } from '@testing-library/svelte'
import { describe, expect, it } from 'vitest'
import StatusBanner from './StatusBanner.svelte'

describe('StatusBanner', () => {
  it('says it is connecting, without a fix yet', () => {
    render(StatusBanner, { link: 'connecting', pear: 'offline' })
    expect(screen.getByRole('status')).toHaveTextContent('Connecting to Better YouTube Music…')
    expect(screen.queryByText(/better-youtube-music restore/u)).toBeNull()
  })

  it('names the bridge or Pear when either is down, with the fix', () => {
    const { unmount } = render(StatusBanner, { link: 'closed', pear: 'online' })
    expect(screen.getByRole('status')).toHaveTextContent('Better YouTube Music is not running.')
    expect(screen.getByRole('status')).toHaveTextContent(
      'Start it with better-youtube-music restore or the Wall key.',
    )
    unmount()
    render(StatusBanner, { link: 'open', pear: 'offline' })
    expect(screen.getByRole('status')).toHaveTextContent('YouTube Music (Pear) is not running.')
  })

  it('shows nothing when all is well', () => {
    render(StatusBanner, { link: 'open', pear: 'online' })
    expect(screen.queryByRole('status')).toBeNull()
  })
})
