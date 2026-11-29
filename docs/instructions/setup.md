# Setup

1. Run `~/install.sh`: it installs Pear Desktop as `~/.local/bin/pear-desktop` (pinned, sha512-checked).
2. `cd ~/Repositories/better-youtube-music && mise install && yarn install && yarn build`.
3. `ln -sfn ~/Repositories/better-youtube-music/bin/better-youtube-music ~/.local/bin/better-youtube-music`.
4. Quit Pear if it runs, then run `better-youtube-music restore`: it writes Pear's config, starts Pear and the bridge.
5. Sign in to Google once in Pear's window: press the chevron in the hover bar to browse, then Sign in.
6. Run `better-youtube-music restore` again; every step logs `ok`.
7. Stream Deck: key 10 runs `better-youtube-music restore` (see `docs/specs/006-wall/wall.md`).
8. Super+M for the Cinema Panel, as Cinnamon custom shortcut `custom1` (check `custom-list` for a free name):

   ```bash
   P=/org/cinnamon/desktop/keybindings/custom-keybindings/custom1/
   dconf write ${P}name "'Better YouTube Music panel'"
   dconf write ${P}command "'$HOME/.local/bin/better-youtube-music panel'"
   dconf write ${P}binding "['<Super>m']"
   gsettings set org.cinnamon.desktop.keybindings custom-list "['custom0', 'custom1']"
   ```

## Windows

1. Install Pear Desktop with its per-user installer (it lands in `%LOCALAPPDATA%\Programs\youtube-music`), Google
   Chrome and mise; elsewhere, name them with `BETTER_YOUTUBE_MUSIC_PEAR` and `BETTER_YOUTUBE_MUSIC_CHROME`.
2. In the clone: `mise install; yarn install; yarn build`.
3. Quit Pear if it runs, then run `.\bin\better-youtube-music.cmd restore`; sign in to Google once in Pear's window.
4. Run it again; every step logs `ok`. CI's "Restore (Windows)" job runs the same on a fresh machine.

## Gotchas

- On a fresh profile, Pear's options start from its own defaults: a partial `options` would hide its window.
- Pear rewrites `config.json` on exit: an edit made while it runs is lost, so restore refuses and says so.
- `pm2 logs` are in `~/.pm2/logs/better-youtube-music-bridge-*.log`; restore output from the deck in
  `~/.local/state/better-youtube-music/`.
