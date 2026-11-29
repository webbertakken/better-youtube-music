export {
  type CommandResult,
  type ControlledDesktop,
  type Desktop,
  type ManualDesktop,
  MANUAL_DESKTOP,
  type Point,
  type Run,
  type Stacking,
  type WindowRole,
} from './port.ts'
export { type DesktopEnvironment, selectDesktop } from './select.ts'
export { parseScreens } from './screens.ts'
export { type Win32, type Win32Monitor, createWindowsDesktop } from './windows.ts'
export { createX11Desktop } from './x11.ts'
