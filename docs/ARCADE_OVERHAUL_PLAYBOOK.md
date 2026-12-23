# Omarchy Arcade — Multi-Agent Overhaul & Playtest Playbook

A repeatable, battle-tested studio pipeline (proven on **`silicon-raid` in v4.3.0**) to upgrade all **16 earlier games** in `omarchy-arcade-screensavers` from single-file prototypes to deep, modular, human-playtested arcade classics.

---

## 1. The 3-Stage Studio Pipeline (Per Game)

Every overhaul follows the same 3-stage loop that transformed `silicon-raid`:

### Stage 1 — Modular Specialist Overhaul (`/teamwork`)
Instead of one generalist editing a monolith, split the game's engine into **4–6 genre-appropriate modules** (`games/<slug>/engine/*.js`, wired via `game.json` `modules` + `CanvasHost.qml` + `shared/build-vibes.py`) and assign **one specialist agent per domain**:
- **Unified Balance & Module Contract**: Every specialist writes against a single `BALANCE` contract (`mechanics.js`) defining speed caps, telegraph minimums (`>= 0.45s`), hitbox clarity, color semantics (pure theme-adaptive `pal.*`, zero hardcoded `#hex`/`rgba`), and entity caps.
- **Dual-Host Hygiene**: Zero `ctx.ellipse()` / `ctx.roundRect()` in 2D QML engines; full dark + light theme (`pal.isLight`) coverage; intact Attract Mode (`!state.manualMode`) + Drop-In (`triggerDropIn`, `setInput`, `setPointer`).

### Stage 2 — 3-Tier Human-Latency Playtest & Sweet-Spot Tuning
Spin up a dedicated **Playtest & Balance Tuner** agent that plays the game **30+ full runs** in `manualMode: true` using **3 realistic simulated human profiles** across 8–10 seeds each:
1. **Casual / First-Timer** (~220ms reaction latency, imperfect dodging, reactive resource use)
   - *Target*: Rarely dies to cheap hits in the first 15s; reaches early climax (Boss 1 / Stage 2) ~75–85% of runs; clears Stage 1 ~50–70% of runs; feels challenged without frustration.
2. **Solid Arcade Player** (~120ms latency, uses core mechanics deliberately)
   - *Target*: Clears early stages reliably (85–100%), hits genuine tension in mid/late stages, clears full campaign ~40–75% of runs.
3. **Ace / Veteran** (~70ms latency, chases scoring mechanics — graze, drift chains, combos, speedrun lines)
   - *Target*: Clears full campaign ~85–100% while chasing high ranks / leaderboard scores.

The playtester diagnoses the **top real friction bugs** (point-blank spawns, soft-locks, impossible overlaps, spongy bosses, sluggish controls), tunes iteratively over 2–4 passes, and leaves a permanent automated **`test-balance.js`** regression suite in the game folder.

### Stage 3 — Verification & Local Install
Before Carlos playtests or we tag a release:
- `node games/<slug>/test-balance.js` passes 100% (multi-seed campaigns, invariants, render matrix, determinism).
- `python3 shared/build-vibes.py <slug>` builds cleanly.
- `QT_QPA_PLATFORM=offscreen qml6 shared/WindowPreview.qml -- --game-qml games/<slug>/CanvasHost.qml` renders with zero QML/JS errors across dark, light, attract, and play modes (or headless Chromium WebGL check for 3D games).
- Local `./install.sh` + hands-on playtest by Carlos → commit, tag, and push.

---

## 2. Specialist Roster Blueprints by Genre

| Genre | Games | 5–6 Specialist Modules |
| :--- | :--- | :--- |
| **Shooters / Action** | `silicon-raid` ✅, `kernel-defenders`, `kernel-flight`, `wayland-drift`, `kernel-command` | 1. `levels.js` (sectors/waves/hazards) · 2. `enemies_air.js` (formations/AI) · 3. `enemies_ground.js` or `hazards.js` · 4. `player.js` (ship/weapons/controls) · 5. `bosses.js` (unique multi-part bosses) · 6. `mechanics.js` (scoring/fairness/BALANCE) |
| **Racers / Flight** | `wayland-racer`, `arch-lander` | 1. `courses.js` (biomes/routes/terrain) · 2. `traffic.js` or `hazards.js` (rivals/obstacles/wind) · 3. `vehicle.js` (handling/drift/thrusters) · 4. `visuals.js` (scenery/parallax/VFX) · 5. `mechanics.js` (checkpoints/fuel/combo/BALANCE) |
| **Classic Arcade / Maze / Brick** | `platformer`, `o-maze`, `omarchy-breakout`, `symlink-snake`, `hypr-blocks`, `omarchy-pinball` | 1. `stages.js` (handcrafted + procedural stages) · 2. `entities.js` (ghosts/enemies/bricks/bumpers) · 3. `player.js` (feel/coyote-time/cornering/flippers) · 4. `powerups.js` (pickups/combos/missions) · 5. `mechanics.js` (pacing/anti-softlock/BALANCE) |
| **3D WebGL Showcases** | `tokyo-drift-3d`, `flight-sim-3d`, `orbital-station-3d`, `pinball-3d` | 1. World/Track Geometry & Set-Pieces (e.g. jumps, canyons, ramps) · 2. Craft/Vehicle/Ball Physics & Feel · 3. Traffic/Enemies/Missions · 4. Shaders/Lighting/VFX/Camera · 5. Game Loop, Scoring & Balance (with Node physics-core harness + Chromium WebGL check) |

---

## 3. Prioritized Rollout Roadmap (17 Games)

Ordered by **fun-factor & visual ROI** — biggest leap from current baseline first.

### Reference Benchmark (Done)
- [x] **`silicon-raid`** *(v4.3.0)* — 7 modules, 4 unique bosses, Focus-Fire/Graze/Overclock, 3-tier playtested (`test-balance.js`).

### Wave 1 — High-Impact 2D Action Classics
- [x] **`kernel-defenders`** *(v4.5.0 — 6 modules, `test-balance.js`)* — 4 space sectors, 6 bug archetypes + Commander tractor beams, 3-tier weapons + overdrive capsules + Daemon Wingman, 4 unique multi-part bosses, 3-tier playtested (Casual 60% S1 / Solid 100-100-80-50% / Ace 100% 12-wave, 0% `<15s` hits, bosses 16.8–33.4s).
- [x] **`kernel-flight`** *(v4.6.0 — 6 modules, `test-balance.js`)* — 4 distinct 2.5D vector biomes, chained O-Maze warp rings, auto-lock Homing Missiles, Barrel-Roll plasma deflection, 4 unique multi-part Sector Cruiser bosses, 3-tier playtested (Casual 70% S1 / Solid 100-100-90-80% / Ace 90% 4-sector, 0% `<15s` hits, bosses 18.4–23.5s).
- [x] **`wayland-racer`** *(v4.7.0 — 6 modules, `test-balance.js`)* — 4 OutRun biomes (with Tokyo Bay skyline & true 3D vaulted neon tunnels), Scenic/Express branching forks, Slipstream drafting & Apex Drift boost, batched smooth 60fps road pass, telegraphed turn-signal traffic (0 walls), 4 named Street Rival duels, 3-tier playtested (Casual 100% CP1 / 60% CP2; Solid 70–80% 4-stage + 3.0 rivals; Ace 100% 4-stage + 4.0 rivals).
- [x] **`wayland-drift`** *(v4.8.0 — 6 modules, `test-balance.js`)* — 4 deep-space vector sectors (Ion Arcs, Gravity Pulses, safe-spawn ring), 4 asteroid archetypes + Clock UFO / Hunter Dart / Minelayer, hazard-avoiding Safe Blink-Warp, LV1–3 weapons & overdrive capsules, 4 multi-part vector bosses, 3-tier playtested (Casual 50% S1 / Solid 100-90-80-70% / Ace 90% 12-wave, 0% `<15s` hits, bosses 18.5–30.0s).

### Wave 2 — Iconic Arcade & Precision Classics
- [ ] **`o-maze`** *(currently 1 module, ~3.3k lines)* — Distinct daemon ghost personalities, sector maze variations, combo chain scoring, crisp corner buffering, and Root Access power synergies.
- [ ] **`omarchy-breakout`** *(currently 1 module, ~2.5k lines)* — Rich mosaic stage designs, special brick types, boss stages, anti-horizontal-loop ball physics, and tight paddle/capsule balance.
- [ ] **`arch-lander`** *(currently 1 module, ~4.0k lines)* — Distinct planetary canyon biomes, telegraphed thermal/wind gusts, risk-reward landing pads, and finely tuned thrust/gravity forgiveness.
- [ ] **`kernel-command`** *(currently 1 module, ~4.0k lines)* — Node upgrade perks, distinct incoming threats (MIRVs, stealth gliders, bombers), chain-explosion combo loop, and fair late-wave pacing.
- [ ] **`platformer`** *(currently 3 modules, ~7.9k lines)* — Polish coyote time / jump buffering, richer world hazards & enemy variety, speedrun medal pacing, and playtest-verified difficulty ramp across all 7 worlds.

### Wave 3 — Pure-Mechanics & Physics Classics
- [ ] **`omarchy-pinball`** *(currently 1 module, ~2.5k lines)* — Deeper table missions/modes, crisp flipper dead-zone & ball-save fairness, multiball frenzy, and anti-drain center-post tuning.
- [ ] **`symlink-snake`** *(currently 1 module, ~2.3k lines)* — Portal chain combos, stage-specific filesystem hazards, safe spawn rules (never spawning food/hazards unfairly), and smooth speed ramp.
- [ ] **`hypr-blocks`** *(currently 2 modules, ~4.5k lines)* — Already super tight; audit marathon/overclock speed curve, T-spin/combo rewards, lock-delay fairness, and Attract Mode showcase AI.

### Wave 4 — 3D WebGL Showcases
- [ ] **`tokyo-drift-3d`** — Add **ramps/jumps**, rival midnight street racers, dynamic traffic lane telegraphing, drift-combo multiplier tuning, and split expressway routes.
- [ ] **`flight-sim-3d`** — Add canyon flight missions, aerial target/ring chains, flight-model & camera damping polish, and dynamic weather lighting.
- [ ] **`orbital-station-3d`** — Tighten shuttle thruster/docking feel, deeper orbital defense waves, subsystem repair objectives, and station set-pieces.
- [ ] **`pinball-3d`** — Deepen 3D table shots/ramps, multiball wizard mode, flipper physics tuning, and lighting choreography.

---

## 4. Operating Rules for Every Overhaul
1. **One game per release cycle** (`v4.4.0`, `v4.5.0`, ...) so Carlos can playtest each upgraded game cleanly and give real feedback before tagging.
2. **Never break the Cabinet or Screensaver host**: preserve `createGame`, `stepGame`, `renderGame`, `setInput`, `setPointer`, `clearInputs`, `triggerDropIn`, `toggleManualMode`, `restartGame`, `nextStage`, `generateRandom`, `jumpToStage`, `setThemeName`, `loadSavedScores`.
3. **Always leave `test-balance.js` behind**: every overhauled 2D game keeps its automated balance & render verification suite so future edits can't introduce regressions.
4. **Keep `docs/ARCADE_OVERHAUL_PLAYBOOK.md` updated**: check off each game and note its release tag + headline playtest metrics as we ship!
