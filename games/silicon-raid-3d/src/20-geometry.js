// =============================================================== geometry
// Vertex data: aCol = base colour, aMat = (roughness, metalness, emission).
// Emission < 0 means "tint this surface with the instance colour".
// aLab = uv into the instance's laser-etched label (x < 0: no label).
function finish(g, color, rough, metal, emis, lab) {
  if (g.index) g = g.toNonIndexed();
  const n = g.attributes.position.count, c = new THREE.Color(color), C = new Float32Array(n * 3), M = new Float32Array(n * 3), L = new Float32Array(n * 2).fill(-1);
  for (let i = 0; i < n; i++) { C.set([c.r, c.g, c.b], i * 3); M.set([rough, metal, emis || 0], i * 3); }
  if (lab) for (let i = 0; i < n; i++) L.set(lab(g.attributes.position.getX(i), g.attributes.position.getZ(i)), i * 2);
  g.setAttribute("aCol", new THREE.BufferAttribute(C, 3)); g.setAttribute("aMat", new THREE.BufferAttribute(M, 3)); g.setAttribute("aLab", new THREE.BufferAttribute(L, 2)); return g;
}
const ATTRS = [["position", 3], ["normal", 3], ["aCol", 3], ["aMat", 3], ["aLab", 2]];
function merge(list) {   // joins parts, then welds identical vertices so the GPU can reuse them
  const map = new Map(), out = ATTRS.map(() => []), idx = [];
  for (const g of list) for (let i = 0; i < g.attributes.position.count; i++) {
    let key = ""; for (const [k, s] of ATTRS) { const a = g.attributes[k].array; for (let j = 0; j < s; j++) key += Math.round(a[i * s + j] * 2000) + ","; }
    let id = map.get(key); if (id === undefined) { id = map.size; map.set(key, id); ATTRS.forEach(([k, s], q) => { const a = g.attributes[k].array; for (let j = 0; j < s; j++) out[q].push(a[i * s + j]); }); } idx.push(id);
  }
  const o = new THREE.BufferGeometry(); ATTRS.forEach(([k, s], q) => o.setAttribute(k, new THREE.Float32BufferAttribute(out[q], s))); o.setIndex(idx); return o;
}
const M_BLK = ["#24272e", .48, .15], M_DARK = ["#2f343d", .45, .3], M_GOLD = ["#d9a441", .28, 1], M_TIN = ["#b9c0c8", .32, 1], M_ALU = ["#8d949d", .38, 1], M_COP = ["#c4743c", .3, 1], M_WHT = ["#d9dee4", .5, .1], M_TINT = ["#ffffff", .42, .35, -1], M_GLOW = ["#ffffff", .5, 0, 1];
const at = (g, x, y, z, rx, ry, rz) => { if (rx || ry || rz) g.applyMatrix4(new M4().makeRotationFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0))); g.translate(x, y, z); return g; };
// Box standing on y0..y1 without its hidden bottom face; tx,tz taper the top
function bx(x, y0, z, w, h, d, m, tx, tz) {
  tx = tx === undefined ? 1 : tx; tz = tz === undefined ? tx : tz; const a = w / 2, b = d / 2, y1 = y0 + h, p = [[x - a, y0, z + b], [x + a, y0, z + b], [x + a, y0, z - b], [x - a, y0, z - b], [x - a * tx, y1, z + b * tz], [x + a * tx, y1, z + b * tz], [x + a * tx, y1, z - b * tz], [x - a * tx, y1, z - b * tz]], v = [];
  for (const f of [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7]]) for (const i of [0, 1, 2, 0, 2, 3]) v.push(...p[f[i]]);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return finish(g, ...m);
}
const full = (x, y, z, w, h, d, m) => finish(at(new THREE.BoxGeometry(w, h, d), x, y, z), ...m);
const cyl = (x, y0, z, r0, r1, h, seg, m, open) => finish(at(new THREE.CylinderGeometry(r1, r0, h, seg, 1, !!open), x, y0 + h / 2, z), ...m);
const rod = (x, y, z, r, len, seg, m, ax) => finish(at(new THREE.CylinderGeometry(r, r, len, seg), x, y, z, ax === "z" ? Math.PI / 2 : 0, 0, ax === "x" ? Math.PI / 2 : 0), ...m);
const torus = (x, y, z, R, r, s1, s2, m, flat) => finish(at(new THREE.TorusGeometry(R, r, s1, s2), x, y, z, flat ? Math.PI / 2 : 0), ...m);
const plate = (x, y, z, w, d, m, lab) => finish(at(new THREE.PlaneGeometry(w, d), x, y, z, -Math.PI / 2), m[0], m[1], m[2], m[3] || 0, lab ? (px, pz) => [(px - x) / w + .5, .5 - (pz - z) / d] : null);
function poly(pts, y0, y1, m, inset) {   // extruded outline in x,z (any winding), top optionally shrunk
  const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))), f = THREE.ShapeUtils.triangulateShape(s.getPoints(), []), v = [], k = inset || 1; const q = s.getPoints(); const cw = THREE.ShapeUtils.isClockWise(q); const c = q.reduce((a, p) => [a[0] + p.x / q.length, a[1] + p.y / q.length], [0, 0]), T = (p) => [c[0] + (p.x - c[0]) * k, y1, -(c[1] + (p.y - c[1]) * k)], B = (p) => [p.x, y0, -p.y];
  for (const t of f) { const a = cw ? [t[2], t[1], t[0]] : t; for (const i of a) v.push(...T(q[i])); for (const i of [...a].reverse()) v.push(...B(q[i])); }
  for (let i = 0; i < q.length; i++) { let a = q[i], b = q[(i + 1) % q.length]; if (cw) [a, b] = [b, a]; v.push(...B(a), ...B(b), ...T(b), ...B(a), ...T(b), ...T(a)); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return finish(g, ...m);
}
function pin(x, z, w, out, side, y) {   // gull-wing leg: a flat foot and a slope, two quads
  const c = Math.cos(side), s = Math.sin(side), R = (a, h, b) => [x + a * c + b * s, h, z - a * s + b * c], v = [], A = [R(-w, y, 0), R(w, y, 0), R(w, y * .25, out * .5), R(-w, y * .25, out * .5), R(w, y * .2, out), R(-w, y * .2, out)];
  for (const i of [3, 2, 1, 3, 1, 0, 5, 4, 2, 5, 2, 3]) v.push(...A[i]); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return finish(g, ...M_TIN);
}
const EMBLEM = ["AAAAAAAAAAA", "A.........A", "A.AAAAAAA.A", "A.A.....A.A", "A.A.AAA.A.A", "A...A.A...A", "A.AAA.AAA.A", "A.A.....A.A", "A.AAAAAAA.A", "A.........A", "AAAAAAAAAAA"];
function emblem(cx, y0, cz, size, h, m) { const c = size / 11, o = []; EMBLEM.forEach((r, j) => { for (let i = 0; i < 11;) { if (r[i] !== "A") { i++; continue; } let e = i; while (r[e] === "A") e++; o.push(bx(cx + ((i + e) / 2 - 5.5) * c, y0, cz + (j - 5) * c, (e - i) * c, h, c, m)); i = e; } }); return o; }

// ---- board components, unit footprint: x,z in -.5...5, y in 0..1
const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i, (i + .5) / n - .5));
const COMP = {
  chip: () => merge([bx(0, .10, 0, .84, .90, .84, M_BLK, .97), plate(0, 1.003, 0, .70, .36, M_BLK, 1), cyl(-.32, 1, .32, .035, .035, .01, 8, M_WHT), ...[0, 1, 2, 3].flatMap((s) => rep(7, (i, t) => { const a = s * Math.PI / 2, c = Math.cos(a), q = Math.sin(a), u = t * .78, w = .42; return pin(u * c + w * q, -u * q + w * c, .026, .085, a, .5); }))]),
  bga: () => merge([bx(0, 0, 0, 1, .22, 1, ["#1d3b2c", .5, .1, -1]), bx(0, .22, 0, .62, .78, .62, ["#5d646e", .22, .9], .96), plate(0, 1.004, 0, .46, .24, ["#5d646e", .22, .9], 1), ...rep(6, (i, t) => bx(t * .9, .22, -.41, .07, .3, .05, M_TIN)), ...rep(6, (i, t) => bx(t * .9, .22, .41, .07, .3, .05, M_TIN)), ...rep(5, (i, t) => bx(-.41, .22, t * .8, .05, .3, .07, M_COP)), ...rep(5, (i, t) => bx(.41, .22, t * .8, .05, .3, .07, M_COP))]),
  slot: () => merge([bx(0, 0, 0, 1, .82, 1, M_DARK, .985, .9), bx(-.03, .8, 0, .86, .06, .34, ["#05060a", .8, 0]), ...rep(12, (i, t) => bx(t * .84 - .03, .84, -.22, .03, .05, .16, M_GOLD)), ...rep(12, (i, t) => bx(t * .84 - .03, .84, .22, .03, .05, .16, M_GOLD)), bx(.465, 0, 0, .05, 1.35, .8, M_TINT), bx(-.48, .82, 0, .02, .1, .8, M_GLOW)]),
  can: () => merge([cyl(0, 0, 0, .5, .5, .05, 16, ["#0b0c10", .6, 0]), cyl(0, .05, 0, .46, .46, .87, 16, M_TINT, true), cyl(0, .92, 0, .46, .42, .05, 16, M_ALU), bx(0, .965, 0, .66, .012, .05, ["#444a52", .5, 1]), bx(0, .965, 0, .05, .012, .66, ["#444a52", .5, 1]), cyl(0, .80, 0, .468, .468, .05, 16, M_GLOW, true)]),
  xtal: () => merge([bx(0, 0, 0, 1, .2, 1, M_ALU), bx(0, .2, 0, .9, .8, .82, M_TIN, .94), plate(0, 1.004, 0, .7, .4, M_TIN, 1)]),
  choke: () => merge([bx(0, 0, 0, 1, .18, 1, M_COP), bx(0, .1, 0, .94, .9, .94, ["#4a4e55", .7, .3], .9), plate(0, 1.004, 0, .6, .34, ["#4a4e55", .7, .3], 1)]),
  toroid: () => merge([cyl(0, 0, 0, .5, .5, .08, 14, M_BLK), torus(0, .52, 0, .30, .15, 7, 16, ["#2c5b45", .6, .1], 1), ...rep(12, (i) => { const a = i / 12 * 6.2832; return finish(at(new THREE.TorusGeometry(.18, .026, 4, 8), Math.cos(a) * .3, .52, Math.sin(a) * .3, 0, -a), ...M_COP); })]),
  smd: () => merge([bx(0, 0, 0, .6, .92, .92, M_BLK), plate(0, .93, 0, .56, .6, M_BLK, 1), bx(-.4, 0, 0, .2, 1, 1, M_TIN), bx(.4, 0, 0, .2, 1, 1, M_TIN)]),
  mlcc: () => merge([bx(0, 0, 0, .5, .96, .92, ["#a57f55", .5, 0]), bx(-.37, 0, 0, .26, 1, 1, M_TIN), bx(.37, 0, 0, .26, 1, 1, M_TIN)]),
  res: () => merge([rod(0, .5, 0, .3, .62, 12, ["#c9a878", .5, 0], "x"), rod(-.24, .5, 0, .33, .14, 12, ["#c9a878", .5, 0], "x"), rod(.24, .5, 0, .33, .14, 12, ["#c9a878", .5, 0], "x"), rod(-.13, .5, 0, .315, .05, 12, ["#b03424", .5, 0], "x"), rod(-.02, .5, 0, .315, .05, 12, ["#5a2f8f", .5, 0], "x"), rod(.09, .5, 0, .315, .05, 12, M_TINT, "x"), rod(.24, .5, 0, .335, .05, 12, M_GOLD, "x"), rod(0, .5, 0, .06, 1, 6, M_TIN, "x"), bx(-.49, 0, 0, .03, .5, .1, M_TIN), bx(.49, 0, 0, .03, .5, .1, M_TIN)]),
  fet: () => merge([...rep(4, (i, t) => bx(t * .96, 0, -.04, .2, .8, .72, M_BLK, .95)), ...rep(4, (i, t) => bx(t * .96, 0, -.44, .17, .3, .12, M_TIN)), ...rep(12, (i, t) => bx(t * .96, 0, .40, .03, .25, .2, M_TIN)), ...rep(4, (i, t) => plate(t * .96, .806, -.04, .14, .3, M_BLK, 1))]),
  sink: () => merge([bx(0, 0, 0, 1, .24, 1, M_TINT), ...rep(9, (i, t) => bx(t * .98, .24, 0, .045, .76, .98, M_TINT, .7, 1)), bx(0, .24, .47, .9, .04, .04, M_GLOW)]),
  tower: () => merge([bx(0, 0, 0, .8, .10, .8, M_COP), ...rep(11, (i) => full(0, .16 + i * .076, 0, 1, .022, .92, M_TINT)), ...[-.3, 0, .3].flatMap((x) => [cyl(x, .05, -.22, .045, .045, .95, 8, M_COP), cyl(x, .05, .22, .045, .045, .95, 8, M_COP)]), full(0, .985, 0, 1.02, .02, .94, M_BLK), plate(0, 1, 0, .7, .3, M_BLK, 1), full(.505, .55, 0, .012, .8, .1, M_GLOW), full(-.505, .55, 0, .012, .8, .1, M_GLOW)]),
  dimm: () => merge([bx(0, 0, 0, 1, .16, 1, M_DARK), bx(0, .16, 0, .24, .66, .95, ["#12261d", .5, .1, 0]), ...rep(4, (i, t) => bx(0, .26, t * .9, .44, .40, .16, M_BLK)), bx(0, .76, 0, .5, .12, .97, M_TINT, .8, 1), bx(0, .88, 0, .3, .12, .95, M_GLOW, .7, 1), bx(0, .1, .485, .8, .42, .03, M_WHT), bx(0, .1, -.485, .8, .42, .03, M_WHT)]),
  spread: () => merge([bx(0, 0, 0, 1, .12, 1, M_DARK), bx(0, .12, 0, .5, .72, .96, M_TINT, .9, 1), ...rep(10, (i, t) => bx(0, .84, t * .92, .6, .16, .045, M_TINT)), bx(.27, .4, 0, .02, .06, .86, M_GLOW), bx(-.27, .4, 0, .02, .06, .86, M_GLOW)]),
  fan: () => merge([...[0, 1, 2, 3].map((s) => at(bx(0, 0, .47, 1, .8, .06, M_DARK), 0, 0, 0, 0, s * Math.PI / 2)), torus(0, .8, 0, .455, .03, 5, 24, M_GLOW, 1), bx(0, 0, 0, 1, .05, 1, ["#07080b", .7, 0]), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => cyl(a * .43, .8, b * .43, .05, .05, .06, 8, M_TIN))]),
  rotor: () => merge([cyl(0, .3, 0, .15, .13, .5, 14, M_BLK), cyl(0, .8, 0, .11, .11, .01, 14, M_GLOW), ...rep(7, (i) => { const g = new THREE.PlaneGeometry(.30, .24, 2, 1); const p = g.attributes.position; for (let k = 0; k < p.count; k++) p.setZ(k, -Math.pow(p.getX(k) + .15, 2) * .3); g.computeVertexNormals(); const b = g.clone(); b.index.array.reverse(); b.computeVertexNormals(); return [g, b].map((q) => finish(at(at(q, .28, 0, 0, -Math.PI / 2 + .65), 0, .55, 0, 0, i / 7 * 6.2832), "#6b727c", .4, .5)); }).flat()]),
  die: () => merge([bx(0, 0, 0, 1, .55, 1, ["#2b2440", .16, .9]), ...[-.25, .25].flatMap((x) => [-.25, .25].map((z) => bx(x, .55, z, .40, .45, .40, ["#3a3358", .14, .95], .9))), bx(0, .55, 0, .03, .1, .96, M_GLOW), bx(0, .55, 0, .96, .1, .03, M_GLOW), plate(-.25, 1.003, -.25, .3, .14, ["#3a3358", .14, .95], 1)]),
  mono: () => merge([bx(0, 0, 0, 1, 1, 1, ["#2c2a40", .18, .7], .93), full(-.485, .5, 0, .012, .9, .05, M_GLOW), full(.485, .5, 0, .012, .9, .05, M_GLOW), full(0, .5, .485, .05, .9, .012, M_GLOW), ...rep(4, (i, t) => plate(t * .8, 1.004, 0, .03, .6, M_GLOW)), ...[0, 1, 2, 3].map((s) => at(full(0, .992, .466, .94, .012, .02, M_GLOW), 0, 0, 0, 0, s * Math.PI / 2)), ...[-.485, .485].flatMap((z) => rep(5, (i, t) => rep(6, (j, u) => (i * 7 + j * 5 + (z > 0 ? 3 : 0)) % 4 ? null : full(t * .8, .5 + u * .8, z, .07, .03, .01, ['#ffffff', .5, 0, .35]))).flat().filter(Boolean)), bx(0, .3, 0, 1.02, .02, 1.02, M_GOLD), bx(0, .65, 0, 1.0, .02, 1.0, M_GOLD)]),
  pipe: () => merge([rod(-.28, .5, 0, .2, 1, 10, M_TINT, "z"), rod(.28, .5, 0, .2, 1, 10, M_COP, "z"), rod(0, .32, 0, .1, 1, 6, M_GLOW, "z"), ...rep(4, (i, t) => bx(0, 0, t * .94, 1, .85, .05, M_DARK))]),
  cross: () => merge([bx(0, 0, 0, 1, .3, .26, M_DARK), bx(0, 0, 0, .26, .3, 1, M_DARK), bx(0, .3, 0, .9, .1, .06, M_GLOW), bx(0, .3, 0, .06, .1, .9, M_GLOW), cyl(0, .2, 0, .2, .16, .8, 8, M_GOLD)]),
  wire: () => { const o = []; for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI, b = (i + 1) / 9 * Math.PI, g = new THREE.CylinderGeometry(.03, .03, 1, 5, 1, true), p0 = new V3(-Math.cos(a) * .5, Math.sin(a), 0), p1 = new V3(-Math.cos(b) * .5, Math.sin(b), 0), d = p1.clone().sub(p0); g.scale(1, d.length() * 1.05, 1); g.applyQuaternion(new Q4().setFromUnitVectors(new V3(0, 1, 0), d.normalize())); g.translate(...p0.add(p1).multiplyScalar(.5).toArray()); o.push(finish(g, ...M_GOLD)); } return merge(o); },
  port: () => merge([bx(0, 0, 0, 1, .9, 1, M_TIN), full(0, .5, .49, .84, .55, .04, ["#06070a", .8, 0]), bx(0, .9, 0, .9, .02, .7, M_ALU), full(0, .42, .5, .7, .1, .03, M_GLOW)]),
  head: () => merge([bx(0, 0, 0, 1, .4, 1, M_BLK), ...rep(8, (i, t) => bx(t * .96, .4, -.22, .035, .6, .12, M_GOLD)), ...rep(8, (i, t) => bx(t * .96, .4, .22, .035, .6, .12, M_GOLD))]),
  ihs: () => merge([bx(0, 0, 0, 1, .18, 1, ["#1b4034", .5, .1, 0]), bx(0, .18, 0, .84, .3, .84, M_TIN, .98), bx(0, .48, 0, .68, .22, .68, ["#c6ccd4", .25, 1], .96), ...emblem(0, .7, -.05, .34, .015, ["#3c4148", .5, .6]), plate(0, .705, .24, .5, .12, ["#c6ccd4", .25, 1], 1), ...rep(14, (i, t) => bx(t * .94, .18, .46, .03, .06, .04, M_GOLD)), ...rep(14, (i, t) => bx(t * .94, .18, -.46, .03, .06, .04, M_GOLD))]),
};
const COMP_CAP = { chip: 260, bga: 90, slot: 120, can: 720, xtal: 80, choke: 260, toroid: 90, smd: 620, mlcc: 900, res: 120, fet: 130, sink: 130, tower: 80, dimm: 380, spread: 150, fan: 90, rotor: 90, die: 190, mono: 260, pipe: 150, cross: 90, wire: 130, port: 50, head: 110, ihs: 14 };

// ---- craft and turrets, real units, nose toward -z, centred on the flight plane
function shipGeo() {
  const W = ["#dfe5ee", .28, .55], D = ["#171b24", .35, .7];
  return merge([poly([[0, -11], [2.6, -3], [3.2, 5], [1.8, 8], [-1.8, 8], [-3.2, 5], [-2.6, -3]], -1.2, 2.2, W, .55), poly([[0, -11], [2.6, -3], [3.2, 5], [1.8, 8], [-1.8, 8], [-3.2, 5], [-2.6, -3]], -1.9, -1.2, D, 1),
    ...[1, -1].flatMap((s) => [poly([[s * 2.4, -3], [s * 10.6, 5.2], [s * 10.6, 8], [s * 7, 6.6], [s * 2.8, 6]], -.7, .35, W, .93), poly([[s * 2.6, -1], [s * 9.7, 5.9], [s * 8.6, 6], [s * 2.6, 1]], .36, .5, M_GLOW), full(s * 10.7, .6, 6, .5, 2.6, 5, D), full(s * 10.7, 1.95, 6, .55, .22, 5, M_GLOW), rod(s * 4.6, -.4, -2.5, .42, 8, 7, D, "z"), full(s * 4.6, .1, -1, .9, .8, 3, W), rod(s * 1.7, .1, 7.6, 1.15, 2.6, 12, D, "z"), rod(s * 1.7, .1, 8.7, .85, .6, 12, M_GLOW, "z"), at(poly([[0, 3], [0, 8.5], [.35, 8.5], [.35, 3]], 0, 3.6, W, .6), s * 2.2, 1.2, 0, 0, 0, -s * .35)]),
    poly([[0, -5.5], [1.1, -2.5], [1.0, 1.2], [-1.0, 1.2], [-1.1, -2.5]], 1.4, 3.1, ["#0b1524", .06, .9], .5), full(0, 2.35, 3.6, .5, .3, 4.4, M_GLOW)]);
}
const T = M_TINT, K = ["#12151c", .4, .6], G1 = M_GLOW;
const UNIT = {   // nose toward +z: these face the player
  drone: () => merge([poly([[0, 8], [7.6, -1.8], [4.2, -7], [1.6, -4.6], [-1.6, -4.6], [-4.2, -7], [-7.6, -1.8]], -1.2, 1.8, T, .6), poly([[0, 7], [6.4, -1.8], [-6.4, -1.8]], -2.2, -1.2, K, 1), full(0, 1.9, -1, 3, 1.4, 4, K), full(0, 2.3, 1.1, 1.8, .7, .5, G1), rod(3.4, 0, -6.4, .8, 1.6, 8, G1, "z"), rod(-3.4, 0, -6.4, .8, 1.6, 8, G1, "z")]),
  leak: () => merge([poly([[0, 11], [2, 1], [2.4, -5], [0, -8.5], [-2.4, -5], [-2, 1]], -1.3, 1.8, T, .5), ...[1, -1].flatMap((s) => [poly([[s * 1.6, 1], [s * 7.6, -7.6], [s * 5.4, -7], [s * 1.8, -4]], -.4, .5, T, .85), full(s * 7, .5, -6.6, .4, 3, 3, K)]), full(0, 1.7, -1, .6, .5, 9, G1), rod(0, .2, -7.8, 1, 1.4, 8, G1, "z")]),
  spider: () => merge([cyl(0, -2.6, 0, 7, 9.4, 2, 6, K), cyl(0, -.6, 0, 9.4, 6.4, 2.8, 6, T), ...rep(5, (i, t) => full(t * 9, 3, -1.5, .7, 2.2, 7, M_ALU)), full(0, .8, 7.2, 7, 1, .8, G1)]),
  leg: () => merge([at(full(3.4, 0, 0, 7, 1.1, 1.3, M_DARK), 0, 0, 0, 0, 0, .55), at(full(3.6, 0, 0, 7.6, .8, .9, T), 5.9, 3.7, 0, 0, 0, -1.1), at(full(0, 0, 0, 1.1, 1.1, 1.1, G1), 5.9, 3.7, 0)]),
  shielder: () => merge([cyl(0, -3, 0, 6.6, 6.6, 5.4, 8, K), cyl(0, 2.4, 0, 6.6, 4, 1.4, 8, T), ...[1, -1].flatMap((s) => [full(s * 8.4, 0, .5, 2.8, 4.4, 12, T), full(s * 8.4, 2.4, .5, .8, .5, 11, G1)]), finish(at(new THREE.IcosahedronGeometry(2.7, 1), 0, 4.2, 0), ...G1)]),
  sniper: () => merge([poly([[-10, -6], [10, -6], [6, 5], [-6, 5]], -1.6, 1.2, T, .72), full(0, -1.9, -1, 9, 1, 7, K), full(8.6, 0, -5, .6, 3.4, 4, K), full(-8.6, 0, -5, .6, 3.4, 4, K), full(0, 1.4, -4.4, 9, .4, .6, G1)]),
  rail: () => merge([cyl(0, 1, 0, 3.6, 3, 2.4, 10, K), full(0, 2.4, 7, 1.2, 1.6, 15, K), full(1.5, 2.6, 8, .9, 1.4, 16, T), full(-1.5, 2.6, 8, .9, 1.4, 16, T), full(0, 3.3, 7, .5, .3, 13, G1)]),
  carrier: () => merge([bx(0, -4, 0, 33, 7, 15, K, .92, .8), full(0, 3.4, -1, 25, 1.6, 9, T), ...rep(8, (i, t) => full(t * 30, -1, -9, 2.2, 3, 3, M_GOLD)), ...[1, -1].flatMap((s) => [full(s * 12, -.6, 7.4, 5, 4.4, 7, T), rod(s * 11, -.6, 12, .8, 4, 8, K, "z"), rod(s * 13, -.6, 12, .8, 4, 8, K, "z"), bx(s * 16, 3, -3, 1.4, 5, 7, T, .6), full(s * 9, 4.4, -1, .7, .4, 8, G1)]), torus(0, 4.8, 0, 5, .8, 6, 24, K, 1), cyl(0, 4, 0, 3, 2.4, 1.4, 12, G1)]),
  base: () => merge([cyl(0, -20, 0, 11, 9.6, 5, 8, K), cyl(0, -15, 0, 8, 6.4, 5.5, 8, M_ALU), ...rep(8, (i) => at(full(9, -17, 0, 2.6, 3, 1.6, T), 0, 0, 0, 0, i / 8 * 6.2832)), torus(0, -14.6, 0, 8.4, .4, 5, 24, G1, 1)]),
  turret: () => merge([cyl(0, -9.6, 0, 7.4, 5.4, 5, 10, T), full(0, -7, 4, 6, 3, 5, K), rod(1.7, -7, 9.5, .85, 10, 8, M_ALU, "z"), rod(-1.7, -7, 9.5, .85, 10, 8, M_ALU, "z"), full(0, -4.7, -1, 1, .4, 6, G1)]),
  coil: () => merge([cyl(0, -15, 0, 4, 3.4, 13, 10, K), ...rep(6, (i) => torus(0, -13 + i * 1.9, 0, 4.4 - i * .1, .7, 6, 14, M_COP, 1)), torus(0, -1.5, 0, 5, 1.7, 8, 18, M_TIN, 1), finish(at(new THREE.IcosahedronGeometry(2.4, 1), 0, -.4, 0), ...G1)]),
  pylon: () => merge([bx(0, -20, 0, 15, 5, 15, K, .9), bx(0, -15, 0, 11, 14, 11, T, .7), ...[0, 1, 2, 3].map((s) => at(full(0, -8, 5, 2, 11, .7, G1), 0, 0, 0, 0, s * Math.PI / 2)), bx(0, -1, 0, 5, 2, 5, G1, .6)]),
  cannon: () => merge([cyl(0, -10, 0, 5.4, 4.4, 6, 10, T), full(0, -6.6, 5, 2, 2, 17, K), full(2.2, -6.2, 6.5, 1.1, 1.8, 19, M_TIN), full(-2.2, -6.2, 6.5, 1.1, 1.8, 19, M_TIN), full(0, -5.4, 6, .6, .3, 16, G1)]),
  cbase: () => merge([bx(0, -20, 0, 21, 5, 25, K, .92), ...rep(5, (i, t) => bx(t * 20, -15, 0, 1.6, 4.4, 21, M_ALU))]),
  husk: () => merge([cyl(0, -20, 0, 10, 7.5, 3, 9, ['#1b1a1c', .95, .1]), cyl(0, -17, 0, 6.6, 5.6, .3, 9, ['#ff7a30', .9, 0, .5]), ...[.3, 1.7, 2.9, 4.4, 5.5].map((a, i) => at(bx(6.4, -18, 0, 1.6, 3 + i % 3 * 1.6, 3.6, ['#26272c', .9, .3], .5), 0, 0, 0, 0, a))]),
  shard: () => finish(new THREE.OctahedronGeometry(1), ...G1), cube: () => finish(new THREE.BoxGeometry(1, 1, 1), "#ffffff", .5, .1, .75),
  crate: () => merge([full(0, 0, 0, 1.7, 1.7, 1.7, K), ...[1, -1].flatMap((s) => [full(s * .85, 0, 0, .12, 1.3, 1.3, G1), full(0, s * .85, 0, 1.3, .12, 1.3, G1), full(0, 0, s * .85, 1.3, 1.3, .12, G1)])]),
  pod: () => merge([poly([[0, -4.4], [2.6, 1.6], [0, 3.6], [-2.6, 1.6]], -.9, 1.3, ["#dfe5ee", .28, .55], .5), rod(0, .1, 2.6, .8, 1.6, 8, G1, "z"), full(0, 1.3, -.4, .5, .3, 3, G1)]),
};
const P1 = ["#1b1e27", .32, .75], pins = (w, d, y, n) => [...rep(n, (i, t) => full(t * w * .96, y, -d / 2 - 1.6, 2, 1.2, 4, M_GOLD)), ...rep(n, (i, t) => full(t * w * .96, y - 1.4, -d / 2 - 4, 2, 3.4, 1.2, M_GOLD))];
const BOSS = {   // weapon pods, drawn enlarged at the engine's hit positions
  left_cannon: () => merge([bx(0, -7, 0, 21, 13, 19, T, .8), full(0, 0, 10.2, 15, 5, 1, K), ...[3.6, -3.6].flatMap((x) => [rod(x, -.5, 14, 2, 13, 10, M_ALU, "z"), torus(x, -.5, 20, 2, .5, 5, 12, G1, 0)]), full(0, 6.2, 0, 12, .5, 1.4, G1)]),
  left_pylon: () => merge([bx(0, -7, 0, 17, 5, 37, M_DARK), bx(0, -2, 0, 4, 22, 35, ["#12261d", .5, .1]), ...rep(4, (i, t) => bx(0, 1, t * 32, 7, 13, 6, M_BLK)), bx(0, 20, 0, 6, 3.4, 35, G1, .7), finish(at(new THREE.IcosahedronGeometry(4.6, 1), 0, 0, 18), ...T)]),
  left_turbine: () => merge([finish(at(new THREE.CylinderGeometry(13, 14, 14, 20, 1, true), 0, 0, 0), ...T), torus(0, 7, 0, 13, 1.2, 6, 24, G1, 1), cyl(0, -7, 0, 12, 12, 2, 16, ["#ffffff", .7, 0, .5]), rod(0, -2, 13, 4.4, 6, 12, K, "z"), rod(0, -2, 16, 3.4, .6, 12, G1, "z")]),
  blades: () => merge([cyl(0, -2, 0, 4, 3, 9, 12, K), ...rep(6, (i) => at(at(full(7, 0, 0, 10, .6, 5, M_ALU), 0, 2, 0, .6), 0, 0, 0, 0, i / 6 * 6.2832))]),
  left_warden: () => merge([finish(at(new THREE.OctahedronGeometry(13), 0, 2, 0), ...["#3a3358", .14, .95]), torus(0, 2, 0, 11, .7, 5, 4, G1, 1), finish(at(new THREE.IcosahedronGeometry(4.4, 1), 0, 9, 3), ...G1)]),
  cipher_node: () => merge([bx(0, -6, 0, 23, 10, 15, T, .85), full(0, 0, 7.6, 14, 3, .8, G1), full(0, 4.3, 0, 7, .8, 5, G1)]),
};
