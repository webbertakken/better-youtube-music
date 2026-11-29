# Better YouTube Music

A calm, glanceable wall for YouTube Music: the music video edge to edge, and one panel beside it to
browse, queue, read about what plays and sing along.

It keeps all of YouTube Music (Premium, mixes, radio, your library) and changes only how it is shown.
[Pear Desktop](https://github.com/pear-devs/pear-desktop) plays; Better YouTube Music places it and builds the panel.

![Playing now: the song's cover, its story, its album and its artist](docs/images/playing-now.png)

_Every screenshot shows an invented library: the artists, songs, lyrics and covers are made up
(`scripts/readme-screenshots.ts`)._

## Features

### Sing along

Timed lyrics from [LRCLIB](https://lrclib.net) sweep word by word, karaoke-like; the current line stays centred and
pressing a line seeks to it. Untimed lyrics come from YouTube Music itself.

![Karaoke lyrics, the current line swept in magenta](docs/images/lyrics.png)

### Your whole library, one press away

- **Browse** your playlists, artists and albums, sorted A to Z, Z to A, by recently saved or by most songs.
- **Contents** shows what you pick: **Play**, **Mix** (YouTube Music's own radio of it), **Pin** and **Hide**.
- **Playing** is the queue and what YouTube Music will autoplay after it, the current song always in view.
- **Names are links**: press any artist or album name, anywhere, to open it.

![A playlist open beside Browse, with Play, Mix, Pin and Hide](docs/images/playlist.png)

### Artist pages

Every artist opens as their page, in three views:

- **Mine**: your songs by them, your playlists by, named after or holding them, and your saved albums.
- **All**: all their albums (never singles), newest first, then their top songs.
- **About**: who they are, and the artists fans might also like.

![An artist page: albums newest first, then top songs](docs/images/artist.png)

### Search everything

One field searches what you saved (playlists, artists, albums, pins, the queue) at once, then all of YouTube Music.
Play a song, queue it next, or open an artist, album or playlist.

![Search results over the columns](docs/images/search.png)

### Hide what isn't music

YouTube mixes its own videos and playlists into YouTube Music. Hide them from the panel without touching your
account; what you hide syncs to any machine through a private GitHub gist.

### Your screens, your layout

- **Half screen** (default): the video above the panel, a 16:9 quarter each, on any side of any screen; an
  ultrawide is halved as its 16:9 area.
- **Whole screen (Cinema)**: the video fills a screen, and the panel rises over its bottom half on Super+M
  (Ctrl+Alt+M on Windows) or when the pointer rests at the bottom edge, then steps back after a while.
- **Multi-screen**: the video on one screen, the panel on another.

The panel never takes your keyboard focus unless you ask it to.

![Settings: every screen on one desk map, a press picks a half](docs/images/settings.png)

## How it works

- **Pear Desktop** plays YouTube Music and holds your Google sign-in; it runs with its API server and a
  loopback-only DevTools port.
- **The bridge** (`apps/bridge`, Node) talks to Pear's API and to YouTube Music's own page, turns its answers into
  lean shapes, and serves the panel over HTTP and a WebSocket on `127.0.0.1:26539`. Nothing listens beyond loopback.
- **The panel** (`apps/panels`, Svelte) runs in a Chrome app window.
- **The wall command** (`better-youtube-music`) places every window by your layout with `wmctrl` and `xdotool`.

The specs are in [docs/](docs/README.md).

## Platforms

| Platform       | Gets                                                   |
| -------------- | ------------------------------------------------------ |
| Linux, X11     | Everything: layouts, Cinema's Panel on demand, Super+M |
| Windows        | Everything, with Ctrl+Alt+M for the Panel              |
| macOS          | The core; windows placed by hand                       |
| Linux, Wayland | The core; windows placed by hand                       |

The core is Pear, the bridge, the panel and `restore` starting what is missing; where windows are placed by hand,
you move the video and the panel where you like.
Pear and Chrome are found where their installers put them; `BETTER_YOUTUBE_MUSIC_PEAR` and
`BETTER_YOUTUBE_MUSIC_CHROME` name them outright.

## Requirements

- Linux on X11 for everything (built on Linux Mint, Cinnamon), with `wmctrl`, `xdotool`, `xprop` and `xrandr`
- [Pear Desktop](https://github.com/pear-devs/pear-desktop), as `~/.local/bin/pear-desktop`
- Google Chrome
- [mise](https://mise.jdx.dev) (Node, Yarn and PM2 come from `mise.toml`)

## Set up

```sh
git clone https://github.com/webbertakken/better-youtube-music.git
cd better-youtube-music
mise install && yarn install && yarn build
ln -sfn "$PWD/bin/better-youtube-music" ~/.local/bin/better-youtube-music
better-youtube-music restore
```

`restore` configures Pear (while it is stopped), starts it and the bridge, opens the panel and puts every window in
its place. It is safe to run any time; bind it to a key. Sign in to Google once in Pear's window.

In Cinema, `better-youtube-music panel` shows or hides the panel; bind it to Super+M (on Windows, `restore` adds
a Start-menu shortcut with Ctrl+Alt+M).

To sync what you hide, put a GitHub token with only the `gist` scope in `~/.secrets/github-gist-api-token`
(mode 600). Without it, hiding works on this machine alone.

### Windows

Install [Pear Desktop](https://github.com/pear-devs/pear-desktop/releases) with its per-user installer, Google
Chrome and [mise](https://mise.jdx.dev), then in PowerShell:

```powershell
git clone https://github.com/webbertakken/better-youtube-music.git
cd better-youtube-music
mise install; yarn install; yarn build
.\bin\better-youtube-music.cmd restore
```

Windows is supported on a best-effort basis: CI runs `restore` and the Panel key on a fresh Windows runner, and
issues from Windows users are welcome.

Pear's config goes to `%APPDATA%\YouTube Music`, Better YouTube Music's to `%APPDATA%\better-youtube-music`, the
gist token to `%USERPROFILE%\.secrets\github-gist-api-token`.

More in [docs/instructions/setup.md](docs/instructions/setup.md).

## Develop

```sh
yarn build            # the panel, served by the bridge
yarn test             # bridge, wall and packages
yarn coverage         # every workspace at 100%
yarn lint && yarn typecheck && yarn format:check
yarn workspace @better-youtube-music/panels dev   # the panel on :26540, proxied to the bridge
node scripts/readme-screenshots.ts                 # these screenshots, from the invented library
```

## Licence

[MIT](LICENSE). Copyright © 2026-present Webber Takken
