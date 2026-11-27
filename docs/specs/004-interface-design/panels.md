# Panels

Two panels, dark, each sized for a quarter of a 2560×1440 screen (1280×720) and fluid below that.

## Visual language

Night console: warm graphite grounds, one ember accent, Inter for every word, tabular numerals for times.
Dark because the wall sits beside the main screens in a dim room, framing a video and a night camera.
Tokens live in `apps/panels/src/styles.css`; contrast on the ground (`#0e0d0c`) and the raised ground (`#24211e`):

| Token         | Value     | On ground | On raised |
| ------------- | --------- | --------- | --------- |
| `--ink`       | `#f3efe9` | 17.0:1    | 14.0:1    |
| `--ink-muted` | `#b3aca3` | 8.6:1     | 7.1:1     |
| `--accent`    | `#ff6b4a` | 6.9:1     | 5.7:1     |
| `--danger`    | `#ff8a7a` | 8.5:1     | 7.0:1     |

The play button's icon (`--accent-ink` on `--accent`) is 6.7:1.
The current queue row is marked by a raised ground, an accent title and a playing glyph over its thumbnail.

## Queue

What plays next, as a list.

- A row: thumbnail, title, artist, duration.
- The current song is marked (accent bar and `aria-current`) and kept in view when it changes.
- Pressing a row plays it.
- Each row has a remove button, shown on hover or focus.
- Empty: "The queue is empty. Search in the controls panel to add a song."

## Controls

What plays now, and every control.

- Artwork, title and artist, large.
- A seek bar with elapsed and total time; dragging or pressing seeks.
- Previous, play/pause, next; shuffle and repeat (off, all, one); like and dislike.
- Volume slider and mute.
- Search: type, press Enter, and the results list songs and videos.
  Each result offers "Play next" and "Add to queue".

## Shared states

- Connecting: "Connecting to Music wall…" until the first state arrives.
- Bridge down: "Music wall is not running." with the command that starts it (`music-wall restore`).
- Pear down: "YouTube Music (Pear) is not running." with the same command.
- A failed command shows a short inline error that clears on the next success.

## Accessibility

- WCAG 2.2 AA contrast; visible focus rings; every control is a button or input with a label.
- Keyboard: Space plays or pauses, ← and → seek 10 s, N next, P previous (outside text fields).
- Reduced motion: no transitions.
