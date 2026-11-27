# Setup

1. Run `~/install.sh`: it installs Pear Desktop as `~/.local/bin/pear-desktop` (pinned, sha512-checked).
2. `cd ~/Repositories/music-wall && mise install && yarn install && yarn build`.
3. `ln -sfn ~/Repositories/music-wall/bin/music-wall ~/.local/bin/music-wall`.
4. Quit Pear if it runs, then run `music-wall restore`: it writes Pear's config, starts Pear and the bridge.
5. Sign in to Google once in Pear's window: press the chevron in the hover bar to browse, then Sign in.
6. In UniFi Protect, open the camera's Settings > Advanced > RTSP, enable High and save.
7. Store that RTSPS url with `spinner secret --name unifi-protect-g4-pro-rtsps-url`.
8. Run `music-wall restore` again; every step logs `ok`.
9. Stream Deck: key 10 runs `music-wall restore` (see `docs/specs/006-wall/wall.md`).

## Gotchas

- Pear rewrites `config.json` on exit: an edit made while it runs is lost, so restore refuses and says so.
- A black camera quarter that closes itself means Protect refused the stream: redo step 6.
- `pm2 logs` are in `~/.pm2/logs/music-wall-bridge-*.log`; restore output from the deck in `~/.local/state/music-wall/`.
