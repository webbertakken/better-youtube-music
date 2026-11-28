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

Four equal columns, split by hairlines: Library (list), Library (contents), Pinned, Up next.
The library keeps the left half: the right half may sit under another window (Discord), so it holds what can wait.
One row, exactly the panel high; each column scrolls inside it.
Below 1100 px wide, only the library list and Up next remain.

### Sign in

While Pear is signed out, one panel takes the place of the library and Pinned (three columns):
"Sign in to YouTube Music", a line on what appears once signed in, and a Sign in button.
The button sends Pear to Google's sign-in (YouTube Music's own link) with the panel's area on screen;
the bridge moves Pear's window onto that area and raises it, so the sign-in stands in its own panel, not over the video.
The panel then says "Finish signing in in the window that opened here. It returns to the video once you are in."
Once the library is read, the bridge runs `music-wall restore`, which puts Pear back in its quarter.
Pressing Sign in while Pear is already on Google's pages only moves the window.
The bridge looks at the library every poll (5 s) until it is read, so the columns appear within seconds.

### Library list (first column)

- A switch of three: Playlists (default), Artists, Albums; beside it, how many of the shown kind are saved.
- A sort control: A to Z (default) or Z to A, by title, accents and case ignored, numbers by value.
  The panel sorts; YouTube Music's own orders are never asked for, since asking saves them as the operator's preference.
  Orders by date are an open question (AMBIGUITIES.md).
- A search field filters titles as you type: every word must appear, case and accents ignored; Escape clears it.
- Rows: artwork (round for an artist), title, subtitle. Pressing a row selects it (raised ground, accent title,
  `aria-current`) and opens its contents in the second column; the selection survives switching kinds and back.
- States: "Loading your library…", "Your library is out of reach. Quit Pear, then press the Wall key.",
  "You have no {kind} saved yet.", "No {kind} match “query”." While out of reach, the last lists stay listed.

### Library contents (second column)

- Empty until a row is selected: "Pick a playlist, artist or album to see what is in it."
- A header: artwork, title, subtitle, and YouTube Music's summary ("42 tracks • 2 hours, 24 minutes"),
  left out when the subtitle already says it; Play (the whole collection) and a pin toggle ("Pin", "Pinned").
- The tracks as rows: artwork, or the track's position when it has none (an album); title,
  artist (or album for an artist's songs), duration. Pressing a row plays that track within the collection,
  so what follows is the rest of it.
- Play starts a playlist from its start, an album as its own list, and an artist as the list of their songs
  in the library (or their first song when YouTube Music names no list).
- Loading: "Opening {title}…"; failure: the reason, in the danger ink, and the list stays usable;
  nothing playable: "Nothing in {title} can be played." Only the latest pick is shown, whatever answers first.
- A playlist's tracks are read page by page (at most 20 pages); an artist shows the songs of theirs in the library.

### Pinned (third column)

- Pinned playlists, artists and albums as artwork tiles with their title, in the order they were pinned;
  a tile without artwork shows its kind's icon.
- Pressing a tile plays it; an unpin button appears on the tile on hover or focus.
- Empty: "Pin a playlist, artist or album to keep it here."

### Up next (fourth column)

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
