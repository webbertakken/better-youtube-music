# Panels

One panel, the queue, dark and fluid: a 1280×720 quarter under the video by default, the bottom half of the screen
in Cinema, a whole screen in Multi-screen (see [layouts.md](../006-wall/layouts.md)).
The video's own hover bar (Pear's player bar) is the controls; there is no controls panel.

## Visual language

Night console: warm graphite grounds, one magenta accent (takken.io's dark-theme pink, `#ff3882`), Inter for every
word, tabular numerals for times.
Dark because the wall sits beside the main screens in a dim room, framing a video.
Tokens live in `apps/panels/src/styles.css`; contrast on the ground (`#0e0d0c`) and the raised ground (`#24211e`):

| Token         | Value     | On ground | On raised |
| ------------- | --------- | --------- | --------- |
| `--ink`       | `#f3efe9` | 17.0:1    | 14.0:1    |
| `--ink-muted` | `#b3aca3` | 8.6:1     | 7.1:1     |
| `--accent`    | `#ff3882` | 5.7:1     | 4.7:1     |
| `--danger`    | `#ff8a7a` | 8.5:1     | 7.0:1     |

Text on the accent (buttons, the switch's knob) is `--accent-ink` (`#1a0810`), 5.7:1.

The current queue row is marked by a raised ground, an accent title and a playing glyph over its thumbnail.

## Columns

Two equal columns, split by a hairline: Browse, and the contents of what is picked there.
One row, exactly the panel high; each column scrolls inside it.
Below 900 px wide, only Browse remains, under the Contents header line (search, cog).

From 2200 px wide, with "Separate columns" on (see [layouts.md](../006-wall/layouts.md#columns)), four equal columns:
Browse, Contents, Pinned, Playing; every header ends on one line.

- Browse's switch then holds Playlists, Artists and Albums; a view that moved out leaves Browse on Playlists.
- Pinned: its heading and count, then the pinned rows as in Browse (pressing opens in Contents), or
  "Pin a playlist, artist or album to keep it here."
- Playing: its heading and the count of songs playing, then the queue and Autoplay as in Browse.
- Search still groups Pinned and Playing among its results (default).
- Contents keeps "Playing now" while nothing is picked: the song's story, where the Playing column is the queue.

### Names

- Every artist and album name YouTube Music links is a link: in rows' subtitles (Browse, Pinned, Playing,
  Autoplay, search results, a collection's tracks, an artist page's songs), in a collection's header, and in
  Playing now's artists and album line.
- Pressing an artist opens their artist page in Contents; pressing an album opens that album; either is then the
  pick, as a row's press makes it, and the search results close.
- Only YouTube Music's artist pages (`UC…`) and albums (`MPREb_…`) are names; a profile (a user's channel) is not.
- A name is a button of its own, standing over its row: pressing elsewhere on the row still does the row's press.
  It reads as the text around it, underlined on hover; focus shows the ring. Its label: "Open {name}".
  Reduced motion: no transitions.

### Sign in

While Pear is signed out, one panel takes the place of both columns:
"Sign in to YouTube Music", a line on what appears once signed in, and a Sign in button.
The button sends Pear to Google's sign-in (YouTube Music's own link) with the panel's area on screen;
the bridge moves Pear's window onto that area and raises it, so the sign-in stands in its own panel, not over the video.
The panel then says "Finish signing in in the window that opened here. It returns to the video once you are in."
Once the library is read, the bridge runs `better-youtube-music restore`, which puts Pear back in its place.
Pressing Sign in while Pear is already on Google's pages only moves the window.
The bridge looks at the library every poll (5 s) until it is read, so the columns appear within seconds.

### Browse (first column)

- One header line: a switch of five, Playlists (default), Artists, Albums, Pinned, Playing; how many the view holds;
  the sort; and for Artists the songs filter (see Sort). Every column's header line ends on the same line.
- Playlists, Artists and Albums: the library's rows: artwork (round for an artist), title, subtitle.
  Pressing a row selects it (raised ground, accent title, `aria-current`) and opens its contents in the second column;
  the selection is marked in whichever view or search group holds it.
- Pinned: the pinned playlists, artists and albums as the same rows, in the order they were pinned.
  Pressing one opens it, like a library row (default); Play and the pin toggle are in its contents.
  Anything Contents shows can be pinned, from the library or not: a search's album, an artist's page.
- Playing: what plays now and next, starting at the current song; what has played drops off.
  The current song is marked (raised ground, accent title, playing glyph) and kept in view when it changes.
  Pressing a row plays it; each row has a remove button, shown on hover or focus.
  Below the queue, under "Autoplay", the songs YouTube Music will autoplay once the queue runs out, as plain rows.
  The Autoplay line holds a switch ("Autoplay", on or off), YouTube Music's own Auto-play, described as "Similar
  songs play once the queue ends." while on; off, its rows step aside and it reads "Off: playback stops when the
  queue ends." (default). The switch shows once the bridge has read the setting;
  a failed change shows the reason inline, as any failed command does.
- States: "Loading your library…", "Your library is out of reach. Quit Pear, then press the Wall key.",
  "You have no {kind} saved yet.", "Pin a playlist, artist or album to keep it here.",
  "The queue is empty. Play something to fill it." While out of reach, the last lists stay listed.

### Search

- The Contents column's header line holds the search field, "Search everything", and the cog (see Settings);
  it stays whatever Contents shows. With four columns it is still the Contents column's (default).
- While the field holds text and the results are open, they stand in a layer over every column, below the header
  lines, the groups flowing across its width; no view is marked as chosen.
- Picking from them (opening a collection, playing a song) closes the layer and keeps the query; focusing the field
  or typing opens it again. "Play next" keeps it open. Escape closes it and keeps the query; an emptied field
  closes it. Picking a view in Browse clears the search.
- At once, from what is saved: Playlists, Artists, Albums (in the sort order), Pinned, and Playing
  (title or artist), each a group with its count, empty groups left out. Every word must appear, case and accents
  ignored. When none matches: "Nothing saved matches “query”."
- Then "YouTube Music": once typing settles (300 ms) and the query has two letters or more, its artists, albums
  and playlists (opened like a library row) and its songs and videos (pressing plays the song, with YouTube Music's
  radio after it; a "Play next" button on hover or focus queues it after the current song).
  States: "Type one more letter to search YouTube Music.", "Searching YouTube Music…", the failure's reason,
  "YouTube Music found nothing for “query”." Only the latest query's answer is shown.
- Profiles, podcasts and episodes are left out.

### Sort

- A to Z (default), Z to A, Recently saved, or Most songs; shown for the library views and while searching.
- A to Z and Z to A sort by title, accents and case ignored, numbers by value.
- Recently saved is the library's own order, newest first, as the bridge reads it (see architecture.md).
- Most songs sorts by the count YouTube Music gives a row ("14 songs", "50 tracks"), most first, ties A to Z;
  rows without a count come last. Albums carry no count: their view offers no Most songs and sorts A to Z
  while it is chosen (default).
- Artists has a filter beside the sort: "At least {n} songs" (1 to 999, default 1, hiding nothing); artists with
  fewer are hidden, and the view's count says how many show of how many ("266 of 652").
  When none has that many: "No artist has {n} songs or more." A search shows every artist (default).
- The sort and the filter last until the panel reloads (default).

### Contents (second column)

- While nothing is picked: "Playing now", what YouTube Music tells about the current song, read from its watch
  page, its album's page and its artist's page (`GET /api/now-playing`, see architecture.md):
  - the cover (the album's, else the song's), the title, the artists, then "{Album kind} · {album} · {year}",
    and for a video "Video · {views • likes}";
  - "About the song": Wikipedia's introduction to the song, when Wikipedia has an article on it; else
    "About the album": the album's description. Then "About {artist}": their picture as a banner, their monthly
    audience and their description. A part nobody tells of is left out.
  - A description shows 5 lines, then "Read more" / "Show less" (default).
  - States: "Nothing is playing. Play something to read about it here."; while reading, the player's own title,
    artists and artwork with "Reading about {title}…"; a failure in the danger ink; with no description at all,
    "YouTube Music tells nothing more about this song."
  - YouTube Music has no description of a song itself (a video's description answers empty); Wikipedia is the
    song's source.
  - A "Lyrics" toggle in the Contents header line, between the search and the cog (pressed while shown), shows
    the song's words in place of the info, with their source; pressing it again, or the close button beside it
    ("Close lyrics"), returns to the info. Lyrics stay shown as songs change (default).
    Pressed while a collection or Settings is open, it closes them and shows the lyrics (default); with nothing
    playing it is disabled (default).
    States: "Finding the lyrics…", "No lyrics found for this song.", a failure in the danger ink.
  - Timed lyrics sing along, karaoke-like, every line large (24 px, bold): within the current line a magenta sweep
    runs word by word over full ink, with a soft leading edge; the lines sung are dimmed, those to come muted.
    Words keep their source's own times (LRCLIB's word-synced files); else they are paced over the line's time by
    their length, an estimate (default). Lines keep one size, so nothing shifts as the song moves on.
    The current line (else the next to come) is kept centred, scrolling smoothly; scrolling by hand stops the
    following for 5 s (default). Pressing a line seeks the song to it ("Play from “…”").
    The panel runs its own clock from the bridge's reads of the position (each second), frame by frame.
    Reduced motion: no sweep (the current line is lit whole in magenta) and the following jumps.
  - Untimed lyrics show as text, as before.
- The header shows the pick as it was listed until the collection's page is read; then the page's own subtitle, its
  names linked ("Album • Nightwish • 1998"), when it has one. The listed artwork stays; a pick opened by name has
  none, so it takes the page's.
- A header: artwork, title, subtitle, and YouTube Music's summary ("42 tracks • 2 hours, 24 minutes"),
  left out when the subtitle already says it; Play (the whole collection), Mix (YouTube Music's own mix of it, what its
  "Start mix" plays; left out when it offers none) and a pin toggle ("Pin", "Pinned");
  a close button in the Contents header line ("Close {title}") clears the pick, so "Playing now" shows again.
- The close button always stands at the right end of the header line, after the cog.
  It shows only while there is a pick or the lyrics to close; otherwise an empty place of its size holds its spot,
  so the search, Lyrics and the cog never shift (no layout shift).
- The tracks as rows: artwork, or the track's position when it has none (an album); title,
  artist (or album for an artist's songs), duration. Pressing a row plays that track within the collection,
  so what follows is the rest of it.
- Starting to play (Play, Mix, a track's row, a search's song) closes the pick, so Contents shows "Playing now",
  and turns Browse to Playing; where Playing is a column of its own, Browse stays as it was (default).
  Lyrics, when shown, stay shown (default). "Play next" starts nothing, so nothing moves.
- Play starts a playlist from its start, an album as its own list, an artist in the library as the list of their
  songs there, and an artist from YouTube Music as the list of all their songs (their page's own mix when it
  links none), or the first song when YouTube Music names no list.
- Loading: "Opening {title}…"; failure: the reason, in the danger ink, and the list stays usable;
  nothing playable: "Nothing in {title} can be played." Only the latest pick is shown, whatever answers first.
- A playlist's tracks are read page by page (at most 20 pages).

### Artist page

- Every artist opens as their page: a name, a search result, a related artist (`UC…`), and an artist in the library
  (`MPLAUC…`, the same artist: `MPLA` and their `UC…` id). A library artist stays marked in Browse.
- The header: their picture (round), their name, their monthly audience, Play, Mix (their songs' mix), and the pin
  toggle: the pin is the library's artist when it holds them, else their page.
  Play plays the library's songs by them on Mine, else all their songs (as above).
- Below the header, a switch of three, in this order: Mine, All, About. It opens on Mine when the library holds
  anything of theirs, else on All (default).
- Mine, what the library holds of theirs, in this order:
  - "Your songs": the library's songs by them, as a collection's tracks, 7 shown, then "Show more" (default);
    pressing one plays it within those songs.
  - "Your playlists": first those by them (their page linked as the author) or named after them, then the others
    that hold any of their songs, each in the library's order. While the bridge is still reading the playlists:
    "Still looking through your playlists ({read} of {total})." (default).
  - "Your albums": saved albums by them (their page linked in the album's subtitle), in the library's order.
  - With none: "Nothing of {name} is in your library."
- All, what YouTube Music holds of theirs, in this order:
  - "Albums": YouTube Music's own Albums (never its Singles and EPs), newest first by year; within a year, YouTube
    Music's order. Rows as in Browse: cover, title, year; pressing one opens it.
  - "Top songs": all their songs in YouTube Music's order (most played first), 7 shown, then "Show more" and
    "Show fewer" (default); the album as the subtitle; pressing one plays it within all their songs.
- About: YouTube Music's description of them (5 lines, then "Read more"), then "Fans might also like": the artists
  YouTube Music relates, as round rows with their audience; pressing one opens their page.
- A section with nothing in it is left out. States: "Opening {name}…"; a failure in the danger ink (Mine still lists
  what the library holds); "YouTube Music tells nothing about {name}." for an empty All or About.
  Only the latest pick is shown, whatever answers first; the switch returns to its default on every pick.

### Hide

- YouTube mixes its own playlists and videos into YouTube Music's (liked videos land in Liked music); YouTube Music
  has no way to hide them that leaves YouTube as it is, so the panel hides them itself.
- A playlist: "Hide" in its header, after Pin ("Hide {title}"); once hidden, "Hidden", which shows it again.
- A song or video: an eye-off button on its row in a collection, an artist's songs and the search results, shown on
  hover or focus ("Hide {title}"), as the queue's remove button is (default).
- Hidden playlists leave Browse, Pinned, the search and an artist's playlists; hidden songs and videos leave
  collections, an artist's songs and the search. A collection's or an artist's songs end with "{n} hidden" when
  any are (default).
- Play still plays a list as YouTube Music holds it, hidden songs too: hiding is how the panel shows, not what
  YouTube Music plays (default).
- Settings, "Hidden": how they sync ("Synced with your private GitHub gist.", "Syncing with your
  private GitHub gist…", "Not synced yet: {reason}. It tries again within 5 minutes.", "Kept on this machine only:
  no GitHub token in ~/.secrets/github-gist-api-token."), then every hidden playlist and song by its title and
  kind, each with "Show again"; with none: "Nothing is hidden. Hide a playlist from its header, or a song from its
  row." (default).

## Settings

- A cog button ("Settings") at the right of the Contents header line opens Settings in the Contents column;
  "Done" closes it. Every change applies at once (see [layouts.md](../006-wall/layouts.md#applying)).
- Where windows are placed by hand (`placement` is `manual`), the layout part is one line in its place: "Windows are
  placed by hand on this platform: move the video and the panel where you like." (default); Columns follow.
- First a switch of three: Half screen (default), Whole screen, Multi-screen.
  Under it, only the chosen mode's controls:
  - The desk: every connected screen drawn as the screens are arranged (their positions, to scale), each named
    under it ("DP-0 · main"), in one map ("Screens") as wide as the column and at most 200 px high.
  - Half screen: the desk, on which one press picks a screen and a half on it:
    - The half in use is drawn filled, the video and the panel where they stand.
      Pressing it swaps the video and the panel ("Swap the video and the panel"; a Swap mark shows on it,
      its word left out when the half is too narrow for it).
    - Every other half is a part of its screen near its edge: Left, Right, Top and Bottom; on a screen wider than
      16:9 the top and bottom split in three (left, centre, right), as the 16:9 area stands (see layouts.md).
      Dashed lines mark the parts; pointing at or focusing one outlines the half it picks; pressing picks it.
    - Each part is a button named for its half and screen ("Left half of DP-2", "Top half, centre, of DP-0");
      the half in use is pressed.
    - Reduced motion: the outlines and fills change without transitions.
  - Whole screen: the desk, on which pressing a screen picks it ("Whole of DP-0", pressed when in use; the
    video fills it); then Cinema (Studio later).
  - Multi-screen: each connected screen by name and size, with its role (Player, Panel, Off).
- Then Columns: "Separate columns" for Pinned and Playing when the Panel is wide.

## Shared states

- Connecting: "Connecting to Better YouTube Music…" until the first state arrives.
- Bridge down: "Better YouTube Music is not running." with the command that starts it (`better-youtube-music restore`).
- Pear down: "YouTube Music (Pear) is not running." with the same command.
- A failed command shows a short inline error that clears on the next success.

## Accessibility

- WCAG 2.2 AA contrast; visible focus rings; every control is a button or input with a label.
- Keyboard: Space plays or pauses, ← and → seek 10 s, N next, P previous (outside text fields).
- In Cinema, the Panel key (Super+M; Ctrl+Alt+M on Windows) shows the Panel with focus and
  hides it again (see layouts.md).
- Reduced motion: no transitions.
