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
rm -f "$APPS_DIR/omarchy-arcade.desktop"
for slug in omarchy-hypr-blocks omarchy-platformer omarchy-o-maze omarchy-kernel-defenders omarchy-kernel-flight omarchy-breakout omarchy-wayland-drift omarchy-symlink-snake omarchy-pinball omarchy-tokyo-drift-3d omarchy-arch-lander omarchy-kernel-command omarchy-wayland-racer omarchy-flight-sim-3d omarchy-pinball-3d omarchy-orbital-station-3d omarchy-silicon-raid; do
  rm -f "$APPS_DIR/${slug}.desktop"
  rm -rf "$VIBES_ROOT/$slug"
done

if [[ -f "$BASH_PROFILE" ]] && grep -Fq "# >>> omarchy-arcade-screensavers >>>" "$BASH_PROFILE"; then
  sed -i '/# >>> omarchy-arcade-screensavers >>>/,/# <<< omarchy-arcade-screensavers <<</d' "$BASH_PROFILE"
fi

if [[ -f "$MENU_EXT_FILE" ]]; then
  python3 - "$MENU_EXT_FILE" <<'PYEOF'
import json, pathlib, re, sys
p = pathlib.Path(sys.argv[1])
raw = p.read_text(encoding="utf-8", errors="ignore")
stripped = re.sub(r'^\s*//[^\n]*(\n|$)', '', raw, flags=re.MULTILINE)
stripped = re.sub(r',(\s*[}\]])', r'\1', stripped)
if stripped.strip():
    try:
        data = json.loads(stripped)
    except Exception:
        data = {}
    if isinstance(data, dict):
        for k in list(data.keys()):
            if k == "arcade" or k.startswith("arcade."):
                del data[k]
            elif isinstance(data[k], dict) and "omarchy-arcade-screensaver" in str(data[k].get("action", "")):
                del data[k]
        if data:
            lines = ["{"]
            items = list(data.items())
            for i, (k, v) in enumerate(items):
                comma = "," if i < len(items) - 1 else ""
                lines.append(f"  {json.dumps(k, ensure_ascii=False)}: {json.dumps(v, ensure_ascii=False)}{comma}")
            lines.append("}")
            p.write_text("\n".join(lines) + "\n", encoding="utf-8")
        else:
            p.unlink(missing_ok=True)
PYEOF
fi

echo "Uninstalled Omarchy Arcade Screensavers and restored default Omarchy screensaver."
