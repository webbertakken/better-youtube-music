# Scope

What Better YouTube Music does, where it runs, and what it leaves out.

## Features

- The wall: the Player (Pear, in cinema) and the Panel, placed by a layout (see [layouts.md](../006-wall/layouts.md)).
- The Panel: browse the library and all of YouTube Music, play, queue, pin, hide; read about the song playing;
  timed lyrics (see [panels.md](../004-interface-design/panels.md)).
- `better-youtube-music restore` and `panel`: one command or one key brings the wall back (see
  [wall.md](../006-wall/wall.md)).

## Platforms

The core runs on every platform: Pear, the bridge, the Panel and `restore` starting what is missing.
Placing windows needs the platform's window control; without it, the operator places the windows by hand.

| Platform       | Gets                                                                 |
| -------------- | -------------------------------------------------------------------- |
| Linux, X11     | Everything: layouts, Cinema's Panel on demand, Super+M               |
| Windows        | Layouts and Cinema's Panel on demand; a key for the Panel is to come |
| macOS          | The core; windows placed by hand                                     |
| Linux, Wayland | The core; windows placed by hand                                     |

- "Placed by hand": `restore` starts Pear and the bridge and opens the Panel, and places nothing; Settings has no
  layouts; Cinema's Panel on demand and `panel` are not offered.
- The README says what each platform gets, in this table's words.
- How a platform plugs in its window control: see
  [architecture.md](../003-system-architecture/architecture.md#platforms).

## Technical constraints

- Node (from `mise.toml`), Yarn and PM2; Google Chrome for the Panel; Pear Desktop as the engine.
- Everything listens on loopback only.

## Non-goals

- Replacing YouTube Music's playback, library or recommendations.
- Being reachable from another machine.
- Running without Pear Desktop, or the Panel in a browser other than Chrome.
