#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR=""
if [[ -n "${BASH_SOURCE[0]:-}" && -f "${BASH_SOURCE[0]}" ]]; then
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
fi

INSTALL_DIR="$HOME/.local/share/omarchy-arcade-screensavers"
BIN_DIR="$HOME/.local/bin"
APPS_DIR="$HOME/.local/share/applications"
VIBES_ROOT="$HOME/Games/vibes"
UWSM_ENV_FILE="$HOME/.config/uwsm/env.d/omarchy-arcade-screensavers.conf"
MENU_EXT_FILE="$HOME/.config/omarchy/extensions/omarchy-menu.jsonc"
BASH_PROFILE="$HOME/.bash_profile"

resolve_menu_helper() {
  if [[ -f "$INSTALL_DIR/shared/sync-omarchy-menu.py" ]]; then
    printf '%s' "$INSTALL_DIR/shared/sync-omarchy-menu.py"
  elif [[ -n "$SCRIPT_DIR" && -f "$SCRIPT_DIR/shared/sync-omarchy-menu.py" ]]; then
    printf '%s' "$SCRIPT_DIR/shared/sync-omarchy-menu.py"
  fi
}

requested_games=()

usage() {
  cat <<'EOF'
Usage: ./uninstall.sh [--game <slug[,slug2,...]>]

Removes either selected game(s) or the entire Omarchy Arcade Screensavers pack.

Options:
  --game <slug[,...]>  Uninstall specific game(s) only (repeatable or comma-separated)
  -h, --help           Show this help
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

MENU_HELPER="$(resolve_menu_helper)"

if (( ${#requested_games[@]} > 0 )); then
  for slug in "${requested_games[@]}"; do
    gdir="$INSTALL_DIR/games/$slug"
    vibes_slug="omarchy-$slug"
    if [[ -f "$gdir/game.json" ]]; then
      parsed_vibes="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1])).get("vibesSlug",""))' "$gdir/game.json" 2>/dev/null || true)"
      [[ -n "$parsed_vibes" ]] && vibes_slug="$parsed_vibes"
    fi
    rm -rf "$gdir" "$VIBES_ROOT/$vibes_slug"
    rm -f "$APPS_DIR/${vibes_slug}.desktop"
    echo "Removed $slug (and Game Vibes $vibes_slug)"
  done

  remaining=0
  if [[ -d "$INSTALL_DIR/games" ]]; then
    for gdir in "$INSTALL_DIR"/games/*; do
      [[ -d "$gdir" && -f "$gdir/game.json" ]] && remaining=$((remaining + 1))
    done
  fi

  if (( remaining > 0 )); then
    if [[ -f "$MENU_EXT_FILE" && -n "$MENU_HELPER" ]]; then
      python3 "$MENU_HELPER" sync \
        --menu-file "$MENU_EXT_FILE" \
        --installed-dir "$INSTALL_DIR/games" \
        --catalog "$INSTALL_DIR/shared/catalog.json" \
        --cli-bin "$BIN_DIR/omarchy-arcade-screensaver"
    fi
    echo "Updated Omarchy Arcade ($remaining game(s) remaining)."
    exit 0
  fi
  echo "No games remaining; removing Omarchy Arcade pack cleanly..."
fi

# Clean Omarchy Menu Arcade entries FIRST (before removing $INSTALL_DIR/shared/sync-omarchy-menu.py)
if [[ -f "$MENU_EXT_FILE" ]]; then
  if [[ -n "$MENU_HELPER" ]]; then
    python3 "$MENU_HELPER" remove --menu-file "$MENU_EXT_FILE"
  else
    echo "Warning: menu sync helper not found; leaving $MENU_EXT_FILE untouched to prevent data loss." >&2
  fi
fi

# Collect any dynamic vibesSlugs before deleting $INSTALL_DIR
vibes_slugs=(
  omarchy-hypr-blocks omarchy-platformer omarchy-o-maze omarchy-kernel-defenders
  omarchy-kernel-flight omarchy-breakout omarchy-wayland-drift omarchy-symlink-snake
  omarchy-pinball omarchy-tokyo-drift-3d omarchy-arch-lander omarchy-kernel-command
  omarchy-wayland-racer omarchy-flight-sim-3d omarchy-pinball-3d omarchy-orbital-station-3d
  omarchy-silicon-raid omarchy-wayland-drift-3d omarchy-silicon-raid-3d
)
if [[ -f "$INSTALL_DIR/shared/catalog.json" ]]; then
  while IFS= read -r vs; do
    [[ -n "$vs" ]] && vibes_slugs+=("$vs")
  done < <(python3 -c 'import json,sys
for item in json.load(open(sys.argv[1])):
    v = item.get("vibesSlug")
    if v: print(v)
' "$INSTALL_DIR/shared/catalog.json" 2>/dev/null || true)
fi

rm -rf "$INSTALL_DIR"
rm -f "$BIN_DIR/omarchy-arcade-screensaver"
if [[ -L "$BIN_DIR/omarchy-launch-screensaver" ]] && [[ "$(readlink -f "$BIN_DIR/omarchy-launch-screensaver" 2>/dev/null || true)" == *"omarchy-arcade-screensavers"* ]]; then
  rm -f "$BIN_DIR/omarchy-launch-screensaver"
fi
rm -f "$UWSM_ENV_FILE"
rm -f "$APPS_DIR/omarchy-arcade.desktop"
for slug in "${vibes_slugs[@]}"; do
  rm -f "$APPS_DIR/${slug}.desktop"
  rm -rf "$VIBES_ROOT/$slug"
done

if [[ -f "$BASH_PROFILE" ]] && grep -Fq "# >>> omarchy-arcade-screensavers >>>" "$BASH_PROFILE"; then
  sed -i '/# >>> omarchy-arcade-screensavers >>>/,/# <<< omarchy-arcade-screensavers <<</d' "$BASH_PROFILE"
fi

echo "Uninstalled Omarchy Arcade Screensavers and restored default Omarchy screensaver."
