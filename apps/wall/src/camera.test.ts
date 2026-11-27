import { describe, expect, it } from 'vitest'
import { cameraStreamUrl } from './camera.ts'

describe('cameraStreamUrl', () => {
  it('turns Protect’s RTSPS url into the LAN RTSP stream with the same alias', () => {
    expect(cameraStreamUrl('rtsps://192.168.1.1:7441/AbCdEf0123456789?enableSrtp\n')).toBe(
      'rtsp://192.168.1.1:7447/AbCdEf0123456789',
    )
    expect(cameraStreamUrl('rtsps://unvr.local:7441/abc')).toBe('rtsp://unvr.local:7447/abc')
  })

  it('rejects anything that is not a Protect RTSPS url', () => {
    expect(cameraStreamUrl('')).toBeNull()
    expect(cameraStreamUrl('rtsp://192.168.1.1:7447/abc')).toBeNull()
    expect(cameraStreamUrl('rtsps://192.168.1.1:7441/a/b')).toBeNull()
    expect(cameraStreamUrl('https://example.com')).toBeNull()
  })
})
