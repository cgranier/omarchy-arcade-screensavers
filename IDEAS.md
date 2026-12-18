# Omarchy Arcade Screensavers — Master Blueprint & Ideas

A collection of theme-adaptive, playable retro arcade screensavers for **Omarchy** (Arch Linux + Hyprland + Quickshell) that double as **Omarchy Game Vibes** titles with synthesized 8-bit chiptune audio.

Built on the battle-tested engine architecture proven in [`omarchy-platformer-screensaver`](../omarchy-platformer-screensaver).

---

## 1. Shared Engine & Host Architecture (Hard-Won Standards)

Every screensaver in this collection shares the same proven runtime contract so we never re-debug Wayland focus, HiDPI lag, or theming:

### Core Design Contract
- **Dual-Host Engine (`engine/*.js`)**: Pure JS simulation + `Context2D` renderer (no DOM or Qt dependencies). Runs identically inside QtQuick `Canvas` (screensaver / desktop app) and HTML5 `<canvas>` (Game Vibes).
- **Zero-Lag HiDPI Rendering (`ArcadeCanvas.qml`)**: Render into a crisp `2×` native pixel-art buffer (`~584px` physical height regardless of monitor DPR) and upscale to fullscreen on the GPU with `smooth: false` (nearest-neighbor). Keeps paint time `< 8ms` on `2400×1600` and 4K displays so the Qt GUI thread stays locked at 60fps with instant key response.
- **Bulletproof Wayland Focus (`WindowPreview.qml`)**:
  - Run as a native fullscreen `xdg_toplevel` QtQuick `Window` (not `wlr-layer-shell`, which fights Hyprland on focus handoff).
  - Map the window *once* via `showFullScreen()` after CLI arg parsing (`visible: false` initially) so Qt never tears down and recreates the Wayland surface.
  - Unset `QT_IM_MODULE`, `QT_IM_MODULES`, `INPUT_METHOD`, and `XMODIFIERS` in `launch.sh` so `fcitx5` never swallows WASD/arrow keys.
  - Guard `Keys.onReleased` with `if (event.isAutoRepeat) return`, include a 1-frame tap latch in the engine, and call `Qt.exit(0)` on `Esc`/`Q` for instant single-tap dismissal.
- **Arcade Drop-In State Machine**:
  - **Attract Mode (`!playerJoined`)**: Smart Auto-AI plays smoothly on screen, cursor hidden (`Qt.BlankCursor`), 450ms launch grace window, mouse movement (`> 8px`) / scroll / click / any non-Space/Enter key exits immediately.
  - **Drop-In (`Space` / `Enter`)**: Flips `playerJoined = true`, triggers `PLAYER 1 JOINED!` banner + cyan shockwave + hitstop + chiptune fanfare, disables mouse-move exit, reveals cursor, and seamlessly hands control from AI to Player 1 right where the run is.
  - Works seamlessly with Omarchy's `ext-idle-notify-v1` idle daemon (`Service.qml`), which cancels the pending lock timer on activity while only `pkill`ing the stock `/usr/lib/omarchy-screensaver` binary.
- **Live Omarchy Theme Adaptation**:
  - Polls `~/.local/state/omarchy/current/theme/colors.toml` + `theme.name` (and accepts `#palette=<json>` in Game Vibes).
  - Works cleanly in both **dark and light themes** by separating light face (`W`) from dark ink (`D`/`B`) in sprites and computing luminance-aware contrast.
  - Supports `--demo-themes` live theme cycling for instant demo videos & GIFs.
- **Game Vibes + 8-Bit Chiptune SFX**:
  - Engine emits lightweight `state.sfxQueue.push({ name, extra })` events.
  - `scripts/build-vibes.py` bundles `engine/*.js` into a single offline `index.html` + `icon.svg` in `~/Games/vibes/<slug>/` with zero-asset Web Audio 8-bit SFX, title screen, pause menu (`Esc`/`P`), `Q` → `history.back()`, and `localStorage` high scores.
- **Arcade Feel / Juice Checklist**:
  - Hitstop freeze frames (40–70ms on big impacts), impact flash frames, shockwave rings, squash & stretch, particle bursts, floating Linux/Omarchy flavor popups, combo/fever `OVERCLOCKED!` streaks, and persistent local high scores (`~/.local/state/omarchy-arcade/`).

### Future Meta-Layer: **Omarchy Arcade Pack (Idle Rotator)**
Once 2–3 games are built, extract `ArcadeCanvas.qml`, `WindowPreview.qml`, `ThemePalette.qml`, and `build-vibes.py` into `shared/` and ship an **`omarchy-arcade-screensaver`** launcher:
- `--random-game` (default on idle): rotates through installed arcade screensavers on every idle trigger.
- `--game <slug>`: launch a specific game directly (`platformer`, `omaze`, `hyprblocks`, `defenders`, etc.).
- One-command installer (`install.sh --set-default`) installs all games into Game Vibes + wires up the idle rotator.

---

## 2. Game Concepts & Detailed Blueprints

### Game 1: **O-Maze Runner** *(Pac-Man)* — Top Viral Pick
- **Visual Hook**: The playable maze *literally is* the **Omarchy O-Maze** geometry (nested symmetrical neon maze corridors rendered in your live theme's accent & border colors), with the `omarchy` wordmark glowing subtly in the center ghost house.
- **Entities & Theme Flavor**:
  - **Hero**: Glowing Omarchy Pac-Cursor / chomper with directional mouth animation and pixel trail.
  - **Dots & Power-Ups**: Tiny package dots (`pacman` pellets) + 4 corner **`SUPER`** power orbs + bonus center spawns (Neovim gem, Hyprland cherry, Arch crystal).
  - **4 Classic-AI Ghosts**:
    - `SEGFAULT` (red, aggressive direct chaser — Blinky)
    - `OOM` (magenta, ambush predictor 4 tiles ahead — Pinky)
    - `XORG` (cyan, flanking pincer — Inky)
    - `DKMS` (yellow/orange, erratic patrol — Clyde)
  - Grabbing a `SUPER` orb triggers `ROOT ACCESS!` / `PATCH MODE!` — ghosts turn frightened cyan/blue, and chomping them pops `FIXED: segfault! 200`, `400`, `800`, `1600` with brief hitstop freeze frames!
- **Stages / Progression**: 4+ maze variations (Classic O-Maze, Dual-Core Twin Maze, Hyper-Tunnel Warp Maze, Procedural Symmetrical Maze).
- **Auto-AI**: BFS shortest-path pellet collector + ghost danger-field repulsion + opportunistic frightened-ghost hunter. Looks hypnotic weaving tight corners at 60fps.
- **Drop-In Controls**: `WASD` / `Arrows` with pre-turn corner buffering (celeste-grade responsiveness so turns feel effortless), `Space` for `OVERCLOCK` speed burst when meter is full, `Esc`/`Q` to quit.

---

### Game 2: **Hypr-Blocks** *(Tiling-WM Tetris)* — Top Viral Pick
- **Visual Hook**: A love letter to Hyprland! Every falling tetromino is rendered as **stylized mini tiled app windows** (`ghostty`, `nvim`, `btop`, `lazygit`, `quickshell`, `firefox`, `spotify`) with live theme borders, rounded pixel corners, tiny status bars, and Hyprland-style gaps.
- **Layout**: Widescreen screensaver canvas with the glowing tiled workspace board centered, framed by a live **Hyprland Workspace Bar** (`1 2 3 4`), Next-Window queue, Hold-Window slot, live **APM / Lines / Level** HUD, and subtle animated theme grid backdrop.
- **Juice & Mechanics**:
  - Modern Guideline Tetris: 7-bag randomizer, SRS wall kicks, ghost landing preview, lock delay, hard drop (`Space`) with impact squash & screen thump, soft drop, Hold (`C`/`Shift`).
  - Line clear popups: `TILED!`, `DOUBLE SPLIT!`, `TRIPLE WORKSPACE!`, **`4x HYPR-CLEAR!`** with horizontal laser sweep + shockwave!
  - Back-to-back T-spins & Tetrises trigger **`OVERCLOCKED!`** rainbow/accent border glow.
- **Auto-AI**: Real-time Dellacherie/heuristic Tetris evaluator (minimizes holes, bumpiness, aggregate height; prioritizes 4-line Tetrises) running at crisp arcade cadence (fast enough to be mesmerizing, slow enough to watch pieces snap in cleanly).
- **Drop-In Controls**: `A`/`D` or `←`/`→` Move (with DAS/ARR), `W`/`↑`/`X` Rotate CW, `Z` Rotate CCW, `S`/`↓` Soft Drop, `Space` Hard Drop, `C`/`Shift` Hold, `Tab` Auto-AI, `Esc`/`Q` Quit.

---

### Game 3: **Kernel Defenders** *(Space Invaders / Galaga)*
- **Visual Hook**: Waves of pixel-art Linux bugs (`segfault`, `race-cond`, `memory-leak`, `X11`) and swooping alarm clocks descend in formation toward **destructible `O M A R C H Y` pixel-block shields** protecting the bottom defense line!
- **Gameplay & Power-Ups**:
  - Galaga-style diving attack runs (enemies peel out of formation in curved arcs!).
  - Destroying dive-bombers drops theme-colored package pods:
    - `+hyprland` → Triple Spread Shot
    - `+ripgrep` → Piercing Rail Laser
    - `+btop` → Shield Repair (`O M A R C H Y` letters regenerate!)
    - `+pacman` → Rapid Overclock Fire
  - Every 3rd wave: **Coredump Mothership** or **Chrono-Dreadnought** multi-phase boss!
- **Auto-AI**: Predictive bullet dodger + dive-bomber interceptor + power-up collector.
- **Drop-In Controls**: `A`/`D` or `←`/`→` Strafe, `Space` Fire (hold for auto-fire), `Shift` Barrel-Roll Invuln Dash, `Esc`/`Q` Quit.

---

### Game 4: **Kernel Flight** *(Retro Vector / OutRun Flight Simulator — Carlos's Idea!)*
- **Visual Hook**: Low-altitude retro arcade flight simulator inspired by *After Burner*, *Star Fox*, and *OutRun* — rendered in crisp 2.5D pseudo-3D pixel/vector art using your live Omarchy theme!
- **Visuals & Atmosphere**:
  - Scrolling perspective synthwave/wireframe grid terrain + low-poly mountain ridges + glowing theme-accent sun/moon with the **Omarchy O-Maze** etched across the horizon.
  - Sleek pixel/vector fighter jet viewed from behind with dynamic banking roll, twin thruster trails, speed lines, and cockpit HUD (`ALT`, `MACH`, `HDG`, `LOCK`, `INSTALL TIME`).
  - Fly through glowing **O-Maze Warp Rings** for speed boosts (`MACH 2.0!`, `OVERCLOCKED!`), dodge/shoot down incoming **Bug Drones**, **Clock Missiles**, and **Floating Monolith Towers**.
  - Biome transitions as you fly: **Neon Grid Dusk** → **Cloud Kernel Canyon** → **Deep Space Orbit** → **Matrix Wireframe Tunnel**.
- **Auto-AI**: Smooth cinematic autopilot banking gracefully through O-Maze warp rings, barrel-rolling past missiles, and locking onto bug squadrons — genuinely jaw-dropping on an idle ultrawide/HiDPI display!
- **Drop-In Controls**: `WASD` / `Arrows` Pitch & Bank, `Space` Vulcan Cannon / Lock-On Missile, `Shift` Afterburner Boost, `Q`/`E` (or double-tap Left/Right) Barrel Roll!

---

### Game 5: **Omarchy Breakout** *(Arkanoid)*
- **Visual Hook**: Each stage's brick formation is a giant pixel-art mosaic:
  - Stage 1: Giant **Omarchy O-Maze** logo
  - Stage 2: Full **`O M A R C H Y`** wordmark
  - Stage 3: Arch Linux triangle + Tux pixel mosaic
  - Stage 4+: Procedural symmetrical neon fortresses
- **Juice & Mechanics**:
  - Ball leaves a glowing motion ribbon; brick hits trigger micro-hitstop, debris pixels, and escalating combo pitch (`x2`, `x4`, `OVERCLOCKED!` fireball mode that tears straight through bricks!).
  - Falling package capsules: `MULTIBALL (x3)`, `WIDE PADDLE`, `LASER`, `MAGNET`, `SLOW CLOCK`.
- **Auto-AI**: Smooth predictive bounce-tracker with intentional edge-spin aiming so rallies stay fast and dynamic (never stuck in boring vertical loops).
- **Drop-In Controls**: `A`/`D` or `←`/`→` (or mouse!) Move Paddle, `Space` Launch / Fire Lasers, `Shift` Dash-Slam Paddle for speed boost.

---

### Game 6: **Omarchy Pinball** *(Retro Pixel Pinball)*
- **Visual Hook**: Full crisp retro pixel-art arcade pinball table themed live to your Omarchy palette:
  - Center **O-Maze Bumper Cluster** that flashes on every bounce
  - Top **`O-M-A-R-C-H-Y`** roll-over lanes & drop targets (light all 7 for **3-BALL OVERCLOCK MULTIBALL!**)
  - Side **Hyprland Warp Ramp** + spinning **Install Clock** bonus wheel + tilt-free ball save!
- **Auto-AI**: Smart flipper timing with realistic slight variance so it chains ramp shots and multiball chaos cleanly.
- **Drop-In Controls**: `A`/`←`/`Left Shift` Left Flipper, `D`/`→`/`Right Shift` Right Flipper, `Space` Plunger / Nudge, `Esc`/`Q` Quit.

---

### Game 7: **Wayland Drift** *(Vector Asteroids)*
- **Visual Hook**: Ultra-clean glowing vector-line aesthetic (looks razor sharp on both dark and light themes!) with subtle CRT phosphor bloom and scanlines.
- **Gameplay**: Pilot a sleek vector triangle ship with Newtonian thrust & drift around a pulsing **Omarchy O-Maze Core**, blasting splitting `X11` / `BLOAT` / `LEGACY` polygon asteroids and dodging hostile **Clock UFOs**.
- **Auto-AI**: Smooth thruster + lead-target aiming AI that drifts cinematically around the screen.
- **Drop-In Controls**: `A`/`D` or `←`/`→` Rotate, `W`/`↑` Thrust, `Space` Fire, `Shift` Hyperspace Warp Dash.

---

### Game 8: **Symlink Snake** *(Cyber-Snake)*
- **Visual Hook**: High-FPS neon pixel snake with smooth interpolated movement, glowing gradient tail segments, and animated O-Maze walls.
- **Gameplay**: Eating package apples (`+hyprland`, `+neovim`, `+ghostty`) grows the snake and speeds up the combo meter; periodic golden **Clock Apples** grant bonus points and shrink-boost portals.
- **Auto-AI**: A* + safe-tail-reachability solver (never boxes itself in!), creating mesmerizing full-screen geometric coils until you drop in.
- **Drop-In Controls**: `WASD` / `Arrows` with 2-input turn queue (so fast U-turns never self-collide), `Space` Turbo Slither boost.

---

## 3. Recommended Build Roadmap

| Phase | Milestone | Why First |
|-------|-----------|-----------|
| **Phase 1** | Extract `shared/` host (`ArcadeCanvas.qml`, `WindowPreview.qml`, `ThemePalette.qml`, `vibes_builder.py`) | Every new game only needs `engine/` + `icon.svg` — cuts build time per game by ~60% |
| **Phase 2** | Build **Hypr-Blocks** OR **O-Maze Runner** OR **Kernel Flight** | Pick our flagship #2 release to drop on X & GitHub! |
| **Phase 3** | Build 2 more genres (e.g., **Kernel Defenders** + **Omarchy Breakout**) | Gives true arcade variety across genres |
| **Phase 4** | Ship **`omarchy-arcade-screensaver` Pack & Idle Rotator** | One install → rotating playable screensavers on every idle + full Game Vibes arcade shelf |

---

## 4. Open Decisions Before Scaffolding Game #1
1. **Which game do we build first?**
   - **O-Maze Runner** *(instant visual hook — the maze IS the Omarchy logo)*
   - **Hypr-Blocks** *(tiling-WM Tetris — ultra-relatable to Hyprland/Omarchy users)*
   - **Kernel Flight** *(retro 2.5D vector/pixel flight sim — your original idea, totally distinct vibe from 2D pixel platformers!)*
2. **Repo structure:**
   - **Monorepo** (`omarchy-arcade-screensavers/` containing `shared/` + `games/<slug>/` + unified installer & idle rotator), OR
   - **Separate standalone repo per game** (like `omarchy-platformer-screensaver`)?
