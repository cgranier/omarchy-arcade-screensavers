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

Launch a playable, theme-adaptive Omarchy Arcade Screensaver.

Options:
  --cabinet             Open the 16-Game Omarchy Arcade Cabinet Hub app window
  --game <slug|random>  Pick a specific game (e.g. hypr-blocks) or random (default: random)
  --list                List all available arcade screensavers
  force, --force        Launch even if Omarchy's screensaver toggle is off
  --windowed            Run in a 1280x720 preview window
  --play                Immediate playable arcade mode
  --seed <N>            Deterministic seed
  --stage <1-9>         Start at specific level / stage
  --demo-themes         Cycle live through Omarchy themes every 2.8s
  --theme <name|path>   Test with a specific Omarchy theme (e.g. catppuccin-latte, gruvbox)
  --debug-keys          Log Qt key events to stdout
  -h, --help            Show this help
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
    --game)
      shift
      [[ -n "${1:-}" ]] || { echo "Missing value for --game" >&2; exit 1; }
      game_slug="$1"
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

mapfile -t available_games < <(discover_games)
if (( ${#available_games[@]} == 0 )); then
  echo "No games found in $APP_DIR/games/" >&2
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
  echo "Unknown game '$game_slug'. Available: ${available_games[*]}" >&2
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
  export QT_FFMPEG_DECODING_HW_DEVICE_TYPES=""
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

exec qml6 "${qml_args[@]}"
