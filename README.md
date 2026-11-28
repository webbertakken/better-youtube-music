# Better YouTube Music

[Pear Desktop](https://github.com/pear-devs/pear-desktop) plays YouTube Music (Premium, mixes, the library).
Better YouTube Music shows its video edge to edge (its hover bar is the controls) and puts a panel under it to browse
the library, the pins, the queue and all of YouTube Music, placed on screen with one command or one Stream Deck key.

```text
┌──────────────┬──────────────┐
│ video (Pear) │ camera (mpv) │
├──────────────┼──────────────┤
│ panel        │ (free)       │
└──────────────┴──────────────┘
```

## Use

```sh
better-youtube-music restore
```

Safe to run any time: it starts what is missing and puts every window back in its place.
The Stream Deck's `Wall` key runs the same.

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
