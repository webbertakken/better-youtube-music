import type { ScreenArea } from '@better-youtube-music/contracts'

/** The bridge refuses smaller areas: a panel this small is hidden or collapsed, not a place to sign in. */
export const MIN_AREA_SIDE = 200

type WindowGeometry = Pick<Window, 'screenX' | 'screenY' | 'outerHeight' | 'innerHeight'>

/**
 * Where an element sits on the X11 screen, in pixels, or `null` when it is too small to stand a window in.
 * The window's own frame (title bar, if any) is the gap between its outer and inner height.
 */
export const screenAreaOf = (
  element: Element | undefined,
  geometry: WindowGeometry,
): ScreenArea | null => {
  if (element === undefined) return null
  const box = element.getBoundingClientRect()
  const frame = Math.max(0, geometry.outerHeight - geometry.innerHeight)
  const area = {
    x: Math.round(geometry.screenX + box.left),
    y: Math.round(geometry.screenY + frame + box.top),
    width: Math.round(box.width),
    height: Math.round(box.height),
  }
  return area.width >= MIN_AREA_SIDE && area.height >= MIN_AREA_SIDE ? area : null
}
