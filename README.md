# Omarchy Arcade Screensavers

A **10-game collection of theme-adaptive, playable retro arcade screensavers & 3D WebGL showcase** for [Omarchy](https://omarchy.org) (Arch Linux + Hyprland + Quickshell) featuring **Arcade Drop-In Mode**, **4 original 8-bit chiptune soundtracks + 25 SFX**, an **automatic idle rotator** for the 9 QML screensavers, and an **Omarchy Game Vibes 10-Game Arcade Cabinet Hub** headlined by **Tokyo-Night Drift 3D**.

## The Arcade Lineup (9 Wayland Screensavers + 3D WebGL Showcase)

| Game | Slug | Host / Soundtrack | Description |
| --- | --- | --- | --- |
| **Tokyo-Night Drift 3D** *(Featured 3D Showcase)* | `tokyo-drift-3d` | WebGL + GLSL + *128 BPM Darkwave Web Audio* | Real-time Three.js 3D rainy highway drift racer & Auto-AI cyber-highway screensaver with custom GLSL wet-asphalt rain ripples, O-Maze horizon hologram sun, `UnrealBloomPass`, Nitro boost, camera modes, and optional CRT scanlines. |
| **Hypr-Blocks** | `hypr-blocks` | QML + Game Vibes • *Hypr-Pulse* (138 BPM NES) | Tiling-WM Tetris where falling pieces are mini Hyprland windows (`ghostty`, `nvim`, `btop`, `lazygit`, `quickshell`, `omarchy`, `hypr`) with SRS wall kicks, T-spins, Hold, laser clears, workspace pills, and Auto-AI. |
| **Omarchy Platformer** | `platformer` | QML + Game Vibes • *Omarchy Run* (146 BPM NES) | Speedrun across the Omarchy O-Maze logo & wordmark across 7 biomes (Skyline, Citadel, Sky-Islands, Chrono-Beetle Boss, Underwater, Space, Caverns) + procedural stage generator. |
| **O-Maze Runner** | `o-maze` | QML + Game Vibes • *Arcade Pulse* (144 BPM) | Pac-Maze built from symmetrical Omarchy O-Maze corridors with 4 classic-AI daemon ghosts (`SEGFAULT`, `OOM`, `XORG`, `DKMS`), `ROOT ACCESS` power orbs, and BFS survival AI. |
| **Kernel Defenders** | `kernel-defenders` | QML + Game Vibes • *Arcade Pulse* (144 BPM) | Space Invaders / Galaga waves of dive-bombing bugs & clocks attacking destructible `O M A R C H Y` pixel bunkers, package weapon drops, and the Coredump Mothership boss. |
| **Kernel Flight** | `kernel-flight` | QML + Game Vibes • *Synth Vector* (132 BPM OutRun) | 2.5D retro vector/pixel flight simulator over a synthwave horizon & Omarchy O-Maze sun — thread O-Maze Warp Rings, blast Bug Drones, and pull barrel rolls across 4 sectors. |
| **Omarchy Breakout** | `omarchy-breakout` | QML + Game Vibes • *Arcade Pulse* (144 BPM) | Shatter giant pixel-art O-Maze, `OMARCHY` wordmark, and Arch Fortress brick mosaics with Multiball x3, Wide Paddle, Fireball, and Laser capsules. |
| **Wayland Drift** | `wayland-drift` | QML + Game Vibes • *Synth Vector* (132 BPM OutRun) | Sleek glowing vector-line Asteroids with Newtonian thrust & hyperspace warp around a pulsing Omarchy O-Maze core, blasting splitting `X11`/`BLOAT` rocks and Clock UFOs. |
| **Symlink Snake** | `symlink-snake` | QML + Game Vibes • *Hypr-Pulse* (138 BPM NES) | Smoothly interpolated neon cyber-snake collecting Arch packages & golden Clock Boosts, driven by a flood-fill survival Auto-AI. |
| **Omarchy Pinball** | `omarchy-pinball` | QML + Game Vibes • *Arcade Pulse* (144 BPM) | Retro neon pixel pinball table with O-Maze pop bumpers, slingshots, and 7 `O M A R C H Y` drop targets that trigger **Overclock 3-Ball Multiball**. |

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

- **10-Game Arcade Cabinet Hub (`index.html`)**: Full-width **Featured 3D Showcase (`[0]` Tokyo-Night Drift 3D)** above the **`3×3` Classics Grid (`[1]`–`[9]`)**, 2D keyboard navigation (`WASD` / `Arrows`), **Best Score badges** read from `localStorage`, and a live **Theme Preview Switcher** (`Theme: Live/Default`, `Tokyo Night`, `Catppuccin Latte (Light)`, `Gruvbox`, `Everforest`, `Rose Pine`) that syncs into the active game iframe in real time.
- **3D WebGL + GLSL Showcase (`tokyo-drift-3d`)**: 100% offline Three.js renderer with custom wet-asphalt rain-ripple & O-Maze sky dome shaders, `UnrealBloomPass` lighting tuned for both dark and light palettes, procedural Web Audio darkwave synth & tire/engine audio, and Auto-AI Attract/Screensaver mode.
- **Live Omarchy Theme Adaptation**: Polls `~/.local/state/omarchy/current/theme/colors.toml` across dark & light themes (`--demo-themes` cycles themes live every 2.8s), and syncs `#palette=...` / `vibes:palette` across all 10 Game Vibes editions.
- **Arcade Drop-In Mode**: 100% silent in idle Attract Mode; press **`Space`** or **`Enter`** mid-screensaver to take over as **Player 1** (`PLAYER 1 JOINED!`) with soundtrack & SFX kicking in immediately.
- **Locked 60fps HiDPI Rendering**: GPU-upscaled `2×` native pixel-art buffer (`smooth: false`) inside a native fullscreen `xdg_toplevel` Wayland window — zero keyboard lag, instant single-`Esc` dismissal.
- **Native Audio + Game Vibes**: 48kHz stereo PipeWire-native `QtMultimedia` soundtracks & SFX + offline single-file HTML5/WebGL/Web Audio builds for **Omarchy Game Vibes**.
- **Idle Rotator**: `--set-default` rotates randomly across the 9 QML-backed arcade screensavers on every idle trigger.

## Install

### Option A — Omarchy Game Vibes Only (10-Game Arcade Cabinet Hub)
Install directly through stock Omarchy Game Vibes with one command:
```bash
omarchy games vibes install https://github.com/cgranier/omarchy-arcade-screensavers
```

### Option B — Full Pack (9 Wayland Screensavers + Idle Rotator + Native Audio + All 10 Game Vibes Tiles)
```bash
curl -fsSL https://raw.githubusercontent.com/cgranier/omarchy-arcade-screensavers/main/install.sh | bash -s -- --set-default
```

Or from a local clone:
```bash
./install.sh                # Install CLI + 9 QML screensavers + all 10 Game Vibes editions (incl. three.min.js)
./install.sh --set-default  # Also wire the 9-game arcade rotator as your default Omarchy screensaver
```

Revert cleanly anytime:
```bash
./uninstall.sh
```

## CLI Usage

```bash
omarchy-arcade-screensaver force                        # Launch a random QML screensaver from the 9 classics
omarchy-arcade-screensaver --list                       # List all installed QML screensavers
omarchy-arcade-screensaver --game kernel-flight force   # Launch a specific screensaver
omarchy-arcade-screensaver --game omarchy-pinball --play
omarchy-arcade-screensaver --game hypr-blocks --demo-themes
```

## Global & Showcase Controls

- **Arcade Cabinet Hub**: `WASD` / `Arrows` Browse · `Enter` / `0-9` Launch (`0` = Tokyo-Night Drift 3D, `1-9` = Classics) · `R` Random · `Esc` / `Q` Exit
- **Attract Mode**: `Space` / `Enter` = Drop-In as Player 1 · Mouse move / `Esc` / any other key = Exit
- **Play / Drop-In (Classics)**: `WASD` / `Arrows` Move/Steer · `Space` Primary Action (Drop / Fire / Jump / Boost / Nudge) · `Shift` / `C` Secondary Action (Hold / Dash / Warp / Barrel Roll) · `M` Mute/Unmute · `Tab` Auto-AI · `R` Reset · `Esc` / `Q` Quit
- **Tokyo-Night Drift 3D (`tokyo-drift-3d`)**: `A/D` or `←/→` Steer · `W/↑` Throttle · `S/↓/Shift` Drift · `Space` Nitro · `C` Camera (`Chase` / `Low Bumper` / `Cinematic Drift`) · `V` CRT FX · `Tab` Auto-AI · `M` Sound · `R` Reset · `Esc` Pause
