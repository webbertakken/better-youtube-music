# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

One operator at one desk: Webber, a developer who codes with music in the background.
The wall stands on screens beside the main ones; he glances at it, and reaches for it between tasks.
It is never on camera when he streams: viewers do not see it.

## Product Purpose

Better YouTube Music turns screen space into a calm, glanceable wall for YouTube Music: the music video, a panel to
browse, queue and read along, and, when wanted, a live stream.
It keeps all of YouTube Music (Premium, mixes, radio, the library) and changes only how it is shown.
Success: the music never asks for attention while he codes, and anything he wants from it is one glance or one
gesture away, without stealing focus from his work.

## Positioning

YouTube Music's own page spends most of a screen on navigation, a sidebar and empty margins.
Better YouTube Music shows the video edge to edge and puts everything else in one panel, placed by layout (half a
screen, a whole screen with the panel on demand, or several screens), restored with one command or one key.

## Operating Context

- Linux desktop (X11, Cinnamon), several screens; the wall defaults to half of the left screen.
- Pear Desktop plays; the panel is a Chrome app window; a Stream Deck key restores the wall; Super+M calls the
  panel in Cinema.
- He works in other windows: the wall must never take the keyboard focus unless asked.
- A dim room; the panel sits beside the main screens.

## Capabilities and Constraints

- Browse the library, pins, the queue and all of YouTube Music; play, queue and pin; read about the song playing;
  karaoke lyrics.
- Layouts: Half screen, Whole screen (Cinema), Multi-screen (roles per screen); an optional Stream (a camera).
- Everything listens on loopback; nothing about the account leaves the machine beyond YouTube Music itself.
- Open decision: open-sourcing once polished, so other operators and machines become an audience later; until then
  it runs on this desktop only, and the licence (now proprietary) is undecided.

## Brand Commitments

- The accent is Webber's magenta from takken.io: `#ff3882` (its dark theme), the one accent of the panels.

## Evidence on Hand

- Real, anonymised YouTube Music and LRCLIB answers in `packages/pear/src/fixtures`.
- No users, testimonials or metrics beyond Webber's own use: never invent them.

## Product Principles

- Background first: calm while he codes; nothing moves or asks for attention without a reason.
- Never steal focus: windows are placed and stacked, not activated, unless the operator asks.
- Glanceable, then deep: what plays shows at a glance; detail is one press away.
- YouTube Music stays the engine: change how it is shown, not what it does.
- Built to be shared later: no machine-specific assumptions where a setting will do.

## Accessibility & Inclusion

WCAG 2.2 AA: contrast, visible focus, keyboard control, reduced motion respected.
