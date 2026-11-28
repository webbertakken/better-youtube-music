# Layouts

A layout is how Better YouTube Music takes screen space: half a screen, a whole screen, or several screens.
The operator picks it in Settings (see [panels.md](../004-interface-design/panels.md#settings));
the bridge keeps it in `~/.config/better-youtube-music/settings.json` and `restore` places the windows by it.

## Roles

- **Player**: Pear, in cinema (its video edge to edge; its hover bar is the controls).
- **Panel**: browsing and the queue (see panels.md); its columns follow the room it has.
- **Stream**: an optional live video, such as a camera, played by mpv from a secret source file; title
  `Better YouTube Music · Stream`. Off unless turned on (default).

## Half screen (default mode)

- Side: Left (default), Right, Top or Bottom of the chosen screen (default: `DP-2`).
- Left or Right: the Player above, the Panel below, each a 16:9 quarter of the screen.
- Top or Bottom: the Player and the Panel side by side, the Player on the left (default).
- The other half is free for other windows. A turned-on Stream takes the free half's quarter beside the Player.

## Whole screen

- Cinema (default): the Player fills the screen.
  The Panel shows over the bottom half on demand: a Stream Deck key, a keyboard shortcut, or the pointer resting
  at the bottom edge (default); it hides after 8 s without use (default), never while its search holds text.
- Studio (later): a large Player with the Panel's columns beside it.
- A turned-on Stream stands as a corner picture over the Player (bottom right, a quarter of its width) (default).

## Multi-screen

- Each connected screen takes one role: Player, Panel, Stream or Off.
- Stage (default preset): the Player fills one screen, the Panel fills another; the operator picks both screens.
- A Panel with a whole screen splits Pinned and Up next into their own columns (see Columns).
- Later roles, each after a prototype proves it: Visualiser (audio-reactive), Video mirror (the current video,
  muted, kept in time), Now playing (large artwork, title, lyrics).

## Columns

- The Panel has two columns (Browse, Contents) up to 2200 px wide.
- From 2200 px, Pinned and Up next stand as their own columns beside them (four columns), unless the operator turns
  "Separate columns" off (default: on); then they stay in the Browse switch.

## Applying

- A change in Settings is saved at once and applied at once: the bridge runs `restore` (default).
- A settings file that does not parse, or names a screen that is not connected, falls back to the defaults for that
  part, and the bridge logs `settings.invalid` with the part and the reason.
