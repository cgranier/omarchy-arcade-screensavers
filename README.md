# Omarchy Arcade Screensavers

A complete **9-game collection of theme-adaptive, playable retro arcade screensavers** for [Omarchy](https://omarchy.org) (Arch Linux + Hyprland + Quickshell) with **Arcade Drop-In Mode**, **4 original 8-bit chiptune soundtracks + 25 SFX**, an **automatic idle rotator**, and **Omarchy Game Vibes** editions.

## The Arcade Lineup (9 Playable Screensavers)

| Game | Slug | Soundtrack | Description |
| --- | --- | --- | --- |
| **Hypr-Blocks** | `hypr-blocks` | *Hypr-Pulse* (138 BPM NES) | Tiling-WM Tetris where falling pieces are mini Hyprland windows (`ghostty`, `nvim`, `btop`, `lazygit`, `quickshell`, `omarchy`, `hypr`) with SRS wall kicks, T-spins, Hold, laser clears, workspace pills, and Auto-AI. |
| **Omarchy Platformer** | `platformer` | *Omarchy Run* (146 BPM NES) | Speedrun across the Omarchy O-Maze logo & wordmark across 7 biomes (Skyline, Citadel, Sky-Islands, Chrono-Beetle Boss, Underwater, Space, Caverns) + procedural stage generator. |
| **O-Maze Runner** | `o-maze` | *Arcade Pulse* (144 BPM) | Pac-Maze built from symmetrical Omarchy O-Maze corridors with 4 classic-AI daemon ghosts (`SEGFAULT`, `OOM`, `XORG`, `DKMS`), `ROOT ACCESS` power orbs, and BFS survival AI. |
| **Kernel Defenders** | `kernel-defenders` | *Arcade Pulse* (144 BPM) | Space Invaders / Galaga waves of dive-bombing bugs & clocks attacking destructible `O M A R C H Y` pixel bunkers, package weapon drops, and the Coredump Mothership boss. |
| **Kernel Flight** | `kernel-flight` | *Synth Vector* (132 BPM OutRun) | 2.5D retro vector/pixel flight simulator over a synthwave horizon & Omarchy O-Maze sun — thread O-Maze Warp Rings, blast Bug Drones, and pull barrel rolls across 4 sectors. |
| **Omarchy Breakout** | `omarchy-breakout` | *Arcade Pulse* (144 BPM) | Shatter giant pixel-art O-Maze, `OMARCHY` wordmark, and Arch Fortress brick mosaics with Multiball x3, Wide Paddle, Fireball, and Laser capsules. |
| **Wayland Drift** | `wayland-drift` | *Synth Vector* (132 BPM OutRun) | Sleek glowing vector-line Asteroids with Newtonian thrust & hyperspace warp around a pulsing Omarchy O-Maze core, blasting splitting `X11`/`BLOAT` rocks and Clock UFOs. |
| **Symlink Snake** | `symlink-snake` | *Hypr-Pulse* (138 BPM NES) | Smoothly interpolated neon cyber-snake collecting Arch packages & golden Clock Boosts, driven by a flood-fill survival Auto-AI. |
| **Omarchy Pinball** | `omarchy-pinball` | *Arcade Pulse* (144 BPM) | Retro neon pixel pinball table with O-Maze pop bumpers, slingshots, and 7 `O M A R C H Y` drop targets that trigger **Overclock 3-Ball Multiball**. |

## Gallery

| Hypr-Blocks (Dark) | Hypr-Blocks (Light + Drop-In) |
| --- | --- |
| ![Hypr-Blocks Dark](docs/screenshots/hypr-blocks-dark.png) | ![Hypr-Blocks Light](docs/screenshots/hypr-blocks-light.png) |

| Kernel Flight (2.5D Flight Sim) | O-Maze Runner |
| --- | --- |
| ![Kernel Flight](docs/screenshots/kernel-flight.png) | ![O-Maze Runner](docs/screenshots/o-maze.png) |

| Kernel Defenders | Omarchy Pinball |
| --- | --- |
| ![Kernel Defenders](docs/screenshots/kernel-defenders.png) | ![Omarchy Pinball](docs/screenshots/omarchy-pinball.png) |

| Omarchy Breakout | Wayland Drift |
| --- | --- |
| ![Omarchy Breakout](docs/screenshots/omarchy-breakout.png) | ![Wayland Drift](docs/screenshots/wayland-drift.png) |

| Symlink Snake | Omarchy Platformer |
| --- | --- |
| ![Symlink Snake](docs/screenshots/symlink-snake.png) | ![Omarchy Platformer](docs/screenshots/platformer.png) |

## Features

- **Live Omarchy Theme Adaptation**: Polls `~/.local/state/omarchy/current/theme/colors.toml` across dark & light themes (`--demo-themes` cycles themes live every 2.8s).
- **Arcade Drop-In Mode**: 100% silent in idle Attract Mode; press **`Space`** or **`Enter`** mid-screensaver to take over as **Player 1** (`PLAYER 1 JOINED!`) with 8-bit chiptune soundtrack & SFX kicking in immediately.
- **Locked 60fps HiDPI Rendering**: GPU-upscaled `2×` native pixel-art buffer (`smooth: false`) inside a native fullscreen `xdg_toplevel` Wayland window — zero keyboard lag, instant single-`Esc` dismissal.
- **Native Audio + Game Vibes**: 48kHz stereo PipeWire-native `QtMultimedia` soundtracks & SFX + offline single-file HTML5/Web Audio builds for **Omarchy Game Vibes**.
- **Idle Rotator**: `--set-default` rotates randomly across all 9 installed arcade screensavers on every idle trigger.

## Install

### Option A — Omarchy Game Vibes Only (9-Game Arcade Cabinet Hub)
Install directly through stock Omarchy Game Vibes with one command:
```bash
omarchy games vibes install https://github.com/cgranier/omarchy-arcade-screensavers
```

### Option B — Full Pack (All 9 Screensavers + Idle Rotator + Native Audio + Individual Game Vibes Tiles)
```bash
curl -fsSL https://raw.githubusercontent.com/cgranier/omarchy-arcade-screensavers/main/install.sh | bash -s -- --set-default
```

Or from a local clone:
```bash
./install.sh                # Install CLI + all 9 Game Vibes editions
./install.sh --set-default  # Also wire the 9-game arcade rotator as your default Omarchy screensaver
```

Revert cleanly anytime:
```bash
./uninstall.sh
```

## CLI Usage

```bash
omarchy-arcade-screensaver force                        # Launch a random game from all 9
omarchy-arcade-screensaver --list                       # List all installed games
omarchy-arcade-screensaver --game kernel-flight force   # Launch a specific screensaver
omarchy-arcade-screensaver --game omarchy-pinball --play
omarchy-arcade-screensaver --game hypr-blocks --demo-themes
```

## Global Controls

- **Attract Mode**: `Space` / `Enter` = Drop-In as Player 1 · Mouse move / `Esc` / any other key = Exit
- **Play / Drop-In**: `WASD` / `Arrows` Move/Steer · `Space` Primary Action (Drop / Fire / Jump / Boost / Nudge) · `Shift` / `C` Secondary Action (Hold / Dash / Warp / Barrel Roll) · `M` Mute/Unmute · `Tab` Auto-AI · `R` Reset · `Esc` / `Q` Quit
