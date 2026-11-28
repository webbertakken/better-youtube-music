# Wall

The wall is the left screen (`DP-2`, 2560×1440), cut in 16:9 quarters (1280×720): video and camera share the top half,
the queue panel stands under the video, and the bottom-right quarter is left free (another window, such as Discord).

| Quarter     | Window                           | Found by                                  |
| ----------- | -------------------------------- | ----------------------------------------- |
| Top left    | Pear, in cinema                  | WM class `com.github.th-ch.youtube-music` |
| Top right   | Camera (mpv, RTSPS, low latency) | title `Better YouTube Music · Camera`     |
| Bottom left | Queue panel                      | title `Better YouTube Music · Queue`      |

## Restore

`better-youtube-music restore` brings the wall to that state, whatever state it is in, and is safe to run again.

1. Configure Pear when it is stopped (see [architecture.md](../003-system-architecture/architecture.md#pear)).
   When it runs with a stale config, log that a Pear restart applies it, and carry on.
2. Start Pear with its DevTools port when it is not running, and wait (up to 30 s) for its API.
   When Pear runs without that port, fail and say to quit Pear and restore again.
3. Start `better-youtube-music-bridge` in PM2 when it is not online.
4. Open each missing panel window and the camera window; wait up to 15 s for each, Pear's included.
   The camera opens only after one frame decodes (8 s at most): mpv would otherwise show a window and quit.
5. Place every window in its quarter: unmaximised, undecorated, exact geometry.

Each step logs `[wall] <step> <outcome>`; a failed step is logged and the others still run.
The command exits non-zero when any step failed.

The camera URL is a secret in `~/.secrets/unifi-protect-g4-pro-rtsps-url`.
Without it the camera step fails with a message naming that file; the rest of the wall still restores.
When Protect refuses the stream, the step says to enable RTSP (High) for the camera in Protect and save.

## Stream Deck

Key 10 (page 0) runs `better-youtube-music restore`: icon `layout-grid`, label `Wall`, palette `apps`.
Its output goes to `~/.local/state/better-youtube-music/restore.log`.
