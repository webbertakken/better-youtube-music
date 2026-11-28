# Setup

1. Run `~/install.sh`: it installs Pear Desktop as `~/.local/bin/pear-desktop` (pinned, sha512-checked).
2. `cd ~/Repositories/better-youtube-music && mise install && yarn install && yarn build`.
3. `ln -sfn ~/Repositories/better-youtube-music/bin/better-youtube-music ~/.local/bin/better-youtube-music`.
4. Quit Pear if it runs, then run `better-youtube-music restore`: it writes Pear's config, starts Pear and the bridge.
5. Sign in to Google once in Pear's window: press the chevron in the hover bar to browse, then Sign in.
6. For the Stream: in UniFi Protect, open the camera's Settings > Advanced > RTSP, enable High and save.
7. Store that RTSPS url with `spinner secret --name unifi-protect-g4-pro-rtsps-url`.
8. Run `better-youtube-music restore` again; every step logs `ok`.
9. Stream Deck: key 10 runs `better-youtube-music restore` (see `docs/specs/006-wall/wall.md`).
10. Super+M for the Cinema Panel, as Cinnamon custom shortcut `custom1` (check `custom-list` for a free name):

    ```bash
    P=/org/cinnamon/desktop/keybindings/custom-keybindings/custom1/
    dconf write ${P}name "'Better YouTube Music panel'"
    dconf write ${P}command "'$HOME/.local/bin/better-youtube-music panel'"
    dconf write ${P}binding "['<Super>m']"
    gsettings set org.cinnamon.desktop.keybindings custom-list "['custom0', 'custom1']"
    ```

## Gotchas

- Pear rewrites `config.json` on exit: an edit made while it runs is lost, so restore refuses and says so.
- A Stream window that closes itself means Protect refused the stream: redo step 6.
- `pm2 logs` are in `~/.pm2/logs/better-youtube-music-bridge-*.log`; restore output from the deck in
  `~/.local/state/better-youtube-music/`.
