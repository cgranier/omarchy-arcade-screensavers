// ------------------------------------------------- rocks + Voronoi fracture
// Every asteroid is cut at load into pieces that fit together exactly, so a
// hit really does take that rock apart along its own cracks.
const CELLS = 12, SHAPES = 4;

function makeRockSurface(seed) {
  const r = makeRng(seed), ox = r.range(0, 90), oy = r.range(0, 90), oz = r.range(0, 90);
  const ax = r.range(0.84, 1.12), ay = r.range(0.68, 0.9), az = r.range(0.84, 1.08);
  const craters = [];
  for (let i = 0; i < 15; i++) craters.push({ d: r.dir(), w: i < 3 ? r.range(0.36, 0.56) : r.range(0.10, 0.27) });
  // Planed-off facets keep it from reading as a noisy ball
  const planes = []; for (let i = 0; i < 9; i++) planes.push({ d: r.dir(), h: r.range(0.76, 0.96) });
  return (d) => {
    let k = 1 + 0.30 * fbm3(d.x * 1.3 + ox, d.y * 1.3 + oy, d.z * 1.3 + oz, 3);
    const rg = 1 - Math.abs(noise3(d.x * 3.1 + oy, d.y * 3.1 + oz, d.z * 3.1 + ox)); k += 0.06 * (rg * rg - 0.4);
    k += 0.045 * fbm3(d.x * 7 + oz, d.y * 7 + ox, d.z * 7 + oy, 3);
    for (const p of planes) { const c = d.dot(p.d); if (c > 0.3) { const lim = p.h / c; if (k > lim) k = lerp(k, lim, 0.82); } }
    for (const c of craters) {
      const a = Math.acos(clamp(d.dot(c.d), -1, 1)) / c.w;
      if (a < 1.35) k += c.w * (a < 1 ? 0.30 * (a * a - 1) + 0.05 : 0.05 * (1 - (a - 1) / 0.35));
    }
    return new V3(d.x * ax * k, d.y * ay * k, d.z * az * k);
  };
}

function buildRockTris(seed, detail) {
  const surf = makeRockSurface(seed), g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, cache = new Map(), out = [];
  const d = new V3(), t1 = new V3(), t2 = new V3();
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i).normalize();
    const key = Math.round(d.x * 9999) + "," + Math.round(d.y * 9999) + "," + Math.round(d.z * 9999);
    let v = cache.get(key);
    if (!v) {
      const a = surf(d); t1.set(d.y, d.z, -d.x).cross(d).normalize(); t2.crossVectors(d, t1); const e = 0.022;
      const b = surf(d.clone().addScaledVector(t1, e).normalize()).sub(a), c = surf(d.clone().addScaledVector(t2, e).normalize()).sub(a);
      const n = b.cross(c).normalize(); if (n.dot(d) < 0) n.negate();
      v = [a.x, a.y, a.z, n.x, n.y, n.z, 0]; cache.set(key, v);
    }
    out.push(v);
  }
  g.dispose(); return out;   // flat vertex list, three per triangle
}

function clipTris(tris, px, py, pz, nx, ny, nz) {
  const out = [], seg = [], dist = (v) => (v[0] - px) * nx + (v[1] - py) * ny + (v[2] - pz) * nz;
  for (let i = 0; i < tris.length; i += 3) {
    const t = [tris[i], tris[i + 1], tris[i + 2]], d = t.map(dist);
    if (d[0] <= 0 && d[1] <= 0 && d[2] <= 0) { out.push(t[0], t[1], t[2]); continue; }
    if (d[0] > 0 && d[1] > 0 && d[2] > 0) continue;
    const poly = [], cut = [];
    for (let e = 0; e < 3; e++) {
      const a = t[e], b = t[(e + 1) % 3], da = d[e], db = d[(e + 1) % 3];
      if (da <= 0) poly.push(a);
      if ((da <= 0) !== (db <= 0)) { const k = da / (da - db), m = a.map((x, q) => x + (b[q] - x) * k); m[6] = a[6]; poly.push(m); cut.push(m); }
    }
    for (let q = 1; q + 1 < poly.length; q++) out.push(poly[0], poly[q], poly[q + 1]);
    if (cut.length === 2) seg.push(cut);
  }
  if (seg.length > 2) {
    let cx = 0, cy = 0, cz = 0; for (const s of seg) for (const v of s) { cx += v[0]; cy += v[1]; cz += v[2]; }
    const n = seg.length * 2, c = [cx / n, cy / n, cz / n, nx, ny, nz, 1];
    for (const s of seg) {
      const a = [s[0][0], s[0][1], s[0][2], nx, ny, nz, 1], b = [s[1][0], s[1][1], s[1][2], nx, ny, nz, 1];
      const ux = a[0] - c[0], uy = a[1] - c[1], uz = a[2] - c[2], wx = b[0] - c[0], wy = b[1] - c[1], wz = b[2] - c[2];
      const o = (uy * wz - uz * wy) * nx + (uz * wx - ux * wz) * ny + (ux * wy - uy * wx) * nz;
      if (o >= 0) out.push(c, a, b); else out.push(c, b, a);
    }
  }
  return out;
}

function trisToGeometry(tris, off) {
  const n = tris.length, P = new Float32Array(n * 3), N = new Float32Array(n * 3), B = new Float32Array(n * 3), C = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = tris[i]; P[i * 3] = v[0] - off.x; P[i * 3 + 1] = v[1] - off.y; P[i * 3 + 2] = v[2] - off.z;
    N[i * 3] = v[3]; N[i * 3 + 1] = v[4]; N[i * 3 + 2] = v[5]; B[i * 3 + (i % 3)] = 1; C[i] = v[6];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(N, 3));
  g.setAttribute("aBary", new THREE.BufferAttribute(B, 3)); g.setAttribute("aCap", new THREE.BufferAttribute(C, 1));
  return g;
}

function buildRockShape(idx) {
  const seed = 1100 + idx * 77, r = makeRng(seed + 5), hi = buildRockTris(seed, 10), lo = buildRockTris(seed, 4), mid = buildRockTris(seed, 7);
  const seeds = []; for (let i = 0; i < CELLS; i++) seeds.push(r.dir().multiplyScalar(0.25 + 0.55 * Math.cbrt(r())));
  const pieces = [], zero = new V3();
  for (let i = 0; i < CELLS; i++) {
    let t = mid; const s = seeds[i];
    const others = seeds.filter((_, j) => j !== i).sort((a, b) => a.distanceToSquared(s) - b.distanceToSquared(s));
    for (const o of others) { const n = o.clone().sub(s).normalize(), m = o.clone().add(s).multiplyScalar(0.5); t = clipTris(t, m.x, m.y, m.z, n.x, n.y, n.z); if (!t.length) break; }
    if (t.length < 12) continue;
    const c = new V3(); for (const v of t) { c.x += v[0]; c.y += v[1]; c.z += v[2]; } c.multiplyScalar(1 / t.length);
    let rad = 0; for (const v of t) rad += Math.hypot(v[0] - c.x, v[1] - c.y, v[2] - c.z); rad /= t.length;
    pieces.push({ geo: trisToGeometry(t, c), c, rad });
  }
  return { hi: trisToGeometry(hi, zero), lo: trisToGeometry(lo, zero), pieces };
}

function buildPebble(detail) {   // indexed: these are drawn by the thousand
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, map = new Map(), pos = [], idx = [], d = new V3();
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i).normalize(); const key = d.toArray().map((q) => Math.round(q * 999)).join();
    if (!map.has(key)) { map.set(key, pos.length / 3); const k = 1 + 0.85 * fbm3(d.x * 1.5 + 5, d.y * 1.5, d.z * 1.5, 3) + .18 * noise3(d.x * 4, d.y * 4 + 9, d.z * 4); pos.push(d.x * k, d.y * k * 0.8, d.z * k); }
    idx.push(map.get(key));
  }
  const o = new THREE.InstancedBufferGeometry(); o.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); o.setIndex(idx); o.computeVertexNormals(); return o;
}

// ------------------------------------------------------ hard-surface modelling
// Part meshes carry colour + (rough, metal, emissive) per vertex, so a whole
// ship is one draw call.
function paint(g, color, rough, metal, emis) {
  if (g.index) g = g.toNonIndexed();
  const n = g.attributes.position.count, c = new THREE.Color(color), C = new Float32Array(n * 3), M = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { C[i * 3] = c.r; C[i * 3 + 1] = c.g; C[i * 3 + 2] = c.b; M[i * 3] = rough; M[i * 3 + 1] = metal; M[i * 3 + 2] = emis || 0; }
  g.setAttribute("aCol", new THREE.BufferAttribute(C, 3)); g.setAttribute("aMat", new THREE.BufferAttribute(M, 3)); return g;
}
function mergeParts(list) {
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const o = new THREE.BufferGeometry();
  for (const k of ["position", "normal", "aCol", "aMat"]) { const a = new Float32Array(n * 3); let p = 0; for (const g of list) { a.set(g.attributes[k].array, p); p += g.attributes[k].array.length; } o.setAttribute(k, new THREE.BufferAttribute(a, 3)); }
  const b = new Float32Array(n * 3); for (let i = 0; i < n; i++) b[i * 3 + (i % 3)] = 1; o.setAttribute("aBary", new THREE.BufferAttribute(b, 3)); return o;
}
// Superellipse loft along X: [x, halfWidthZ, halfHeightY, centreY, power]
function loft(sec, seg) {
  seg = seg || 24; const pos = [], idx = [], ring = seg + 1;
  for (const [x, w, h, cy, pw] of sec) for (let i = 0; i <= seg; i++) {
    const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / (pw || 2);
    pos.push(x, cy + Math.sign(s) * Math.pow(Math.abs(s), e) * h, Math.sign(c) * Math.pow(Math.abs(c), e) * w);
  }
  for (let j = 0; j + 1 < sec.length; j++) for (let i = 0; i < seg; i++) { const a = j * ring + i, b = a + ring; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  // make sure faces point outward whichever way the sections were listed
  const p = g.attributes.position, nn = g.attributes.normal; let o = 0; for (let i = 0; i < p.count; i++) o += nn.getY(i) * (p.getY(i) - sec[0][3]) + nn.getZ(i) * p.getZ(i);
  if (o < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}
// Tapered blade between a root and tip station, each {x0 (trailing), x1 (leading), y, z, t}
function blade(root, tip) {
  const st = (s) => { const m = lerp(s.x0, s.x1, 0.62); return [[s.x1, s.y, s.z], [m, s.y + s.t, s.z], [s.x0, s.y + s.t * 0.25, s.z], [s.x0, s.y - s.t * 0.25, s.z], [m, s.y - s.t, s.z]]; };
  const a = st(root), b = st(tip), c = [0, 0, 0], tris = [];
  for (const v of a.concat(b)) for (let k = 0; k < 3; k++) c[k] += v[k] / 10;
  const push = (p, q, r) => { const u = q.map((v, k) => v - p[k]), w = r.map((v, k) => v - p[k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const o = n[0] * (p[0] - c[0]) + n[1] * (p[1] - c[1]) + n[2] * (p[2] - c[2]); if (o < 0) tris.push(...p, ...r, ...q); else tris.push(...p, ...q, ...r); };
  for (let i = 0; i < 5; i++) { const j = (i + 1) % 5; push(a[i], b[i], a[j]); push(b[i], b[j], a[j]); }
  for (let i = 1; i < 4; i++) { push(a[0], a[i], a[i + 1]); push(b[0], b[i], b[i + 1]); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(tris, 3)); g.computeVertexNormals(); return g;
}
const place = (g, x, y, z, rx, ry, rz) => { if (rx || ry || rz) g.applyMatrix4(new M4().makeRotationFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0))); g.translate(x, y, z); return g; };
const box = (x, y, z, w, h, d) => place(new THREE.BoxGeometry(w, h, d), x, y, z);
const tubeX = (x, y, z, r0, r1, len, seg) => place(new THREE.CylinderGeometry(r0, r1, len, seg || 18), x, y, z, 0, 0, -Math.PI / 2);

function buildShipGeometry(accent) {
  const L = [], hull = "#c9ced6", dark = "#2b3038", gun = "#14171c", both = (f) => { f(1); f(-1); };
  L.push(paint(loft([[9.6, .05, .04, -.12, 2], [8.4, .3, .2, -.08, 2.2], [6.2, .72, .46, 0, 2.6], [3.6, 1.12, .74, .1, 2.8], [.6, 1.42, .92, .14, 3], [-2.6, 1.5, .9, .1, 3.4], [-5.2, 1.22, .74, .04, 3.6], [-6.2, .95, .55, 0, 3.6], [-6.25, .02, .02, 0, 2]], 28), hull, .42, .55));
  L.push(paint(loft([[4.7, .04, .03, .62, 2], [4, .38, .3, .66, 2.1], [2.7, .56, .56, .74, 2.1], [1.1, .52, .56, .8, 2.1], [-.6, .3, .32, .86, 2.1], [-1.4, .04, .05, .88, 2]], 20), "#0a1420", .06, .9));
  L.push(paint(loft([[-.6, .24, .2, .92, 3], [-2.6, .34, .36, .94, 3], [-5.4, .2, .22, .7, 3], [-5.5, .01, .01, .7, 2]], 12), dark, .5, .7));
  both((s) => {
    L.push(paint(blade({ x0: -5, x1: 3.4, y: -.06, z: 1.05 * s, t: .28 }, { x0: -6.4, x1: -3.2, y: -.42, z: 6.5 * s, t: .07 }), hull, .4, .55));
    L.push(paint(blade({ x0: -5.5, x1: -4.5, y: -.02, z: 1.2 * s, t: .2 }, { x0: -6.9, x1: -6.2, y: -.4, z: 6.5 * s, t: .05 }), accent, .45, .3));
    L.push(paint(blade({ x0: 3.5, x1: 6, y: -.12, z: .5 * s, t: .1 }, { x0: 3, x1: 3.9, y: .1, z: 2.5 * s, t: .03 }), dark, .4, .7));
    // winglet, mounted by swapping axes
    const wl = blade({ x0: -6.8, x1: -3.4, y: 0, z: -.5, t: .08 }, { x0: -7.8, x1: -6.2, y: 0, z: 1.9, t: .03 }); wl.rotateX(-Math.PI / 2 - .22 * s); wl.translate(0, -.42, 6.5 * s); L.push(paint(wl, accent, .42, .35));
    L.push(paint(loft([[1.2, .32, .28, -.2, 4], [.6, .62, .56, -.2, 4], [-3.4, .72, .66, -.18, 3.4], [-5.8, .66, .62, -.12, 2.4], [-7, .56, .56, -.1, 2]], 20).translate(0, 0, 1.95 * s), dark, .45, .75));
    L.push(paint(box(1.18, -.2, 1.95 * s, .1, .4, .5), "#020304", 1, 0));
    L.push(paint(place(new THREE.TorusGeometry(.56, .09, 8, 24), -7, -.1, 1.95 * s, 0, Math.PI / 2, 0), "#6c625a", .3, 1));
    L.push(paint(place(new THREE.CircleGeometry(.5, 20), -6.7, -.1, 1.95 * s, 0, -Math.PI / 2, 0), "#ffffff", 1, 0, 1));
    L.push(paint(tubeX(.4, -.42, 3.9 * s, .13, .17, 4.6, 10), gun, .35, .95)); L.push(paint(tubeX(2.9, -.42, 3.9 * s, .19, .19, .7, 10), "#565c66", .3, .95));
    L.push(paint(box(-1.8, -.36, 3.9 * s, 1.9, .5, .42), dark, .5, .7));
    L.push(paint(box(-4.95, -.41, 6.55 * s, 1.1, .07, .09), "#ffffff", 1, 0, .55));
  });
  return mergeParts(L);
}
function buildHunterGeometry() {
  const L = [], h = "#23262d", h2 = "#565b66", red = "#ff2a18";
  L.push(paint(loft([[6.6, .05, .05, 0, 2], [4.2, .7, .5, 0, 4], [.4, 1.5, 1.1, 0, 5], [-3, 1.3, .9, 0, 5], [-4.4, .6, .5, 0, 4], [-4.45, .01, .01, 0, 2]], 16), h, .4, .8));
  L.push(paint(place(new THREE.SphereGeometry(.5, 14, 10), 3.6, .42, 0), red, 1, 0, 1));
  for (let i = 0; i < 4; i++) { const g = mergeParts([paint(blade({ x0: -3.6, x1: 1.6, y: 0, z: 1, t: .24 }, { x0: -1.4, x1: 5.2, y: 0, z: 5.2, t: .06 }), h2, .4, .8), paint(box(2, 0, 4.95, 3.4, .09, .1), red, 1, 0, .8)]); g.rotateX(Math.PI / 4 + i * Math.PI / 2); L.push(g); }
  L.push(paint(place(new THREE.CircleGeometry(.6, 16), -4.5, 0, 0, 0, -Math.PI / 2, 0), red, 1, 0, 1));
  return mergeParts(L);
}
