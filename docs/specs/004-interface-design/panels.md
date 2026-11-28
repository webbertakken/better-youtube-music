# Panels

One panel, the queue, dark, sized for the bottom half of a 2560×1440 screen (2560×720) and fluid below that.
The video's own hover bar (Pear's player bar) is the controls; there is no controls panel.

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

The current queue row is marked by a raised ground, an accent title and a playing glyph over its thumbnail.

## Columns

Three columns, left to right: Pinned, Playlists, Up next (1.15 : 1 : 1.15), split by hairlines.
One row, exactly the panel high; each column scrolls inside it. Below 1100 px wide, Pinned steps aside.

### Sign in

While Pear is signed out, one panel takes the place of Pinned and Playlists:
"Sign in to YouTube Music", a line on what appears once signed in, and a Sign in button.
The button sends Pear to Google's sign-in (YouTube Music's own link) with the panel's area on screen;
the bridge moves Pear's window onto that area and raises it, so the sign-in stands in its own panel, not over the video.
The panel then says "Finish signing in in the window that opened here. It returns to the video once you are in."
Once the library is read, the bridge runs `music-wall restore`, which puts Pear back in its quarter.
Pressing Sign in while Pear is already on Google's pages only moves the window.
The bridge looks at the library every poll (5 s) until it is read, so the columns appear within seconds.

### Pinned (left)

- Pinned playlists as square artwork tiles with their title, in the order they were pinned; pressing one plays it.
- An unpin button appears on the tile on hover or focus.
- Empty: "Pin a playlist with its pin button to keep it here."

### Playlists (middle)

- The library, Liked music first, as rows: artwork, title, subtitle; a count beside the heading.
- A search field filters titles as you type: every word must appear, case and accents ignored; Escape clears it.
- Pressing a row plays the playlist; its pin button (shown on hover or focus, always shown when pinned) toggles the pin.
- States: "Loading your playlists…", "Your playlists are out of reach. Quit Pear, then press the Wall key.",
  "Your library has no playlists yet.",
  and "No playlists match “query”.". While out of reach, the last playlists stay listed.
  Signed out, the column keeps a sign-in line for completeness; the Sign in panel normally stands in its place.

### Up next (right)

- What plays now and next, starting at the current song; what has played drops off.
- The current song is marked (raised ground, accent title, playing glyph) and kept in view when it changes.
- Pressing a row plays it; each row has a remove button, shown on hover or focus.
- Below the queue, under "Autoplay", the songs YouTube Music will autoplay once the queue runs out, as plain rows.
- Empty: "The queue is empty. Play something in YouTube Music to fill it."

## Shared states

- Connecting: "Connecting to Music wall…" until the first state arrives.
- Bridge down: "Music wall is not running." with the command that starts it (`music-wall restore`).
- Pear down: "YouTube Music (Pear) is not running." with the same command.
- A failed command shows a short inline error that clears on the next success.

## Accessibility

- WCAG 2.2 AA contrast; visible focus rings; every control is a button or input with a label.
- Keyboard: Space plays or pauses, ← and → seek 10 s, N next, P previous (outside text fields).
- Reduced motion: no transitions.
