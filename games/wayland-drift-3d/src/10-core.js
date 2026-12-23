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

// 3D value noise for building geometry
const PERM = new Uint8Array(512); { const r = makeRng(4242), p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = r.int(0, i); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) PERM[i] = p[i & 255]; }
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let u = x - xi, v = y - yi, w = z - zi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const h = (a, b, c) => PERM[PERM[PERM[(xi + a) & 255] + ((yi + b) & 255)] + ((zi + c) & 255)] / 127.5 - 1;
  return lerp(lerp(lerp(h(0, 0, 0), h(1, 0, 0), u), lerp(h(0, 1, 0), h(1, 1, 0), u), v), lerp(lerp(h(0, 0, 1), h(1, 0, 1), u), lerp(h(0, 1, 1), h(1, 1, 1), u), v), w);
}
function fbm3(x, y, z, o) { let a = 0.5, s = 0; for (let i = 0; i < o; i++) { s += a * noise3(x, y, z); x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; z = z * 2.03 + 1.3; a *= 0.5; } return s; }
