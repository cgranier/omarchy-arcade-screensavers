#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR=""
if [[ -n "${BASH_SOURCE[0]:-}" && -f "${BASH_SOURCE[0]}" ]]; then
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
fi

REPO_URL="https://github.com/cgranier/omarchy-arcade-screensavers.git"
TMP_CLONE=""
cleanup() {
  if [[ -n "$TMP_CLONE" && -d "$TMP_CLONE" ]]; then
    rm -rf "$TMP_CLONE"
  fi
}
trap cleanup EXIT

if [[ -z "$SCRIPT_DIR" || ! -f "$SCRIPT_DIR/shared/WindowPreview.qml" ]]; then
  echo "Fetching omarchy-arcade-screensavers from GitHub..."
  TMP_CLONE="$(mktemp -d)"
  git clone --depth 1 "$REPO_URL" "$TMP_CLONE"
  SCRIPT_DIR="$TMP_CLONE"
fi
INSTALL_DIR="$HOME/.local/share/omarchy-arcade-screensavers"
OVERRIDE_BIN_DIR="$INSTALL_DIR/override-bin"
BIN_DIR="$HOME/.local/bin"
APPS_DIR="$HOME/.local/share/applications"
VIBES_ROOT="$HOME/Games/vibes"
UWSM_ENV_DIR="$HOME/.config/uwsm/env.d"
UWSM_ENV_FILE="$UWSM_ENV_DIR/omarchy-arcade-screensavers.conf"
MENU_EXT_DIR="$HOME/.config/omarchy/extensions"
MENU_EXT_FILE="$MENU_EXT_DIR/omarchy-menu.jsonc"
BASH_PROFILE="$HOME/.bash_profile"

MARKER_START="# >>> omarchy-arcade-screensavers >>>"
MARKER_END="# <<< omarchy-arcade-screensavers <<<"

set_default=false

usage() {
  cat <<'EOF'
Usage: ./install.sh [--set-default]

Installs the Omarchy Arcade Screensavers pack:
  - Shared 60fps Wayland/QtMultimedia host, Cabinet Hub & all games -> ~/.local/share/omarchy-arcade-screensavers/
  - Unified CLI & idle rotator -> ~/.local/bin/omarchy-arcade-screensaver
  - Single grouped desktop app icon ("Omarchy Arcade") -> ~/.local/share/applications/omarchy-arcade.desktop
  - Nested "Arcade" submenu folder -> ~/.config/omarchy/extensions/omarchy-menu.jsonc
  - Game Vibes editions -> ~/Games/vibes/<vibesSlug>/

Options:
  --set-default   Wire the arcade rotator as your default Omarchy idle & menu screensaver
                  (picks a random game from the pack on each idle trigger; reversible via ./uninstall.sh)
  -h, --help      Show this help
EOF
}

while (($# > 0)); do
  case "$1" in
    --set-default) set_default=true ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 1 ;;
  esac
  shift
done

python3 "$SCRIPT_DIR/shared/build-vibes.py" --all

mkdir -p "$INSTALL_DIR/shared/audio/sfx" "$INSTALL_DIR/games" "$BIN_DIR" "$APPS_DIR" "$VIBES_ROOT"

if [[ -f "$SCRIPT_DIR/shared/three.min.js" ]]; then
  install -m 0644 "$SCRIPT_DIR/shared/three.min.js" "$VIBES_ROOT/three.min.js"
  install -m 0644 "$SCRIPT_DIR/shared/three.min.js" "$INSTALL_DIR/shared/three.min.js"
fi
if [[ -f "$SCRIPT_DIR/shared/launch-webgl.py" ]]; then
  install -m 0755 "$SCRIPT_DIR/shared/launch-webgl.py" "$INSTALL_DIR/shared/launch-webgl.py"
fi

install -m 0644 "$SCRIPT_DIR/shared/ArcadeCanvas.qml" "$INSTALL_DIR/shared/ArcadeCanvas.qml"
install -m 0644 "$SCRIPT_DIR/shared/ArcadeAudio.qml" "$INSTALL_DIR/shared/ArcadeAudio.qml"
install -m 0644 "$SCRIPT_DIR/shared/WindowPreview.qml" "$INSTALL_DIR/shared/WindowPreview.qml"
for f in "$SCRIPT_DIR"/shared/audio/*.ogg "$SCRIPT_DIR"/shared/audio/*.wav; do
  [[ -f "$f" ]] || continue
  install -m 0644 "$f" "$INSTALL_DIR/shared/audio/$(basename "$f")"
done
for f in "$SCRIPT_DIR"/shared/audio/sfx/*.wav; do
  [[ -f "$f" ]] || continue
  install -m 0644 "$f" "$INSTALL_DIR/shared/audio/sfx/$(basename "$f")"
done
install -m 0755 "$SCRIPT_DIR/launch.sh" "$INSTALL_DIR/launch.sh"
[[ -f "$SCRIPT_DIR/index.html" ]] && install -m 0644 "$SCRIPT_DIR/index.html" "$INSTALL_DIR/index.html"
[[ -f "$SCRIPT_DIR/icon.svg" ]] && install -m 0644 "$SCRIPT_DIR/icon.svg" "$INSTALL_DIR/icon.svg"
ln -sf "$INSTALL_DIR/launch.sh" "$BIN_DIR/omarchy-arcade-screensaver"

for gdir in "$SCRIPT_DIR"/games/*; do
  [[ -d "$gdir" && -f "$gdir/game.json" ]] || continue
  has_qml=false
  [[ -f "$gdir/CanvasHost.qml" ]] && has_qml=true
  has_html=false
  [[ -f "$gdir/index.html" ]] && has_html=true
  [[ "$has_qml" == "true" || "$has_html" == "true" ]] || continue
  slug="$(basename "$gdir")"

  IFS=$'\t' read -r vibes_slug game_title game_desc < <(
    python3 -c 'import json,sys; d=json.load(open(sys.argv[1])); print(d.get("vibesSlug",""), d.get("title",""), d.get("description",""), sep="\t")' "$gdir/game.json"
  )
  [[ -n "$vibes_slug" ]] || vibes_slug="omarchy-$slug"
  vibes_dir="$VIBES_ROOT/$vibes_slug"
  mkdir -p "$vibes_dir"
  [[ -f "$gdir/index.html" ]] && install -m 0644 "$gdir/index.html" "$vibes_dir/index.html"
  [[ -f "$gdir/icon.svg" ]] && install -m 0644 "$gdir/icon.svg" "$vibes_dir/icon.svg"

  dest="$INSTALL_DIR/games/$slug"
  mkdir -p "$dest"
  install -m 0644 "$gdir/game.json" "$dest/game.json"
  [[ -f "$gdir/index.html" ]] && install -m 0644 "$gdir/index.html" "$dest/index.html"
  [[ -f "$gdir/icon.svg" ]] && install -m 0644 "$gdir/icon.svg" "$dest/icon.svg"
  if [[ "$has_qml" == "true" ]]; then
    mkdir -p "$dest/engine"
    install -m 0644 "$gdir/CanvasHost.qml" "$dest/CanvasHost.qml"
    for js in "$gdir"/engine/*.js; do
      [[ -f "$js" ]] || continue
      install -m 0644 "$js" "$dest/engine/$(basename "$js")"
    done
  fi

  # Remove legacy per-game .desktop clutter so Apps stays clean with one Omarchy Arcade icon
  rm -f "$APPS_DIR/${vibes_slug}.desktop"
  echo "Installed $slug -> $dest (Game Vibes -> $vibes_dir)"
done

# Install ONE clean Omarchy Arcade Cabinet app entry in the Apps grid
cat > "$APPS_DIR/omarchy-arcade.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=Omarchy Arcade
Comment=Theme-adaptive arcade games & 3D WebGL showcases in one cabinet
Exec=$BIN_DIR/omarchy-arcade-screensaver --cabinet
Icon=$INSTALL_DIR/icon.svg
Terminal=false
StartupWMClass=omarchy-arcade
Categories=Game;ArcadeGame;
Keywords=arcade;games;screensaver;3d;retro;omarchy;
EOF
echo "Installed single Apps entry -> $APPS_DIR/omarchy-arcade.desktop"

# Wire nested "Arcade" submenu folder into Omarchy Menu (~/.config/omarchy/extensions/omarchy-menu.jsonc)
mkdir -p "$MENU_EXT_DIR"
python3 - "$MENU_EXT_FILE" "$SCRIPT_DIR/games" "$BIN_DIR/omarchy-arcade-screensaver" "$set_default" <<'PYEOF'
import json, pathlib, re, sys

menu_path = pathlib.Path(sys.argv[1])
games_dir = pathlib.Path(sys.argv[2])
cli_bin = sys.argv[3]
set_default = sys.argv[4] == "true"

def load_jsonc(p: pathlib.Path) -> dict:
    if not p.is_file():
        return {}
    raw = p.read_text(encoding="utf-8", errors="ignore")
    stripped = re.sub(r'^\s*//[^\n]*(\n|$)', '', raw, flags=re.MULTILINE)
    stripped = re.sub(r',(\s*[}\]])', r'\1', stripped)
    if not stripped.strip():
        return {}
    try:
        data = json.loads(stripped)
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}

data = load_jsonc(menu_path)
# Drop stale arcade.* keys before regenerating cleanly
for k in [k for k in list(data.keys()) if k == "arcade" or k.startswith("arcade.")]:
    del data[k]

# Keep system.screensaver in sync if --set-default or migrating from old platformer hook
if set_default:
    data["system.screensaver"] = {
        "icon": "󱄄",
        "label": "Screensaver",
        "action": "omarchy-arcade-screensaver force",
    }
elif isinstance(data.get("system.screensaver"), dict):
    act = str(data["system.screensaver"].get("action", ""))
    if "omarchy-platformer-screensaver force" in act:
        data["system.screensaver"]["action"] = act.replace(
            "omarchy-platformer-screensaver force",
            "omarchy-arcade-screensaver force",
        )

games = []
for gdir in sorted(games_dir.iterdir()):
    gjson = gdir / "game.json"
    if not gdir.is_dir() or not gjson.is_file():
        continue
    try:
        meta = json.loads(gjson.read_text(encoding="utf-8"))
    except Exception:
        continue
    slug = gdir.name
    title = meta.get("title") or slug
    is_3d = bool(meta.get("customHtml"))
    games.append((0 if is_3d else 1, title.lower(), slug, title, is_3d))

data["arcade"] = {
    "icon": "󰊗",
    "label": "Arcade",
    "aliases": ["games", "arcade-cabinet"],
}
data["arcade.cabinet"] = {
    "icon": "󰮂",
    "label": f"Arcade Cabinet (All {len(games)})",
    "action": f"{cli_bin} --cabinet",
}
data["arcade.random"] = {
    "icon": "󰒝",
    "label": "Random Screensaver",
    "action": f"{cli_bin} force",
}

for _, _, slug, title, is_3d in sorted(games):
    key = "arcade." + slug.replace("_", "-")
    data[key] = {
        "icon": "󰆧" if is_3d else "󰊗",
        "label": title,
        "action": f"{cli_bin} --game {slug} --play",
    }

lines = ["{", "  // Managed by omarchy-arcade-screensavers (existing entries preserved)"]
items = list(data.items())
for idx, (k, v) in enumerate(items):
    comma = "," if idx < len(items) - 1 else ""
    lines.append(f"  {json.dumps(k, ensure_ascii=False)}: {json.dumps(v, ensure_ascii=False)}{comma}")
lines.append("}")
menu_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
print(f"Updated Omarchy Menu Arcade folder -> {menu_path} ({len(games)} games)")
PYEOF

echo "CLI ready: omarchy-arcade-screensaver [--cabinet | --game <slug|random>] [--list] [force|--play|--windowed|--demo-themes]"

if [[ "$set_default" == "true" ]]; then
  mkdir -p "$OVERRIDE_BIN_DIR" "$UWSM_ENV_DIR" "$MENU_EXT_DIR"
  ln -sf "$INSTALL_DIR/launch.sh" "$OVERRIDE_BIN_DIR/omarchy-launch-screensaver"
  ln -sf "$INSTALL_DIR/launch.sh" "$BIN_DIR/omarchy-launch-screensaver"

  # Remove standalone platformer override hook if present so the arcade rotator owns PATH cleanly
  rm -f "$UWSM_ENV_DIR/omarchy-platformer-screensaver.conf"
  if [[ -f "$BASH_PROFILE" ]] && grep -Fq "# >>> omarchy-platformer-screensaver >>>" "$BASH_PROFILE"; then
    sed -i '/# >>> omarchy-platformer-screensaver >>>/,/# <<< omarchy-platformer-screensaver <<</d' "$BASH_PROFILE"
  fi

  cat > "$UWSM_ENV_FILE" <<'EOF'
# Managed by omarchy-arcade-screensavers (removed by uninstall.sh)
export PATH="$HOME/.local/share/omarchy-arcade-screensavers/override-bin:$PATH"
EOF

  if [[ ! -f "$BASH_PROFILE" ]]; then
    cat > "$BASH_PROFILE" <<'EOF'
# Standard login shell bootstrap
[[ -f ~/.profile ]] && source ~/.profile
[[ -f ~/.bashrc ]] && source ~/.bashrc
EOF
  fi
  if ! grep -Fq "$MARKER_START" "$BASH_PROFILE"; then
    cat >> "$BASH_PROFILE" <<EOF

$MARKER_START
export PATH="\$HOME/.local/share/omarchy-arcade-screensavers/override-bin:\$PATH"
$MARKER_END
EOF
  fi

  echo "Wired Omarchy Arcade Screensaver rotator as default (idle + menu)."
fi
