# Restart Pear

Pear plays the operator's music: ask before restarting it, and put back what was playing.

1. Note the focused window: `DISPLAY=:0 xdotool getactivewindow`.
2. Through DevTools (`127.0.0.1:26541`), read `#movie_player`: `getVideoData().video_id`, the `list` of the page url,
   `getCurrentTime()`, `getPlayerState()` (1 is playing), `getVolume()` and `isMuted()`.
3. Read the time again just before quitting, then quit Pear gracefully: `pkill -TERM -x youtube-music`.
   It rewrites its `config.json` on exit; wait until `pgrep -x youtube-music` finds nothing.
4. Run `better-youtube-music restore`; it configures Pear while stopped, starts it and places the windows.
5. Give focus back to the noted window: `wmctrl -i -a <id as 0x%08x>`.
6. Play the noted song within its list: a `yt-navigate` event on `ytmusic-app` with a `watchEndpoint`
   (`videoId`, `playlistId`), as `playScript` in `packages/pear/src/page-scripts.ts` does.
7. Once `getVideoData().video_id` is that song, `seekTo(<time>, true)`; leave it paused if it was paused.
8. Check the volume and mute state match what was noted.
