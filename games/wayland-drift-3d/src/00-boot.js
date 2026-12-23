    function launchParam(name) {
      const h = new URLSearchParams(location.hash.slice(1)).get(name);
      if (h !== null) return h;
      return new URLSearchParams(location.search).get(name);
    }

    function leaveToGameVibes() {
      if (launchParam("cabinet") === "1" && window.parent && window.parent !== window) {
        try { window.parent.postMessage({ type: "arcade:back" }, "*"); return; } catch (_) {}
      }
      if (history.length > 1) history.back();
      else window.close();
    }

function showFallback(msg){document.getElementById("failMsg").textContent=msg;document.getElementById("fail").style.display="grid";addEventListener("keydown",(e)=>{if(e.code==="Escape"||e.code==="KeyQ")leaveToGameVibes();});}
    function hexLuminance(hex) {
      const s = String(hex || "").replace("#", "");
      if (s.length !== 6) return 0.1;
      return 0.2126 * (parseInt(s.slice(0, 2), 16) / 255)
           + 0.7152 * (parseInt(s.slice(2, 4), 16) / 255)
           + 0.0722 * (parseInt(s.slice(4, 6), 16) / 255);
    }

    function mixHex(hexA, hexB, t) {
      const a = String(hexA || "#000000").replace("#", "");
      const b = String(hexB || "#ffffff").replace("#", "");
      if (a.length !== 6 || b.length !== 6) return hexA;
      const r = Math.round(parseInt(a.slice(0, 2), 16) * (1 - t) + parseInt(b.slice(0, 2), 16) * t);
      const g = Math.round(parseInt(a.slice(2, 4), 16) * (1 - t) + parseInt(b.slice(2, 4), 16) * t);
      const bl = Math.round(parseInt(a.slice(4, 6), 16) * (1 - t) + parseInt(b.slice(4, 6), 16) * t);
      const p2 = (n) => (n < 16 ? "0" : "") + Math.max(0, Math.min(255, n)).toString(16);
      return "#" + p2(r) + p2(g) + p2(bl);
    }

    function validHex(v) {
      return typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : "";
    }

    function buildPaletteFromRaw(raw) {
      raw = raw || {};
      const bg = validHex(raw.background) || validHex(raw.color0) || "#1a1b26";
      const fg = validHex(raw.foreground) || validHex(raw.color7) || "#a9b1d6";
      const modeVal = (raw.mode === "light" || raw.mode === "dark")
        ? raw.mode
        : ((raw.theme_type === "light" || raw.theme_type === "dark") ? raw.theme_type : (hexLuminance(bg) > 0.55 ? "light" : "dark"));
      const isLight = modeVal === "light";

      const red = validHex(raw.red) || validHex(raw.color1) || "#f7768e";
      const yellow = validHex(raw.yellow) || validHex(raw.color3) || "#e0af68";
      const green = validHex(raw.green) || validHex(raw.color2) || "#9ece6a";
      const cyan = validHex(raw.cyan) || validHex(raw.color6) || "#449dab";
      const accent = validHex(raw.accent) || validHex(raw.blue) || validHex(raw.color4) || "#7aa2f7";
      const magenta = validHex(raw.magenta) || validHex(raw.purple) || validHex(raw.color5) || "#ad8ee6";

      const pal = {
        isLight, bg,
        darkBg: validHex(raw.dark_background) || validHex(raw.dark_bg) || mixHex(bg, "#000000", isLight ? 0.04 : 0.22),
        darkerBg: validHex(raw.darker_background) || validHex(raw.darker_bg) || mixHex(bg, "#000000", isLight ? 0.08 : 0.40),
        lightBg: validHex(raw.lighter_background) || mixHex(bg, fg, isLight ? 0.08 : 0.12),
        selection: validHex(raw.selection) || validHex(raw.selection_background) || mixHex(bg, fg, 0.14),
        muted: validHex(raw.muted) || validHex(raw.color8) || mixHex(bg, fg, 0.35),
        fg,
        darkFg: validHex(raw.dark_foreground) || mixHex(fg, bg, 0.40),
        brightFg: validHex(raw.bright_foreground) || validHex(raw.color15) || mixHex(fg, isLight ? "#000000" : "#ffffff", 0.25),
        accent, red,
        brightRed: validHex(raw.bright_red) || validHex(raw.color9) || red,
        yellow,
        brightYellow: validHex(raw.bright_yellow) || validHex(raw.color11) || yellow,
        orange: validHex(raw.orange) || mixHex(red, yellow, 0.5),
        green,
        brightGreen: validHex(raw.bright_green) || validHex(raw.color10) || green,
        cyan,
        brightCyan: validHex(raw.bright_cyan) || validHex(raw.color14) || cyan,
        blue: validHex(raw.blue) || validHex(raw.color4) || accent,
        magenta,
        brightMagenta: validHex(raw.bright_magenta) || validHex(raw.color13) || magenta,
      };

      return pal;
    }

    function parseInitialPalette() {
      let raw = {};
      try { raw = JSON.parse(launchParam("palette") || "{}"); } catch (_) { raw = {}; }
      return buildPaletteFromRaw(raw);
    }

    let currentPal = parseInitialPalette();
function loadThree(){
  const inTree=location.pathname.indexOf("/games/wayland-drift-3d/")!==-1;
  const c=inTree?["../../shared/three.min.js","../three.min.js"]:["../three.min.js","../../shared/three.min.js"];
  if(location.protocol==="file:")c.push("file:///usr/share/omarchy/default/games/vibes/three.min.js");
  (function next(){
    if(window.THREE){try{initApp();}catch(err){console.error(err);showFallback("Wayland Drift 3D could not start: "+err.message);}return;}
    if(!c.length){showFallback("Could not load three.min.js");return;}
    const s=document.createElement("script");s.src=c.shift();s.onload=next;s.onerror=next;document.head.appendChild(s);
  })();
}
