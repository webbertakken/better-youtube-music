# Architecture

Four parts, each with one job.

## Pear

[Pear Desktop](https://github.com/pear-devs/pear-desktop) is the engine: an Electron wrapper around YouTube Music.
It plays, holds the Google sign-in and the queue, and shows the music video.
`~/install.sh` installs a pinned AppImage, verified against the release's sha512.

Music wall configures Pear through its `config.json` (`~/.config/YouTube Music/`), and only while Pear is stopped:
Pear rewrites that file on exit, so an edit made while it runs is lost.

- `plugins.api-server`: enabled, on `127.0.0.1:26538`, `AUTH_AT_FIRST`.
- `authorizedClients` holds the Music wall client id, so Pear issues a token without asking.
- `options.themes` holds `assets/cinema.css`, injected into every page load.
- `options.autoUpdates` is off: the version is pinned by `~/install.sh`.
- `options.hideMenu` is on: the in-app menu bar would take a strip off the top of the video.

### Client id

Pear issues a token to any caller that names an authorised client id, and its CORS allows every origin.
The client id is therefore a secret: 48 random hex characters in `~/.config/music-wall/pear-client-id`, mode 600.

### Cinema

`assets/cinema.css` makes Pear's window the video while the player page is open.
The player covers the window, letterboxed; navigation, sidebar and queue step aside.
The player bar appears on hover or focus, so browsing (the chevron) and Pear's own controls stay one gesture away.
When the player page is closed, YouTube Music looks as it always does, for browsing the library.

## Bridge

A loopback HTTP server on `127.0.0.1:26539`, run by PM2 as `music-wall-bridge`.

- Holds the Pear token; the browser never sees the client id or the token.
- Keeps one WebSocket to Pear and fans the player state out to every panel over `/ws`.
- Reads the queue on every song change and every 5 s, and pushes it only when it changed.
- Turns Pear's raw YouTube Music shapes (queue, search) into lean domain shapes (`@music-wall/contracts`).
- Serves the built panels (`apps/panels/dist`) on the same origin.
- When Pear is down it says so (`pear: offline`) and retries every 2 s; it never exits for it.
- On a 401 it fetches a new token once, then retries the call.

## Panels

A Svelte SPA; `#/queue` is the queue panel, in a Chrome app window from a dedicated profile
(`~/.config/music-wall/chrome`).
The bridge's `/api/search` remains for a song search; no panel calls it yet.

## Wall

The `music-wall` CLI (`bin/music-wall`, linked from `~/.local/bin`): see [wall.md](../006-wall/wall.md).

## Camera

mpv plays the G4 Pro's stream from UniFi Protect.
The secret is Protect's RTSPS url; the wall plays the same alias over plain RTSP on port 7447.
Ubuntu's ffmpeg (gnutls) cannot finish Protect's RTSPS handshake, and the stream never leaves the LAN.
The url goes to mpv through a mode-600 playlist file, so the alias never shows in the process list.

## Ports

| Port  | Who    | What                     |
| ----- | ------ | ------------------------ |
| 26538 | Pear   | API server and WebSocket |
| 26539 | Bridge | panels, API and `/ws`    |
