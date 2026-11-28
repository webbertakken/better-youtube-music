# Better YouTube Music

[Pear Desktop](https://github.com/pear-devs/pear-desktop) plays YouTube Music (Premium, mixes, the library).
Better YouTube Music shows its video edge to edge (its hover bar is the controls) and puts a panel beside it to browse
the library, the pins, the queue and all of YouTube Music, placed on screen with one command or one Stream Deck key.
Settings (the cog in the panel) picks the layout: half a screen (default), a whole screen (Cinema), or several
screens; an optional Stream (a camera) joins it.

```text
Half screen (left)                Whole screen (Cinema)
┌──────────────┬──────────────┐   ┌─────────────────────────────┐
│ video (Pear) │ Stream / free│   │ video (Pear)       [Stream] │
├──────────────┼──────────────┤   │╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌│
│ panel        │ (free)       │   │ panel, on Super+M or the    │
└──────────────┴──────────────┘   │ pointer at the bottom edge  │
                                  └─────────────────────────────┘
```

## Use

```sh
better-youtube-music restore
```

Safe to run any time: it starts what is missing and puts every window back in its place.
The Stream Deck's `Wall` key runs the same.

```sh
better-youtube-music panel
```

In Cinema, shows the panel over the video or hides it again; Super+M runs it.

## Develop

```sh
mise install
yarn install
yarn build            # the panels, served by the bridge
yarn test             # bridge, wall and Pear packages
yarn coverage         # every workspace at 100%
yarn workspace @better-youtube-music/panels dev   # panels on :26540, proxied to the bridge
```

See [docs/README.md](docs/README.md) for the specs and [docs/instructions/setup.md](docs/instructions/setup.md) to set
it up.

## Licence

Proprietary. Copyright © 2026-present Webber <webber@takken.io>
