# Layouts

A layout is how Better YouTube Music takes screen space: half a screen, a whole screen, or several screens.
The operator picks it in Settings (see [panels.md](../004-interface-design/panels.md#settings));
the bridge keeps it in `<config>/settings.json` and `restore` places the windows by it.

## Roles

- **Player**: Pear, in cinema (its video edge to edge; its hover bar is the controls).
- **Panel**: browsing and the queue (see panels.md); its columns follow the room it has.

## Screens

- A screen is a connected monitor as the desktop port names it (on X11, `xrandr --listmonitors`: `DP-2`), with its
  size and position.
- Where windows are placed by hand (see [scope.md](../002-project-scope/scope.md#platforms)), there are no layouts.
- Settings name screens by that name; the bridge reads the connected screens at start, every 30 s (default)
  and before applying a change.
- A setting that names no screen yet takes `DP-2`, or the primary screen when `DP-2` is not connected (default).

## Half screen (default mode)

- Side: Left (default), Right, Top or Bottom of the chosen screen (default: `DP-2`).
- A screen wider than 16:9 (an ultrawide, 5120×1440 or 3840×1080) is halved as its 16:9 area at full height,
  as if it were a 16:9 screen there: 5120×1440 is halved as 2560×1440, one 2K screen. That area stands at the left
  edge, or at the right edge for Right; for Top and Bottom where the place says: Left (default), Centre or Right.
  The rest stays free. A stored half screen without a place takes Left (default).
- Left or Right: the Player and the Panel one above the other, each a 16:9 quarter of the screen.
- Top or Bottom: the Player and the Panel side by side.
- Order: the Player first (above, or on the left) (default), or the Panel first.
  A stored half screen without an order takes the Player first (default).
- The other half is free for other windows.

## Whole screen

- Cinema (default): the Player fills the screen.
  The Panel shows over the bottom half on demand: the Panel key, or the pointer resting at the bottom edge (default).
  It hides after 8 s without use (default), never while its search results are open (default).
  Hidden, the Panel is stacked below the Player; shown, above it: no window is minimised, and showing by the
  pointer gives it no focus, while the Panel key does (default).
  The pointer resting over the Panel counts as use (default).
  `better-youtube-music panel` shows or hides it; the Panel key runs it (see wall.md). No Stream Deck key.
- The bottom edge is the Player's lowest 2 px; resting is staying there 400 ms; the pointer leaves it before it
  shows the Panel again (default). The bridge reads the pointer every 150 ms while in Cinema, never moving it.
- Use is a pointer move, a press, a key or a wheel in the Panel; the Panel's own page keeps the 8 s.
  The bridge refuses an idle hide while the pointer is over the Panel, and the page counts again (default).
- Hiding a Panel that the Panel key focused gives the focus back to the window that held it (default).
- `restore` stacks the Panel below the Player (hidden); in Half screen and Multi-screen it stacks it as a normal
  window again (default).
- Outside Cinema the Panel always shows: `panel` is refused with that reason (default).
- Studio (later): a large Player with the Panel's columns beside it.

## Multi-screen

- Each connected screen takes one role: Player, Panel or Off.
  A screen stored with the retired Stream role reads as Off.
- Multi-screen needs two connected screens; with one, it is not offered, and a stored Multi-screen falls back
  to the default mode (default).
- Exactly one screen is the Player and one the Panel (the Panel holds Settings, so it always has a place).
  Giving a screen a role another screen holds swaps their roles (default); the Player and the Panel screens offer
  no Off, so they move rather than vanish (default).
- Stage (default preset): the Player fills one screen, the Panel fills another; the operator picks both screens.
  Until picked: the Player on `DP-2`, the Panel on the first other screen that is not the primary, else the
  primary (default).
- A Panel with a whole screen splits Pinned and Playing into their own columns (see Columns).
- Later roles, each after a prototype proves it: Visualiser (audio-reactive), Video mirror (the current video,
  muted, kept in time), Now playing (large artwork, title, lyrics).

## Columns

- The Panel has two columns (Browse, Contents) up to 2200 px wide.
- From 2200 px, Pinned and Playing stand as their own columns beside them (four columns), unless the operator turns
  "Separate columns" off (default: on); then they stay in the Browse switch.

## Applying

- A change in Settings is saved at once and applied at once: the bridge runs `restore` (default).
- One `restore` runs at a time; changes made while one runs are applied by one more run after it (default).
- A change that names a screen that is not connected, or breaks a rule above, is refused with the reason.
- A settings file that does not parse, or names a screen that is not connected, falls back to the defaults for that
  part, and the bridge logs `settings.invalid` with the part and the reason.
  The parts: `file`, `mode`, `halfScreen`, `wholeScreen`, `multiScreen`, `separateColumns`.
