import koffi from 'koffi'
import type { Win32 } from './windows.ts'

/**
 * The `Win32` seam bound to user32 and kernel32 through koffi: Windows only, loaded by dynamic import. Thin glue,
 * proven on the Windows runner by `scripts/windows-desktop-e2e.ts` rather than by unit tests.
 */

const GWL_STYLE = -16
const GWL_EXSTYLE = -20
const MONITORINFOF_PRIMARY = 0x1
const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
const DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 = -4
/** Any process: the program the Panel key started cannot know the bridge's. */
const ASFW_ANY = 0xffffffff
const TITLE_CHARS = 512
const PATH_CHARS = 1024

export const loadWin32 = (): Win32 => {
  const user32 = koffi.load('user32.dll')
  const kernel32 = koffi.load('kernel32.dll')

  const RECT = koffi.struct('RECT', { left: 'long', top: 'long', right: 'long', bottom: 'long' })
  // Types named in the declarations below are registered by name.
  koffi.struct('POINT', { x: 'long', y: 'long' })
  const MONITORINFOEXW = koffi.struct('MONITORINFOEXW', {
    cbSize: 'uint32',
    rcMonitor: RECT,
    rcWork: RECT,
    dwFlags: 'uint32',
    szDevice: koffi.array('char16_t', 32, 'String'),
  })
  koffi.proto('bool __stdcall MonitorEnumProc(intptr monitor, intptr dc, RECT *clip, intptr data)')
  koffi.proto('bool __stdcall EnumWindowsProc(intptr hwnd, intptr data)')

  const SetProcessDpiAwarenessContext = user32.func(
    'bool __stdcall SetProcessDpiAwarenessContext(intptr context)',
  )
  const EnumDisplayMonitors = user32.func(
    'bool __stdcall EnumDisplayMonitors(intptr dc, RECT *clip, MonitorEnumProc *callback, intptr data)',
  )
  const GetMonitorInfoW = user32.func(
    'bool __stdcall GetMonitorInfoW(intptr monitor, _Inout_ MONITORINFOEXW *info)',
  )
  const EnumWindows = user32.func(
    'bool __stdcall EnumWindows(EnumWindowsProc *callback, intptr data)',
  )
  const IsWindowVisible = user32.func('bool __stdcall IsWindowVisible(intptr hwnd)')
  const GetWindowTextW = user32.func(
    'int __stdcall GetWindowTextW(intptr hwnd, _Out_ char16_t *text, int chars)',
  )
  const GetWindowThreadProcessId = user32.func(
    'uint32 __stdcall GetWindowThreadProcessId(intptr hwnd, _Out_ uint32 *pid)',
  )
  const OpenProcess = kernel32.func(
    'intptr __stdcall OpenProcess(uint32 access, bool inherit, uint32 pid)',
  )
  const QueryFullProcessImageNameW = kernel32.func(
    'bool __stdcall QueryFullProcessImageNameW(intptr process, uint32 flags, _Out_ char16_t *path, _Inout_ uint32 *chars)',
  )
  const CloseHandle = kernel32.func('bool __stdcall CloseHandle(intptr handle)')
  const GetWindowLongPtrW = user32.func(
    'intptr __stdcall GetWindowLongPtrW(intptr hwnd, int index)',
  )
  const SetWindowLongPtrW = user32.func(
    'intptr __stdcall SetWindowLongPtrW(intptr hwnd, int index, intptr value)',
  )
  const IsIconic = user32.func('bool __stdcall IsIconic(intptr hwnd)')
  const IsZoomed = user32.func('bool __stdcall IsZoomed(intptr hwnd)')
  const ShowWindow = user32.func('bool __stdcall ShowWindow(intptr hwnd, int command)')
  const SetWindowPos = user32.func(
    'bool __stdcall SetWindowPos(intptr hwnd, intptr after, int x, int y, int width, int height, uint32 flags)',
  )
  const GetForegroundWindow = user32.func('intptr __stdcall GetForegroundWindow()')
  const SetForegroundWindow = user32.func('bool __stdcall SetForegroundWindow(intptr hwnd)')
  const GetCursorPos = user32.func('bool __stdcall GetCursorPos(_Out_ POINT *point)')
  const AllowSetForegroundWindow = user32.func(
    'bool __stdcall AllowSetForegroundWindow(uint32 pid)',
  )
  const GetWindowRect = user32.func('bool __stdcall GetWindowRect(intptr hwnd, _Out_ RECT *rect)')

  // Physical pixels everywhere, as the monitors and Settings count them.
  SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2)

  type Rect = { left: number; top: number; right: number; bottom: number }
  const areaOf = ({ left, top, right, bottom }: Rect) => ({
    x: left,
    y: top,
    width: right - left,
    height: bottom - top,
  })

  const processImage = (hwnd: number): string | null => {
    const pid = [0]
    GetWindowThreadProcessId(hwnd, pid)
    const process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid[0]) as number
    if (process === 0) return null
    try {
      const path = Buffer.alloc(PATH_CHARS * 2)
      const chars = [PATH_CHARS]
      if (!QueryFullProcessImageNameW(process, 0, path, chars)) return null
      return koffi.decode(path, 'char16_t', chars[0] ?? 0) as string
    } finally {
      CloseHandle(process)
    }
  }

  return {
    monitors: () => {
      const handles: number[] = []
      EnumDisplayMonitors(0, null, (monitor: number) => handles.push(monitor) > 0, 0)
      return handles.map((monitor) => {
        const info = {
          cbSize: koffi.sizeof(MONITORINFOEXW),
          rcMonitor: {},
          rcWork: {},
          dwFlags: 0,
          szDevice: '',
        }
        GetMonitorInfoW(monitor, info)
        const area = areaOf(info.rcMonitor as Rect)
        return {
          ...area,
          device: info.szDevice,
          primary: (info.dwFlags & MONITORINFOF_PRIMARY) !== 0,
        }
      })
    },
    topWindows: () => {
      const handles: number[] = []
      EnumWindows((hwnd: number) => handles.push(hwnd) > 0, 0)
      return handles
    },
    isVisible: (hwnd) => IsWindowVisible(hwnd) as boolean,
    title: (hwnd) => {
      const text = Buffer.alloc(TITLE_CHARS * 2)
      const chars = GetWindowTextW(hwnd, text, TITLE_CHARS) as number
      return koffi.decode(text, 'char16_t', chars) as string
    },
    processImage,
    style: (hwnd) => Number(GetWindowLongPtrW(hwnd, GWL_STYLE)) >>> 0,
    setStyle: (hwnd, style) => void SetWindowLongPtrW(hwnd, GWL_STYLE, style >>> 0),
    exStyle: (hwnd) => Number(GetWindowLongPtrW(hwnd, GWL_EXSTYLE)) >>> 0,
    isIconic: (hwnd) => IsIconic(hwnd) as boolean,
    isZoomed: (hwnd) => IsZoomed(hwnd) as boolean,
    showWindow: (hwnd, command) => ShowWindow(hwnd, command) as boolean,
    setWindowPos: (hwnd, after, x, y, width, height, flags) =>
      SetWindowPos(hwnd, after, x, y, width, height, flags) as boolean,
    foreground: () => Number(GetForegroundWindow()),
    setForeground: (hwnd) => SetForegroundWindow(hwnd) as boolean,
    cursor: () => {
      const point = { x: 0, y: 0 }
      return GetCursorPos(point) ? { x: point.x, y: point.y } : null
    },
    allowForegroundToAny: () => AllowSetForegroundWindow(ASFW_ANY) as boolean,
    windowRect: (hwnd) => {
      const rect = { left: 0, top: 0, right: 0, bottom: 0 }
      return GetWindowRect(hwnd, rect) ? areaOf(rect) : null
    },
  }
}
