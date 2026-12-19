#!/usr/bin/env bash
set -euo pipefail

INSTALL_DIR="$HOME/.local/share/omarchy-arcade-screensavers"
BIN_DIR="$HOME/.local/bin"
APPS_DIR="$HOME/.local/share/applications"
VIBES_ROOT="$HOME/Games/vibes"
UWSM_ENV_FILE="$HOME/.config/uwsm/env.d/omarchy-arcade-screensavers.conf"
MENU_EXT_FILE="$HOME/.config/omarchy/extensions/omarchy-menu.jsonc"
BASH_PROFILE="$HOME/.bash_profile"

rm -rf "$INSTALL_DIR"
rm -f "$BIN_DIR/omarchy-arcade-screensaver"
if [[ -L "$BIN_DIR/omarchy-launch-screensaver" ]] && [[ "$(readlink -f "$BIN_DIR/omarchy-launch-screensaver" 2>/dev/null || true)" == *"omarchy-arcade-screensavers"* ]]; then
  rm -f "$BIN_DIR/omarchy-launch-screensaver"
fi
rm -f "$UWSM_ENV_FILE"
for slug in omarchy-hypr-blocks omarchy-platformer omarchy-o-maze omarchy-kernel-defenders omarchy-kernel-flight omarchy-breakout omarchy-wayland-drift omarchy-symlink-snake omarchy-pinball omarchy-tokyo-drift-3d; do
  rm -f "$APPS_DIR/${slug}.desktop"
  rm -rf "$VIBES_ROOT/$slug"
done

if [[ -f "$BASH_PROFILE" ]] && grep -Fq "# >>> omarchy-arcade-screensavers >>>" "$BASH_PROFILE"; then
  sed -i '/# >>> omarchy-arcade-screensavers >>>/,/# <<< omarchy-arcade-screensavers <<</d' "$BASH_PROFILE"
fi

if [[ -f "$MENU_EXT_FILE" ]] && grep -Fq "omarchy-arcade-screensaver" "$MENU_EXT_FILE"; then
  sed -i '/omarchy-arcade-screensaver/d' "$MENU_EXT_FILE"
fi

echo "Uninstalled Omarchy Arcade Screensavers and restored default Omarchy screensaver."
