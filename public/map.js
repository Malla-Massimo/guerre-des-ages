/* Carte : relief, routes, rivières, forêts, montagnes et calcul d'itinéraire. Partagé par le moteur et l'affichage. */
(function (root) {
'use strict';
const hyp = (x, z) => Math.sqrt(x * x + z * z), clamp = (v, a, b) => v < a ? a : v > b ? b : v, PI2 = Math.PI * 2;
const sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const vn = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), p = hash(X, Y), q = hash(X + 1, Y), r = hash(X, Y + 1), s = hash(X + 1, Y + 1); return (p + (q - p) * a) * (1 - b) + (r + (s - r) * a) * b; };
const fbm = (x, y, o = 4) => { let s = 0, a = .5, t = 0; for (let i = 0; i < o; i++) { s += vn(x, y) * a; t += a; a *= .5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; } return s / t; };
const segD = (x, z, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); return hyp(x - a.x - dx * t, z - a.z - dz * t); };
const CELL = 2.5, cache = {};

function makeMap(n) {
  if (cache[n]) return cache[n];
  const RB = [0, 0, 122, 124, 136, 152, 170, 190, 208][n], R = RB + 44, step = PI2 / n, a0 = Math.PI / 2, start = RB * .3, bridgeR = RB * .66;
  const at = (a, r) => ({ x: Math.cos(a) * r, z: Math.sin(a) * r });
  const bases = [], bridges = [], peaks = [], roads = [], woods = [], sites = [], lakes = [], mines = [{ x: 0, z: 0, r: 13, base: -1 }]; // mine 0 au centre, puis une mine par base
  const m = { n, RB, R, start, step, bases, bridges, peaks, roads, woods, sites, lakes, bridgeR, mines };
  m.mean = (r, k) => (.055 * Math.sin(r * .06 + 1) + .03 * Math.sin(r * .13)) * sm(start, start + 18, r) * Math.min(1, 5 / n);
  m.riverA = (r, k) => a0 + (k + .5) * step + m.mean(r, k);
  m.riverW = r => 2.6 + r * .014 + .5 * Math.sin(r * .21);
  m.riverD = (x, z) => { const r = hyp(x, z); if (r < start - 8) return 99; const a = Math.atan2(z, x); let b = 1e9; const k0 = Math.floor(((a - a0) / step % n + n) % n); for (let j = -1; j < 2; j++) { let d = a - m.riverA(r, (k0 + j + n) % n); d -= PI2 * Math.round(d / PI2); b = Math.min(b, Math.abs(d) * r); } return (r < start ? hyp(b, start - r) : b) - m.riverW(r); };
  for (let i = 0; i < n; i++) {
    const a = a0 + i * step, inward = a + Math.PI, p = at(a, RB), slots = []; for (const d of [-.62, .62, -1.6, 1.6]) slots.push({ x: p.x + Math.cos(inward + d) * 11.8, z: p.z + Math.sin(inward + d) * 11.8 }); bases.push({ ...p, a, inward, slots });
    const w = Math.min(step, 1.35), wa = f => a + f * w;
    // route principale en lacets, du portail à la mine
    const road = []; for (let k = 0; k <= 22; k++) { const t = k / 22, r = RB * (1 - t), s = Math.sin(t * Math.PI); road.push(at(a + Math.sin(t * 5.6) * .1 * s * Math.min(1, 4 / n) * (1 - t * .3), r)); } roads.push({ w: 2.7, p: road });
    // route circulaire par les ponts
    const mid = road[8]; mines.push({ ...mid, r: 9.5, base: i, a }); const ak = Math.atan2(mid.z, mid.x), ring = []; const next = a + step; for (let k = 0; k <= 18; k++) { const t = k / 18, off = Math.atan2(road[8].z, road[8].x) - a - PI2 * Math.round((Math.atan2(road[8].z, road[8].x) - a) / PI2); ring.push(at(a + off + step * t, bridgeR * (hyp(mid.x, mid.z) / bridgeR * (1 - Math.sin(t * Math.PI)) + Math.sin(t * Math.PI)))); } roads.push({ w: 2, p: ring });
    // massif d'où naît la rivière, avec sa cascade
    const ra = a0 + (i + .5) * step, pr = Math.min(9.5, start * Math.sin(step / 2) * .42); peaks.push({ ...at(ra, start - pr * .55), r: pr, h: 9 + pr * .5, fall: ra });
    // crêtes qui bordent les couloirs
    for (const s of [-1, 1]) { const q = at(wa(.285 * s), RB * .47), arc = RB * .47 * w; if (arc > 40) peaks.push({ ...q, r: Math.min(9, arc * .085), h: 8 }); const q2 = at(wa(.34 * s), RB * .985); peaks.push({ ...q2, r: Math.min(12, RB * w * .07), h: 13 }); if (n < 6) peaks.push({ ...at(wa(.43 * s), RB * 1.12), r: 11, h: 15 }); }
    peaks.push({ ...at(a + 34 / RB, RB + 22), r: 11, h: 16 }, { ...at(a - 36 / RB, RB + 21), r: 9, h: 11 });
    // forêts
    for (const [f, r, q] of [[.17, .74, .1], [-.18, .72, .1], [.2, .36, .055], [-.2, .37, .055], [.38, .82, .08], [-.38, .84, .08], [.27, 1.14, .075], [-.3, 1.15, .08], [.3, .6, .05], [-.31, .58, .05]]) woods.push({ ...at(wa(f), RB * r), r: RB * q * (.75 + .25 * w) + 3 });
    // lieux : hameau, moulin, champs, ruines, camp
    sites.push({ ...at(wa(.24), RB * .87), k: 'village', a: inward, r: 9 }, { ...at(wa(-.245), RB * .87), k: 'farm', a: inward, r: 10 });
    if (w * RB > 85) sites.push({ ...at(wa(-.12), RB * .5), k: 'ruin', a, r: 5.5 }, { ...at(wa(.13), RB * .55), k: 'camp', a, r: 5 });
    if (n < 6) lakes.push({ ...at(wa(.33), RB * .73), r: 8 });
  }
  for (let k = 0; k < n; k++) { const a = m.riverA(bridgeR, k); bridges.push({ ...at(a, bridgeR), a }); }
  m.roadD = (x, z) => { let d = 1e9; for (const q of roads) { const p = q.p; for (let i = 1; i < p.length; i++) { const mx = (p[i].x + p[i - 1].x) / 2 - x, mz = (p[i].z + p[i - 1].z) / 2 - z; if (mx * mx + mz * mz > 1600 && d < 30) continue; const e = segD(x, z, p[i - 1], p[i]) - q.w; if (e < d) d = e; } } return d; };
  m.mineD = (x, z) => { let d = 1e9; for (const q of mines) d = Math.min(d, hyp(x - q.x, z - q.z) - q.r); return d; };
  m.baseD = (x, z) => { let d = 1e9; for (const b of bases) d = Math.min(d, hyp(x - b.x, z - b.z)); return d; };
  m.peakAt = (x, z) => { let h = 0; for (let i = 1; i <= n; i++) if (hyp(x - mines[i].x, z - mines[i].z) < 14) return 0; for (const p of peaks) { const d2 = (x - p.x) ** 2 + (z - p.z) ** 2; if (d2 < p.r * p.r * 1.7) { const d = Math.sqrt(d2) / p.r + (fbm(x * .11, z * .11, 3) - .5) * .55; h = Math.max(h, p.h * sm(1.12, .12, d)); } } return h; };
  m.woodAt = (x, z) => { let w = 0; for (let i = 1; i <= n; i++) if (hyp(x - mines[i].x, z - mines[i].z) < 12) return 0; for (const f of woods) { const d2 = (x - f.x) ** 2 + (z - f.z) ** 2; if (d2 < f.r * f.r * 1.8) w = Math.max(w, 1 - Math.sqrt(d2) / f.r + (fbm(x * .07 + 5, z * .07, 2) - .5) * .8); } return w; };
  m.lakeD = (x, z) => { let d = 99; for (const l of lakes) { const e = hyp(x - l.x, z - l.z) - l.r + (fbm(x * .1, z * .1 + 40, 2) - .5) * 5; if (e < d) d = e; } return d; };
  m.onBridge = (x, z) => { for (const b of bridges) { const dx = x - b.x, dz = z - b.z; if (Math.abs(dx * Math.cos(b.a) + dz * Math.sin(b.a)) < 2.6 && Math.abs(-dx * Math.sin(b.a) + dz * Math.cos(b.a)) < 8) return true; } return false; };
  /* grille de navigation : coût par case, 0 = infranchissable */
  const N = m.N = Math.ceil(R * 2 / CELL), O = -R, cost = m.cost = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = O + (i + .5) * CELL, z = O + (j + .5) * CELL, r = hyp(x, z); let c = 1; if (r > R - 7) c = 0; else {
      const rd = m.roadD(x, z), br = m.onBridge(x, z); if (rd < .6 || br) c = .62; else { if (m.woodAt(x, z) > .2) c = 1.9; if (m.peakAt(x, z) > 1.7 && r > 16 && m.baseD(x, z) > 17) c = 0; if (r < start + 3 ? m.riverD(x, z) < .6 && r > start - 2 : m.riverD(x, z) < .7) c = 0; if (m.lakeD(x, z) < .5) c = 0; for (const s of sites) if (hyp(x - s.x, z - s.z) < s.r * .8 && s.k !== 'camp') c = 0; }
    } cost[j * N + i] = c;
  }
  const idx = m.idx = (x, z) => clamp(Math.floor((z - O) / CELL), 0, N - 1) * N + clamp(Math.floor((x - O) / CELL), 0, N - 1); m.costAt = (x, z) => cost[idx(x, z)];
  m.clear = (x, z, tx, tz) => { const d = hyp(tx - x, tz - z), k = Math.ceil(d / 1.6); for (let i = 1; i <= k; i++) { if (!cost[idx(x + (tx - x) * i / k, z + (tz - z) * i / k)]) return false; } return true; };
  // point franchissable le plus proche
  m.free = (x, z) => { if (m.costAt(x, z)) return { x, z }; for (let r = 2; r < 60; r += 2) for (let k = 0; k < 16; k++) { const X = x + Math.cos(k * .3927) * r, Z = z + Math.sin(k * .3927) * r; if (hyp(X, Z) < R - 8 && m.costAt(X, Z)) return { x: X, z: Z }; } return { x: 0, z: 0 }; };
  /* champ de distances vers un point (Dijkstra à seaux), mis en cache */
  const F = new Map(), NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];
  m.field = (x, z) => {
    const f = m.free(x, z), s = idx(f.x, f.z), hit = F.get(s); if (hit) { F.delete(s); F.set(s, hit); return hit; }
    const D = new Float32Array(N * N).fill(1e9), Q = []; D[s] = 0; (Q[0] = []).push(s);
    for (let b = 0; b < Q.length; b++) { const L = Q[b]; if (!L) continue; for (let q = 0; q < L.length; q++) { const c = L[q], d = D[c]; if (Math.floor(d * 2) < b) continue; const ci = c % N, cj = (c - ci) / N; for (let v = 0; v < 8; v++) { const ox = NB[v][0], oz = NB[v][1], w = NB[v][2], i = ci + ox, j = cj + oz; if (i < 0 || j < 0 || i >= N || j >= N) continue; const t = j * N + i, k = cost[t]; if (!k || ox && oz && (!cost[cj * N + i] || !cost[j * N + ci])) continue; const nd = d + w * (k + cost[c]) * .5; if (nd < D[t] - 1e-4) { D[t] = nd; const nb = Math.floor(nd * 2); (Q[nb] || (Q[nb] = [])).push(t); } } } }
    F.set(s, D); if (F.size > 40) F.delete(F.keys().next().value); return D;
  };
  // direction à suivre : meilleure case voisine à portée de vue
  m.flow = (D, x, z, out) => { const i0 = clamp(Math.floor((x - O) / CELL), 0, N - 1), j0 = clamp(Math.floor((z - O) / CELL), 0, N - 1); let best = 1e9, bi = i0, bj = j0; for (let j = Math.max(0, j0 - 2); j <= Math.min(N - 1, j0 + 2); j++) for (let i = Math.max(0, i0 - 2); i <= Math.min(N - 1, i0 + 2); i++) { const c = D[j * N + i]; if (c >= best) continue; const X = O + (i + .5) * CELL, Z = O + (j + .5) * CELL, d = c + hyp(X - x, Z - z) * .1; if (d < best && m.clear(x, z, X, Z)) { best = d; bi = i; bj = j; } } out.x = O + (bi + .5) * CELL; out.z = O + (bj + .5) * CELL; return best; };
  m.path = (x, z, tx, tz) => { const D = m.field(tx, tz), o = { x: 0, z: 0 }, P = [{ x, z }]; for (let k = 0; k < 160; k++) { const d = m.flow(D, x, z, o); if (d > 1e8 || hyp(o.x - x, o.z - z) < .2) break; x = o.x; z = o.z; P.push({ x, z }); if (d <= 1) break; } P.push({ x: tx, z: tz }); return P; };
  return cache[n] = m;
}
root.GameMap = { makeMap, sm, vn, fbm, hash, hyp, clamp, segD };
})(typeof window !== 'undefined' ? window : globalThis);
