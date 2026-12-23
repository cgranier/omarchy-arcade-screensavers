// ================================================================= balance
// The 3D game's own difficulty curve; the 2D game keeps its own. Tuned with
// simulated players that see late, aim loosely and use their EMPs late.
const TUNE = {
  bulletSpeed: [.90, .88, .84, .82],   // enemy shots, by sector
  waveCd: [2.25, 1.9, 1.85, 1.8],    // seconds between waves
  groundCd: [4.2, 3.4, 3.0, 2.8],
  maxAir: [8, 9, 10, 11],
  maxBullets: [48, 58, 62, 68],
  bossHp: [1.3, 1.3, 1.25, 1.25],       // against the 2D bosses
  beamWarn: [1.35, 1.3, 1.3, 1.25],     // longer warning lines before boss beams
  shields: 4, shieldCd: 15,
};
SR2D.Levels.SECTORS.forEach((s, i) => { s.baseWaveCd = TUNE.waveCd[i]; s.baseGroundCd = TUNE.groundCd[i]; s.maxAir = TUNE.maxAir[i]; });
{ const B = SR2D.Mechanics.BALANCE; B.entityCaps.maxEBullets = TUNE.maxBullets; B.entityCaps.maxAirEnemies = TUNE.maxAir; B.pickupPacing.shieldCd = TUNE.shieldCd; B.bossHp = TUNE.bossHp; B.beamWarn = TUNE.beamWarn; }
// Runs after every engine step. Later loops ramp back up to full bullet speed.
function balanceStep(st) {
  const k = Math.min(1, TUNE.bulletSpeed[st.sectorIdx] + (st.loopNum - 1) * .07); for (const b of st.eBullets) if (!b.tuned) { b.tuned = 1; b.vx *= k; b.vy *= k; }
  const p = st.player; if (st.score === 0 && st.loopNum === 1 && st.phase === "playing" && st.levelState.sectorProgress < 12) p.shields = TUNE.shields;
  const at = st.loopNum * 4 + st.sectorIdx; if (st.wasAt !== undefined && at === st.wasAt + 1 && p.shields < SR2D.Mechanics.MAX_SHIELDS) { p.shields++; SR2D.Mechanics.spawnPopup(st, p.x, p.y - 14, "SHIELD +1", "brightGreen"); } st.wasAt = at;
}
