# Architecture

Four parts, each with one job: Pear, the bridge, the panels and the wall command.
What differs per operating system is in [Platforms](#platforms); `<config>` and `<pear-config>` are its folders.

## Pear

[Pear Desktop](https://github.com/pear-devs/pear-desktop) is the engine: an Electron wrapper around YouTube Music.
It plays, holds the Google sign-in and the queue, and shows the music video.
On Linux, `~/install.sh` installs a pinned AppImage, verified against the release's sha512; on Windows, Pear's
per-user installer (CI installs its pinned app archive in the same place, digest-checked).

Better YouTube Music configures Pear through its `config.json` (in `<pear-config>`), and only while Pear is
stopped:
Pear rewrites that file on exit, so an edit made while it runs is lost.

- `plugins.api-server`: enabled, on `127.0.0.1:26538`, `AUTH_AT_FIRST`.
- `authorizedClients` holds the Better YouTube Music client id, so Pear issues a token without asking.
- `options.themes` holds `assets/cinema.css`, injected into every page load.
- `options.autoUpdates` is off: the version is pinned by `~/install.sh`.
- `options.hideMenu` is on: the in-app menu bar would take a strip off the top of the video.
- A config without `options` (a fresh profile) gets Pear's own option defaults first (`PEAR_OPTION_DEFAULTS`, from
  Pear 3.12.1): Pear's store fills in only missing top-level keys, so a partial `options` would leave `appVisible`
  unset, and Pear would never show its window. An existing `options` keeps every key it has.

### Client id

Pear issues a token to any caller that names an authorised client id, and its CORS allows every origin.
The client id is therefore a secret: 48 random hex characters in `<config>/pear-client-id`,
mode 600.

### Cinema

`assets/cinema.css` makes Pear's window the video while the player page is open.
The player covers the window, letterboxed; navigation, sidebar and queue step aside.
The player bar appears while the pointer is anywhere over the video (as YouTube Music shows its full screen button),
over the bar, or on keyboard focus, so browsing (the chevron) and Pear's own controls stay one gesture away.
YouTube Music serves either page: its bar is `ytmusic-player-bar`, or `ytmusic-miniplayer` over
`#player-bar-background`; the theme lifts and reveals both, or the video would cover the newer one.
When the player page is closed, YouTube Music looks as it always does, for browsing the library.

### DevTools port

Pear's API has no library, no way to start a playlist and no autoplay list; YouTube Music's own page has all three.
Pear is started with Chromium's DevTools on `127.0.0.1:26541` (`--remote-debugging-port`), and the bridge
evaluates fixed scripts in the page (`packages/pear/src/page-scripts.ts`):

- the library, through the page's network manager, which carries the account's credentials: three shelves,
  `FEmusic_liked_playlists`, `FEmusic_library_corpus_track_artists` and `FEmusic_liked_albums`,
  each with its continuation pages (at most 20), paged by the bridge, in "Recently saved" order (below);
- a collection's contents: its browse page (`VL…` a playlist, `MPLAUC…` an artist's songs in the library,
  `UC…` an artist's page, `MPREb_…` an album), then only its track shelf's continuations (at most 20 pages), never
  the suggestions after it; an artist's page is read as the playlist of all their songs that its top songs link to,
  each song subtitled with its album, played within that playlist;
- an artist's discography: their Albums shelf's own browse (`MPADUC…` with its `params`), then its continuation
  pages (at most 20, 100 albums a page);
- the autoplay items: the page's queue state, `automixItems`;
- a song's watch page (`/next`), read only: what it names as the song's artist, album and year;
- playing: a `yt-navigate` to a watch endpoint, as a click does: a list, a song within a list, or a song;
- signing in: following YouTube Music's own `ServiceLogin` link.

The page may also be on `accounts.google.com` or `www.youtube.com` while the operator signs in.

The only values ever spliced into a script are validated browse, playlist and video ids, a discography's `params`
and continuation tokens, JSON-encoded.
Each shelf names its order and offers the others in a sort menu ("Recently saved" first); reading an order's reload
continuation answers in that order and also saves it as the operator's YouTube Music preference, seconds later.
So the bridge reads "Recently saved" (unless the shelf answers in it already), then reads the order the shelf
answered in, which saves that one back: the operator's preference ends as it was (`library.sort.restored`).
The bridge opens only a socket on Pear's own loopback port, whatever the target list says.
Trust: any program the operator runs can drive the signed-in Pear through that port; nothing off this machine can.

## Bridge

A loopback HTTP server on `127.0.0.1:26539`, run by PM2 as `better-youtube-music-bridge`.

- Holds the Pear token; the browser never sees the client id or the token.
- Keeps one WebSocket to Pear and fans the player state out to every panel over `/ws`.
- Reads the queue on every song change and every 5 s, and pushes it only when it changed.
- Turns Pear's raw YouTube Music shapes (queue, library, collections, search) into lean domain shapes
  (`@better-youtube-music/contracts`).
- Serves the built panels (`apps/panels/dist`) on the same origin.
- Moves Pear's window for a sign-in (the desktop port), and runs `restore` after it.
- Reads the library when Pear comes online and every 10 min, one read at a time (a refresh meanwhile joins it);
  `signed-out` and `unavailable` are states, not errors; a failing artists or albums shelf keeps its last list.
- Answers `GET /api/collection?browseId=` with a collection's contents (`@better-youtube-music/contracts`
  `CollectionContents`, with its page's header: title, subtitle, names and artwork);
  the id is validated (400), a failed read is a 503 with its reason. Reads are cached 60 s (at most 32 collections),
  and overlapping reads of one collection are one read. Contents are not shared state: only the asking panel sees them.
- Answers `GET /api/artist?browseId=` with an artist's page (`ArtistPage`): the header (`ArtistAbout`), all their
  songs (the collection read of the same id), their albums and the artists "Fans might also like".
  The albums are the Albums shelf's discography when it has a "More", else the shelf; YouTube Music's order
  sorted by year, newest first, stably. Shelves are told apart by their titles, as YouTube Music writes them in the
  account's language (English). The id is validated (`UC…`, 400); a failed page is a 503 with its reason;
  failed songs or discography pages only leave those out (`artist.songs.failed`, `artist.albums.failed`).
  Cached 60 s (at most 32 artists); overlapping reads of one artist are one read.
- Keeps an index of which artists each library playlist holds (`playlist-index.ts`): after every library read, it
  reads the playlists read longer than an hour ago, and new ones, one at a time, uncached, as a collection read
  does (at most 20 pages); a removed playlist drops out, a failed read keeps its last answer
  (`playlist-index.done`, `playlist-index.failed`). Its artists are the artist pages its tracks name.
  `GET /api/artist/playlists?browseId=UC…` answers the playlists holding that artist (`ArtistPlaylists`) and how
  far the index has come (default: an hour between reads of a playlist).
- Every row, track and queue item names the artists and albums YouTube Music links in its text (`NameLink`):
  runs whose browse endpoint is an artist page (`UC…`) or an album (`MPREb_…`) of that page type.
- Answers `GET /api/now-playing?videoId=` with what YouTube Music tells about a song (`SongAbout`): its watch page
  (`/next`) names the artist, the album (a video names it through its song counterpart), the year and a video's
  counts; the album's and the artist's pages add their descriptions, cover and audience. The id is validated (400);
  a failed watch page is a 503; a failed album or artist page only leaves that part out. Cached 10 min (32 songs).
  The song's own story is Wikipedia's: Wikidata's search for the title, an item that is a song, single or musical
  work, performed by the artist, with an English article; then that article's introduction, ending with its source
  and licence (CC BY-SA 4.0).
- Answers `GET /api/lyrics?videoId=` (`Lyrics`), timed lines first: LRCLIB's synced lyrics (`lrclib.net`, LRC);
  then untimed: the watch page's Lyrics tab (`MPLYt_…`), else LRCLIB's plain lyrics; 404 when nothing has them.
  LRCLIB's recording is the one of the same album and within 3 s of the length, a synced one first.
  YouTube Music's web client answers its Lyrics tab untimed; its Android client answers each line's `cueRange`
  only now and then (an experiment), so it is no source.
- Reads the play position from YouTube Music's page every second (`video.currentTime`, to the millisecond):
  Pear's own position is whole seconds, and its socket sends none while its song info stalls.
- Calls Wikidata, Wikipedia and LRCLIB with a named User-Agent, 6 s at most each. What leaves the machine: the title
  and artists of the song playing (and its album and length, to LRCLIB). Nothing about the account.
- Answers `GET /api/search?q=` with YouTube Music's songs and videos and its artists, albums and playlists
  (`SearchResults`); profiles, podcasts and episodes are left out.
- Reads YouTube Music's Auto-play setting with the autoplay items (`queue.autoplay` in the page's queue state) into
  the queue (`autoplayEnabled`, null when the page does not say), and carries `set-autoplay` by pressing the
  page's own Auto-play switch (`#automix`) only when it differs, as a click does; no switch is a 503 ("YouTube
  Music shows no Auto-play switch: open the player in Pear"), a switch that did not change too; the queue is read
  again at once.
- Carries `play-collection`, `play-track`, `play-song` (a search's song, alone) and `play-mix` through the page:
  a playlist plays by its own id, an album or an artist by the list its page names; a track plays within that list,
  and only a track the collection holds; a mix is the collection header menu's item with the mix icon ("Start mix",
  a `watchPlaylistEndpoint`), found by its icon whatever the account's language.
- Logs `library.capped` or `collection.capped` when a page cap leaves pages unread.
- Keeps the pins (playlists, artists and albums, by browse id) in `<config>/pins.json` (mode 600,
  at most 24): `pin-collection` carries the collection as the panel listed it, validated as a stored pin is (its
  kind agrees with its id, words at most 300 characters, artwork an https url); the library's own listing wins when it
  holds it, and refreshes the pins' titles; a pin in the playlist-only format (`playlistId`) loads as one.
- Keeps the operator's layout (`Settings`) in `<config>/settings.json` (mode 600, written
  atomically), resolved against the connected screens (the desktop port's, read at start, every 30 s and before
  a change); both are on `/ws`. `set-settings` refuses a change that breaks a rule (400, with the reason), saves it
  and asks for a restore.
- Keeps what is hidden from music (playlists by browse id, songs and videos by video id, each with its title) in
  a private GitHub gist, "Better YouTube Music", file `hidden.json`, so it follows the operator to any machine;
  `<config>/hidden.json` (mode 600) mirrors it, with the gist's id and the changes not yet
  synced. It reads the gist at start and every 5 min (default); `hide` and `show` change the mirror at once, then
  read the gist, apply the change and write it back, so changes from elsewhere are kept. A failed sync keeps the
  change and tries again on the next read (`hidden.synced`, `hidden.sync.failed`). The token is
  `~/.secrets/github-gist-api-token` (the gist scope only); without it hiding works on this machine alone
  (`hidden.sync.off`). The gist is found by its description, else created, private. `hidden` is on `/ws`;
  `hide-item` and `show-item` carry the changes.
- Runs `better-youtube-music restore` one at a time: requests made while one runs are served by one more run after
  it (`restore.started`, `restore.done`, `restore.failed`).
- In Cinema, holds the Panel's place over the Player (`apps/bridge/src/cinema-panel.ts`): it reads the pointer every
  150 ms (never moving it) and shows the Panel without focus once the pointer rests on
  the Player's bottom edge; `toggle-panel` shows it with focus or hides it, giving the focus back; `hide-panel`
  (the page's idle count) hides it unless the pointer is over it (409). Every 2 s it reads the Panel's stacking,
  the desktop being the truth, into `panel-visibility` on `/ws` (`always` outside Cinema). Logs `panel.shown`,
  `panel.hidden`, `panel.refused`.
- When Pear is down it says so (`pear: offline`) and retries every 2 s; it never exits for it.
- On a 401 it fetches a new token once, then retries the call.

## Panels

A Svelte SPA; `#/queue` is the queue panel, in a Chrome app window from a dedicated profile
(`<config>/chrome`).
In Cinema the page counts its own idle time (8 s without a pointer move, press, key or wheel, never while the
pointer is inside it or the search results are open) and then sends `hide-panel`.

## Wall

The `better-youtube-music` CLI (`bin/better-youtube-music`, linked from `~/.local/bin` on Linux;
`bin\better-youtube-music.cmd` on Windows): `restore` and `panel`; see [wall.md](../006-wall/wall.md).
Windows are found, placed, stacked and focused through the desktop port; where each role goes is
`@better-youtube-music/layout` (`arrange`).

## Platforms

What differs per operating system lives in two places: `@better-youtube-music/platform` (folders and programs) and
`@better-youtube-music/desktop` (the desktop port). Everything else is the same code on every platform.

### Folders

| Folder          | Linux                                | Windows                  | macOS                           |
| --------------- | ------------------------------------ | ------------------------ | ------------------------------- |
| app data        | `$XDG_CONFIG_HOME`, else `~/.config` | `%APPDATA%`              | `~/Library/Application Support` |
| `<config>`      | app data `/better-youtube-music`     | the same                 | the same                        |
| `<pear-config>` | app data `/YouTube Music`            | the same                 | the same                        |
| secrets         | `~/.secrets`                         | `%USERPROFILE%\.secrets` | `~/.secrets`                    |

- App data is Electron's `appData`, so `<pear-config>` is where Pear keeps its `config.json` (its `productName` is
  "YouTube Music"); `%APPDATA%` falls back to `~/AppData/Roaming` (default).
- Secrets stay in `~/.secrets` on every platform (default), as the operator's other credentials do.

### Programs

Each program is the first of its candidates that exists; an environment variable names it outright.

- Pear (`BETTER_YOUTUBE_MUSIC_PEAR`): `~/.local/bin/pear-desktop` on Linux;
  `%LOCALAPPDATA%\Programs\youtube-music\YouTube Music.exe` on Windows;
  `/Applications/YouTube Music.app/Contents/MacOS/YouTube Music` on macOS.
- Chrome (`BETTER_YOUTUBE_MUSIC_CHROME`): `google-chrome` on the `PATH` on Linux;
  `Google\Chrome\Application\chrome.exe` under `%LOCALAPPDATA%`, `%PROGRAMFILES%`, then `%PROGRAMFILES(X86)%` on
  Windows; `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome` on macOS.

- The candidates are each installer's default (Pear's per-user installer; Chrome's, as Playwright finds it) (default).
- Programs are named only by the environment, never by Settings: the Panel cannot make the bridge run a program.
- None found: `restore` fails that step and names the variable.
- Whether Pear runs is asked of the process list: `pgrep -x youtube-music` on Linux, `pgrep -x "YouTube Music"` on
  macOS, `tasklist` for `YouTube Music.exe` on Windows.
- On Windows, `yarn` and `pm2` are `.cmd` shims: they run through the command shell, each argument quoted.
- The bridge runs `restore` as the wall's own script under its own Node, not through `bin/`, so it runs anywhere.

### Desktop port

A platform either controls windows, or leaves them to the operator (`manual`):

- **Controlled**: lists the screens (name, size, position, primary); finds the Player's window (Pear's process or
  class) and the Panel's (its title); places a window (unmaximised, undecorated, exact); stacks it (above, below,
  normal) and reads its stacking; tells and undoes minimised; reads and gives the focus; reads the pointer.
- **Manual**: none of that. Screens are unknown, so stored layout parts are kept as stored (only their shape
  checked) (default); `restore` starts Pear and the bridge and opens the Panel when no Panel is connected to the
  bridge, placing nothing; Cinema's Panel on demand is off: `panel` and `hide-panel` are refused (409, "Windows
  are placed by hand on this platform"), the Panel always shows; the sign-in leaves Pear's window where it is.
- Adapters: `x11` (`wmctrl`, `xprop`, `xdotool`, `xrandr`) on Linux unless `XDG_SESSION_TYPE` is `wayland`;
  `windows` (user32 through `koffi`, in-process) on Windows; `manual` everywhere else (default).
- `windows`: the process is per-monitor DPI aware, so every area is in physical pixels, as Settings draws them.
  Screens are the monitors `EnumDisplayMonitors` lists, named by their device without its `\\.\` prefix
  (`DISPLAY1`); the Player is the visible window of Pear's process (`YouTube Music.exe`), the Panel the visible
  window with its title.
  Placing restores a maximised window without activating it, drops its caption and sizing frame, and sets its
  area exactly; unminimising shows it without activating it, so the focus never moves.
  Above is topmost; below is not topmost and sent to the bottom; Windows keeps no lasting "below", so a window
  reads back as above or normal (default).
  Giving focus is `SetForegroundWindow`, which Windows allows only to the process with the last input: a refusal
  is logged (`desktop.focus.refused`) and the window stays where it is.
- The bridge and `restore` each log the adapter they took (`desktop.selected`, with `desktop`), and the bridge
  sends it on `/ws` (`placement`: `automatic` or `manual`) so Settings can say so.
- `GET /api/health` answers how many Panels are connected (`panels`): how `restore` knows under `manual` that the
  Panel is open.

## Ports

| Port  | Who    | What                     |
| ----- | ------ | ------------------------ |
| 26538 | Pear   | API server and WebSocket |
| 26539 | Bridge | panels, API and `/ws`    |
