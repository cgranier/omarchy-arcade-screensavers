#!/usr/bin/env python3
"""
Generic Omarchy Game Vibes single-file bundler for the omarchy-arcade-screensavers monorepo.
Reads games/<slug>/game.json and bundles its pure-JS engine modules into games/<slug>/index.html
with live #palette=<json> theming, Web Audio 8-bit chiptune SFX, and Game Vibes Esc/P/Q UX.

Usage:
  python3 shared/build-vibes.py hypr-blocks
  python3 shared/build-vibes.py --all
"""

import json
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
GAMES_DIR = ROOT / "games"


def strip_qml_directives(src: str) -> str:
    out = []
    for line in src.splitlines():
        if re.match(r"^\s*\.pragma\s+", line):
            continue
        if re.match(r"^\s*\.import\s+", line):
            continue
        out.append(line)
    return "\n".join(out)


def build_module_iife(name: str, src: str, exports: list[str], deps: list[str]) -> str:
    body = strip_qml_directives(src)
    dep_str = ", ".join(deps)
    exp_pairs = ", ".join(f"{e}: {e}" for e in exports)
    return f"const {name} = (function({dep_str}) {{\n{body}\nreturn {{ {exp_pairs} }};\n}})({dep_str});"


def build_game(slug: str) -> pathlib.Path:
    game_dir = GAMES_DIR / slug
    meta_path = game_dir / "game.json"
    if not meta_path.is_file():
        raise FileNotFoundError(f"Missing {meta_path}")

    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    if meta.get("customHtml"):
        out_path = game_dir / "index.html"
        bundler = game_dir / "build.py"  # showcases with split sources bundle themselves
        if bundler.is_file():
            subprocess.run([sys.executable, str(bundler)], check=True)
        if not out_path.is_file():
            raise FileNotFoundError(f"Missing custom HTML {out_path}")
        print(f"Verified custom HTML {out_path} ({out_path.stat().st_size:,} bytes)")
        return out_path

    vibes_slug = meta.get("vibesSlug", slug)
    title = meta["title"]
    subtitle = meta.get("subtitle", "OMARCHY ARCADE")
    description = meta["description"]
    controls_html = meta.get("controlsHtml", "")
    input_profile = meta.get("inputProfile", "tetris")
    bgm_style = meta.get("bgmStyle", "")
    if not bgm_style:
        ch_path = game_dir / "CanvasHost.qml"
        ch_txt = ch_path.read_text(encoding="utf-8") if ch_path.is_file() else ""
        if "bgm_platformer" in ch_txt:
            bgm_style = "platformer"
        elif "bgm_synth" in ch_txt:
            bgm_style = "synth"
        elif "bgm_arcade" in ch_txt:
            bgm_style = "arcade"
        else:
            bgm_style = "blocks"
    stages_json = json.dumps(meta.get("stages", []))
    has_stages = bool(meta.get("stages"))
    stage_picker_html = '<div class="stages" id="stagePicker"></div>' if has_stages else ""

    module_blocks = []
    for mod in meta["modules"]:
        src = (game_dir / mod["file"]).read_text(encoding="utf-8")
        module_blocks.append(
            build_module_iife(mod["name"], src, mod["exports"], mod.get("deps", []))
        )
    bundle = "\n\n".join(module_blocks)

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{title}</title>
  <meta name="description" content="{description}">
  <style>
    :root {{
      --background: #1a1b26;
      --darker_background: #0e0e14;
      --lighter_background: #24283b;
      --foreground: #a9b1d6;
      --bright_foreground: #c0caf5;
      --accent: #7aa2f7;
      --muted: #414868;
      --green: #9ece6a;
      --red: #f7768e;
      --yellow: #e0af68;
      --cyan: #449dab;
    }}
    * {{ box-sizing: border-box; margin: 0; padding: 0; user-select: none; }}
    html, body {{
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: var(--darker_background);
      color: var(--foreground);
      font-family: ui-monospace, "JetBrains Mono", "Fira Code", monospace;
    }}
    canvas {{
      display: block;
      width: 100vw;
      height: 100vh;
      image-rendering: pixelated;
      image-rendering: crisp-edges;
    }}
    .overlay {{
      position: fixed;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      background: color-mix(in srgb, var(--darker_background) 64%, transparent);
      backdrop-filter: blur(2px);
      z-index: 10;
    }}
    .overlay.hidden {{ display: none; }}
    .card {{
      width: min(580px, 92vw);
      background: color-mix(in srgb, var(--darker_background) 95%, transparent);
      border: 2px solid var(--accent);
      padding: 24px 28px;
      text-align: center;
      box-shadow: 0 18px 48px rgba(0, 0, 0, 0.45);
    }}
    .badge {{
      display: inline-block;
      font-size: 11px;
      letter-spacing: 0.14em;
      color: var(--green);
      margin-bottom: 8px;
      text-transform: uppercase;
    }}
    h1 {{
      font-size: clamp(22px, 4vw, 30px);
      letter-spacing: 0.08em;
      color: var(--bright_foreground);
      margin-bottom: 8px;
    }}
    .tagline {{
      font-size: 13px;
      color: var(--foreground);
      margin-bottom: 18px;
      line-height: 1.45;
    }}
    .stages {{
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      justify-content: center;
      margin-bottom: 16px;
    }}
    .stage-btn {{
      background: var(--lighter_background);
      color: var(--foreground);
      border: 1px solid var(--muted);
      padding: 5px 9px;
      font-family: inherit;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
    }}
    .stage-btn:hover, .stage-btn.active {{
      border-color: var(--accent);
      color: var(--bright_foreground);
      background: color-mix(in srgb, var(--accent) 22%, var(--lighter_background));
    }}
    .primary-btn {{
      display: inline-block;
      background: var(--accent);
      color: var(--darker_background);
      border: none;
      padding: 10px 26px;
      font-family: inherit;
      font-size: 14px;
      font-weight: 800;
      letter-spacing: 0.08em;
      cursor: pointer;
      margin-bottom: 14px;
    }}
    .primary-btn:hover {{ filter: brightness(1.1); }}
    .controls {{
      font-size: 11px;
      color: var(--foreground);
      line-height: 1.8;
      margin-top: 4px;
    }}
    .key {{
      display: inline-block;
      padding: 1px 6px;
      border: 1px solid var(--muted);
      background: var(--lighter_background);
      color: var(--bright_foreground);
      font-weight: 700;
      font-size: 10px;
      margin: 0 2px;
    }}
    .leave {{
      margin-top: 12px;
      font-size: 11px;
      color: var(--muted);
    }}
    .credits {{
      margin-top: 10px;
      padding-top: 8px;
      border-top: 1px solid color-mix(in srgb, var(--muted) 45%, transparent);
      font-size: 10px;
      letter-spacing: 0.06em;
      color: var(--muted);
    }}
    .credits strong {{
      color: var(--accent);
      font-weight: 700;
    }}
    .credits span {{
      color: var(--cyan);
      font-weight: 700;
    }}
    .pause-actions {{
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      justify-content: center;
      margin: 16px 0 10px;
    }}
    .sec-btn {{
      background: var(--lighter_background);
      color: var(--bright_foreground);
      border: 1px solid var(--muted);
      padding: 8px 14px;
      font-family: inherit;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }}
    .sec-btn:hover {{ border-color: var(--accent); }}
    .sec-btn.danger:hover {{ border-color: var(--red); color: var(--red); }}
  </style>
</head>
<body>
  <canvas id="game"></canvas>

  <div id="titleOverlay" class="overlay">
    <div class="card">
      <div class="badge">{subtitle}</div>
      <h1>{title.upper()}</h1>
      <p class="tagline">{description}</p>
      {stage_picker_html}
      <button id="playBtn" class="primary-btn">PRESS SPACE TO PLAY</button>
      <div class="controls">{controls_html}</div>
      <p class="leave">Press <span class="key">ESC</span> to return to Game Vibes</p>
      <p class="credits">Built by <strong>@cgranier</strong> with <span>Neon</span></p>
    </div>
  </div>

  <div id="pauseOverlay" class="overlay hidden">
    <div class="card">
      <div class="badge" id="pauseLabel">PAUSED</div>
      <h1>PAUSED</h1>
      <div class="pause-actions">
        <button id="resumeBtn" class="primary-btn" style="margin:0;">RESUME (ESC)</button>
        <button id="restartBtn" class="sec-btn">RESTART (R)</button>
        <button id="soundBtn" class="sec-btn">SOUND: ON (M)</button>
        <button id="aiBtn" class="sec-btn">TOGGLE AUTO-AI (TAB)</button>
        <button id="leaveBtn" class="sec-btn danger">BACK TO GAME VIBES (Q)</button>
      </div>
      <p class="leave">Press <span class="key">Q</span> to go back to Game Vibes</p>
      <p class="credits">Built by <strong>@cgranier</strong> with <span>Neon</span></p>
    </div>
  </div>

  <script>
  (function() {{
    "use strict";

{bundle}

    const NAME = "{vibes_slug}";

    function launchParam(name) {{
      return new URLSearchParams(location.hash.slice(1)).get(name);
    }}

    function hexLuminance(hex) {{
      const s = String(hex || "").replace("#", "");
      if (s.length !== 6) return 0.1;
      return 0.2126 * (parseInt(s.slice(0, 2), 16) / 255)
           + 0.7152 * (parseInt(s.slice(2, 4), 16) / 255)
           + 0.0722 * (parseInt(s.slice(4, 6), 16) / 255);
    }}

    function mixHex(hexA, hexB, t) {{
      const a = String(hexA || "#000000").replace("#", "");
      const b = String(hexB || "#ffffff").replace("#", "");
      if (a.length !== 6 || b.length !== 6) return hexA;
      const r = Math.round(parseInt(a.slice(0, 2), 16) * (1 - t) + parseInt(b.slice(0, 2), 16) * t);
      const g = Math.round(parseInt(a.slice(2, 4), 16) * (1 - t) + parseInt(b.slice(2, 4), 16) * t);
      const bl = Math.round(parseInt(a.slice(4, 6), 16) * (1 - t) + parseInt(b.slice(4, 6), 16) * t);
      const p2 = n => (n < 16 ? "0" : "") + Math.max(0, Math.min(255, n)).toString(16);
      return "#" + p2(r) + p2(g) + p2(bl);
    }}

    function validHex(v) {{
      return typeof v === "string" && /^#[0-9a-f]{{6}}$/i.test(v) ? v : "";
    }}

    function buildPaletteFromRaw(raw) {{
      raw = raw || {{}};
      const bg = validHex(raw.background) || validHex(raw.color0) || "#1a1b26";
      const fg = validHex(raw.foreground) || validHex(raw.color7) || "#a9b1d6";
      const modeVal = (raw.mode === "light" || raw.mode === "dark")
        ? raw.mode
        : ((raw.theme_type === "light" || raw.theme_type === "dark") ? raw.theme_type : (hexLuminance(bg) > 0.55 ? "light" : "dark"));
      const isLight = modeVal === "light";

      const red = validHex(raw.red) || validHex(raw.color1) || "#f7768e";
      const yellow = validHex(raw.yellow) || validHex(raw.color3) || "#e0af68";
      const green = validHex(raw.green) || validHex(raw.color2) || "#9ece6a";
      const cyan = validHex(raw.cyan) || validHex(raw.color6) || "#449dab";
      const accent = validHex(raw.accent) || validHex(raw.blue) || validHex(raw.color4) || "#7aa2f7";
      const magenta = validHex(raw.magenta) || validHex(raw.purple) || validHex(raw.color5) || "#ad8ee6";

      const pal = {{
        isLight, bg,
        darkBg: validHex(raw.dark_background) || validHex(raw.dark_bg) || mixHex(bg, "#000000", isLight ? 0.04 : 0.22),
        darkerBg: validHex(raw.darker_background) || validHex(raw.darker_bg) || mixHex(bg, "#000000", isLight ? 0.08 : 0.40),
        lightBg: validHex(raw.lighter_background) || mixHex(bg, fg, isLight ? 0.08 : 0.12),
        selection: validHex(raw.selection) || validHex(raw.selection_background) || mixHex(bg, fg, 0.14),
        muted: validHex(raw.muted) || validHex(raw.color8) || mixHex(bg, fg, 0.35),
        fg,
        darkFg: validHex(raw.dark_foreground) || mixHex(fg, bg, 0.40),
        brightFg: validHex(raw.bright_foreground) || validHex(raw.color15) || mixHex(fg, isLight ? "#000000" : "#ffffff", 0.25),
        accent, red,
        brightRed: validHex(raw.bright_red) || validHex(raw.color9) || red,
        yellow,
        brightYellow: validHex(raw.bright_yellow) || validHex(raw.color11) || yellow,
        orange: validHex(raw.orange) || mixHex(red, yellow, 0.5),
        green,
        brightGreen: validHex(raw.bright_green) || validHex(raw.color10) || green,
        cyan,
        brightCyan: validHex(raw.bright_cyan) || validHex(raw.color14) || cyan,
        blue: validHex(raw.blue) || validHex(raw.color4) || accent,
        magenta,
        brightMagenta: validHex(raw.bright_magenta) || validHex(raw.color13) || magenta,
      }};

      const rootStyle = document.documentElement.style;
      rootStyle.setProperty("--background", pal.bg);
      rootStyle.setProperty("--darker_background", pal.darkerBg);
      rootStyle.setProperty("--lighter_background", pal.lightBg);
      rootStyle.setProperty("--foreground", pal.fg);
      rootStyle.setProperty("--bright_foreground", pal.brightFg);
      rootStyle.setProperty("--accent", pal.accent);
      rootStyle.setProperty("--muted", pal.muted);
      rootStyle.setProperty("--green", pal.green);
      rootStyle.setProperty("--red", pal.red);
      rootStyle.setProperty("--yellow", pal.yellow);
      rootStyle.setProperty("--cyan", pal.cyan);
      return pal;
    }}

    function buildPaletteFromHash() {{
      let raw = {{}};
      try {{ raw = JSON.parse(launchParam("palette") || "{{}}"); }} catch {{ raw = {{}}; }}
      return buildPaletteFromRaw(raw);
    }}

    const saved = {{
      get(key, fallback) {{
        try {{ const v = JSON.parse(localStorage.getItem(`omarchy-game:${{NAME}}:${{key}}`)); return v ?? fallback; }}
        catch {{ return fallback; }}
      }},
      set(key, value) {{
        try {{ localStorage.setItem(`omarchy-game:${{NAME}}:${{key}}`, JSON.stringify(value)); }} catch {{}}
      }},
    }};

    // Synthesized 8-bit Web Audio chiptune SFX + 16-bar looping BGM sequencer
    let audioCtx = null;
    let soundEnabled = saved.get("sound", true);
    let bgmTimer = null;
    let bgmStep = 0;

    function midiFreq(m) {{ return 440 * Math.pow(2, (m - 69) / 12); }}

    const BGM_STYLE = "{bgm_style}";
    const BGM_TRACKS = {{
      blocks: {{
        bpm: 138, lead: "square", bass: "triangle",
        chords: [
          [57,[0,3,7]], [57,[0,3,7]], [53,[0,4,7]], [55,[0,4,7]],
          [60,[0,4,7]], [55,[0,4,7]], [57,[0,3,7]], [52,[0,4,7]],
          [53,[0,4,7]], [55,[0,4,7]], [60,[0,4,7]], [57,[0,3,7]],
          [50,[0,3,7]], [53,[0,4,7]], [52,[0,4,7]], [52,[0,4,7]],
        ],
        melody: [
          [[0,76,4],[4,72,2],[6,74,2],[8,76,3],[11,79,3],[14,76,2]],
          [[0,74,4],[4,72,2],[6,71,2],[8,69,6],[14,72,2]],
          [[0,77,4],[4,76,2],[6,74,2],[8,72,4],[12,74,4]],
          [[0,79,4],[4,77,2],[6,76,2],[8,74,6],[14,71,2]],
          [[0,72,3],[3,76,3],[6,79,2],[8,84,4],[12,83,2],[14,79,2]],
          [[0,79,4],[4,77,2],[6,74,2],[8,71,4],[12,74,4]],
          [[0,76,3],[3,72,3],[6,69,2],[8,72,4],[12,76,4]],
          [[0,76,4],[4,74,2],[6,71,2],[8,76,6],[14,79,2]],
          [[0,81,4],[4,79,2],[6,77,2],[8,76,4],[12,77,4]],
          [[0,79,4],[4,77,2],[6,74,2],[8,79,6],[14,81,2]],
          [[0,84,4],[4,83,2],[6,79,2],[8,76,4],[12,79,4]],
          [[0,81,3],[3,79,3],[6,76,2],[8,72,6],[14,74,2]],
          [[0,74,3],[3,77,3],[6,81,2],[8,79,4],[12,77,4]],
          [[0,77,4],[4,76,2],[6,74,2],[8,72,4],[12,76,4]],
          [[0,76,3],[3,79,3],[6,80,2],[8,83,4],[12,80,4]],
          [[0,83,2],[2,80,2],[4,76,2],[6,71,2],[8,76,4],[12,74,2],[14,71,2]],
        ]
      }},
      platformer: {{
        bpm: 148, lead: "square", bass: "triangle",
        chords: [
          [60,[0,4,7]], [55,[0,4,7]], [57,[0,3,7]], [53,[0,4,7]],
          [60,[0,4,7]], [53,[0,4,7]], [55,[0,4,7]], [55,[0,4,7]],
          [57,[0,3,7]], [53,[0,4,7]], [60,[0,4,7]], [55,[0,4,7]],
          [50,[0,3,7]], [53,[0,4,7]], [55,[0,4,7]], [60,[0,4,7]],
        ],
        melody: [
          [[0,72,2],[2,76,2],[4,79,4],[8,84,4],[12,79,4]],
          [[0,83,3],[3,79,3],[6,74,2],[8,79,6],[14,76,2]],
          [[0,76,2],[2,79,2],[4,81,4],[8,84,3],[11,81,3],[14,79,2]],
          [[0,77,4],[4,76,2],[6,72,2],[8,77,4],[12,81,4]],
          [[0,84,4],[4,79,2],[6,76,2],[8,72,4],[12,76,4]],
          [[0,77,2],[2,81,2],[4,84,4],[8,81,4],[12,77,4]],
          [[0,79,4],[4,83,2],[6,86,2],[8,83,4],[12,79,4]],
          [[0,79,2],[2,81,2],[4,83,4],[8,86,4],[12,83,4]],
          [[0,81,4],[4,84,2],[6,88,2],[8,84,4],[12,81,4]],
          [[0,81,2],[2,77,2],[4,72,4],[8,77,4],[12,81,4]],
          [[0,84,4],[4,88,2],[6,84,2],[8,79,4],[12,76,4]],
          [[0,79,3],[3,83,3],[6,86,2],[8,83,6],[14,79,2]],
          [[0,74,2],[2,77,2],[4,81,4],[8,86,4],[12,81,4]],
          [[0,81,2],[2,77,2],[4,79,4],[8,81,4],[12,84,4]],
          [[0,86,4],[4,83,2],[6,79,2],[8,83,4],[12,86,4]],
          [[0,88,4],[4,84,4],[8,79,4],[12,84,4]],
        ]
      }},
      arcade: {{
        bpm: 144, lead: "square", bass: "sawtooth",
        chords: [
          [52,[0,3,7]], [52,[0,3,7]], [55,[0,4,7]], [57,[0,3,7]],
          [52,[0,3,7]], [59,[0,3,7]], [57,[0,3,7]], [59,[0,4,7]],
          [48,[0,4,7]], [50,[0,4,7]], [52,[0,3,7]], [55,[0,4,7]],
          [48,[0,4,7]], [50,[0,4,7]], [59,[0,4,7]], [52,[0,3,7]],
        ],
        melody: [
          [[0,76,2],[2,79,2],[4,83,2],[6,79,2],[8,76,4],[12,74,4]],
          [[0,76,2],[2,79,2],[4,83,4],[8,86,4],[12,83,4]],
          [[0,79,2],[2,83,2],[4,86,4],[8,83,4],[12,79,4]],
          [[0,81,3],[3,79,3],[6,76,2],[8,81,4],[12,79,4]],
          [[0,76,2],[2,74,2],[4,71,4],[8,76,4],[12,79,4]],
          [[0,83,4],[4,79,2],[6,78,2],[8,74,4],[12,78,4]],
          [[0,76,2],[2,79,2],[4,81,4],[8,79,4],[12,76,4]],
          [[0,78,4],[4,79,2],[6,83,2],[8,87,6],[14,83,2]],
          [[0,84,3],[3,79,3],[6,76,2],[8,84,4],[12,83,4]],
          [[0,86,3],[3,81,3],[6,78,2],[8,86,4],[12,83,4]],
          [[0,88,4],[4,86,2],[6,83,2],[8,79,4],[12,76,4]],
          [[0,79,2],[2,83,2],[4,86,4],[8,88,4],[12,86,4]],
          [[0,84,2],[2,83,2],[4,79,4],[8,84,4],[12,79,4]],
          [[0,81,2],[2,83,2],[4,86,4],[8,81,4],[12,78,4]],
          [[0,83,3],[3,87,3],[6,91,2],[8,87,4],[12,83,4]],
          [[0,88,4],[4,83,2],[6,79,2],[8,76,6],[14,79,2]],
        ]
      }},
      synth: {{
        bpm: 126, lead: "sawtooth", bass: "sawtooth",
        chords: [
          [50,[0,3,7]], [50,[0,3,7]], [46,[0,4,7]], [48,[0,4,7]],
          [53,[0,4,7]], [48,[0,4,7]], [50,[0,3,7]], [45,[0,4,7]],
          [46,[0,4,7]], [48,[0,4,7]], [50,[0,3,7]], [53,[0,4,7]],
          [46,[0,4,7]], [48,[0,4,7]], [45,[0,4,7]], [50,[0,3,7]],
        ],
        melody: [
          [[0,74,6],[6,77,2],[8,81,4],[12,79,4]],
          [[0,77,4],[4,74,4],[8,72,6],[14,74,2]],
          [[0,70,6],[6,74,2],[8,77,4],[12,74,4]],
          [[0,72,4],[4,76,4],[8,79,6],[14,76,2]],
          [[0,77,6],[6,81,2],[8,84,4],[12,81,4]],
          [[0,79,4],[4,76,4],[8,72,4],[12,76,4]],
          [[0,74,6],[6,72,2],[8,69,4],[12,74,4]],
          [[0,73,4],[4,76,4],[8,81,6],[14,79,2]],
          [[0,82,6],[6,81,2],[8,77,4],[12,74,4]],
          [[0,79,6],[6,76,2],[8,72,4],[12,76,4]],
          [[0,81,6],[6,77,2],[8,74,4],[12,77,4]],
          [[0,84,4],[4,81,4],[8,77,4],[12,81,4]],
          [[0,82,4],[4,77,4],[8,74,4],[12,77,4]],
          [[0,79,4],[4,76,4],[8,79,4],[12,84,4]],
          [[0,81,4],[4,76,4],[8,73,4],[12,76,4]],
          [[0,74,8],[8,81,4],[12,77,4]],
        ]
      }}
    }};
    const ACTIVE_BGM = BGM_TRACKS[BGM_STYLE] || BGM_TRACKS.blocks;

    function ensureAudio() {{
      if (!soundEnabled) return null;
      if (!audioCtx) {{
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) audioCtx = new Ctx();
      }}
      if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(() => {{}});
      return audioCtx;
    }}

    function stepBgm() {{
      if (!soundEnabled || uiMode !== "playing" || !gameState.manualMode) return;
      const ctx = ensureAudio();
      if (!ctx) return;
      const stepSec = 60 / ACTIVE_BGM.bpm / 4;
      const bar = Math.floor(bgmStep / 16) % 16;
      const s = bgmStep % 16;
      const [root, triad] = ACTIVE_BGM.chords[bar];

      for (const [off, midi, len] of ACTIVE_BGM.melody[bar]) {{
        if (off === s) beep(midiFreq(midi), midiFreq(midi), len * stepSec * 0.9, ACTIVE_BGM.lead, 0.032);
      }}
      if (s % 2 === 0) {{
        const e = s >> 1;
        const bassMidi = root - 12 + (e === 6 ? triad[2] : (e % 2 === 1 ? 12 : 0));
        beep(midiFreq(bassMidi), midiFreq(bassMidi), stepSec * 1.7, ACTIVE_BGM.bass, ACTIVE_BGM.bass === "sawtooth" ? 0.030 : 0.052);
        const arpMidi = root + triad[e % 3] + (e % 4 === 3 ? 12 : 0);
        beep(midiFreq(arpMidi), midiFreq(arpMidi), stepSec * 1.1, "square", 0.014);
      }}
      if (s === 0 || s === 8 || (BGM_STYLE !== "synth" && s === 10)) beep(140, 42, 0.065, "triangle", 0.058);
      if (s === 4 || s === 12) beep(220, 110, 0.055, "sawtooth", 0.024);
      bgmStep = (bgmStep + 1) % 256;
    }}

    function syncBgmLoop() {{
      const want = soundEnabled && uiMode === "playing" && gameState.manualMode;
      if (want && !bgmTimer) {{
        bgmTimer = setInterval(stepBgm, Math.round((60 / ACTIVE_BGM.bpm / 4) * 1000));
      }} else if (!want && bgmTimer) {{
        clearInterval(bgmTimer);
        bgmTimer = null;
      }}
    }}

    function beep(f0, f1, dur, type, vol, delay) {{
      const ctx = ensureAudio();
      if (!ctx) return;
      const t0 = ctx.currentTime + (delay || 0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || "square";
      osc.frequency.setValueAtTime(Math.max(30, f0), t0);
      if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);
      gain.gain.setValueAtTime(vol || 0.06, t0);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.01);
    }}

    function playSfx(evt) {{
      if (!soundEnabled || uiMode !== "playing") return;
      const comboMult = Math.pow(1.09, Math.min(8, Math.max(0, evt.extra || 0)));
      switch (evt.name) {{
        case "move":    beep(240, 260, 0.025, "triangle", 0.035); break;
        case "rotate":  beep(360, 480, 0.045, "square", 0.045); break;
        case "hold":    beep(310, 420, 0.06, "triangle", 0.05); break;
        case "drop":    beep(190, 82, 0.075, "sawtooth", 0.065); break;
        case "lock":    beep(130, 95, 0.035, "triangle", 0.04); break;
        case "clear1":  beep(440 * comboMult, 660 * comboMult, 0.09, "square", 0.065); break;
        case "clear2":
          beep(440 * comboMult, 587 * comboMult, 0.08, "square", 0.07);
          beep(587 * comboMult, 880 * comboMult, 0.10, "square", 0.07, 0.06);
          break;
        case "clear3":
          beep(523 * comboMult, 659 * comboMult, 0.08, "square", 0.075);
          beep(659 * comboMult, 784 * comboMult, 0.08, "square", 0.075, 0.06);
          beep(784 * comboMult, 1046 * comboMult, 0.12, "square", 0.08, 0.12);
          break;
        case "tetris":
        case "tspin":
          beep(523, 523, 0.07, "square", 0.085, 0.00);
          beep(659, 659, 0.07, "square", 0.085, 0.06);
          beep(784, 784, 0.07, "square", 0.085, 0.12);
          beep(1046, 1318, 0.20, "square", 0.095, 0.18);
          break;
        case "levelup":
          beep(440, 440, 0.07, "triangle", 0.075, 0.00);
          beep(554, 554, 0.07, "triangle", 0.075, 0.07);
          beep(659, 880, 0.15, "triangle", 0.085, 0.14);
          break;
        case "dropin":
          beep(523, 523, 0.07, "square", 0.07, 0.00);
          beep(659, 659, 0.07, "square", 0.07, 0.07);
          beep(784, 784, 0.11, "square", 0.08, 0.14);
          break;
        case "gameover":
          beep(330, 180, 0.16, "sawtooth", 0.08, 0.00);
          beep(180, 75, 0.28, "sawtooth", 0.085, 0.14);
          break;
        case "jump":       beep(240, 520, 0.09, "square", 0.07); break;
        case "doublejump": beep(420, 780, 0.10, "square", 0.07); break;
        case "swim":       beep(210, 340, 0.08, "triangle", 0.07); break;
        case "dash":       beep(520, 140, 0.11, "sawtooth", 0.06); break;
        case "spring":     beep(220, 880, 0.16, "square", 0.08); break;
        case "pkg": {{
          const pitch = 660 + ((evt.extra || 0) % 6) * 55;
          beep(pitch, pitch * 1.35, 0.07, "square", 0.06);
          break;
        }}
        case "stomp": {{
          const mult = Math.pow(1.12, Math.min(6, evt.extra || 1));
          beep(300 * mult, 140, 0.07, "square", 0.08);
          beep(440 * mult, 680 * mult, 0.08, "square", 0.06, 0.04);
          break;
        }}
        case "clock":
          beep(1040, 1040, 0.06, "triangle", 0.08);
          beep(1320, 1320, 0.08, "triangle", 0.07, 0.05);
          break;
        case "bosshit":
          beep(150, 55, 0.16, "sawtooth", 0.10);
          beep(640, 960, 0.11, "square", 0.08, 0.05);
          break;
        case "bossko":
          beep(180, 40, 0.35, "sawtooth", 0.11);
          beep(523, 523, 0.09, "square", 0.08, 0.10);
          beep(659, 659, 0.09, "square", 0.08, 0.19);
          beep(784, 784, 0.09, "square", 0.08, 0.28);
          beep(1046, 1046, 0.22, "square", 0.09, 0.37);
          break;
        case "victory":
          beep(523, 523, 0.08, "square", 0.08, 0.00);
          beep(659, 659, 0.08, "square", 0.08, 0.08);
          beep(784, 784, 0.08, "square", 0.08, 0.16);
          beep(1046, 1046, 0.22, "square", 0.09, 0.24);
          break;
        case "hurt":
          beep(220, 85, 0.14, "sawtooth", 0.08);
          break;
      }}
    }}

    const INPUT_PROFILE = "{input_profile}";
    const STAGE_LABELS = {stages_json};
    const canvas = document.getElementById("game");
    const ctx = canvas.getContext("2d");
    const titleOverlay = document.getElementById("titleOverlay");
    const pauseOverlay = document.getElementById("pauseOverlay");
    const pauseLabel = document.getElementById("pauseLabel");
    const stagePicker = document.getElementById("stagePicker");
    const soundBtn = document.getElementById("soundBtn");

    let pal = buildPaletteFromHash();
    window.addEventListener("hashchange", () => {{ pal = buildPaletteFromHash(); }});
    window.addEventListener("vibes:palette", (e) => {{ if (e && e.detail) pal = buildPaletteFromRaw(e.detail); }});
    window.addEventListener("message", (e) => {{
      if (e && e.data && e.data.type === "vibes:palette" && e.data.palette) {{
        pal = buildPaletteFromRaw(e.data.palette);
      }}
    }});

    const seedParam = launchParam("seed");
    const initialSeed = seedParam !== null ? (Number(seedParam) || 42) : 0;
    const gameState = INPUT_PROFILE === "platformer"
      ? Game.createGame(false, initialSeed ? -1 : 0, initialSeed > 0, initialSeed)
      : Game.createGame({{ manualMode: false, initialSeed }});
    gameState.showAttractHint = false;
    Game.loadSavedScores(gameState, saved.get("scores", {{}}));

    let uiMode = "title";
    let selectedStage = initialSeed ? -1 : 0;

    function doRestart() {{
      if (Game.restartGame) Game.restartGame(gameState);
      else if (Game.restartStage) Game.restartStage(gameState);
    }}
    function doRandom(seed) {{
      if (Game.generateRandom) Game.generateRandom(gameState, seed || 0);
      else if (Game.generateRandomStage) Game.generateRandomStage(gameState, seed || 0);
    }}
    function doClearInputs() {{
      if (Game.clearInputs) Game.clearInputs(gameState);
      else {{
        Game.setInput(gameState, "left", false);
        Game.setInput(gameState, "right", false);
        Game.setInput(gameState, "jump", false);
      }}
    }}

    function renderStageButtons() {{
      if (!stagePicker || STAGE_LABELS.length === 0) return;
      stagePicker.innerHTML = "";
      for (const s of STAGE_LABELS) {{
        const btn = document.createElement("button");
        btn.className = "stage-btn" + (selectedStage === s.idx ? " active" : "");
        btn.textContent = s.label;
        btn.onclick = () => {{
          selectedStage = s.idx;
          renderStageButtons();
          if (s.idx < 0) doRandom(initialSeed || 0);
          else if (Game.jumpToStage) Game.jumpToStage(gameState, s.idx);
        }};
        stagePicker.appendChild(btn);
      }}
    }}
    renderStageButtons();

    function updateSoundLabel() {{
      soundBtn.textContent = "SOUND: " + (soundEnabled ? "ON (M)" : "OFF (M)");
      syncBgmLoop();
    }}
    updateSoundLabel();

    function leaveToGameVibes() {{
      if (launchParam("cabinet") === "1" && window.parent && window.parent !== window) {{
        try {{ window.parent.postMessage({{ type: "arcade:back" }}, "*"); return; }} catch {{}}
      }}
      if (history.length > 1) history.back();
      else window.close();
    }}

    function startPlaying() {{
      ensureAudio();
      uiMode = "playing";
      titleOverlay.classList.add("hidden");
      pauseOverlay.classList.add("hidden");
      gameState.showAttractHint = true;
      if (STAGE_LABELS.length > 0) {{
        if (selectedStage < 0) doRandom(initialSeed || 0);
        else if (Game.jumpToStage) Game.jumpToStage(gameState, selectedStage);
      }} else {{
        doRestart();
      }}
      Game.triggerDropIn(gameState);
      bgmStep = 0;
      syncBgmLoop();
    }}

    function formatPauseLabel() {{
      if (gameState.level && typeof gameState.level === "object" && gameState.level.code) {{
        return gameState.level.code + "  " + gameState.level.name;
      }}
      const parts = ["SCORE " + (gameState.score || 0)];
      if (gameState.lines !== undefined) parts.push("LINES " + gameState.lines);
      else if (gameState.wave !== undefined) parts.push("WAVE " + gameState.wave);
      else if (gameState.snake) parts.push("LENGTH " + gameState.snake.length);
      else if (gameState.ringsCleared !== undefined) parts.push("RINGS " + gameState.ringsCleared);
      else if (gameState.stageName) parts.push("STAGE " + ((gameState.stageIdx || 0) + 1));
      else if (typeof gameState.level === "number") parts.push("LEVEL " + gameState.level);
      else if (gameState.ballsLeft !== undefined) parts.push("BALLS " + gameState.ballsLeft);
      return parts.join("  •  ");
    }}

    function setPaused(paused) {{
      if (uiMode === "title") return;
      uiMode = paused ? "paused" : "playing";
      pauseOverlay.classList.toggle("hidden", !paused);
      if (paused) {{
        pauseLabel.textContent = formatPauseLabel();
        doClearInputs();
      }}
      syncBgmLoop();
    }}

    document.getElementById("playBtn").onclick = startPlaying;
    document.getElementById("resumeBtn").onclick = () => setPaused(false);
    document.getElementById("restartBtn").onclick = () => {{ doRestart(); setPaused(false); }};
    soundBtn.onclick = () => {{
      soundEnabled = !soundEnabled;
      saved.set("sound", soundEnabled);
      updateSoundLabel();
    }};
    document.getElementById("aiBtn").onclick = () => {{ Game.toggleManualMode(gameState); setPaused(false); syncBgmLoop(); }};
    document.getElementById("leaveBtn").onclick = leaveToGameVibes;

    window.addEventListener("keydown", (e) => {{
      const code = e.code;

      if (uiMode === "title") {{
        if (code === "Escape" || code === "KeyQ") {{ e.preventDefault(); leaveToGameVibes(); }}
        else if (code === "Space" || code === "Enter") {{ e.preventDefault(); startPlaying(); }}
        else if (STAGE_LABELS.length > 0 && code >= "Digit1" && code <= "Digit7") {{
          e.preventDefault();
          selectedStage = Number(code.slice(5)) - 1;
          renderStageButtons();
          if (Game.jumpToStage) Game.jumpToStage(gameState, selectedStage);
        }} else if (STAGE_LABELS.length > 0 && code === "KeyG") {{
          e.preventDefault();
          selectedStage = -1;
          renderStageButtons();
          doRandom(0);
        }}
        return;
      }}

      if (uiMode === "paused") {{
        if (code === "Escape" || code === "KeyP" || code === "Space") {{ e.preventDefault(); setPaused(false); }}
        else if (code === "KeyQ") {{ e.preventDefault(); leaveToGameVibes(); }}
        else if (code === "KeyR") {{ e.preventDefault(); doRestart(); setPaused(false); }}
        else if (code === "KeyG") {{ e.preventDefault(); doRandom(0); setPaused(false); }}
        else if (code === "KeyM") {{ e.preventDefault(); soundEnabled = !soundEnabled; saved.set("sound", soundEnabled); updateSoundLabel(); }}
        else if (code === "Tab") {{ e.preventDefault(); Game.toggleManualMode(gameState); setPaused(false); syncBgmLoop(); }}
        return;
      }}

      if (code === "Escape" || code === "KeyP") {{ e.preventDefault(); setPaused(true); return; }}
      if (code === "KeyM") {{ e.preventDefault(); soundEnabled = !soundEnabled; saved.set("sound", soundEnabled); updateSoundLabel(); return; }}
      if (code === "Tab") {{ e.preventDefault(); Game.toggleManualMode(gameState); syncBgmLoop(); return; }}
      if (code === "KeyR") {{ e.preventDefault(); doRestart(); return; }}
      if (code === "KeyG") {{ e.preventDefault(); doRandom(0); return; }}
      if (code === "KeyN") {{
        e.preventDefault();
        if (gameState.stageIndex !== undefined) {{
          if (gameState.stageIndex < 0) doRandom(0);
          else if (Game.jumpToStage) Game.jumpToStage(gameState, gameState.stageIndex + 1);
        }} else if (Game.nextStage) {{
          Game.nextStage(gameState);
        }}
        return;
      }}
      if (code === "KeyI") {{ e.preventDefault(); if (!e.repeat) Game.setInput(gameState, "invertY", true); return; }}
      if (code >= "Digit1" && code <= "Digit9") {{ e.preventDefault(); if (Game.jumpToStage) Game.jumpToStage(gameState, Number(code.slice(5)) - 1); return; }}

      if (!gameState.manualMode && (code === "Space" || code === "Enter" || code === "ArrowLeft" || code === "ArrowRight" || code === "KeyA" || code === "KeyD" || code === "KeyW" || code === "ArrowUp")) {{
        Game.triggerDropIn(gameState);
        syncBgmLoop();
      }}

      if (INPUT_PROFILE === "platformer") {{
        if (code === "ArrowLeft" || code === "KeyA") {{ e.preventDefault(); Game.setInput(gameState, "left", true); }}
        if (code === "ArrowRight" || code === "KeyD") {{ e.preventDefault(); Game.setInput(gameState, "right", true); }}
        if (code === "Space" || code === "ArrowUp" || code === "KeyW") {{ e.preventDefault(); if (!e.repeat) Game.setInput(gameState, "jump", true); }}
        if (code === "ShiftLeft" || code === "ShiftRight" || code === "KeyK" || code === "KeyX") {{ e.preventDefault(); if (!e.repeat) Game.setInput(gameState, "dash", true); }}
      }} else if (INPUT_PROFILE === "arcade") {{
        if (code === "ArrowLeft" || code === "KeyA") {{ e.preventDefault(); Game.setInput(gameState, "left", true); }}
        else if (code === "ArrowRight" || code === "KeyD") {{ e.preventDefault(); Game.setInput(gameState, "right", true); }}
        else if (code === "ArrowDown" || code === "KeyS") {{ e.preventDefault(); Game.setInput(gameState, "down", true); }}
        else if (code === "ArrowUp" || code === "KeyW") {{ e.preventDefault(); Game.setInput(gameState, "up", true); }}
        else if (code === "Space") {{ e.preventDefault(); Game.setInput(gameState, "primary", true); }}
        else if (code === "ShiftLeft") {{ e.preventDefault(); if (!e.repeat) {{ Game.setInput(gameState, "secondary", true); Game.setInput(gameState, "leftShift", true); }} }}
        else if (code === "ShiftRight") {{ e.preventDefault(); if (!e.repeat) {{ Game.setInput(gameState, "secondary", true); Game.setInput(gameState, "rightShift", true); }} }}
        else if (code === "KeyZ") {{ e.preventDefault(); if (!e.repeat) Game.setInput(gameState, "leftShift", true); }}
        else if (code === "Slash") {{ e.preventDefault(); if (!e.repeat) Game.setInput(gameState, "rightShift", true); }}
        else if (code === "KeyK" || code === "KeyX") {{ e.preventDefault(); if (!e.repeat) Game.setInput(gameState, "secondary", true); }}
      }} else {{
        if (code === "ArrowLeft" || code === "KeyA") {{ e.preventDefault(); if (!e.repeat) Game.setInput(gameState, "left", true); }}
        else if (code === "ArrowRight" || code === "KeyD") {{ e.preventDefault(); if (!e.repeat) Game.setInput(gameState, "right", true); }}
        else if (code === "ArrowDown" || code === "KeyS") {{ e.preventDefault(); if (!e.repeat) Game.setInput(gameState, "down", true); }}
        else if (code === "ArrowUp" || code === "KeyW" || code === "KeyX") {{ e.preventDefault(); if (!e.repeat) Game.setInput(gameState, "rotCW", true); }}
        else if (code === "KeyZ" || code === "ControlLeft" || code === "ControlRight") {{ e.preventDefault(); if (!e.repeat) Game.setInput(gameState, "rotCCW", true); }}
        else if (code === "Space") {{ e.preventDefault(); if (!e.repeat) Game.setInput(gameState, "primary", true); }}
        else if (code === "KeyC" || code === "ShiftLeft" || code === "ShiftRight") {{ e.preventDefault(); if (!e.repeat) Game.setInput(gameState, "hold", true); }}
      }}
    }});

    window.addEventListener("keyup", (e) => {{
      const code = e.code;
      if (INPUT_PROFILE === "platformer") {{
        if (code === "ArrowLeft" || code === "KeyA") Game.setInput(gameState, "left", false);
        if (code === "ArrowRight" || code === "KeyD") Game.setInput(gameState, "right", false);
        if (code === "Space" || code === "ArrowUp" || code === "KeyW") Game.setInput(gameState, "jump", false);
      }} else if (INPUT_PROFILE === "arcade") {{
        if (code === "ArrowLeft" || code === "KeyA") Game.setInput(gameState, "left", false);
        if (code === "ArrowRight" || code === "KeyD") Game.setInput(gameState, "right", false);
        if (code === "ArrowDown" || code === "KeyS") Game.setInput(gameState, "down", false);
        if (code === "ArrowUp" || code === "KeyW") Game.setInput(gameState, "up", false);
        if (code === "Space") Game.setInput(gameState, "primary", false);
        if (code === "ShiftLeft") {{ Game.setInput(gameState, "secondary", false); Game.setInput(gameState, "leftShift", false); }}
        if (code === "ShiftRight") {{ Game.setInput(gameState, "secondary", false); Game.setInput(gameState, "rightShift", false); }}
        if (code === "KeyZ") Game.setInput(gameState, "leftShift", false);
        if (code === "Slash") Game.setInput(gameState, "rightShift", false);
        if (code === "KeyK" || code === "KeyX") Game.setInput(gameState, "secondary", false);
      }} else {{
        if (code === "ArrowLeft" || code === "KeyA") Game.setInput(gameState, "left", false);
        if (code === "ArrowRight" || code === "KeyD") Game.setInput(gameState, "right", false);
        if (code === "ArrowDown" || code === "KeyS") Game.setInput(gameState, "down", false);
        if (code === "ArrowUp" || code === "KeyW" || code === "KeyX") Game.setInput(gameState, "rotCW", false);
        if (code === "KeyZ" || code === "ControlLeft" || code === "ControlRight") Game.setInput(gameState, "rotCCW", false);
        if (code === "Space") Game.setInput(gameState, "primary", false);
        if (code === "KeyC" || code === "ShiftLeft" || code === "ShiftRight") Game.setInput(gameState, "hold", false);
      }}
    }});

    window.addEventListener("mousemove", (e) => {{
      if (uiMode === "playing" && gameState.manualMode && Game.setPointer && window.innerWidth > 0 && window.innerHeight > 0) {{
        Game.setPointer(gameState, Math.max(0, Math.min(1, e.clientX / window.innerWidth)), Math.max(0, Math.min(1, e.clientY / window.innerHeight)));
      }}
    }});
    canvas.addEventListener("mousedown", (e) => {{
      if (uiMode === "playing" && gameState.manualMode && e.button === 0 && Game.setPointer) {{
        Game.setPointer(gameState, Math.max(0, Math.min(1, e.clientX / window.innerWidth)), Math.max(0, Math.min(1, e.clientY / window.innerHeight)));
        Game.setInput(gameState, "primary", true);
        setTimeout(() => Game.setInput(gameState, "primary", false), 70);
      }}
    }});

    function resize() {{
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
    }}
    window.addEventListener("resize", resize);
    resize();

    let lastTs = performance.now();
    function frame(ts) {{
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      if (uiMode !== "paused") {{
        Game.stepGame(gameState, dt);
        if (gameState.sfxQueue && gameState.sfxQueue.length > 0) {{
          while (gameState.sfxQueue.length > 0) playSfx(gameState.sfxQueue.shift());
        }}
        if (gameState.newRecordEvent) {{
          const rec = gameState.newRecordEvent;
          gameState.newRecordEvent = null;
          const cur = saved.get("scores", {{}});
          if (rec && typeof rec === "object" && rec.code !== undefined && rec.time !== undefined) {{
            cur[rec.code] = rec.time;
            saved.set("scores", cur);
          }} else if (rec && typeof rec === "object") {{
            saved.set("scores", Object.assign({{}}, cur, rec));
          }}
        }}
      }}

      Game.renderGame(ctx, canvas.width, canvas.height, gameState, pal);
      requestAnimationFrame(frame);
    }}
    requestAnimationFrame(frame);
  }})();
  </script>
</body>
</html>
"""

    out_path = game_dir / "index.html"
    out_path.write_text(html, encoding="utf-8")
    print(f"Built {out_path} ({len(html):,} bytes)")
    return out_path


def main() -> None:
    args = sys.argv[1:]
    if not args or "--all" in args:
        slugs = sorted(p.parent.name for p in GAMES_DIR.glob("*/game.json"))
    else:
        slugs = args
    for slug in slugs:
        build_game(slug)


if __name__ == "__main__":
    main()
