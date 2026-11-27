/** UniFi Protect serves each RTSPS stream (7441) unencrypted on the LAN too (7447), under the same alias. */
const PROTECT_RTSPS = /^rtsps:\/\/([^/:\s]+):7441\/([A-Za-z0-9]+)(?:\?\S*)?$/u
export const PROTECT_RTSP_PORT = 7447

/**
 * The camera stream mpv can open. Ubuntu's ffmpeg (gnutls) cannot finish Protect's RTSPS handshake,
 * so the wall plays the same stream over plain RTSP; it never leaves the LAN.
 */
export const cameraStreamUrl = (protectUrl: string): string | null => {
  const match = PROTECT_RTSPS.exec(protectUrl.trim())
  return match === null ? null : `rtsp://${match[1]}:${PROTECT_RTSP_PORT}/${match[2]}`
}
