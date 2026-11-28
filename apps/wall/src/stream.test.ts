import { describe, expect, it } from 'vitest'
import { streamUrl } from './stream.ts'

describe('streamUrl', () => {
  it('turns Protect’s RTSPS url into the LAN RTSP stream with the same alias', () => {
    expect(streamUrl('rtsps://192.168.1.1:7441/AbCdEf0123456789?enableSrtp\n')).toBe(
      'rtsp://192.168.1.1:7447/AbCdEf0123456789',
    )
    expect(streamUrl('rtsps://unvr.local:7441/abc')).toBe('rtsp://unvr.local:7447/abc')
  })

  it('rejects anything that is not a Protect RTSPS url', () => {
    expect(streamUrl('')).toBeNull()
    expect(streamUrl('rtsp://192.168.1.1:7447/abc')).toBeNull()
    expect(streamUrl('rtsps://192.168.1.1:7441/a/b')).toBeNull()
    expect(streamUrl('https://example.com')).toBeNull()
  })
})
