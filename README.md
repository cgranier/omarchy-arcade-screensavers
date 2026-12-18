# Omarchy Arcade Screensavers

A monorepo of **theme-adaptive, playable retro arcade screensavers** for [Omarchy](https://omarchy.org) (Arch Linux + Hyprland + Quickshell) with **Arcade Drop-In Mode**, **native 8-bit chiptune soundtracks & SFX**, an **automatic idle rotator**, and **Omarchy Game Vibes** editions.

![Hypr-Blocks on Tokyo Night](docs/screenshots/hypr-blocks-dark.png)
![Hypr-Blocks Drop-In on Catppuccin Latte](docs/screenshots/hypr-blocks-light.png)

## Games Included

| Game | Slug | Description |
| --- | --- | --- |
| **Hypr-Blocks** | `hypr-blocks` | Tiling-WM Tetris where falling pieces are mini Hyprland windows (`ghostty`, `nvim`, `btop`, `lazygit`, `quickshell`, `omarchy`, `hypr`) with SRS wall kicks, T-spins, Hold, laser clears, workspace pills, and a chill Auto-AI. |
| **Omarchy Platformer** | `platformer` | Speedrun across the Omarchy O-Maze logo & wordmark across 7 biomes (Skyline, Citadel, Sky-Islands, Chrono-Beetle Boss, Underwater, Space, Caverns) + procedural stage generator. |

See [IDEAS.md](IDEAS.md) for the upcoming arcade roadmap (O-Maze Runner, Kernel Defenders, Kernel Flight, Breakout, Pinball, Wayland Drift, Symlink Snake).

## Features

- **Live Omarchy Theme Adaptation**: Polls `~/.local/state/omarchy/current/theme/colors.toml` across both dark & light themes (`--demo-themes` cycles themes live).
- **Arcade Drop-In Mode**: Completely silent in idle Attract Mode; press **`Space`** or **`Enter`** mid-screensaver to take over as **Player 1** (`PLAYER 1 JOINED!`) with 8-bit chiptune soundtrack & SFX kicking in immediately.
- **Locked 60fps HiDPI Rendering**: GPU-upscaled `2×` native pixel-art buffer (`smooth: false`) inside a native fullscreen `xdg_toplevel` Wayland window for zero keyboard lag and instant single-`Esc` dismissal.
- **Native Audio + Game Vibes**: Synthesized 48kHz stereo PipeWire-native `QtMultimedia` soundtracks/SFX for desktop + single-file offline HTML5/Web Audio builds for **Omarchy Game Vibes**.
- **Idle Rotator**: `--set-default` rotates randomly across installed arcade screensavers every time your screen goes idle.

## Install

```bash
./install.sh                # Install CLI + Game Vibes editions (keeps current default screensaver)
./install.sh --set-default  # Also wire up the arcade rotator as your default Omarchy screensaver
```

Revert cleanly anytime:
```bash
./uninstall.sh
```

## CLI Usage

```bash
omarchy-arcade-screensaver force                       # Launch a random game from the pack
omarchy-arcade-screensaver --list                      # List installed games
omarchy-arcade-screensaver --game hypr-blocks force    # Launch Hypr-Blocks screensaver
omarchy-arcade-screensaver --game platformer force     # Launch Omarchy Platformer screensaver
omarchy-arcade-screensaver --game hypr-blocks --play   # Immediate play mode with chiptune audio
omarchy-arcade-screensaver --game hypr-blocks --demo-themes
```

## Controls

- **Attract Mode**: `Space` / `Enter` = Drop-In as Player 1 · Mouse move / `Esc` / any other key = Exit
- **Global**: `M` = Mute/Unmute audio · `Tab` = Toggle Auto-AI · `R` = Restart · `Esc` / `Q` = Quit
- **Hypr-Blocks**: `A`/`D` or `←`/`→` Move · `W`/`↑`/`X` Rotate CW · `Z` Rotate CCW · `S`/`↓` Soft Drop · `Space` Hard Drop · `C`/`Shift` Hold
- **Omarchy Platformer**: `A`/`D` or `←`/`→` Move · `Space`/`W`/`↑` Jump / 2× Jump / Swim · `Shift`/`K` Dash · `1–7` Stage · `G` Random Stage

## Adding a New Game

1. Create `games/<slug>/engine/*.js`, `games/<slug>/game.json`, `games/<slug>/icon.svg`, and a ~20-line `games/<slug>/CanvasHost.qml` wrapping `shared/ArcadeCanvas.qml`.
2. Run `python3 shared/build-vibes.py --all` and `./install.sh`.
