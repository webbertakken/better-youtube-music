# Layouts

A layout is how Better YouTube Music takes screen space: half a screen, a whole screen, or several screens.
The operator picks it in Settings (see [panels.md](../004-interface-design/panels.md#settings));
the bridge keeps it in `~/.config/better-youtube-music/settings.json` and `restore` places the windows by it.

## Roles

- **Player**: Pear, in cinema (its video edge to edge; its hover bar is the controls).
- **Panel**: browsing and the queue (see panels.md); its columns follow the room it has.
- **Stream**: an optional live video, such as a camera, played by mpv from a secret source file; title
  `Better YouTube Music · Stream`. Off unless turned on (default).
  Turning it off closes its window (default).

## Screens

- A screen is a connected monitor as `xrandr --listmonitors` names it (`DP-2`), with its size and position.
- Settings name screens by that name; the bridge reads the connected screens at start, every 30 s (default)
  and before applying a change.
- A setting that names no screen yet takes `DP-2`, or the primary screen when `DP-2` is not connected (default).

## Half screen (default mode)

- Side: Left (default), Right, Top or Bottom of the chosen screen (default: `DP-2`).
- Left or Right: the Player above, the Panel below, each a 16:9 quarter of the screen.
- Top or Bottom: the Player and the Panel side by side, the Player on the left (default).
- The other half is free for other windows. A turned-on Stream takes the free half's quarter beside the Player:
  across from it for Left and Right, under or above it for Top and Bottom (default).

## Whole screen

- Cinema (default): the Player fills the screen.
  The Panel shows over the bottom half on demand: a Stream Deck key, a keyboard shortcut, or the pointer resting
  at the bottom edge (default); it hides after 8 s without use (default), never while its search holds text.
  Hidden, the Panel is stacked below the Player; shown, above it: no window is minimised, and showing by the
  pointer gives it no focus, while the key and the shortcut do (default).
  The pointer resting over the Panel counts as use (default).
  `better-youtube-music panel` shows or hides it; the Stream Deck key and the shortcut run it.
- Studio (later): a large Player with the Panel's columns beside it.
- A turned-on Stream stands as a corner picture over the Player (bottom right, a quarter of its width, 16:9)
  (default).

## Multi-screen

- Each connected screen takes one role: Player, Panel, Stream or Off.
- Multi-screen needs two connected screens; with one, it is not offered, and a stored Multi-screen falls back
  to the default mode (default).
- Exactly one screen is the Player and one the Panel (the Panel holds Settings, so it always has a place);
  at most one is the Stream (default).
  Giving a screen a role another screen holds swaps their roles (default); the Player and the Panel screens offer
  no Off, so they move rather than vanish (default).
- Stage (default preset): the Player fills one screen, the Panel fills another; the operator picks both screens.
  Until picked: the Player on `DP-2`, the Panel on the first other screen that is not the primary, else the
  primary (default).
- A turned-on Stream with no screen of its own stands as a corner picture over the Player, as in Whole screen
  (default).
- A Panel with a whole screen splits Pinned and Up next into their own columns (see Columns).
- Later roles, each after a prototype proves it: Visualiser (audio-reactive), Video mirror (the current video,
  muted, kept in time), Now playing (large artwork, title, lyrics).

## Columns

- The Panel has two columns (Browse, Contents) up to 2200 px wide.
- From 2200 px, Pinned and Up next stand as their own columns beside them (four columns), unless the operator turns
  "Separate columns" off (default: on); then they stay in the Browse switch.

## Applying

- A change in Settings is saved at once and applied at once: the bridge runs `restore` (default).
- One `restore` runs at a time; changes made while one runs are applied by one more run after it (default).
- A change that names a screen that is not connected, or breaks a rule above, is refused with the reason.
- A settings file that does not parse, or names a screen that is not connected, falls back to the defaults for that
  part, and the bridge logs `settings.invalid` with the part and the reason.
  The parts: `file`, `mode`, `halfScreen`, `wholeScreen`, `multiScreen`, `stream`, `separateColumns`.
