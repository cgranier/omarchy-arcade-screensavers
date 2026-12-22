#!/usr/bin/env bash
set -euo pipefail

# Resolve real directory even when invoked via symlink
SOURCE="${BASH_SOURCE[0]}"
while [[ -L "$SOURCE" ]]; do
  DIR="$(cd -P "$(dirname "$SOURCE")" && pwd)"
  SOURCE="$(readlink "$SOURCE")"
  [[ "$SOURCE" != /* ]] && SOURCE="$DIR/$SOURCE"
done
SCRIPT_DIR="$(cd -P "$(dirname "$SOURCE")" && pwd)"

if [[ -f "$SCRIPT_DIR/shared/WindowPreview.qml" ]]; then
  APP_DIR="$SCRIPT_DIR"
elif [[ -f "$HOME/.local/share/omarchy-arcade-screensavers/shared/WindowPreview.qml" ]]; then
  APP_DIR="$HOME/.local/share/omarchy-arcade-screensavers"
else
  echo "omarchy-arcade-screensaver: could not locate shared/WindowPreview.qml" >&2
  exit 1
fi

force=false
windowed=false
play_mode=false
cabinet_mode=false
demo_themes=false
debug_keys=false
list_games=false
show_available=false
install_slugs=""
install_all=false
uninstall_slugs=""
game_slug=""
theme_name=""
seed_num=""
stage_num=""

discover_games() {
  local d slug
  for d in "$APP_DIR"/games/*; do
    [[ -d "$d" ]] || continue
    slug="$(basename "$d")"
    if [[ -f "$d/CanvasHost.qml" ]]; then
      echo "$slug"
    elif [[ -f "$d/index.html" && -f "$d/game.json" ]] && grep -q '"customHtml"[[:space:]]*:[[:space:]]*true' "$d/game.json"; then
      echo "$slug"
    fi
  done | sort -u
}

usage() {
  cat <<'EOF'
Usage: omarchy-arcade-screensaver [force] [options]

Launch or manage playable, theme-adaptive Omarchy Arcade Screensavers.

Play & Screensaver Options:
  --cabinet               Open the Omarchy Arcade Cabinet Hub app window
  --game <slug|random>    Pick a specific game (e.g. silicon-raid) or random (default: random)
  --list                  List installed arcade screensavers
  force, --force          Launch even if Omarchy's screensaver toggle is off
  --windowed              Run in a 1280x720 preview window
  --play                  Immediate playable arcade mode
  --seed <N>              Deterministic seed
  --stage <1-9>           Start at specific level / stage
  --demo-themes           Cycle live through Omarchy themes every 2.8s
  --theme <name|path>     Test with a specific Omarchy theme (e.g. catppuccin-latte, gruvbox)
  --debug-keys            Log Qt key events to stdout

Catalog & Expansion Options:
  --available             Show installed vs. available games in the Omarchy Arcade pack
  --install <slug[,...]>  Add one or more games to your installation (e.g. --install tokyo-drift-3d)
  --install-all           Unlock and install all games in the Omarchy Arcade pack
  --uninstall <slug[,...]> Remove specific installed game(s)
  -h, --help              Show this help
EOF
}

while (($# > 0)); do
  case "$1" in
    force|--force) force=true ;;
    --windowed) windowed=true ;;
    --play) play_mode=true ;;
    --cabinet) cabinet_mode=true ;;
    --demo-themes) demo_themes=true ;;
    --debug-keys) debug_keys=true ;;
    --list) list_games=true ;;
    --available) show_available=true ;;
    --install-all) install_all=true ;;
    --install)
      shift
      [[ -n "${1:-}" ]] || { echo "Missing value for --install" >&2; exit 1; }
      install_slugs="${install_slugs:+$install_slugs,}$1"
      ;;
    --install=*)
      install_slugs="${install_slugs:+$install_slugs,}${1#--install=}"
      ;;
    --uninstall)
      shift
      [[ -n "${1:-}" ]] || { echo "Missing value for --uninstall" >&2; exit 1; }
      uninstall_slugs="${uninstall_slugs:+$uninstall_slugs,}$1"
      ;;
    --uninstall=*)
      uninstall_slugs="${uninstall_slugs:+$uninstall_slugs,}${1#--uninstall=}"
      ;;
    --game)
      shift
      [[ -n "${1:-}" ]] || { echo "Missing value for --game" >&2; exit 1; }
      game_slug="$1"
      ;;
    --game=*)
      game_slug="${1#--game=}"
      ;;
    --seed)
      shift
      [[ -n "${1:-}" ]] || { echo "Missing value for --seed" >&2; exit 1; }
      seed_num="$1"
      ;;
    --stage)
      shift
      [[ -n "${1:-}" ]] || { echo "Missing value for --stage" >&2; exit 1; }
      stage_num="$1"
      ;;
    --theme)
      shift
      [[ -n "${1:-}" ]] || { echo "Missing value for --theme" >&2; exit 1; }
      theme_name="$1"
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      ;;
  esac
  shift
done

# Handle expansion / management commands first
if [[ "$install_all" == "true" ]]; then
  if [[ -x "$APP_DIR/install.sh" ]]; then
    exec bash "$APP_DIR/install.sh" --all
  fi
  exec bash -c 'curl -fsSL https://raw.githubusercontent.com/cgranier/omarchy-arcade-screensavers/main/install.sh | bash -s -- --all'
fi

if [[ -n "$install_slugs" ]]; then
  if [[ -x "$APP_DIR/install.sh" ]]; then
    exec bash "$APP_DIR/install.sh" --game "$install_slugs"
  fi
  exec bash -c 'curl -fsSL https://raw.githubusercontent.com/cgranier/omarchy-arcade-screensavers/main/install.sh | bash -s -- --game "$1"' _ "$install_slugs"
fi

if [[ -n "$uninstall_slugs" ]]; then
  if [[ -x "$APP_DIR/uninstall.sh" ]]; then
    exec bash "$APP_DIR/uninstall.sh" --game "$uninstall_slugs"
  fi
  echo "uninstall.sh not found in $APP_DIR" >&2
  exit 1
fi

if [[ "$show_available" == "true" ]]; then
  python3 - "$APP_DIR" <<'PYEOF'
import json, pathlib, sys

app_dir = pathlib.Path(sys.argv[1])
installed = set()
games_dir = app_dir / "games"
if games_dir.is_dir():
    for d in games_dir.iterdir():
        if not d.is_dir():
            continue
        if (d / "CanvasHost.qml").is_file():
            installed.add(d.name)
        elif (d / "index.html").is_file() and (d / "game.json").is_file():
            try:
                if json.loads((d / "game.json").read_text(encoding="utf-8")).get("customHtml"):
                    installed.add(d.name)
            except Exception:
                pass

catalog = []
cat_file = app_dir / "shared" / "catalog.json"
if cat_file.is_file():
    try:
        catalog = json.loads(cat_file.read_text(encoding="utf-8"))
    except Exception:
        catalog = []
if not catalog and games_dir.is_dir():
    for d in sorted(games_dir.iterdir()):
        gj = d / "game.json"
        if d.is_dir() and gj.is_file():
            m = json.loads(gj.read_text(encoding="utf-8"))
            catalog.append({"slug": d.name, "title": m.get("title", d.name), "is3d": bool(m.get("customHtml"))})

inst_items = [c for c in catalog if c["slug"] in installed]
avail_items = [c for c in catalog if c["slug"] not in installed]

print(f"Omarchy Arcade Catalog ({len(inst_items)}/{len(catalog)} installed)\n")
if inst_items:
    print("INSTALLED:")
    for c in inst_items:
        kind = "3D WebGL" if c.get("is3d") else "2D Classic"
        print(f"  [x] {c['slug']:<22} {c['title']:<26} ({kind})")
if avail_items:
    print("\nAVAILABLE TO ADD:")
    for c in avail_items:
        kind = "3D WebGL" if c.get("is3d") else "2D Classic"
        print(f"  [ ] {c['slug']:<22} {c['title']:<26} ({kind})")
    print("\nAdd one:  omarchy-arcade-screensaver --install <slug>")
    print(f"Add all:  omarchy-arcade-screensaver --install-all  ({len(avail_items)} more games)")
else:
    print("\nAll games in the Omarchy Arcade pack are installed!")
PYEOF
  exit 0
fi

mapfile -t available_games < <(discover_games)
if (( ${#available_games[@]} == 0 )); then
  echo "No games found in $APP_DIR/games/. Run: omarchy-arcade-screensaver --install-all" >&2
  exit 1
fi

if [[ "$list_games" == "true" ]]; then
  printf '%s\n' "${available_games[@]}"
  exit 0
fi

# Resolve theme colors.toml path helper (used by both --cabinet and game launches)
resolve_theme_file() {
  local tf="$HOME/.local/state/omarchy/current/theme/colors.toml"
  if [[ -n "$theme_name" ]]; then
    if [[ -f "$theme_name" ]]; then
      tf="$theme_name"
    elif [[ -f "$HOME/.config/omarchy/themes/$theme_name/colors.toml" ]]; then
      tf="$HOME/.config/omarchy/themes/$theme_name/colors.toml"
    elif [[ -f "/usr/share/omarchy/themes/$theme_name/colors.toml" ]]; then
      tf="/usr/share/omarchy/themes/$theme_name/colors.toml"
    else
      echo "Theme not found: $theme_name" >&2
      exit 1
    fi
  fi
  printf '%s' "$tf"
}

if [[ "$cabinet_mode" == "true" ]]; then
  theme_file="$(resolve_theme_file)"
  exec python3 "$APP_DIR/shared/launch-webgl.py" \
    --cabinet \
    --app-dir "$APP_DIR" \
    --theme-file "$theme_file"
fi

# Respect Omarchy's screensaver toggle in normal screensaver mode
if [[ "$force" == "false" && "$windowed" == "false" && "$play_mode" == "false" ]]; then
  if command -v omarchy-toggle-enabled >/dev/null 2>&1 && omarchy-toggle-enabled screensaver-off; then
    exit 0
  fi
fi

# Resolve game (default: random rotation across installed games!)
if [[ -z "$game_slug" || "$game_slug" == "random" ]]; then
  idx=$(( RANDOM % ${#available_games[@]} ))
  game_slug="${available_games[$idx]}"
fi

game_dir="$APP_DIR/games/$game_slug"
game_qml="$game_dir/CanvasHost.qml"
game_html="$game_dir/index.html"
is_webgl_game=false
if [[ -f "$game_qml" ]]; then
  is_webgl_game=false
elif [[ -f "$game_html" && -f "$game_dir/game.json" ]] && grep -q '"customHtml"[[:space:]]*:[[:space:]]*true' "$game_dir/game.json"; then
  is_webgl_game=true
else
  # Check if it's in the catalog but not yet installed for a helpful gateway hint
  in_catalog=false
  if [[ -f "$APP_DIR/shared/catalog.json" ]] && grep -q "\"slug\"[[:space:]]*:[[:space:]]*\"$game_slug\"" "$APP_DIR/shared/catalog.json"; then
    in_catalog=true
  fi
  if [[ "$in_catalog" == "true" ]]; then
    echo "Game '$game_slug' is not installed yet." >&2
    echo "Install it now: omarchy-arcade-screensaver --install $game_slug" >&2
    echo "Installed games: ${available_games[*]}" >&2
  else
    echo "Unknown game '$game_slug'. Installed: ${available_games[*]}" >&2
    echo "See full catalog: omarchy-arcade-screensaver --available" >&2
  fi
  exit 1
fi

# Resolve theme colors.toml path
theme_file="$(resolve_theme_file)"

scores_file="$HOME/.local/state/omarchy-arcade-screensavers/${game_slug}-scores.json"
theme_name_file="$HOME/.local/state/omarchy/current/theme.name"

# Disable IME so fcitx5 never swallows WASD/arrow keys in fullscreen QtQuick Wayland window
unset QT_IM_MODULE QT_IM_MODULES INPUT_METHOD XMODIFIERS
export QML_XHR_ALLOW_FILE_READ=1
export QML_DISABLE_DISK_CACHE=1
if [[ "$debug_keys" == "false" ]]; then
  export QT_LOGGING_RULES="qt.multimedia.*=false"
  export QT_FFMPEG_DECODING_HW_DEVICE_TYPES="none"
  export QT_FFMPEG_ENCODING_HW_DEVICE_TYPES="none"
fi

if [[ "$is_webgl_game" == "true" ]]; then
  webgl_args=(
    "$APP_DIR/shared/launch-webgl.py"
    "--app-dir" "$APP_DIR"
    "--game" "$game_slug"
    "--theme-file" "$theme_file"
  )
  [[ "$play_mode" == "true" ]] && webgl_args+=("--play")
  [[ "$windowed" == "true" ]] && webgl_args+=("--windowed")
  [[ "$demo_themes" == "true" ]] && webgl_args+=("--demo-themes")
  [[ -n "$seed_num" ]] && webgl_args+=("--seed" "$seed_num")
  exec python3 "${webgl_args[@]}"
fi

qml_args=(
  "$APP_DIR/shared/WindowPreview.qml"
  "--"
  "--game-qml" "$game_qml"
  "--title" "Omarchy Arcade — $game_slug"
  "--theme-file" "$theme_file"
  "--theme-name-file" "$theme_name_file"
  "--scores-file" "$scores_file"
)

if [[ "$play_mode" == "true" ]]; then
  qml_args+=("--play")
elif [[ "$windowed" == "false" && "$demo_themes" == "false" ]]; then
  qml_args+=("--screensaver")
fi
if [[ "$demo_themes" == "true" ]]; then
  qml_args+=("--demo-themes")
fi
if [[ "$windowed" == "false" ]]; then
  qml_args+=("--fullscreen")
fi
if [[ -n "$seed_num" ]]; then
  qml_args+=("--seed" "$seed_num")
fi
if [[ -n "$stage_num" ]]; then
  qml_args+=("--stage" "$stage_num")
fi
if [[ "$debug_keys" == "true" ]]; then
  qml_args+=("--debug-keys")
fi

if [[ "$debug_keys" == "false" ]]; then
  exec qml6 "${qml_args[@]}" 2> >(grep -Fv "Failed to open VDPAU backend" >&2 || true)
fi
exec qml6 "${qml_args[@]}"
