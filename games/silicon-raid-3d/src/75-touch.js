// ==================================================================== touch
// Drag anywhere to fly: the craft moves by as much as the thumb does, so the
// thumb never has to cover it. A second finger held down is focus fire.
const TAP_GUARD = 900, DRAG_GAIN = 1.25; let touchUi = false, lastTouch = -1e9, flyId = null, focusId = null, tapId = null, fx0 = 0, fy0 = 0;
const emulated = () => performance.now() - lastTouch < TAP_GUARD;   // browsers replay taps as mouse events
const controlsHint = () => touchUi ? "DRAG anywhere to fly\nHold a 2ND FINGER for focus fire" : "WASD or MOUSE move   SPACE focus fire   SHIFT EMP";
function setTouch(on) { if (touchUi === on) return; touchUi = on; document.body.classList.toggle("touch", on); if (on) { mouse = null; if (G.st) G.st.pointerActive = false; } }
function dropFingers() { flyId = focusId = tapId = null; }
const steering = () => ui.wantManual && !ui.paused && !G.over && G.st;
// Arena units per pixel where the craft is, across and along the board
function dragScale(st) {
  if (G.phase === "flat") { const k = 1 / flatFit().s; return [k, k]; }
  const x = wx(st.player.x), z = wz(st.player.y), a = project(x - 5, FH, z), b = project(x + 5, FH, z), c = project(x, FH, z - 5), d = project(x, FH, z + 5);
  return [10 / Math.max(4, Math.hypot(b.x - a.x, b.y - a.y)), Math.min(1.6, 10 / Math.max(4, Math.hypot(d.x - c.x, d.y - c.y)))];
}
function dragBy(dx, dy) {
  const st = G.st, [sx, sy] = dragScale(st); if (!st.pointerActive) { st.pointerX = st.player.x; st.pointerY = st.player.y; st.pointerActive = true; }
  st.pointerX = clamp(st.pointerX + dx * sx * DRAG_GAIN, 12, AW - 12); st.pointerY = clamp(st.pointerY + dy * sy * DRAG_GAIN, 24, AH - 14);
}
const onSheet = (t) => t.target.closest && t.target.closest("button,.sheet,#fail");
addEventListener("touchstart", (e) => {
  lastTouch = performance.now(); if (isSS) { if (performance.now() - boot > 450) leave(); return; } setTouch(true);
  // a finger whose element was removed never reports its end
  const isDown = (id) => [...e.touches].some((t) => t.identifier === id); if (flyId !== null && !isDown(flyId)) flyId = null; if (focusId !== null && !isDown(focusId)) { focusId = null; if (G.st) Game.setInput(G.st, "primary", false); }
  for (const t of e.changedTouches) {
    if (onSheet(t)) continue; if (e.cancelable) e.preventDefault();
    if (attract()) tapId = t.identifier; else if (!steering()) continue;
    else if (flyId === null) { flyId = t.identifier; fx0 = t.clientX; fy0 = t.clientY; } else if (focusId === null) { focusId = t.identifier; Game.setInput(G.st, "primary", true); }
  }
}, { passive: false });
addEventListener("touchmove", (e) => {
  lastTouch = performance.now(); if (e.cancelable && !onSheet(e.changedTouches[0])) e.preventDefault();
  for (const t of e.changedTouches) if (t.identifier === flyId) { if (steering()) dragBy(t.clientX - fx0, t.clientY - fy0); fx0 = t.clientX; fy0 = t.clientY; }
}, { passive: false });
function lift(e) {
  lastTouch = performance.now(); if (AC && AC.state !== "running" && soundOn && !ui.paused) AC.resume();
  for (const t of e.changedTouches) {
    if (t.identifier === tapId) { tapId = null; if (e.type === "touchend" && attract()) join(); }
    if (t.identifier === focusId) { focusId = null; Game.setInput(G.st, "primary", false); }
    // the thumb left but the other finger stayed: it takes over the flying
    if (t.identifier === flyId) { flyId = null; const o = focusId !== null && [...e.touches].find((q) => q.identifier === focusId); if (o) { flyId = focusId; focusId = null; fx0 = o.clientX; fy0 = o.clientY; Game.setInput(G.st, "primary", false); } }
  }
}
addEventListener("touchend", lift); addEventListener("touchcancel", lift);
// On-screen buttons act on touch-down, also while another finger is flying
function pad(id, down, up) { const b = $(id); b.addEventListener("touchstart", (e) => { e.preventDefault(); b.classList.add("on"); down(); }, { passive: false }); for (const n of ["touchend", "touchcancel"]) b.addEventListener(n, () => { b.classList.remove("on"); if (up) up(); }); b.addEventListener("click", () => { if (!emulated()) { down(); if (up) up(); } }); }
pad("tEmp", () => { if (steering()) Game.setInput(G.st, "secondary", true); }, () => Game.setInput(G.st, "secondary", false));
pad("tCam", () => { if (steering() && G.phase === "play") nextCam(); });
pad("tPause", () => { if (steering()) pause(true); });
// Phones hide their status bar and address bar while playing (iPhones cannot).
// Leaving full screen, usually with the back gesture, pauses.
function goFull() { const e = document.documentElement; if (!touchUi || window.parent !== window || document.fullscreenElement || !e.requestFullscreen || matchMedia("(display-mode:fullscreen)").matches) return; try { const p = e.requestFullscreen({ navigationUI: "hide" }); if (p) p.catch(() => {}); } catch (_) {} }
document.addEventListener("fullscreenchange", () => { dropFingers(); if (!document.fullscreenElement && steering()) pause(true); });
