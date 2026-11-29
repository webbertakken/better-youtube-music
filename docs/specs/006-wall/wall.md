# Wall

The wall is the screen space Better YouTube Music takes, by the layout in Settings
(see [layouts.md](layouts.md)): the Player and the Panel.
By default it is half of the left screen (`DP-2`, 2560×1440): the Player above the Panel, each a 16:9 quarter
(1280×720), and the other half free for other windows (Discord).

| Role   | Window                         | Found by                                  |
| ------ | ------------------------------ | ----------------------------------------- |
| Player | Pear, in cinema                | WM class `com.github.th-ch.youtube-music` |
| Panel  | Chrome app window on `#/queue` | title `Better YouTube Music · Queue`      |

## Restore

`better-youtube-music restore` brings the wall to that state, whatever state it is in, and is safe to run again.

1. Configure Pear when it is stopped (see [architecture.md](../003-system-architecture/architecture.md#pear)).
   When it runs with a stale config, log that a Pear restart applies it, and carry on.
2. Start Pear with its DevTools port when it is not running, and wait (up to 30 s) for its API.
   When Pear runs without that port, fail and say to quit Pear and restore again.
3. Start `better-youtube-music-bridge` in PM2 when it is not online.
4. Read the settings and the connected screens, and arrange the roles (`layout`, with the mode).
   A setting part that does not hold falls back alone and is logged (`settings.invalid`).
5. Open each missing window; wait up to 15 s for each, Pear's included.
6. Place every window: unmaximised, undecorated, exact geometry; then stack it.
   A minimised window is brought back: Cinnamon un-minimises only on activation, so it is activated and the focus
   goes straight back to the window that held it (step detail `unminimised`).
   In Cinema the Panel is stacked below the Player; otherwise every window is normal.

Where windows are placed by hand (the `manual` desktop port), steps 4 to 6 become one: open the Panel when no Panel
is connected to the bridge, and place nothing (`layout ok`, detail `placed by hand`).
The programs and folders are the platform's (see
[architecture.md](../003-system-architecture/architecture.md#platforms)).

Each step logs `[wall] <step> <outcome>`; a failed step is logged and the others still run.
The command exits non-zero when any step failed.

## Panel

`better-youtube-music panel` asks the bridge to show or hide the Cinema Panel (`toggle-panel`; see layouts.md).
It logs `[wall] panel ok` or `[wall] panel failed` with the bridge's reason, and exits non-zero on a failure.
The Panel key runs it: Super+M on Linux, a Cinnamon custom shortcut (see [setup.md](../../instructions/setup.md));
Ctrl+Alt+M on Windows, where Windows keeps Win+M ("minimise all") and every Windows-key shortcut for itself.
On Windows, `restore` keeps a Start-menu shortcut, "Better YouTube Music panel", with that hotkey: it runs the
launcher (`bin\better-youtube-music.cmd panel`) in a minimised window (step `shortcut`, detail `present` or
`created`); a shortcut that differs is written again.
Windows lets only the program that received the last key press take the foreground, so `panel` first lends that
right to any program (`AllowSetForegroundWindow`), then asks the bridge; on Linux lending is nothing.

## Stream Deck

Key 10 (page 0) runs `better-youtube-music restore`: icon `layout-grid`, label `Wall`, palette `apps`.
Its output goes to `~/.local/state/better-youtube-music/restore.log`.
