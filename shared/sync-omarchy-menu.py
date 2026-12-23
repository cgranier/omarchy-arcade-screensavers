#!/usr/bin/env python3
"""
Lossless, comment-preserving, fail-closed JSONC updater for
~/.config/omarchy/extensions/omarchy-menu.jsonc.

Guarantees:
  1. String-aware JSONC parser (supports full-line //, inline //, /* ... */,
     and trailing commas without mangling URLs/strings).
  2. Fail-closed on parse error: never overwrites or deletes a non-empty file
     that fails to parse as a JSON object.
  3. Preserves all user entries, formatting, inline comments, and block comments
     byte-for-byte by splicing managed entries inside explicit comment markers.
  4. Validates the generated output parses cleanly AND retains every non-arcade
     user key with identical value before atomically replacing the file.
"""

import argparse
import json
import os
import pathlib
import sys
import tempfile

MARKER_START = "// >>> omarchy-arcade-screensavers >>>"
MARKER_END = "// <<< omarchy-arcade-screensavers <<<"
LEGACY_HEADER = "// Managed by omarchy-arcade-screensavers (existing entries preserved)"


def strip_jsonc(raw: str) -> str:
    """Strip // line comments, /* */ block comments, and trailing commas outside strings."""
    out = []
    i = 0
    n = len(raw)
    in_str = False
    escape = False

    while i < n:
        ch = raw[i]
        if in_str:
            out.append(ch)
            if escape:
                escape = False
            elif ch == "\\":
                escape = True
            elif ch == '"':
                in_str = False
            i += 1
            continue

        if ch == '"':
            in_str = True
            out.append(ch)
            i += 1
        elif ch == "/" and i + 1 < n and raw[i + 1] == "/":
            i += 2
            while i < n and raw[i] != "\n":
                i += 1
        elif ch == "/" and i + 1 < n and raw[i + 1] == "*":
            end = raw.find("*/", i + 2)
            if end == -1:
                raise ValueError("Unterminated /* block comment")
            # Preserve newlines for readability/error positions
            newlines = raw[i + 2 : end].count("\n")
            if newlines:
                out.append("\n" * newlines)
            i = end + 2
        else:
            out.append(ch)
            i += 1

    no_comments = "".join(out)

    # Second pass: remove trailing commas before } or ] outside strings
    res = []
    i = 0
    m = len(no_comments)
    in_str = False
    escape = False
    while i < m:
        ch = no_comments[i]
        if in_str:
            res.append(ch)
            if escape:
                escape = False
            elif ch == "\\":
                escape = True
            elif ch == '"':
                in_str = False
            i += 1
            continue
        if ch == '"':
            in_str = True
            res.append(ch)
            i += 1
        elif ch == ",":
            j = i + 1
            while j < m and no_comments[j] in " \t\r\n":
                j += 1
            if j < m and no_comments[j] in "}]":
                i += 1
                continue
            res.append(ch)
            i += 1
        else:
            res.append(ch)
            i += 1

    return "".join(res)


def parse_jsonc(raw: str) -> dict:
    cleaned = strip_jsonc(raw)
    if not cleaned.strip():
        return {}
    parsed = json.loads(cleaned)
    if not isinstance(parsed, dict):
        raise ValueError("Top-level JSONC value must be an object")
    return parsed


def skip_ws_and_comments(s: str, i: int) -> int:
    n = len(s)
    while i < n:
        ch = s[i]
        if ch in " \t\r\n":
            i += 1
        elif ch == "/" and i + 1 < n and s[i + 1] == "/":
            nl = s.find("\n", i + 2)
            i = n if nl == -1 else nl + 1
        elif ch == "/" and i + 1 < n and s[i + 1] == "*":
            end = s.find("*/", i + 2)
            if end == -1:
                raise ValueError("Unterminated /* block comment")
            i = end + 2
        else:
            break
    return i


def scan_string(s: str, i: int) -> int:
    """Given s[i] == '\"', return index immediately after closing quote."""
    n = len(s)
    i += 1
    escape = False
    while i < n:
        ch = s[i]
        if escape:
            escape = False
        elif ch == "\\":
            escape = True
        elif ch == '"':
            return i + 1
        i += 1
    raise ValueError("Unterminated string literal")


def scan_value(s: str, i: int) -> int:
    """Return index immediately after a JSONC value starting at i."""
    n = len(s)
    i = skip_ws_and_comments(s, i)
    if i >= n:
        raise ValueError("Unexpected end of input while scanning value")
    ch = s[i]
    if ch == '"':
        return scan_string(s, i)
    if ch in "{[":
        depth = 0
        while i < n:
            c = s[i]
            if c == '"':
                i = scan_string(s, i)
                continue
            if c == "/" and i + 1 < n and s[i + 1] in "/*":
                i = skip_ws_and_comments(s, i)
                continue
            if c in "{[":
                depth += 1
            elif c in "}]":
                depth -= 1
                if depth == 0:
                    return i + 1
            i += 1
        raise ValueError("Unterminated container")
    # Primitive: number, true, false, null
    while i < n and s[i] not in " \t\r\n,}]/":
        i += 1
    return i


def find_outer_braces(s: str) -> tuple[int, int]:
    """Return (open_brace_idx, close_brace_idx) of the top-level JSONC object."""
    open_idx = skip_ws_and_comments(s, 0)
    if open_idx >= len(s) or s[open_idx] != "{":
        raise ValueError("Expected top-level '{'")
    close_end = scan_value(s, open_idx)
    close_idx = close_end - 1
    if s[close_idx] != "}":
        raise ValueError("Expected matching top-level '}'")
    return open_idx, close_idx


def list_top_level_entries(s: str) -> list[dict]:
    """Return list of top-level {key, start, end, comma_end} spans inside the root object."""
    open_idx, close_idx = find_outer_braces(s)
    entries = []
    i = skip_ws_and_comments(s, open_idx + 1)
    while i < close_idx:
        if s[i] != '"':
            raise ValueError(f"Expected property key at offset {i}")
        key_end = scan_string(s, i)
        key = json.loads(s[i:key_end])
        colon = skip_ws_and_comments(s, key_end)
        if colon >= close_idx or s[colon] != ":":
            raise ValueError(f"Expected ':' after key {key!r}")
        val_end = scan_value(s, colon + 1)
        after_val = skip_ws_and_comments(s, val_end)
        has_comma = after_val < close_idx and s[after_val] == ","
        comma_idx = after_val if has_comma else -1
        entries.append({
            "key": key,
            "start": i,
            "val_end": val_end,
            "comma_idx": comma_idx,
            "end": (comma_idx + 1) if has_comma else val_end,
        })
        i = skip_ws_and_comments(s, (comma_idx + 1) if has_comma else val_end)
    return entries


def remove_managed_block(raw: str) -> str:
    """Remove our // >>> omarchy-arcade-screensavers >>> ... // <<< ... <<< block cleanly."""
    lines = raw.splitlines(keepends=True)
    out = []
    in_block = False
    for line in lines:
        stripped = line.strip()
        if not in_block and stripped == MARKER_START:
            in_block = True
            continue
        if in_block:
            if stripped == MARKER_END:
                in_block = False
            continue
        if stripped == LEGACY_HEADER:
            continue
        out.append(line)
    return "".join(out)


def remove_top_level_keys(raw: str, keys_to_remove: set[str]) -> str:
    """Surgically remove specific top-level keys while preserving all other text & comments."""
    if not keys_to_remove:
        return raw
    entries = list_top_level_entries(raw)
    spans = []
    for e in entries:
        if e["key"] not in keys_to_remove:
            continue
        start = e["start"]
        end = e["end"]
        # Expand to consume full line(s) ONLY when nothing else (no comment/brace) shares the line
        line_start = raw.rfind("\n", 0, start) + 1
        line_end = raw.find("\n", end)
        if line_end == -1:
            line_end = len(raw)
        prefix_same_line = raw[line_start:start]
        suffix_same_line = raw[end:line_end]
        if prefix_same_line.strip() == "" and suffix_same_line.strip() == "":
            start = line_start
            end = min(len(raw), line_end + 1)
        spans.append((start, end))

    if not spans:
        return raw
    # Splice from back to front so offsets stay valid
    res = raw
    for start, end in sorted(spans, reverse=True):
        res = res[:start] + res[end:]
    return res


def has_user_comments(raw: str) -> bool:
    """True if raw contains any // or /* comment outside strings."""
    i = 0
    n = len(raw)
    in_str = False
    escape = False
    while i < n:
        ch = raw[i]
        if in_str:
            if escape:
                escape = False
            elif ch == "\\":
                escape = True
            elif ch == '"':
                in_str = False
            i += 1
            continue
        if ch == '"':
            in_str = True
            i += 1
        elif ch == "/" and i + 1 < n and raw[i + 1] in "/*":
            return True
        else:
            i += 1
    return False


def insert_managed_block(raw: str, managed_items: list[tuple[str, dict]]) -> str:
    """Insert managed block cleanly before the root closing '}', preserving user text."""
    open_idx, close_idx = find_outer_braces(raw)
    entries = list_top_level_entries(raw)

    # Ensure last existing top-level entry has a comma right after its value (before any inline comment!)
    text = raw
    if entries:
        last = entries[-1]
        if last["comma_idx"] == -1:
            pos = last["val_end"]
            text = text[:pos] + "," + text[pos:]
            close_idx += 1

    block_lines = [f"  {MARKER_START}"]
    for idx, (k, v) in enumerate(managed_items):
        comma = "," if idx < len(managed_items) - 1 else ""
        block_lines.append(f"  {json.dumps(k, ensure_ascii=False)}: {json.dumps(v, ensure_ascii=False)}{comma}")
    block_lines.append(f"  {MARKER_END}")
    block_str = "\n".join(block_lines) + "\n"

    before_close = text[:close_idx]
    after_close = text[close_idx:]

    # Trim trailing spaces on the closing-brace line only (preserve preceding user newlines/comments)
    last_nl = before_close.rfind("\n")
    if last_nl != -1 and before_close[last_nl + 1 :].strip() == "":
        before_close = before_close[: last_nl + 1]
    elif before_close and not before_close.endswith("\n"):
        before_close += "\n"

    result = before_close + block_str + after_close
    if not result.endswith("\n"):
        result += "\n"
    return result


def clean_dangling_trailing_comma(raw: str) -> str:
    """After removing managed entries, remove a dangling comma on the last remaining entry (strict JSON friendly)."""
    entries = list_top_level_entries(raw)
    if not entries:
        return raw
    last = entries[-1]
    if last["comma_idx"] != -1:
        c = last["comma_idx"]
        return raw[:c] + raw[c + 1 :]
    return raw


def build_arcade_entries(installed_dir: pathlib.Path, catalog_path: pathlib.Path, cli_bin: str, set_default: bool, orig_data: dict) -> tuple[list[tuple[str, dict]], set[str]]:
    games = []
    if installed_dir.is_dir():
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
    if catalog_path and catalog_path.is_file():
        try:
            total_catalog = max(total_catalog, len(json.loads(catalog_path.read_text(encoding="utf-8"))))
        except Exception:
            pass
    remaining = max(0, total_catalog - len(games))

    managed: list[tuple[str, dict]] = []
    keys_to_replace: set[str] = {k for k in orig_data if k == "arcade" or k.startswith("arcade.")}

    if set_default:
        keys_to_replace.add("system.screensaver")
        managed.append((
            "system.screensaver",
            {
                "icon": "󱄄",
                "label": "Screensaver",
                "action": "omarchy-arcade-screensaver force",
            },
        ))
    elif isinstance(orig_data.get("system.screensaver"), dict):
        act = str(orig_data["system.screensaver"].get("action", ""))
        if "omarchy-platformer-screensaver force" in act or "omarchy-arcade-screensaver" in act:
            keys_to_replace.add("system.screensaver")
            updated = dict(orig_data["system.screensaver"])
            updated["action"] = act.replace("omarchy-platformer-screensaver force", "omarchy-arcade-screensaver force")
            managed.append(("system.screensaver", updated))

    managed.append((
        "arcade",
        {
            "icon": "󰊗",
            "label": "Arcade",
            "aliases": ["games", "arcade-cabinet"],
        },
    ))
    managed.append((
        "arcade.cabinet",
        {
            "icon": "󰮂",
            "label": f"Arcade Cabinet (All {len(games)})" if remaining == 0 else f"Arcade Cabinet ({len(games)}/{total_catalog} Installed)",
            "action": f"{cli_bin} --cabinet",
        },
    ))
    managed.append((
        "arcade.random",
        {
            "icon": "󰒝",
            "label": "Random Screensaver" if len(games) > 1 else "Screensaver Mode",
            "action": f"{cli_bin} force",
        },
    ))
    for _, _, slug, title, is_3d in sorted(games):
        key = "arcade." + slug.replace("_", "-")
        managed.append((
            key,
            {
                "icon": "󰆧" if is_3d else "󰊗",
                "label": title,
                "action": f"{cli_bin} --game {slug} --play",
            },
        ))
    if remaining > 0:
        managed.append((
            "arcade.get-more",
            {
                "icon": "󰐕",
                "label": f"Get More Games ({remaining} Available)",
                "action": f"{cli_bin} --cabinet",
            },
        ))

    return managed, keys_to_replace


def atomic_write(path: pathlib.Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=".omarchy-menu-", dir=str(path.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(content)
        os.replace(tmp_name, path)
    except Exception:
        try:
            os.unlink(tmp_name)
        except OSError:
            pass
        raise


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("action", choices=["sync", "remove"])
    ap.add_argument("--menu-file", required=True)
    ap.add_argument("--installed-dir", default="")
    ap.add_argument("--catalog", default="")
    ap.add_argument("--cli-bin", default="omarchy-arcade-screensaver")
    ap.add_argument("--set-default", action="store_true")
    args = ap.parse_args()

    menu_path = pathlib.Path(args.menu_file)
    existed = menu_path.is_file()
    raw = menu_path.read_text(encoding="utf-8") if existed else ""

    if existed and raw.strip():
        try:
            orig_data = parse_jsonc(raw)
        except Exception as exc:
            print(
                f"Warning: could not safely parse {menu_path} ({exc}); "
                "leaving your existing menu file untouched to prevent data loss.",
                file=sys.stderr,
            )
            return 0
    else:
        orig_data = {}

    if args.action == "remove":
        if not existed or not raw.strip():
            return 0
        keys_to_drop = {k for k in orig_data if k == "arcade" or k.startswith("arcade.")}
        for k, v in orig_data.items():
            if isinstance(v, dict) and "omarchy-arcade-screensaver" in str(v.get("action", "")):
                keys_to_drop.add(k)
        user_keys = {k: v for k, v in orig_data.items() if k not in keys_to_drop}

        cleaned = remove_managed_block(raw)
        try:
            cleaned = remove_top_level_keys(cleaned, keys_to_drop)
            cleaned = clean_dangling_trailing_comma(cleaned)
            verify_data = parse_jsonc(cleaned)
        except Exception as exc:
            print(
                f"Warning: could not cleanly remove arcade entries from {menu_path} ({exc}); "
                "leaving your menu file untouched to prevent data loss.",
                file=sys.stderr,
            )
            return 0

        if verify_data != user_keys:
            print(
                f"Warning: safety check mismatch while updating {menu_path}; "
                "leaving your menu file untouched to prevent data loss.",
                file=sys.stderr,
            )
            return 0

        if not verify_data and not has_user_comments(cleaned):
            menu_path.unlink(missing_ok=True)
        else:
            atomic_write(menu_path, cleaned if cleaned.endswith("\n") else cleaned + "\n")
        return 0

    # action == "sync"
    installed_dir = pathlib.Path(args.installed_dir)
    catalog_path = pathlib.Path(args.catalog) if args.catalog else pathlib.Path("")
    managed_items, keys_to_replace = build_arcade_entries(
        installed_dir, catalog_path, args.cli_bin, args.set_default, orig_data
    )
    user_keys = {k: v for k, v in orig_data.items() if k not in keys_to_replace}

    if existed and raw.strip():
        base = remove_managed_block(raw)
        try:
            base = remove_top_level_keys(base, keys_to_replace)
            updated = insert_managed_block(base, managed_items)
            verify_data = parse_jsonc(updated)
        except Exception as exc:
            print(
                f"Warning: could not safely update {menu_path} ({exc}); "
                "leaving your existing menu file untouched to prevent data loss.",
                file=sys.stderr,
            )
            return 0
    else:
        updated = insert_managed_block("{\n}\n", managed_items)
        verify_data = parse_jsonc(updated)

    # Strict zero-data-loss assertion: every user key must survive with identical value!
    for k, v in user_keys.items():
        if k not in verify_data or verify_data[k] != v:
            print(
                f"Warning: safety check failed for key {k!r} in {menu_path}; "
                "leaving your menu file untouched to prevent data loss.",
                file=sys.stderr,
            )
            return 0

    atomic_write(menu_path, updated)
    installed_count = sum(1 for k, _ in managed_items if k.startswith("arcade.") and k not in ("arcade.cabinet", "arcade.random", "arcade.get-more"))
    total_count = installed_count
    if catalog_path.is_file():
        try:
            total_count = max(total_count, len(json.loads(catalog_path.read_text(encoding="utf-8"))))
        except Exception:
            pass
    print(f"Updated Omarchy Menu Arcade folder -> {menu_path} ({installed_count}/{total_count} installed)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
