// ---------------------------------------------------------------- core utils
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, M4 = THREE.Matrix4;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const sat = (v) => clamp(v, 0, 1);
const smooth = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
function makeRng(seed) {
  let s = (Number(seed) >>> 0) || 771337;
  const n = () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  n.range = (a, b) => a + n() * (b - a);
  n.int = (a, b) => a + Math.floor(n() * (b - a + 1));
  n.dir = () => { const z = n() * 2 - 1, a = n() * 6.28318, r = Math.sqrt(1 - z * z); return new V3(r * Math.cos(a), z, r * Math.sin(a)); };
  return n;
}
const SEED = Number(launchParam("seed")) || ((Date.now() ^ 0x5bd1e995) >>> 0);
const rng = makeRng(SEED);      // gameplay
const srng = makeRng(90210);    // look: identical every run

