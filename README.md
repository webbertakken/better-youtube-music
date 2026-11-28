# Music wall

One screen, four quarters: the music video, the camera, the queue and the controls.

[Pear Desktop](https://github.com/pear-devs/pear-desktop) plays YouTube Music (Premium, mixes, the library).
Music wall shows its video edge to edge (its hover bar is the controls), puts the camera beside it, adds a queue panel,
and places all four on the wall screen with one command or one Stream Deck key.

```text
┌──────────────┬──────────────┐
│ video (Pear) │ camera (mpv) │
├──────────────┴──────────────┤
│ queue                       │
└──────────────┴──────────────┘
```

## Use

```sh
music-wall restore
```

Safe to run any time: it starts what is missing and puts every window back in its quarter.
The Stream Deck's `Wall` key runs the same.

## Develop

```sh
mise install
yarn install
yarn build            # the panels, served by the bridge
yarn test             # bridge, wall and Pear packages
yarn coverage         # every workspace at 100%
yarn workspace @music-wall/panels dev   # panels on :26540, proxied to the bridge
```

See [docs/README.md](docs/README.md) for the specs and [docs/instructions/setup.md](docs/instructions/setup.md) to set it up.

## Licence

Proprietary. Copyright © 2026-present Webber <webber@takken.io>
