// ======================================================================= ui
const KEY = "omarchy-game:" + VIBES_SLUG, $ = (id) => document.getElementById(id);
const ui = {
  wantManual: false, paused: false, holdFlat: false, _b: 0,
  mode(m) { document.body.dataset.mode = m; },
  banner(a, b, cls) { const e = $("banner"); e.className = cls || ""; $("bA").textContent = a; $("bB").textContent = b || ""; void e.offsetWidth; e.classList.add("show"); },
  popup(text, pos, cls) { const d = document.createElement("div"); d.className = "pop " + (cls || ""); d.textContent = text; $("pops").appendChild(d); pops.push({ d, p: pos.clone(), t: 0 }); if (pops.length > 12) { pops[0].d.remove(); pops.shift(); } },
  title(on) { $("card").classList.toggle("show", on); }, over(on) { $("over").classList.toggle("show", on); if (on) { $("ovScore").textContent = G.score.toLocaleString(); $("ovBest").textContent = G.best.toLocaleString(); $("ovSec").textContent = SECTORS[G.sector].name + (G.loop ? "  ×" + (G.loop + 1) : ""); $("ovCombo").textContent = G.maxCombo; } },
  sector() { $("secName").textContent = SECTORS[G.sector].name; },
};
const pops = [], hud = {};
const setT = (id, v) => { if (hud[id] !== v) { hud[id] = v; $(id).textContent = v; } }, setS = (id, k, v) => { const q = id + k; if (hud[q] !== v) { hud[q] = v; $(id).style.setProperty(k, v); } };
function onThemeUi(p) { const s = document.documentElement.style; for (const [k, v] of Object.entries({ bg: p.bg, dbg: p.darkerBg, fg: "#eef2f7", acc: C("#ffffff").lerp(vivid(p.accent, .8, .62), .85).getStyle(), cy: vivid(p.brightCyan, .6, .68).getStyle(), rd: vivid(p.brightRed, .85, .6).getStyle() })) s.setProperty("--" + k, v); }
