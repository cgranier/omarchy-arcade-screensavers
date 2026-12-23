#!/usr/bin/env bash
set -euo pipefail

INSTALL_DIR="$HOME/.local/share/omarchy-arcade-screensavers"
BIN_DIR="$HOME/.local/bin"
APPS_DIR="$HOME/.local/share/applications"
VIBES_ROOT="$HOME/Games/vibes"
UWSM_ENV_FILE="$HOME/.config/uwsm/env.d/omarchy-arcade-screensavers.conf"
MENU_EXT_FILE="$HOME/.config/omarchy/extensions/omarchy-menu.jsonc"
BASH_PROFILE="$HOME/.bash_profile"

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
    # Sync Omarchy Menu Arcade folder to reflect remaining installed games
    if [[ -f "$MENU_EXT_FILE" ]]; then
      python3 - "$MENU_EXT_FILE" "$INSTALL_DIR/games" "$INSTALL_DIR/shared/catalog.json" "$BIN_DIR/omarchy-arcade-screensaver" <<'PYEOF'
import json, pathlib, re, sys

menu_path = pathlib.Path(sys.argv[1])
installed_dir = pathlib.Path(sys.argv[2])
catalog_path = pathlib.Path(sys.argv[3])
cli_bin = sys.argv[4]

raw = menu_path.read_text(encoding="utf-8", errors="ignore")
stripped = re.sub(r'^\s*//[^\n]*(\n|$)', '', raw, flags=re.MULTILINE)
stripped = re.sub(r',(\s*[}\]])', r'\1', stripped)
data = {}
if stripped.strip():
    try:
        parsed = json.loads(stripped)
        if isinstance(parsed, dict):
            data = parsed
    except Exception:
        data = {}

for k in [k for k in list(data.keys()) if k == "arcade" or k.startswith("arcade.")]:
    del data[k]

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
rem = max(0, total_catalog - len(games))

data["arcade"] = {"icon": "󰊗", "label": "Arcade", "aliases": ["games", "arcade-cabinet"]}
data["arcade.cabinet"] = {
    "icon": "󰮂",
    "label": f"Arcade Cabinet (All {len(games)})" if rem == 0 else f"Arcade Cabinet ({len(games)}/{total_catalog} Installed)",
    "action": f"{cli_bin} --cabinet",
}
data["arcade.random"] = {
    "icon": "󰒝",
    "label": "Random Screensaver" if len(games) > 1 else "Screensaver Mode",
    "action": f"{cli_bin} force",
}
for _, _, slug, title, is_3d in sorted(games):
    data["arcade." + slug.replace("_", "-")] = {
        "icon": "󰆧" if is_3d else "󰊗",
        "label": title,
        "action": f"{cli_bin} --game {slug} --play",
    }
if rem > 0:
    data["arcade.get-more"] = {
        "icon": "󰐕",
        "label": f"Get More Games ({rem} Available)",
        "action": f"{cli_bin} --cabinet",
    }

lines = ["{", "  // Managed by omarchy-arcade-screensavers (existing entries preserved)"]
items = list(data.items())
for i, (k, v) in enumerate(items):
    comma = "," if i < len(items) - 1 else ""
    lines.append(f"  {json.dumps(k, ensure_ascii=False)}: {json.dumps(v, ensure_ascii=False)}{comma}")
lines.append("}")
menu_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
PYEOF
    fi
    echo "Updated Omarchy Arcade ($remaining game(s) remaining)."
    exit 0
  fi
  echo "No games remaining; removing Omarchy Arcade pack cleanly..."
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
