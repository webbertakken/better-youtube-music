# Wall

The wall is the screen space Better YouTube Music takes, by the layout in Settings
(see [layouts.md](layouts.md)): the Player, the Panel and, when turned on, the Stream.
By default it is half of the left screen (`DP-2`, 2560×1440): the Player above the Panel, each a 16:9 quarter
(1280×720), and the other half free for other windows (Discord).

| Role   | Window                              | Found by                                  |
| ------ | ----------------------------------- | ----------------------------------------- |
| Player | Pear, in cinema                     | WM class `com.github.th-ch.youtube-music` |
| Panel  | Chrome app window on `#/queue`      | title `Better YouTube Music · Queue`      |
| Stream | mpv, RTSP over the LAN, low latency | title `Better YouTube Music · Stream`     |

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
   The Stream opens only after one frame decodes (8 s at most): mpv would otherwise show a window and quit.
   A Stream that is off has its window closed.
6. Place every window: unmaximised, undecorated, exact geometry; then stack it.
   A minimised window is brought back: Cinnamon un-minimises only on activation, so it is activated and the focus
   goes straight back to the window that held it (step detail `unminimised`).
   In Cinema the Panel is stacked below the Player and a corner Stream above it; otherwise every window is normal.

Each step logs `[wall] <step> <outcome>`; a failed step is logged and the others still run.
The command exits non-zero when any step failed.

The Stream's source is a secret in `~/.secrets/unifi-protect-g4-pro-rtsps-url`.
Without it the Stream step fails with a message naming that file; the rest of the wall still restores.
When Protect refuses the stream, the step says to enable RTSP (High) for the camera in Protect and save.

## Panel

`better-youtube-music panel` asks the bridge to show or hide the Cinema Panel (`toggle-panel`; see layouts.md).
It logs `[wall] panel ok` or `[wall] panel failed` with the bridge's reason, and exits non-zero on a failure.
Super+M runs it: a Cinnamon custom shortcut (see [setup.md](../../instructions/setup.md)).

## Stream Deck

Key 10 (page 0) runs `better-youtube-music restore`: icon `layout-grid`, label `Wall`, palette `apps`.
Its output goes to `~/.local/state/better-youtube-music/restore.log`.
