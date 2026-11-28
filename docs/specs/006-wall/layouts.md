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
- A screen wider than 16:9 (an ultrawide, 5120×1440 or 3840×1080) is halved as its 16:9 area at full height,
  as if it were a 16:9 screen there: 5120×1440 is halved as 2560×1440, one 2K screen. That area stands at the left
  edge, or at the right edge for Right; for Top and Bottom where the place says: Left (default), Centre or Right.
  The rest stays free. A stored half screen without a place takes Left (default).
- Left or Right: the Player and the Panel one above the other, each a 16:9 quarter of the screen.
- Top or Bottom: the Player and the Panel side by side.
- Order: the Player first (above, or on the left) (default), or the Panel first.
  A stored half screen without an order takes the Player first (default).
- The other half is free for other windows. A turned-on Stream takes the free half's quarter beside the Player:
  across from it for Left and Right, under or above it for Top and Bottom (default).

## Whole screen

- Cinema (default): the Player fills the screen.
  The Panel shows over the bottom half on demand: Super+M, or the pointer resting at the bottom edge (default); it hides after 8 s without use (default), never while its search results are open (default).
  Hidden, the Panel is stacked below the Player; shown, above it: no window is minimised, and showing by the
  pointer gives it no focus, while Super+M does (default).
  The pointer resting over the Panel counts as use (default).
  `better-youtube-music panel` shows or hides it; Super+M runs it (a Cinnamon custom shortcut). No Stream Deck key.
- The bottom edge is the Player's lowest 2 px; resting is staying there 400 ms; the pointer leaves it before it
  shows the Panel again (default). The bridge reads the pointer every 150 ms while in Cinema, never moving it.
- Use is a pointer move, a press, a key or a wheel in the Panel; the Panel's own page keeps the 8 s.
  The bridge refuses an idle hide while the pointer is over the Panel, and the page counts again (default).
- Hiding a Panel that Super+M focused gives the focus back to the window that held it (default).
- `restore` stacks the Panel below the Player (hidden); in Half screen and Multi-screen it stacks it as a normal
  window again (default).
- Outside Cinema the Panel always shows: `panel` is refused with that reason (default).
- Studio (later): a large Player with the Panel's columns beside it.
- A turned-on Stream stands as a corner picture over the Player, kept above it: top right, a quarter of its width,
  16:9 (default). Top, not bottom, so the shown Panel never covers it.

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
  The parts: `file`, `mode`, `halfScreen`, `wholeScreen`, `multiScreen`, `stream`, `separateColumns`.
