#!/usr/bin/env python3
"""
Wayland fullscreen kiosk launcher for WebGL/Three.js 3D Omarchy Arcade Screensavers.
Serves the local app directory over an ephemeral loopback port, injects live Omarchy
theme palette JSON from colors.toml, and supports instant Attract Mode dismissal via /__exit.
"""

import argparse
import functools
import http.server
import json
import os
import pathlib
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse

DEMO_THEMES = [
    "tokyo-night",
    "catppuccin-latte",
    "gruvbox",
    "everforest",
    "ethereal",
    "flexoki-light",
]


def parse_theme_toml(path: str) -> dict:
    p = pathlib.Path(path)
    if not path or not p.is_file():
        return {}
    try:
        raw = p.read_text(encoding="utf-8", errors="ignore")
    except OSError:
        return {}
    out: dict[str, str] = {}
    for line in raw.splitlines():
        mm = re.match(r'^\s*mode\s*=\s*["\'](dark|light)["\']', line)
        if mm:
            out["mode"] = mm.group(1)
            continue
        m = re.match(
            r'^\s*([A-Za-z0-9_-]+)\s*=\s*(?:"(#[0-9A-Fa-f]{6})"|\'(#[0-9A-Fa-f]{6})\'|(#[0-9A-Fa-f]{6}))(?:\s*(?:#.*)?$)',
            line,
        )
        if m:
            out[m.group(1)] = m.group(2) or m.group(3) or m.group(4)
    return out


def find_browser() -> str:
    for cand in ("chromium", "google-chrome", "brave", "chromium-browser"):
        found = shutil.which(cand)
        if found:
            return found
    return ""


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--app-dir", required=True)
    ap.add_argument("--game", default="")
    ap.add_argument("--cabinet", action="store_true")
    ap.add_argument("--theme-file", default="")
    ap.add_argument("--play", action="store_true")
    ap.add_argument("--windowed", action="store_true")
    ap.add_argument("--demo-themes", action="store_true")
    ap.add_argument("--seed", default="")
    args = ap.parse_args()

    app_dir = pathlib.Path(args.app_dir).resolve()
    if args.cabinet:
        target_html = app_dir / "index.html"
    else:
        if not args.game:
            print("launch-webgl: --game or --cabinet is required", file=sys.stderr)
            return 1
        target_html = app_dir / "games" / args.game / "index.html"
    if not target_html.is_file():
        print(f"launch-webgl: missing {target_html}", file=sys.stderr)
        return 1

    browser = find_browser()
    if not browser:
        print("launch-webgl: no Chromium-based browser found in PATH", file=sys.stderr)
        return 1

    state = {
        "palette": parse_theme_toml(args.theme_file),
        "demo_idx": 0,
        "exit_event": threading.Event(),
        "proc": None,
    }

    if args.demo_themes:
        first_path = f"/usr/share/omarchy/themes/{DEMO_THEMES[0]}/colors.toml"
        state["palette"] = parse_theme_toml(first_path) or state["palette"]

    def theme_poller() -> None:
        while not state["exit_event"].is_set():
            time.sleep(3.0 if args.demo_themes else 1.5)
            if state["exit_event"].is_set():
                break
            if args.demo_themes:
                state["demo_idx"] = (state["demo_idx"] + 1) % len(DEMO_THEMES)
                tpath = f"/usr/share/omarchy/themes/{DEMO_THEMES[state['demo_idx']]}/colors.toml"
                pal = parse_theme_toml(tpath)
                if pal:
                    state["palette"] = pal
            elif args.theme_file:
                pal = parse_theme_toml(args.theme_file)
                if pal:
                    state["palette"] = pal

    class ArcadeHandler(http.server.SimpleHTTPRequestHandler):
        def log_message(self, format: str, *a) -> None:
            return

        def do_GET(self) -> None:
            parsed = urllib.parse.urlsplit(self.path)
            if parsed.path == "/__exit":
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(b'{"ok":true}')
                state["exit_event"].set()
                proc = state.get("proc")
                if proc and proc.poll() is None:
                    try:
                        proc.terminate()
                    except OSError:
                        pass
                return
            if parsed.path == "/__theme":
                payload = json.dumps(state["palette"]).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(payload)
                return
            super().do_GET()

        def do_POST(self) -> None:
            if urllib.parse.urlsplit(self.path).path == "/__exit":
                self.do_GET()
                return
            self.send_error(405)

    class ReusableHTTPServer(http.server.ThreadingHTTPServer):
        allow_reuse_address = True

    handler = functools.partial(ArcadeHandler, directory=str(app_dir))
    # Cabinet app binds to a fixed loopback port (17419) so localStorage trophies, initials,
    # and Top-5 leaderboards persist across launches; falls back to an ephemeral port if busy.
    if args.cabinet:
        try:
            server = ReusableHTTPServer(("127.0.0.1", 17419), handler)
        except OSError:
            server = ReusableHTTPServer(("127.0.0.1", 0), handler)
    else:
        server = ReusableHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]

    srv_thread = threading.Thread(target=server.serve_forever, daemon=True)
    srv_thread.start()
    poll_thread = threading.Thread(target=theme_poller, daemon=True)
    poll_thread.start()

    pal_hash = urllib.parse.quote(json.dumps(state["palette"]), safe="")
    if args.cabinet:
        url = f"http://127.0.0.1:{port}/index.html?app=1#palette={pal_hash}"
        profile_dir = str(pathlib.Path.home() / ".local" / "share" / "omarchy-arcade-screensavers" / "cabinet-profile")
        os.makedirs(profile_dir, exist_ok=True)
        cleanup_profile = False
        cmd = [
            browser,
            f"--user-data-dir={profile_dir}",
            "--class=omarchy-arcade",
            "--disable-extensions",
            "--disable-component-extensions-with-background-pages",
            "--disable-default-apps",
            "--disable-sync",
            "--password-store=basic",
            "--no-first-run",
            "--no-default-browser-check",
            "--disable-infobars",
            "--disable-session-crashed-bubble",
            "--disable-features=Translate,MediaRouter",
            "--autoplay-policy=no-user-gesture-required",
            "--window-size=1440,900",
            f"--app={url}",
        ]
    else:
        query_parts = []
        if args.play:
            query_parts.append("mode=play")
            query_parts.append("screensaver=1")
        else:
            query_parts.append("mode=attract")
            query_parts.append("screensaver=1")
        if args.seed:
            query_parts.append(f"seed={urllib.parse.quote(str(args.seed))}")
        url = f"http://127.0.0.1:{port}/games/{args.game}/index.html?{'&'.join(query_parts)}#palette={pal_hash}"
        profile_dir = tempfile.mkdtemp(prefix="omarchy-arcade-3d-")
        cleanup_profile = True
        cmd = [
            browser,
            f"--user-data-dir={profile_dir}",
            "--incognito",
            "--disable-extensions",
            "--disable-component-extensions-with-background-pages",
            "--disable-default-apps",
            "--disable-sync",
            "--password-store=basic",
            "--no-first-run",
            "--no-default-browser-check",
            "--disable-infobars",
            "--disable-session-crashed-bubble",
            "--disable-features=Translate,MediaRouter",
            "--autoplay-policy=no-user-gesture-required",
            f"--app={url}",
        ]
        if args.windowed:
            cmd.append("--window-size=1280,720")
        else:
            cmd.extend(["--kiosk", "--start-fullscreen"])

    def cleanup(*_args) -> None:
        state["exit_event"].set()
        proc = state.get("proc")
        if proc and proc.poll() is None:
            try:
                proc.terminate()
            except OSError:
                pass

    signal.signal(signal.SIGINT, cleanup)
    signal.signal(signal.SIGTERM, cleanup)

    try:
        proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        state["proc"] = proc
        proc.wait()
    finally:
        state["exit_event"].set()
        server.shutdown()
        server.server_close()
        if cleanup_profile:
            shutil.rmtree(profile_dir, ignore_errors=True)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
