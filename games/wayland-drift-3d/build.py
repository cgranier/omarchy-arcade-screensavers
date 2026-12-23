#!/usr/bin/env python3
"""Bundle src/ and the live Wayland Drift 2D engine into one offline index.html."""
import json, pathlib, re, sys

HERE = pathlib.Path(__file__).resolve().parent
FLAT = HERE.parent / "wayland-drift"
sys.path.insert(0, str(HERE.parent.parent / "shared"))


def js(src: str) -> str:
    return src.replace("</script", "<\\/script")


def engine2d() -> str:
    meta = json.loads((FLAT / "game.json").read_text(encoding="utf-8"))
    out = []
    for m in meta["modules"]:
        src = re.sub(r"^\s*\.(pragma|import)\s.*$", "", (FLAT / m["file"]).read_text(encoding="utf-8"), flags=re.M)
        deps, exp = ", ".join(m.get("deps", [])), ", ".join(f"{e}: {e}" for e in m["exports"])
        out.append(f"const {m['name']} = (function({deps}) {{\n{src}\nreturn {{ {exp} }};\n}})({deps});")
    return "const WD2D = (function() {\n" + "\n".join(out) + "\nreturn Game;\n})();"


def main() -> None:
    src = HERE / "src"
    html = (src / "shell.html").read_text(encoding="utf-8")
    keys = json.loads((HERE / "game.json").read_text(encoding="utf-8"))["keysHtml"]
    app = "\n".join(p.read_text(encoding="utf-8") for p in sorted(src.glob("[1-9]*.js")) if not p.name.startswith("00"))
    app = (src / "05-ui.js").read_text(encoding="utf-8") + "\n" + app
    parts = {"/*KEYS*/": keys, "/*BOOT*/": js((src / "00-boot.js").read_text(encoding="utf-8")), "/*ENGINE2D*/": js(engine2d()), "/*APP*/": js(app)}
    html = re.sub(r"/\*(KEYS|BOOT|ENGINE2D|APP)\*/", lambda m: parts[m.group(0)], html)
    (HERE / "index.html").write_text(html, encoding="utf-8")
    print(f"Built {HERE / 'index.html'} ({len(html):,} bytes)")


if __name__ == "__main__":
    main()
