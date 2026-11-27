/** Pear's API server: loopback only, its default port. */
export const PEAR_HOST = '127.0.0.1'
export const PEAR_PORT = 26538
export const PEAR_ORIGIN = `http://${PEAR_HOST}:${PEAR_PORT}`
export const PEAR_API = `${PEAR_ORIGIN}/api/v1`
export const PEAR_SOCKET_URL = `ws://${PEAR_HOST}:${PEAR_PORT}/api/v1/ws`
