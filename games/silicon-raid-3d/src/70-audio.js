// ==================================================================== audio
// All synthesised. The riff plays thin and square in 2D, then comes back wide
// with bass, drums and pads once the board stands up. Each sector has its key.
let AC = null, master, musicBus, sfxBus, verb, nbuf, engGain, engFilt, soundOn = true; try { soundOn = JSON.parse(localStorage.getItem(KEY + ":sound")) !== false; } catch (_) {}
const A = { mode: "thin", step: 0, next: 0, level: 1 };
const audible = () => soundOn && ui.wantManual && !ui.paused;
function ensureAudio() {
  if (AC || !soundOn) { if (AC && AC.state === "suspended") AC.resume(); return; } try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) { return; }
  const comp = AC.createDynamicsCompressor(); comp.threshold.value = -14; comp.connect(AC.destination); master = AC.createGain(); master.gain.value = 0; master.connect(comp); musicBus = AC.createGain(); musicBus.gain.value = .5; musicBus.connect(master); sfxBus = AC.createGain(); sfxBus.gain.value = .8; sfxBus.connect(master);
  nbuf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const d = nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const ir = AC.createBuffer(2, AC.sampleRate * 2.6, AC.sampleRate); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / q.length, 2.8); } verb = AC.createConvolver(); verb.buffer = ir; const vg = AC.createGain(); vg.gain.value = .32; verb.connect(vg); vg.connect(master);
  const n = AC.createBufferSource(); n.buffer = nbuf; n.loop = true; engFilt = AC.createBiquadFilter(); engFilt.type = "lowpass"; engFilt.frequency.value = 200; engGain = AC.createGain(); engGain.gain.value = 0; n.connect(engFilt); engFilt.connect(engGain); engGain.connect(master); n.start(); A.next = AC.currentTime + .1;
}
function voice(type, f0, f1, dur, vol, o) { if (!AC) return; o = o || {}; const t = (o.at || AC.currentTime) + (o.delay || 0), g = AC.createGain(), s = AC.createOscillator(); s.type = type; s.frequency.setValueAtTime(f0, t); if (f1 !== f0) s.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); if (o.det) s.detune.value = o.det; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + (o.a || .004)); g.gain.exponentialRampToValueAtTime(.0001, t + dur); let out = s; if (o.lp) { const f = AC.createBiquadFilter(); f.type = o.ft || "lowpass"; f.frequency.setValueAtTime(o.lp, t); if (o.lp1) f.frequency.exponentialRampToValueAtTime(o.lp1, t + dur); f.Q.value = o.q || 1; s.connect(f); out = f; } out.connect(g); g.connect(o.bus || sfxBus); if (o.verb) g.connect(verb); s.start(t); s.stop(t + dur + .05); }
function noise(dur, vol, f0, f1, o) { if (!AC) return; o = o || {}; const t = AC.currentTime + (o.delay || 0), s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = nbuf; s.loop = true; s.playbackRate.value = o.rate || 1; f.type = o.ft || "lowpass"; f.Q.value = o.q || .8; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + (o.a || .003)); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(f); f.connect(g); g.connect(sfxBus); if (o.verb) g.connect(verb); s.start(t, Math.random()); s.stop(t + dur + .05); }
const last = {};
// p: arena x (0..AW) for stereo-free distance is not needed; everything is on one plane
function sfx(n) {
  if (!AC || !audible()) return; const now = AC.currentTime; if (last[n] && now - last[n] < (n === "move" ? .06 : .045)) return; last[n] = now;
  if (n === "move") { const f = 1250 + Math.random() * 160; voice("sawtooth", f, 240, .075, .028, { lp: 4200, lp1: 800 }); voice("sine", 300, 90, .06, .05); }
  else if (n === "stomp") { noise(.22, .26, 4200, 260, { verb: 1 }); voice("square", 420, 70, .16, .07, { lp: 1800 }); voice("sine", 150, 45, .2, .28); }
  else if (n === "clear2") { noise(.42, .42, 3200, 110, { verb: 1 }); voice("sawtooth", 320, 45, .3, .12, { lp: 1500 }); voice("sine", 120, 34, .4, .5); }
  else if (n === "clear3") { noise(.9, .6, 2800, 60, { verb: 1 }); voice("sine", 105, 26, .9, .8); voice("sawtooth", 500, 40, .5, .13, { lp: 1800 }); }
  else if (n === "bosshit") { noise(.05, .12, 6000, 1400); voice("triangle", 520, 260, .05, .06); }
  else if (n === "bossko") { noise(3.4, 1, 4200, 40, { verb: 1 }); voice("sine", 95, 20, 2.6, 1); voice("sawtooth", 60, 28, 2.4, .3, { lp: 320 }); for (let i = 0; i < 6; i++) noise(.3, .3, 3000, 160, { delay: .15 + i * .17, verb: 1 }); }
  else if (n === "clock") voice("square", 1180, 1180, .05, .045, { lp: 3000, verb: 1 }); else if (n === "dash") { noise(.4, .3, 300, 5200, { ft: "bandpass", q: 2, a: .08, verb: 1 }); }
  else if (n === "pkg") { const f = 880 * 2 ** ([0, 2, 4, 7, 9][Math.floor(Math.random() * 5)] / 12); voice("triangle", f, f, .16, .06, { verb: 1 }); voice("sine", f * 2, f * 2, .10, .03); }
  else if (n === "levelup" || n === "tspin") [0, 4, 7, 12].forEach((k, i) => voice("triangle", 440 * 2 ** (k / 12), 440 * 2 ** (k / 12), .28, .10, { delay: i * .055, verb: 1 }));
  else if (n === "tetris") [0, 7, 12, 19].forEach((k, i) => voice("sawtooth", 220 * 2 ** (k / 12), 220 * 2 ** (k / 12), .5, .07, { delay: i * .05, lp: 3200, verb: 1 }));
  else if (n === "victory") [0, 4, 7, 11, 14].forEach((k, i) => voice("triangle", 293.7 * 2 ** (k / 12), 293.7 * 2 ** (k / 12), 1.4, .12, { delay: .5 + i * .09, verb: 1 }));
  else if (n === "hurt") { noise(.35, .55, 1800, 110); voice("sawtooth", 210, 50, .4, .25, { lp: 900 }); } else if (n === "gameover") { noise(1.4, .8, 2600, 50, { verb: 1 }); voice("sawtooth", 260, 32, 1.4, .3, { lp: 900, verb: 1 }); }
  else if (n === "dropin") [0, 7, 12].forEach((k, i) => voice("sawtooth", 330 * 2 ** (k / 12), 330 * 2 ** (k / 12), .3, .06, { delay: i * .06, lp: 2800, verb: 1 }));
  else if (n === "boom") { noise(.8, .75, 3600, 60, { verb: 1 }); voice("sine", 130, 24, .8, .9); voice("sawtooth", 900, 60, .25, .16, { lp: 2600 }); }
  else if (n === "tear") { noise(.5, .22, 1400, 300, { ft: "bandpass", q: 4 }); voice("sawtooth", 190, 55, .5, .10, { lp: 700 }); }
  else if (n === "crumble") { noise(.55, .42, 900, 70, { verb: 1 }); voice("sine", 82, 26, .5, .5); }
  else if (n === "clack") { noise(.06, .4, 5200, 900); voice("square", 240, 90, .08, .16, { lp: 1600 }); voice("triangle", 1500, 1500, .22, .05, { verb: 1 }); }
  else if (n === "slam") { noise(1.6, 1, 2400, 38, { verb: 1 }); voice("sine", 88, 18, 1.5, 1); voice("sawtooth", 58, 24, 1.1, .35, { lp: 300 }); }
  else if (n === "step") { noise(.16, .2, 700, 80); voice("sine", 74, 30, .2, .4); }
  else if (n === "roar") { voice("sawtooth", 62, 41, 1.7, .34, { lp: 900, lp1: 160, a: .2, verb: 1 }); voice("sawtooth", 63.4, 40, 1.7, .3, { lp: 1200, lp1: 200, a: .2, verb: 1 }); voice("square", 247, 123, 1.4, .06, { lp: 1600, a: .3, verb: 1 }); noise(1.5, .22, 900, 200, { ft: "bandpass", q: 3, a: .2, verb: 1 }); }
  else if (n === "emp") { noise(1.6, .8, 7000, 70, { verb: 1 }); voice("sine", 1400, 30, 1.1, .5); voice("sawtooth", 70, 26, 1.5, .4, { lp: 260 }); }
  else if (n === "rise") { noise(1.6, .32, 160, 5200, { ft: "bandpass", q: 1.2, a: 1.2, verb: 1 }); for (let i = 0; i < 9; i++) voice("square", 180 + i * 46, 180 + i * 46, .05, .03, { delay: .1 + i * .13, lp: 1500, verb: 1 }); }
  else if (n === "unfold") { for (let i = 0; i < 22; i++) { noise(.05, .11, 3600, 900, { delay: i * .095 }); voice("square", 220 + i * 34, 220 + i * 34, .05, .028, { delay: i * .095, lp: 2200, verb: 1 }); } }
  else if (n === "riser") { noise(3.4, .30, 160, 8000, { ft: "bandpass", q: 1.4, a: 3, verb: 1 }); for (const d of [55, 55.4]) voice("sawtooth", d, d * 4, 3.4, .12, { lp: 400, lp1: 5000, a: 2.8 }); } else if (n === "drop") { voice("sine", 95, 28, 2.4, 1); noise(2.4, .55, 6000, 60, { verb: 1 }); }
}
function blip(n) { if (!AC || !audible()) return; if (n === "move") voice("square", 880, 440, .04, .018); else if (n === "hurt" || n === "gameover") voice("square", 300, 60, .4, .06); else voice("square", 520 + Math.random() * 300, 130, .11, .045); }
function music(m) { A.mode = m; if (m === "full" && AC) { A.step = 0; A.next = AC.currentTime + .02; } }
const KEYS = [0, 3, -2, 1], PROG = [[33, [57, 60, 64, 69]], [29, [57, 60, 65, 69]], [36, [55, 60, 64, 67]], [31, [55, 59, 62, 67]]], BOSSP = [[33, [57, 60, 63, 69]], [34, [58, 62, 65, 70]], [33, [57, 60, 63, 69]], [28, [56, 59, 64, 68]]], ARP = [0, 1, 2, 3, 2, 1, 3, 2, 0, 2, 1, 3, 2, 3, 1, 2], hz = (m) => 440 * 2 ** ((m - 69) / 12);
function tickAudio() {
  if (!AC) return; const st = G.st, on = audible(); master.gain.setTargetAtTime(on ? .75 : 0, AC.currentTime, .08); const p = st.player, play = G.phase === "play" && st.phase !== "gameover"; engGain.gain.setTargetAtTime(play ? .05 + .05 * Math.min(1, Math.hypot(p.vx, p.vy) / 150) + post.warp * .2 : 0, AC.currentTime, .1); engFilt.frequency.setTargetAtTime(170 + Math.hypot(p.vx, p.vy) * 2 + post.warp * 2400, AC.currentTime, .12); if (!on) { A.next = AC.currentTime + .1; return; }
  const sp = 60 / 126 / 4; if (A.next < AC.currentTime - .5) A.next = AC.currentTime; while (A.next < AC.currentTime + .14) {
    const s = A.step++, bar = Math.floor(s / 16), k = s % 16, boss = !!st.boss, [b, ch] = (boss ? BOSSP : PROG)[bar % 4], at = A.next, tr = KEYS[st.sectorIdx]; A.next += sp; if (A.mode === "riser") continue; const n = ch[ARP[k]] + tr;
    if (A.mode === "thin") { voice("square", hz(n), hz(n), .08, .04, { at, lp: 900, ft: "highpass", bus: musicBus }); if (k % 4 === 0) voice("square", hz(b + tr + 12), hz(b + tr + 12), .1, .045, { at, bus: musicBus }); continue; }
    if (k % 4 === 0) A.beat = at; const hot = boss ? 1 : st.phase === "bossWarn" ? .35 : clamp(.45 + st.enemies.length * .06, .45, .9), oc = st.overclockTimer > 0;
    voice("sawtooth", hz(b + tr), hz(b + tr), .16, k % 4 === 0 ? .10 : .17, { at, lp: 260 + 620 * hot, lp1: 100, q: 5, bus: musicBus }); voice("square", hz(b + tr - (k % 8 < 6 ? 0 : -12)), hz(b + tr), .1, .035, { at, lp: 700, bus: musicBus });
    if (hot > .5 || bar % 4 > 1) voice("sawtooth", hz(n), hz(n), .16, .036, { at, lp: 900 + 2400 * hot, lp1: 500, det: -8, bus: musicBus, verb: 1 }); if (oc || boss) voice("sawtooth", hz(n + 12), hz(n + 12), .12, .02, { at, lp: 3800, lp1: 700, det: 8, bus: musicBus, verb: 1 });
    if (k === 0) for (const m of ch) for (const d of [-9, 9]) voice("sawtooth", hz(m + tr), hz(m + tr), sp * 16.5, .016, { at, lp: 420, lp1: 1200, det: d, a: .5, bus: musicBus, verb: 1 });
    if (k % 4 === 0) { voice("sine", 150, 42, .2, .5, { at, bus: musicBus }); } if (k % 8 === 4) { voice("triangle", 230, 150, .12, .2, { at, bus: musicBus, verb: 1 }); noise(.13, .10, 3800, 1200, { delay: Math.max(0, at - AC.currentTime), ft: "bandpass", q: .7, verb: 1 }); } if (k % 2 === 1 || (boss && k % 4 === 2)) noise(.03, .045, 9000, 7000, { delay: Math.max(0, at - AC.currentTime), ft: "highpass" });
  }
}
function drainSfx() { const q = G.st.sfxQueue; while (q.length) { const e = q.shift(); (G.phase === "flat" ? blip : sfx)(e.name); } }
