#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR=""
if [[ -n "${BASH_SOURCE[0]:-}" && -f "${BASH_SOURCE[0]}" ]]; then
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
fi

REPO_URL="${OMARCHY_ARCADE_REPO:-https://github.com/cgranier/omarchy-arcade-screensavers.git}"
SOURCE_OVERRIDE="${OMARCHY_ARCADE_SOURCE:-}"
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

TMP_CLONE=""
cleanup() {
  if [[ -n "$TMP_CLONE" && -d "$TMP_CLONE" ]]; then
    rm -rf "$TMP_CLONE"
  fi
}
trap cleanup EXIT

set_default=false
list_only=false
install_all=false
requested_games=()

usage() {
  cat <<'EOF'
Usage: ./install.sh [--game <slug[,slug2,...]>] [--all] [--set-default] [--list]

Installs one, several, or all Omarchy Arcade Screensavers (additive — existing installed games are kept):
  - Shared 60fps Wayland/QtMultimedia host & Cabinet Hub -> ~/.local/share/omarchy-arcade-screensavers/
  - Unified CLI & idle rotator -> ~/.local/bin/omarchy-arcade-screensaver
  - Single grouped desktop app icon ("Omarchy Arcade") -> ~/.local/share/applications/omarchy-arcade.desktop
  - Nested "Arcade" submenu folder -> ~/.config/omarchy/extensions/omarchy-menu.jsonc
  - Game Vibes editions -> ~/Games/vibes/<vibesSlug>/

Options:
  --game <slug[,...]>  Install specific game(s) only (repeatable or comma-separated, e.g. --game silicon-raid)
  --all                Install all games in the pack (default when --game is not given)
  --list               List all available game slugs and exit
  --set-default        Wire the arcade rotator as your default Omarchy idle & menu screensaver
                       (reversible via ./uninstall.sh)
  -h, --help           Show this help

Examples:
  ./install.sh --game silicon-raid                     # Try just Silicon Raid + Cabinet Gateway
  ./install.sh --game silicon-raid,tokyo-drift-3d      # Install two games
  ./install.sh --set-default                           # Full pack + default screensaver rotator
EOF
}

add_requested_games() {
  local raw="$1"
  local IFS=','
  local part
  for part in $raw; do
    part="${part//[[:space:]]/}"
    [[ -n "$part" ]] && requested_games+=("$part")
  done
}

while (($# > 0)); do
  case "$1" in
    --set-default) set_default=true ;;
    --all) install_all=true ;;
    --list) list_only=true ;;
    --game)
      shift
      [[ -n "${1:-}" ]] || { echo "Missing value for --game" >&2; exit 1; }
      add_requested_games "$1"
      ;;
    --game=*)
      add_requested_games "${1#--game=}"
      ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 1 ;;
  esac
  shift
done

# Resolve source repository (never mistake $INSTALL_DIR for the source repo)
if [[ -n "$SOURCE_OVERRIDE" && -f "$SOURCE_OVERRIDE/shared/build-vibes.py" ]]; then
  SCRIPT_DIR="$(cd "$SOURCE_OVERRIDE" && pwd)"
elif [[ -z "$SCRIPT_DIR" || "$SCRIPT_DIR" == "$INSTALL_DIR" || ! -f "$SCRIPT_DIR/shared/build-vibes.py" ]]; then
  echo "Fetching omarchy-arcade-screensavers from GitHub..."
  TMP_CLONE="$(mktemp -d)"
  git clone --depth 1 "$REPO_URL" "$TMP_CLONE"
  SCRIPT_DIR="$TMP_CLONE"
fi

# Discover all available games in the source repo
available_slugs=()
for gdir in "$SCRIPT_DIR"/games/*; do
  [[ -d "$gdir" && -f "$gdir/game.json" ]] || continue
  [[ -f "$gdir/CanvasHost.qml" || -f "$gdir/index.html" ]] || continue
  available_slugs+=("$(basename "$gdir")")
done
mapfile -t available_slugs < <(printf '%s\n' "${available_slugs[@]}" | sort -u)

if [[ "$list_only" == "true" ]]; then
  for slug in "${available_slugs[@]}"; do
    title="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1])).get("title",""))' "$SCRIPT_DIR/games/$slug/game.json" 2>/dev/null || echo "$slug")"
    printf '%-22s %s\n' "$slug" "$title"
  done
  exit 0
fi

# Resolve which games to install
selected_slugs=()
if [[ "$install_all" == "true" || ${#requested_games[@]} -eq 0 ]]; then
  selected_slugs=("${available_slugs[@]}")
else
  declare -A _seen=()
  for req in "${requested_games[@]}"; do
    if [[ "$req" == "all" ]]; then
      selected_slugs=("${available_slugs[@]}")
      break
    fi
    if [[ ! -f "$SCRIPT_DIR/games/$req/game.json" ]]; then
      echo "Unknown game '$req'." >&2
      echo "Available games: ${available_slugs[*]}" >&2
      exit 1
    fi
    if [[ -z "${_seen[$req]:-}" ]]; then
      _seen["$req"]=1
      selected_slugs+=("$req")
    fi
  done
fi

# Build Game Vibes bundles only for the selected game(s)
if (( ${#selected_slugs[@]} == ${#available_slugs[@]} )); then
  python3 "$SCRIPT_DIR/shared/build-vibes.py" --all
else
  for slug in "${selected_slugs[@]}"; do
    python3 "$SCRIPT_DIR/shared/build-vibes.py" "$slug"
  done
fi

mkdir -p "$INSTALL_DIR/shared/audio/sfx" "$INSTALL_DIR/shared/icons" "$INSTALL_DIR/games" "$BIN_DIR" "$APPS_DIR" "$VIBES_ROOT"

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
install -m 0755 "$SCRIPT_DIR/install.sh" "$INSTALL_DIR/install.sh"
install -m 0755 "$SCRIPT_DIR/uninstall.sh" "$INSTALL_DIR/uninstall.sh"
[[ -f "$SCRIPT_DIR/index.html" ]] && install -m 0644 "$SCRIPT_DIR/index.html" "$INSTALL_DIR/index.html"
[[ -f "$SCRIPT_DIR/icon.svg" ]] && install -m 0644 "$SCRIPT_DIR/icon.svg" "$INSTALL_DIR/icon.svg"
ln -sf "$INSTALL_DIR/launch.sh" "$BIN_DIR/omarchy-arcade-screensaver"

# Copy lightweight catalog icons (~42 KB total) & catalog.json so Cabinet Gateway cards look crisp even on 1-game installs
for slug in "${available_slugs[@]}"; do
  if [[ -f "$SCRIPT_DIR/games/$slug/icon.svg" ]]; then
    install -m 0644 "$SCRIPT_DIR/games/$slug/icon.svg" "$INSTALL_DIR/shared/icons/${slug}.svg"
  fi
done

python3 - "$SCRIPT_DIR/games" "$INSTALL_DIR/shared/catalog.json" <<'PYEOF'
import json, pathlib, sys
games_dir = pathlib.Path(sys.argv[1])
out_path = pathlib.Path(sys.argv[2])
catalog = []
for gdir in sorted(games_dir.iterdir()):
    gjson = gdir / "game.json"
    if not gdir.is_dir() or not gjson.is_file():
        continue
    try:
        meta = json.loads(gjson.read_text(encoding="utf-8"))
    except Exception:
        continue
    slug = gdir.name
    catalog.append({
        "slug": slug,
        "vibesSlug": meta.get("vibesSlug") or f"omarchy-{slug}",
        "title": meta.get("title") or slug,
        "description": meta.get("description") or "",
        "is3d": bool(meta.get("customHtml")),
    })
out_path.write_text(json.dumps(catalog, indent=2) + "\n", encoding="utf-8")
PYEOF

# Install each selected game additively
for slug in "${selected_slugs[@]}"; do
  gdir="$SCRIPT_DIR/games/$slug"
  has_qml=false
  [[ -f "$gdir/CanvasHost.qml" ]] && has_qml=true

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

# Copy three.min.js whenever any installed game uses Three.js (customHtml: true)
needs_three=false
for gdir in "$INSTALL_DIR"/games/*; do
  [[ -f "$gdir/game.json" ]] || continue
  if grep -q '"customHtml"[[:space:]]*:[[:space:]]*true' "$gdir/game.json"; then
    needs_three=true
    break
  fi
done
if [[ "$needs_three" == "true" && -f "$SCRIPT_DIR/shared/three.min.js" ]]; then
  install -m 0644 "$SCRIPT_DIR/shared/three.min.js" "$VIBES_ROOT/three.min.js"
  install -m 0644 "$SCRIPT_DIR/shared/three.min.js" "$INSTALL_DIR/shared/three.min.js"
fi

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

# Wire nested "Arcade" submenu folder into Omarchy Menu from actually installed games
mkdir -p "$MENU_EXT_DIR"
python3 - "$MENU_EXT_FILE" "$INSTALL_DIR/games" "$INSTALL_DIR/shared/catalog.json" "$BIN_DIR/omarchy-arcade-screensaver" "$set_default" <<'PYEOF'
import json, pathlib, re, sys

menu_path = pathlib.Path(sys.argv[1])
installed_dir = pathlib.Path(sys.argv[2])
catalog_path = pathlib.Path(sys.argv[3])
cli_bin = sys.argv[4]
set_default = sys.argv[5] == "true"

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
for k in [k for k in list(data.keys()) if k == "arcade" or k.startswith("arcade.")]:
    del data[k]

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
for gdir in sorted(installed_dir.iterdir()):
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

total_catalog = len(games)
if catalog_path.is_file():
    try:
        total_catalog = max(total_catalog, len(json.loads(catalog_path.read_text(encoding="utf-8"))))
    except Exception:
        pass

remaining = max(0, total_catalog - len(games))

data["arcade"] = {
    "icon": "󰊗",
    "label": "Arcade",
    "aliases": ["games", "arcade-cabinet"],
}
data["arcade.cabinet"] = {
    "icon": "󰮂",
    "label": f"Arcade Cabinet (All {len(games)})" if remaining == 0 else f"Arcade Cabinet ({len(games)}/{total_catalog} Installed)",
    "action": f"{cli_bin} --cabinet",
}
data["arcade.random"] = {
    "icon": "󰒝",
    "label": "Random Screensaver" if len(games) > 1 else "Screensaver Mode",
    "action": f"{cli_bin} force",
}

for _, _, slug, title, is_3d in sorted(games):
    key = "arcade." + slug.replace("_", "-")
    data[key] = {
        "icon": "󰆧" if is_3d else "󰊗",
        "label": title,
        "action": f"{cli_bin} --game {slug} --play",
    }

if remaining > 0:
    data["arcade.get-more"] = {
        "icon": "󰐕",
        "label": f"Get More Games ({remaining} Available)",
        "action": f"{cli_bin} --cabinet",
    }

lines = ["{", "  // Managed by omarchy-arcade-screensavers (existing entries preserved)"]
items = list(data.items())
for idx, (k, v) in enumerate(items):
    comma = "," if idx < len(items) - 1 else ""
    lines.append(f"  {json.dumps(k, ensure_ascii=False)}: {json.dumps(v, ensure_ascii=False)}{comma}")
lines.append("}")
menu_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
print(f"Updated Omarchy Menu Arcade folder -> {menu_path} ({len(games)}/{total_catalog} installed)")
PYEOF

if [[ "$set_default" == "true" ]]; then
  mkdir -p "$OVERRIDE_BIN_DIR" "$UWSM_ENV_DIR" "$MENU_EXT_DIR"
  ln -sf "$INSTALL_DIR/launch.sh" "$OVERRIDE_BIN_DIR/omarchy-launch-screensaver"
  ln -sf "$INSTALL_DIR/launch.sh" "$BIN_DIR/omarchy-launch-screensaver"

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

# Count total installed vs catalog for a helpful gateway summary
installed_count=0
for gdir in "$INSTALL_DIR"/games/*; do
  [[ -d "$gdir" && -f "$gdir/game.json" ]] && installed_count=$((installed_count + 1))
done
total_count="${#available_slugs[@]}"
remaining_count=$(( total_count - installed_count ))

echo ""
echo "CLI ready: omarchy-arcade-screensaver [--cabinet | --game <slug|random>] [--list | --available] [--install <slug> | --install-all]"
if (( remaining_count > 0 )); then
  first_slug="${selected_slugs[0]}"
  echo ""
  echo "  Installed ${installed_count}/${total_count} Omarchy Arcade games (${selected_slugs[*]})."
  echo "  Play now:       omarchy-arcade-screensaver --game ${first_slug} --play"
  echo "  Open Cabinet:   omarchy-arcade-screensaver --cabinet"
  echo "  Unlock all ${total_count}:  omarchy-arcade-screensaver --install-all  (${remaining_count} more games & 3D showcases available!)"
fi
