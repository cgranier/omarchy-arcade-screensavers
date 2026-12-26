// ===================================================================== ui
const KEY = "omarchy-game:" + VIBES_SLUG, $ = (id) => document.getElementById(id);
const ui = {
  wantManual: false, paused: false, holdFlat: false,
  mode(m) { document.body.dataset.mode = m; },
  banner(a, b, cls, sec) { const e = $("banner"); e.className = cls || ""; $("bA").textContent = a; $("bB").textContent = b || ""; void e.offsetWidth; e.classList.add("show"); this._b = sec || 1.6; },
  hint(t, s) { $("hint").textContent = t; $("hint").style.opacity = t ? .85 : 0; this._h = s || 0; },
  title(on) { $("card").classList.toggle("show", on); },
  over(on) { G.over = on; $("over").classList.toggle("show", on); if (on) { const s = G.st; $("ovScore").textContent = s.score.toLocaleString(); $("ovBest").textContent = G.best.toLocaleString(); $("ovSec").textContent = (s.sectorIdx + 1) + (s.loopNum > 1 ? " ×" + s.loopNum : ""); $("ovCombo").textContent = s.maxCombo; } },
  sector() { $("secName").textContent = Levels.getSector(G.st.sectorIdx).name; },
};
const hud = {}, setT = (id, v) => { if (hud[id] !== v) { hud[id] = v; $(id).textContent = v; } }, setS = (id, k, v) => { const q = id + k; if (hud[q] !== v) { hud[q] = v; $(id).style.setProperty(k, v); } };
const pips = (id, n, max) => { if (hud[id] === n) return; hud[id] = n; $(id).innerHTML = Array.from({ length: max }, (_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join(""); };
function onThemeUi(p) { const s = document.documentElement.style; for (const [k, v] of Object.entries({ bg: p.bg, dbg: p.darkerBg, fg: "#eef2f7", acc: vivid(p.accent, .7, .70).getStyle(), cy: vivid(p.brightCyan, .7, .68).getStyle(), rd: vivid(p.brightRed, .85, .64).getStyle(), gn: vivid(p.brightGreen, .6, .64).getStyle(), yl: vivid(p.brightYellow, .8, .66).getStyle(), mg: vivid(p.brightMagenta, .75, .72).getStyle() })) s.setProperty("--" + k, v); }
const _pv = new THREE.Vector3(); function project(x, y, z) { _pv.set(x, y, z).project(camera); return { x: (_pv.x * .5 + .5) * viewW, y: (-_pv.y * .5 + .5) * viewH, on: _pv.z < 1 }; }
// letters over pickups, and the engine's own score popups
const tags = Array.from({ length: 6 }, () => { const d = document.createElement("div"); d.className = "tag"; $("pops").appendChild(d); return d; }); let tagN = 0;
function tag(x, y, z, t, c) { if (tagN >= tags.length || z < U.uCut.value) return; const d = tags[tagN++], q = project(x, y, z); d.textContent = t; d.style.color = c.getStyle(); d.style.transform = `translate(${q.x.toFixed(1)}px,${(q.y - 27).toFixed(1)}px) translate(-50%,-50%)`; d.style.display = q.on ? "" : "none"; }
function flushTags() { for (let i = tagN; i < tags.length; i++) if (tags[i].style.display !== "none") tags[i].style.display = "none"; }
const popMap = new Map(), popPool = [];
function updatePops(st) {
  const live = G.phase === "flat" ? [] : st.popups, seenP = new Set(live); for (const [p, d] of popMap) if (!seenP.has(p)) { popMap.delete(p); d.style.display = "none"; popPool.push(d); }
  for (const p of live) { let d = popMap.get(p); if (!d) { d = popPool.pop(); if (!d) { d = document.createElement("div"); d.className = "pop"; $("pops").appendChild(d); } d.textContent = p.text; d.style.color = key(p.colorKey).getStyle(); d.style.display = ""; popMap.set(p, d); } const q = project(wx(p.x), FH + 4, wz(p.y)); d.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) translate(-50%,-50%)`; d.style.opacity = q.on ? Math.min(1, p.life * 2.6) : 0; }
}
function updateHud(dt) {
  const st = G.st, p = st.player; updatePops(st); if (ui._b > 0 && (ui._b -= dt) <= 0) $("banner").classList.remove("show"); if (ui._h > 0 && (ui._h -= dt) <= 0) ui.hint(""); if (G.phase === "flat") return;
  const r = Mechanics.getRankInfo(st); setT("score", st.score.toLocaleString()); setT("mult", r.mult > 1 ? "×" + r.mult.toFixed(1) : ""); setT("rank", r.mult > 1 ? r.rank : ""); pips("shield", Math.max(0, p.shields), 4); pips("bombs", p.bombs, 5); if (hud.tb !== p.bombs) { hud.tb = p.bombs; $("tEmp").classList.toggle("off", !p.bombs); $("tN").textContent = p.bombs; } setT("weap", p.weaponLv >= 4 ? "MAX" : "LV " + p.weaponLv);
  setS("surge", "--v", (r.overclockActive ? r.overclockTimer / Mechanics.BALANCE.overclock.duration : r.overclockPct).toFixed(2)); setT("surgeL", r.overclockActive ? "OVERCLOCK" : "SURGE"); document.body.classList.toggle("low", p.shields <= 1 && st.phase !== "gameover");
  const b = st.boss && st.phase !== "sectorClear" ? st.boss : null; document.body.classList.toggle("boss", !!b); if (b) { setT("bossN", b.name); setS("bossB", "--v", clamp(b.coreHp / b.coreMaxHp, 0, 1).toFixed(3)); const k = b.parts.map((q) => Math.ceil(q.hp / q.maxHp * 20)).join(); if (hud.bp !== k) { hud.bp = k; $("bossP").innerHTML = b.parts.map((q) => `<span><i style="--v:${Math.max(0, q.hp / q.maxHp).toFixed(2)}"></i>${q.label}</span>`).join(""); } } else setS("prog", "--v", clamp(st.sectorProgress / Levels.getSector(st.sectorIdx).sectorDist, 0, 1).toFixed(3));
}
