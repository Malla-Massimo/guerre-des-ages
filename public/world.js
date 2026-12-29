/* Relief, eau, forêts, prairies, villages, ciel et nuages. */
(function () {
'use strict';
const T = THREE, shared = Fig.shared, { fbm, vn, hyp, sm } = GameMap, G = GameCore, WATER = -.5;
const CLOUD = Fig.CLOUD, lin = c => new T.Color(c).convertSRGBToLinear();
function rng(seed) { let a = seed; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* Texture de bruit répétable : 4 canaux, fréquences croissantes */
const NS = 256, noise = (() => {
  const d = new Uint8Array(NS * NS * 4), R = rng(7);
  for (let ch = 0; ch < 4; ch++) {
    const f = new Float32Array(NS * NS); let amp = 1, tot = 0;
    for (let o = 0; o < 5; o++) {
      const n = Math.min(NS, [4, 8, 16, 32][ch] << o), g = new Float32Array(n * n).map(() => R()), k = n / NS;
      for (let y = 0; y < NS; y++) { const fy = y * k, y0 = fy | 0, ty = sm(0, 1, fy - y0), y1 = (y0 + 1) % n; for (let x = 0; x < NS; x++) { const fx = x * k, x0 = fx | 0, tx = sm(0, 1, fx - x0), x1 = (x0 + 1) % n; f[y * NS + x] += amp * ((g[y0 * n + x0] * (1 - tx) + g[y0 * n + x1] * tx) * (1 - ty) + (g[y1 * n + x0] * (1 - tx) + g[y1 * n + x1] * tx) * ty); } }
      tot += amp; amp *= .5;
    }
    let lo = 1e9, hi = -1e9; for (const v of f) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    for (let i = 0; i < f.length; i++) d[i * 4 + ch] = (f[i] - lo) / (hi - lo) * 255;
  }
  const t = new T.DataTexture(d, NS, NS, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  t.at = (x, z, ch = 0) => { x = (x % 1 + 1) % 1 * NS; z = (z % 1 + 1) % 1 * NS; const x0 = x | 0, z0 = z | 0, tx = x - x0, tz = z - z0, x1 = (x0 + 1) % NS, z1 = (z0 + 1) % NS, q = (a, b) => d[(b % NS * NS + a % NS) * 4 + ch]; return ((q(x0, z0) * (1 - tx) + q(x1, z0) * tx) * (1 - tz) + (q(x0, z1) * (1 - tx) + q(x1, z1) * tx) * tz) / 255; };
  return t;
})();
shared.uNoise.value = noise; shared.uDay = { value: new T.Color(1, 1, 1) }; shared.uDusk = { value: 0 };

/* ---------- Textures dessinées ---------- */
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
const tex = (c, o = {}) => { const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; if (!o.clamp) t.wrapS = t.wrapT = T.RepeatWrapping; return t; };
const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;
let TX; const textures = () => TX || (TX = {
  grass: tex(canvas(1024, 1024, (x, w) => { // brins superposés, raccord aux bords
    const R = rng(3); x.fillStyle = hsl(86, 40, 19); x.fillRect(0, 0, w, w); x.lineCap = 'round';
    for (let i = 0; i < 26000; i++) { const X = R() * w, Y = R() * w, a = -1.57 + (R() - .5) * 2.4, l = 12 + R() * 26, k = i / 26000, h = 72 + R() * 28, L = 17 + k * 15 + R() * 9; x.strokeStyle = hsl(h, 38 + R() * 18, L); x.lineWidth = 1.2 + R() * 1.9; const ex = Math.cos(a) * l, ey = Math.sin(a) * l, b = (R() - .5) * 10; for (const ox of X < 40 ? [0, w] : X > w - 40 ? [0, -w] : [0]) for (const oy of Y < 40 ? [0, w] : Y > w - 40 ? [0, -w] : [0]) { x.beginPath(); x.moveTo(X + ox, Y + oy); x.quadraticCurveTo(X + ox + ex * .5 + b, Y + oy + ey * .5, X + ox + ex, Y + oy + ey); x.stroke(); } }
    for (let i = 0; i < 260; i++) { x.fillStyle = [hsl(50, 80, 70), hsl(0, 0, 90), hsl(95, 40, 40)][i % 3]; x.beginPath(); x.arc(R() * w, R() * w, 1.5 + R() * 2, 0, 7); x.fill(); }
  })),
  dirt: tex(canvas(1024, 1024, (x, w) => {
    const R = rng(9); x.fillStyle = hsl(31, 30, 34); x.fillRect(0, 0, w, w); const im = x.getImageData(0, 0, w, w), d = im.data; for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const u = i / w, v = j / w, n = noise.at(u * 2, v * 2, 1) * .6 + noise.at(u * 3, v * 3, 3) * .4, k = .72 + n * .55, o = (j * w + i) * 4; for (let c = 0; c < 3; c++) d[o + c] = Math.min(255, d[o + c] * k); } x.putImageData(im, 0, 0);
    for (let i = 0; i < 2600; i++) { const X = R() * w, Y = R() * w, r = 1.5 + R() * R() * 13, L = 34 + R() * 26, a = R() * 3; for (const ox of X < 20 ? [0, w] : X > w - 20 ? [0, -w] : [0]) for (const oy of Y < 20 ? [0, w] : Y > w - 20 ? [0, -w] : [0]) { x.fillStyle = hsl(28, 24, 13, .55); x.beginPath(); x.ellipse(X + ox + r * .18, Y + oy + r * .28, r * 1.05, r * .78, a, 0, 7); x.fill(); x.fillStyle = hsl(30 + R() * 12, 12 + R() * 12, L); x.beginPath(); x.ellipse(X + ox, Y + oy, r, r * .72, a, 0, 7); x.fill(); x.fillStyle = hsl(38, 16, L + 13, .6); x.beginPath(); x.ellipse(X + ox - r * .2, Y + oy - r * .22, r * .55, r * .35, a, 0, 7); x.fill(); } }
  })),
  rock: (() => { // blocs, fissures et grain ; rouge = teinte, vert = relief
    const N = 512, d = new Uint8Array(N * N * 4), R = rng(33), W = c => { const P = Array.from({ length: c * c }, () => [R(), R(), R()]); return (u, v) => { const x = u * c, y = v * c, X = Math.floor(x), Y = Math.floor(y); let a = 9, b = 9, id = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = P[((Y + j) % c + c) % c * c + ((X + i) % c + c) % c], q = (X + i + p[0] - x) ** 2 + (Y + j + p[1] - y) ** 2; if (q < a) { b = a; a = q; id = p[2]; } else if (q < b) b = q; } return [Math.sqrt(b) - Math.sqrt(a), id]; }; }, A = W(5), B = W(13);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const u = i / N, v = j / N, wu = u + (noise.at(u, v, 1) - .5) * .12, wv = v + (noise.at(u, v, 2) - .5) * .12, [c1, i1] = A(wu, wv), [c2, i2] = B(wu, wv), n = noise.at(u * 3, v * 3, 3), o = (j * N + i) * 4, h = Math.min(1, c1 * 5) * .42 + Math.min(1, c2 * 4) * .2 + i1 * .2 + i2 * .1 + n * .16; d[o] = 255 * Math.min(1, .25 + i1 * .3 + i2 * .16 + n * .3); d[o + 1] = 255 * Math.min(1, h); d[o + 2] = 255 * n; d[o + 3] = 255; }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = (j * N + i) * 4, q = (a, b) => d[((b + N) % N * N + (a + N) % N) * 4 + 1]; d[o + 2] = Math.max(0, Math.min(255, 128 + (q(i + 1, j) - q(i - 1, j)) * 1.1)); d[o + 3] = Math.max(0, Math.min(255, 128 + (q(i, j + 1) - q(i, j - 1)) * 1.1)); } // pente du relief
    const t = new T.DataTexture(d, N, N, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
  })(),
  // planches de feuillage : chêne, bouleau, sapin, buisson
  leaf: (() => { const c = canvas(1024, 1024, (x) => {
    const R = rng(21), leaf = (px, py, a, l, wd, col, hi) => { x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = col; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * .45, -wd, l, 0); x.quadraticCurveTo(l * .45, wd, 0, 0); x.fill(); x.strokeStyle = hi; x.lineWidth = 1.2; x.beginPath(); x.moveTo(l * .06, 0); x.lineTo(l * .9, 0); x.stroke(); x.restore(); };
    const clump = (ox, oy, h, s, l0, n, len, wd, ha) => { for (let i = 0; i < n; i++) { const k = i / n, r = Math.sqrt(R()) * 205 * (1 - k * .25), a = R() * 6.283, X = ox + 256 + Math.cos(a) * r, Y = oy + 256 + Math.sin(a) * r, L = l0 + k * 17 + R() * 8; leaf(X - Math.cos(a) * 14, Y - Math.sin(a) * 14, a + (R() - .5) * 3.8, len * (.7 + R() * .5), wd * (.8 + R() * .4), hsl(h + (R() - .5) * ha, s, L), hsl(h - 10, s, L + 10, .55)); } };
    clump(0, 0, 94, 44, 13, 760, 31, 15, 24); clump(512, 0, 72, 50, 23, 760, 24, 12, 22); clump(512, 512, 104, 38, 14, 700, 28, 12, 34);
    x.save(); x.translate(256, 1016); x.lineCap = 'round'; x.strokeStyle = hsl(26, 30, 18); x.lineWidth = 9; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -470); x.stroke(); const sprig = (X, Y, a, l, k) => { x.strokeStyle = hsl(28, 28, 20); x.lineWidth = 3.4; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + Math.cos(a) * l, Y + Math.sin(a) * l); x.stroke(); for (let i = 0; i < l / 3.2; i++) { const t = i * 3.2 / l, px = X + Math.cos(a) * l * t, py = Y + Math.sin(a) * l * t; for (const s of [-1, 1]) { x.strokeStyle = hsl(128 + R() * 24, 28 + R() * 14, 13 + R() * 15 + k * 5); x.lineWidth = 2.4; x.beginPath(); x.moveTo(px, py); const q = a + s * (.75 + R() * .3), m = 21 * (1 - t * .45); x.lineTo(px + Math.cos(q) * m, py + Math.sin(q) * m); x.stroke(); } } }; for (let i = 0; i < 17; i++) { const Y = -40 - i * 25, l = 205 * (1 - i / 19) + 18; for (const s of [-1, 1]) sprig(0, Y, -1.57 + s * (1.02 - i * .018), l, i % 2); } sprig(0, -440, -1.57, 66, 1); x.restore();
  }); // étale les couleurs sous les bords transparents
    const x = c.getContext('2d'), im = x.getImageData(0, 0, 1024, 1024), d = im.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 250) { const q = i / 4 % 1024 < 512 ? (i / 4 / 1024 | 0) < 512 ? [38, 58, 18] : [28, 48, 28] : (i / 4 / 1024 | 0) < 512 ? [84, 98, 34] : [44, 62, 24], a = d[i + 3] / 255; for (let k = 0; k < 3; k++) d[i + k] = d[i + k] * a + q[k] * (1 - a); } const t = new T.DataTexture(new Uint8Array(d.buffer.slice(0)), 1024, 1024, T.RGBAFormat); t.encoding = T.sRGBEncoding; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.flipY = false; t.needsUpdate = true; return t; })()
});

/* ---------- Arbres : tronc et cartes de feuillage à normales sphériques ---------- */
const treeGeo = {};
function tree(kind, lod) {
  const key = kind + lod; if (treeGeo[key]) return treeGeo[key]; const R = rng(kind.length * 31 + 5), P = [], N = [], U = [], K = [], I = [], v = new T.Vector3(), q = new T.Quaternion(), e = new T.Euler();
  const tube = (a, b, r0, r1, seg) => { const d = new T.Vector3().subVectors(b, a), L = d.length(); q.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); const o = P.length / 3; for (let j = 0; j < 2; j++) for (let i = 0; i <= seg; i++) { const t = i / seg * 6.283; v.set(Math.cos(t), 0, Math.sin(t)).applyQuaternion(q); const r = j ? r1 : r0, c = j ? b : a; P.push(c.x + v.x * r, c.y + v.y * r, c.z + v.z * r); N.push(v.x, v.y, v.z); U.push(i / seg, j * L * .4); K.push(0, .55 + j * .3); } for (let i = 0; i < seg; i++) I.push(o + i, o + i + seg + 1, o + i + 1, o + i + 1, o + i + seg + 1, o + i + seg + 2); };
  const tile = { oak: [0, 0], birch: [.5, 0], pine: [0, .5], bush: [.5, .5] }[kind];
  const card = (c, w, h, rot, nc, ao, base) => { const o = P.length / 3; q.copy(rot); for (const [x, y] of [[-.5, 0], [.5, 0], [.5, 1], [-.5, 1]]) { v.set(x * w, (base ? y : y - .5) * h, 0).applyQuaternion(q).add(c); P.push(v.x, v.y, v.z); const n = v.clone().sub(nc).normalize(); n.y += .25; n.normalize(); N.push(n.x, n.y, n.z); U.push(tile[0] + .004 + (x + .5) * .492, tile[1] + (1 - y) * .492 + .004); K.push(1, ao(v)); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  const A = (x, y, z) => new T.Vector3(x, y, z), few = lod ? .36 : 1, big = lod ? 1.5 : 1;
  if (kind === 'pine') {
    tube(A(0, -.4, 0), A(0, 8.6, 0), .3, .05, lod ? 5 : 8); const nt = lod ? 8 : 15; for (let t = 0; t < nt; t++) { const f = t / (nt - 1), y = 1.3 + f * 6.6, r = (2.75 * Math.pow(1 - f, .85) + .5) * (.86 + R() * .26), m = Math.round((lod ? 5 : 8) - f * 2); for (let i = 0; i < m; i++) { const a = i / m * 6.283 + t * 1.9 + R() * .3; q.setFromEuler(e.set(1.57 + .42 + f * -.5 + (R() - .5) * .2, 0, 0)); const q2 = new T.Quaternion().setFromAxisAngle(A(0, 1, 0), a); const rot = q2.multiply(q); card(A(Math.sin(a) * .05, y, Math.cos(a) * .05), r * (lod ? 1.35 : .95), r, rot, A(0, y - 1.7, 0), p => .42 + .58 * Math.min(1, hyp(p.x, p.z) / (r * .8)), true); } }
    card(A(0, 7.2, 0), 1.1, 2, new T.Quaternion(), A(0, 6, 0), () => 1, true); card(A(0, 7.2, 0), 1.1, 2, new T.Quaternion().setFromAxisAngle(A(0, 1, 0), 1.57), A(0, 6, 0), () => 1, true);
  } else {
    const B = kind === 'oak' ? [[0, 5.2, 0, 2.3], [1.7, 4.5, .5, 1.6], [-1.6, 4.7, .7, 1.6], [.3, 4.4, -1.7, 1.6], [-.4, 4.1, 1.7, 1.45], [.2, 6.7, .1, 1.5]] : kind === 'birch' ? [[0, 5.4, 0, 1.5], [.6, 4.1, .3, 1.15], [-.6, 4.5, -.3, 1.15], [.1, 6.8, 0, 1.15], [-.1, 3.4, .5, .9]] : [[0, .75, 0, .95], [.75, .6, .2, .7], [-.6, .6, -.35, .7], [.1, .55, .75, .65]];
    if (kind === 'oak') { tube(A(0, -.4, 0), A(.12, 2.4, .05), .46, .3, lod ? 5 : 9); for (const [x, y, z] of B.slice(1, 5)) tube(A(.1, 2.2, .05), A(x * .8, y - .4, z * .8), .2, .08, lod ? 4 : 6); tube(A(.12, 2.3, .05), A(0, 5.2, 0), .27, .1, 5); } else if (kind === 'birch') tube(A(0, -.4, 0), A(.15, 6.6, 0), .19, .05, lod ? 5 : 7);
    const C = A(0, B[0][1] - .5, 0); for (const [x, y, z, r] of B) { const n = Math.round(r * r * (kind === 'bush' ? 14 : 11) * few); for (let i = 0; i < n; i++) { const yy = 1 - 1.75 * (i + .5) / n, rr = Math.sqrt(Math.max(0, 1 - yy * yy)), a = i * 2.4 + R(), d = r * (.72 + R() * .3); q.setFromEuler(e.set((R() - .5) * 2.4, R() * 6.28, R() * 6.28)); const s = (kind === 'bush' ? .9 : kind === 'birch' ? 1.35 : 1.65) * big * (.8 + R() * .4); card(A(x + Math.cos(a) * rr * d, y + yy * d * .85, z + Math.sin(a) * rr * d), s, s, q.clone(), C, p => .38 + .62 * sm(-.2, 1, (p.distanceTo(C) / (r + 1.4)) * .7 + (p.y - C.y) * .16)); } }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setAttribute('aK', new T.Float32BufferAttribute(K, 2)); g.setIndex(I); return treeGeo[key] = g;
}
const SWAY = 'vec4 iw=instanceMatrix[3];float sw=sin(uTime*1.5+iw.x*.21+iw.z*.17)+.5*sin(uTime*3.3+position.x*2.+iw.z);transformed.xz+=vec2(.7,.4)*sw*.018*max(0.,position.y-.4)*(1.+aK.x*.5);transformed.y+=aK.x*sin(uTime*4.+position.x*5.+position.z*4.)*.02;';
let leafMats; const leafMat = () => { if (leafMats) return leafMats; const map = textures().leaf, u = { uLeaf: { value: map }, uTime: shared.uTime };
  const m = new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: .85, envMapIntensity: .55 }); m.onBeforeCompile = s => { Object.assign(s.uniforms, u, { uNoise: shared.uNoise, uCloud: shared.uCloud }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;attribute vec2 aK;varying vec2 vUv2;varying vec3 vK;varying vec2 vP;').replace('#include <begin_vertex>', 'vec3 transformed=position;' + SWAY + 'vUv2=uv;vK=vec3(aK,position.y);vP=(instanceMatrix*vec4(position,1.)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uLeaf,uNoise;uniform float uTime,uCloud;varying vec2 vUv2;varying vec3 vK;varying vec2 vP;' + CLOUD).replace('#include <color_fragment>', 'if(vK.x>.5){vec4 t=texture2D(uLeaf,vUv2);if(t.a<.42)discard;diffuseColor.rgb=t.rgb*1.5*mix(.3,1.,vK.y)*mix(vec3(.86,.96,1.04),vec3(1.16,1.1,.8),smoothstep(.55,1.,vK.y));\n#include <color_fragment>\n}else{float b=texture2D(uNoise,vUv2*vec2(1.2,.22)).b;bool bi=vUv2.x<0.;diffuseColor.rgb=mix(vec3(.05,.033,.022),vec3(.2,.145,.1),b)*vK.y;}').replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 geometryNormal=normal;')
      .replace('#include <output_fragment>', 'if(vK.x>.5)outgoingLight+=diffuseColor.rgb*vec3(1.,.95,.5)*.16*vK.y;outgoingLight*=cloudShade(vP);\n#include <output_fragment>'); };
  const d = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide }); d.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = 'uniform float uTime;attribute vec2 aK;varying vec2 vUv2;varying float vK;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position;' + SWAY + 'vUv2=uv;vK=aK.x;'); s.fragmentShader = 'uniform sampler2D uLeaf;varying vec2 vUv2;varying float vK;\n' + s.fragmentShader.replace('#include <alphatest_fragment>', 'if(vK>.5&&texture2D(uLeaf,vUv2).a<.42)discard;'); };
  return leafMats = [m, d]; };

const MACRO = `vec3 macroG(vec2 p){vec4 a=texture2D(uNoise,p*.0045),b=texture2D(uNoise,p*.021);vec3 g=mix(vec3(.8,.9,.72),vec3(1.16,1.04,.8),smoothstep(.32,.68,a.r));g=mix(g,vec3(1.5,1.24,.7),smoothstep(.58,.8,a.g)*.55);g=mix(g,vec3(.62,.86,.6),smoothstep(.6,.8,b.r)*.5);return g*(.86+.3*b.g);}`;

/* ---------- Construction d'une carte ---------- */
function build(n, lib, seed = 5) {
  const map = G.makeMap(n), R = map.R, half = R + 74, group = new T.Group(), rnd = rng(seed + n * 13), GN = Math.min(448, Math.round(half * 2 / 1.15));
  const H = new Float32Array(GN * GN), S = new Uint8Array(GN * GN * 4), gmask = new Float32Array(GN * GN), step = half * 2 / (GN - 1);
  const X = i => i * step - half;
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
    const x = X(i), z = X(j), r = hyp(x, z), k = j * GN + i; let h, dirt = 0, wood = 0, rock = 0, sand = 0;
    const coast = r + (fbm(x * .016 + 9, z * .016 + 4, 3) - .5) * 46;
    if (coast > R + 46) h = -6; else {
      const bd = map.baseD(x, z), rv = map.riverD(x, z), rd = map.roadD(x, z), lk = map.lakeD(x, z), pk = map.peakAt(x, z), wob = (fbm(x * .22, z * .22, 2) - .5) * 2.4; let sit = 1, sd = 0; for (const s of map.sites) { const d = hyp(x - s.x, z - s.z); sit = Math.min(sit, sm(s.r * .9, s.r * 1.9, d)); if (s.k !== 'ruin') sd = Math.max(sd, 1 - sm(s.r * .45, s.r * 1.05, d + wob)); }
      const md = map.mineD(x, z), flat = sm(13, 26, bd) * sm(2, 14, md) * sit, hills = (fbm(x * .0135 + 3.3, z * .0135 + 8, 3) - .44) * 11 * flat * sm(3, 18, rv) * (.25 + .75 * sm(0, 8, rd)) + (vn(x * .11, z * .11) - .5) * .5 * flat;
      h = .4 + Math.max(-.3, hills) + (pk > .05 ? pk * (.62 + .85 * (1 - Math.abs(fbm(x * .1 + 7, z * .1 + 2, 4) - .5) * 5.2 * (.5 + .5 * sm(0, 5, pk)))) + sm(1, 6, pk) * (vn(x * .5, z * .5) - .5) * 1.5 : 0) * sm(-1, 1.4, rd);
      if (rd < 1.5) h -= .16 * (1 - sm(-1, 1.5, rd));
      h = -2 + (h + 2) * sm(-2.8, 1.9, Math.min(rv, lk + .6)); h = -6 + (h + 6) * sm(R + 42, R + 16, coast);
      dirt = Math.max(1 - sm(-.5, 1.5, rd + wob * .7), 1 - sm(12.5, 17, bd + wob), 1 - sm(-5, 2, md + wob * 1.5), sd * .8); wood = sm(-.1, .35, map.woodAt(x, z)); rock = sm(1.2, 3.2, pk + wob * .4); sand = Math.max(1 - sm(-.3, .32, h + wob * .1), sm(R + 12, R + 22, coast));
    }
    H[k] = h; S[k * 4] = dirt * 255; S[k * 4 + 1] = wood * 255; S[k * 4 + 2] = rock * 255; S[k * 4 + 3] = sand * 255; gmask[k] = h > .1 ? Math.max(0, 1 - dirt * 1.7) * (1 - rock) * (1 - sand) * (1 - wood * .55) : 0;
  }
  // bâtiments sur la carte de masque : pas d'herbe dessous
  const vh = (x, z) => { const fx = (x + half) / step, fz = (z + half) / step, x0 = Math.min(GN - 2, Math.max(0, fx | 0)), z0 = Math.min(GN - 2, Math.max(0, fz | 0)), tx = Math.min(1, Math.max(0, fx - x0)), tz = Math.min(1, Math.max(0, fz - z0)), a = z0 * GN + x0; return (H[a] * (1 - tx) + H[a + 1] * tx) * (1 - tz) + (H[a + GN] * (1 - tx) + H[a + GN + 1] * tx) * tz; };
  const tg = new T.PlaneGeometry(half * 2, half * 2, GN - 1, GN - 1); tg.rotateX(-Math.PI / 2); const P = tg.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, H[i]); tg.computeVertexNormals(); tg.deleteAttribute('uv');
  const splat = new T.DataTexture(S, GN, GN, T.RGBAFormat); splat.magFilter = T.LinearFilter; splat.minFilter = T.LinearFilter; splat.needsUpdate = true;
  const hd = new Float32Array(GN * GN * 4); for (let i = 0; i < GN * GN; i++) { hd[i * 4] = H[i]; hd[i * 4 + 1] = gmask[i]; hd[i * 4 + 3] = 1; } const htex = new T.DataTexture(hd, GN, GN, T.RGBAFormat, T.FloatType); htex.magFilter = htex.minFilter = T.NearestFilter; htex.needsUpdate = true;
  const TT = textures(), tm = new T.MeshStandardMaterial({ roughness: .95, metalness: 0, envMapIntensity: .5 });
  tm.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, { uSpl: { value: splat }, uGr: { value: TT.grass }, uDi: { value: TT.dirt }, uHalf: { value: half } }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;vWN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW;varying vec3 vWN;uniform sampler2D uNoise,uSpl,uGr,uDi;uniform float uTime,uCloud,uHalf;float hB;${CLOUD}${MACRO}`)
      .replace('#include <color_fragment>', `
      vec2 p=vW.xz;vec4 sp=texture2D(uSpl,(p/(2.*uHalf)+.5)*${((GN - 1) / GN).toFixed(6)}+${(.5 / GN).toFixed(6)});
      vec4 n1=texture2D(uNoise,p*.013),n2=texture2D(uNoise,p*.071),n3=texture2D(uNoise,p*.31+.37);float cd=length(vViewPosition);
      vec3 g0=texture2D(uGr,p*.105).rgb,g1=texture2D(uGr,mat2(.8,.6,-.6,.8)*p*.037).rgb;vec3 g=mix(g0,g1,.35+.3*smoothstep(40.,140.,cd));float gl=dot(g,vec3(.33));g=mix(vec3(gl),g,.86)*macroG(p)*1.4;
      vec3 d0=texture2D(uDi,p*.13).rgb;float dl=dot(d0,vec3(.33));vec3 d=mix(d0,texture2D(uDi,p*.031).rgb,.3)*vec3(1.2,1.06,.9)*1.25;
      vec3 wf=mix(vec3(.05,.042,.022),vec3(.1,.085,.035),n2.g)*(.6+n3.b)+g*.25;
      vec3 q=vW*vec3(.16,.5,.16);float st=texture2D(uNoise,vec2(q.x+q.z*.6,q.y*.5)*.55).g,s2=texture2D(uNoise,vec2(vW.x+vW.z,vW.y*2.4)*.12).b;float up=normalize(vWN).y;vec3 rk=mix(vec3(.105,.095,.082),vec3(.34,.315,.27),st*.65+s2*.45);rk*=.75+.5*n3.b;rk=mix(rk,g*.9,smoothstep(.8,.93,up+(n2.g-.5)*.2)*.75);rk=mix(rk,vec3(.8,.85,.92),smoothstep(9.,12.5,vW.y+(n2.r-.5)*5.)*smoothstep(.42,.7,up));
      vec3 sa=mix(vec3(.5,.39,.23),vec3(.68,.56,.36),n2.g)*(.84+.28*n3.b);sa=mix(sa,vec3(.17,.18,.13),smoothstep(-.7,-1.6,vW.y));sa=mix(sa,d*.8,smoothstep(.55,.75,n2.b)*.5);
      {float inl=smoothstep(${(R + 12).toFixed(1)},${(R + 2).toFixed(1)},length(p));vec3 pb=mix(vec3(.17,.135,.095),d*1.05,smoothstep(.35,.7,n3.g));pb=mix(pb,vec3(.34,.33,.3)*(.6+n3.b*.8),smoothstep(.56,.7,n3.b)*.7);pb*=mix(.5,1.,smoothstep(-.45,.05,vW.y));sa=mix(sa,pb,inl);}
      float e=(n3.g-.5)*.5+(gl-.12)*1.6;hB=gl*.9+n3.b*.3;
      vec3 col=mix(g,wf,smoothstep(.3,.7,sp.g+e*.6)*.8);
      float di=smoothstep(.4,.62,sp.r+e*.55+(dl-.2)*.5);col=mix(col,g*.7,smoothstep(.12,.4,sp.r+e*.4)*(1.-di)*.55);col=mix(col,d,di);hB=mix(hB,dl*1.6,di);
      float rt=sin((sp.r)*30.);float ro=smoothstep(.35,.65,sp.b+(n2.g-.5)*.5);ro=max(ro,smoothstep(.78,.62,up)*.9);col=mix(col,rk,ro);hB*=1.-ro;
      float sd=smoothstep(.36,.62,sp.a+(n3.g-.5)*.4);col=mix(col,sa,sd);hB=mix(hB,n3.b*.4,sd);
      col*=mix(1.,.62,smoothstep(-.32,-.55,vW.y)*sd);diffuseColor.rgb=col;`)
      .replace('#include <normal_fragment_maps>', `{vec3 wn=normalize(vWN);vec2 e=vec2(.02,0.);vec2 q0=vec2(vW.x*.09+vW.z*.07,vW.y*.13),q1=vW.xz*.31;float a0=texture2D(uNoise,q1+.37).b;vec3 bg=vec3(a0-texture2D(uNoise,q1+.37+e.xy*.3).b,0.,a0-texture2D(uNoise,q1+.37+e.yx*.3).b)*.9;float b0=texture2D(uNoise,q0).g,b1=texture2D(uNoise,q0*3.1).b;vec3 tn=normalize(vec3(-wn.z,.001,wn.x));vec3 br=tn*(b0-texture2D(uNoise,q0+e.xy).g+.6*(b1-texture2D(uNoise,q0*3.1+e.xy).b))*4.+vec3(0.,1.,0.)*(b0-texture2D(uNoise,q0+e.yx).g+.6*(b1-texture2D(uNoise,q0*3.1+e.yx).b))*4.5;float rr=max(smoothstep(.35,.65,sp.b),smoothstep(.78,.62,wn.y));normal=normalize(normal+(viewMatrix*vec4(mix(bg,br,rr),0.)).xyz);float H=hB*.07,fade=clamp(1.5-length(fwidth(vW))*5.,0.,1.);vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition);vec3 r1=cross(py,normal),r2=cross(normal,px);float det=dot(px,r1);vec3 gr=sign(det)*(dFdx(H)*r1+dFdy(H)*r2);normal=normalize(abs(det)*normal-gr*fade);}`)
      .replace('#include <output_fragment>', 'outgoingLight*=cloudShade(vW.xz);\n#include <output_fragment>');
  };
  const terrain = new T.Mesh(tg, tm); terrain.receiveShadow = true; terrain.castShadow = true; terrain.frustumCulled = false; group.add(terrain);
  /* montagnes : maillage fin posé sur le relief, arêtes et strates sculptées */
  const rockMat = new T.MeshStandardMaterial({ roughness: .93, envMapIntensity: .6 }); rockMat.onBeforeCompile = s => { Object.assign(s.uniforms, shared, { uRk: { value: TT.rock }, uGr: { value: TT.grass } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aR;varying vec3 vW,vWN;varying vec2 vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;vWN=normal;vR=aR;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW,vWN;varying vec2 vR;uniform sampler2D uNoise,uRk,uGr;uniform float uTime,uCloud;${CLOUD}${MACRO}
      vec4 tri(vec3 p,vec3 b,float k,inout vec3 g){vec4 x=texture2D(uRk,p.zy*k),y=texture2D(uRk,p.xz*k),z=texture2D(uRk,p.xy*k);vec2 q=(x.ba-.502)*b.x;g+=vec3(0.,q.y,q.x);q=(y.ba-.502)*b.y;g+=vec3(q.x,0.,q.y);q=(z.ba-.502)*b.z;g+=vec3(q.x,q.y,0.);return x*b.x+y*b.y+z*b.z;}vec3 gR;`)
      .replace('#include <color_fragment>', `vec3 wn=normalize(vWN),bw=pow(abs(wn),vec3(4.));bw/=bw.x+bw.y+bw.z;vec3 sp3=vW*vec3(1.,1.35,1.);gR=vec3(0.);vec4 r1=tri(sp3,bw,.105,gR),r2=tri(sp3+3.7,bw,.37,gR),nz=texture2D(uNoise,vW.xz*.03);
      float hR=r1.g*.68+r2.g*.32,st=texture2D(uNoise,vec2(vW.y*.16+nz.g*.35,vW.x*.01)).g;vec3 rk=mix(vec3(.13,.118,.105),vec3(.43,.395,.34),r1.r*.6+r2.r*.4);rk=mix(rk,rk*vec3(1.22,1.02,.8),smoothstep(.45,.75,st));rk*=(.5+.72*hR)*(.42+.58*vR.x);
      vec3 ms=texture2D(uGr,vW.xz*.12).rgb*macroG(vW.xz)*1.25;float up=wn.y+(hR-.5)*.35;rk=mix(rk,ms,smoothstep(.66,.8,up+(nz.b-.5)*.25)*smoothstep(12.,7.5,vW.y+(nz.r-.5)*5.));
      float sn=smoothstep(10.8,12.6,vW.y+(nz.r-.5)*5.)*smoothstep(.5,.62,up+smoothstep(12.,19.,vW.y)*.18);rk=mix(rk,vec3(.8,.86,.94)*(.72+.28*vR.x),sn);diffuseColor.rgb=rk;`)
      .replace('#include <normal_fragment_maps>', 'normal=normalize(normal-(viewMatrix*vec4(gR,0.)).xyz*1.5*(1.-sn*.8));')
      .replace('#include <output_fragment>', 'outgoingLight*=cloudShade(vW.xz);\n#include <output_fragment>'); };
  { const pos = [], nor = [], ar = [], ix = [], ridge = (x, z) => { const f = (fbm(x, z, 3) - .5) * 4.4; return 1.12 - Math.sqrt(f * f + .025); };
    for (const p of map.peaks) { const M = Math.min(84, Math.round(p.r * 6.4)), E = p.r * 1.34, st = 2 * E / M, W = M + 1, Y = new Float32Array(W * W), Q = new Float32Array(W * W), D = new Float32Array(W * W * 2), o0 = pos.length / 3; const fx = p.fall !== undefined ? Math.cos(p.fall) : 0, fz = p.fall !== undefined ? Math.sin(p.fall) : 0;
      for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const x = p.x - E + i * st, z = p.z - E + j * st, k = j * W + i, pk = map.peakAt(x, z), dx = x - p.x, dz = z - p.z, d = hyp(dx, dz) || 1, a = Math.atan2(dz, dx); Q[k] = pk; let m = sm(.35, 5.5, pk) * sm(1.32, 1.1, d / p.r) * sm(-.6, 1.2, map.roadD(x, z)); if (p.fall !== undefined) { const al = dx * fx + dz * fz, ac = Math.abs(dz * fx - dx * fz); if (al > -1.5) m *= sm(1.3, 3.4, ac); }
        const rib = ridge(Math.cos(a) * p.r * .3 + p.x, Math.sin(a) * p.r * .3 + p.z + d * .05), h = Math.max(0, rib) * 1.5 + Math.max(0, ridge(x * .32 + 5, z * .32)) * 1.15 + vn(x * 1.3, z * 1.3) * .55, ter = vh(x, z), y0 = ter + m * h, tr = Math.round(y0 / 1.5) * 1.5; Y[k] = pk < .3 ? ter - .5 : y0 + (tr - y0) * .38 * m + .1; const push = m * (vn(y0 * .9 + p.x, a * 4) - .4) * .9; D[k * 2] = dx / d * push; D[k * 2 + 1] = dz / d * push; }
      for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const k = j * W + i; pos.push(p.x - E + i * st + D[k * 2], Y[k], p.z - E + j * st + D[k * 2 + 1]); let av = 0, c = 0; for (const s of [2, 5]) for (const [u, v] of [[s, 0], [-s, 0], [0, s], [0, -s]]) { const I = i + u, J = j + v; if (I >= 0 && J >= 0 && I < W && J < W) { av += (Y[J * W + I] - Y[k]) / s; c++; } } ar.push(Math.min(1, Math.max(0, .72 - av / Math.max(1, c) * 1.5)), 0); }
      for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const a = j * W + i; if (Math.max(Q[a], Q[a + 1], Q[a + W], Q[a + W + 1]) < .3) continue; const A = o0 + a; ix.push(A, A + W, A + 1, A + 1, A + W, A + W + 1); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aR', new T.Float32BufferAttribute(ar, 2)); g.setIndex(ix); g.computeVertexNormals(); void nor; const m = new T.Mesh(g, rockMat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; group.add(m); }
  const wm = new T.ShaderMaterial({
    transparent: true, uniforms: { ...shared, uH: { value: htex }, uHalf: { value: half }, uR: { value: R }, uSun: { value: new T.Vector3() }, uFog: { value: new T.Color() }, uFogR: { value: new T.Vector2(260, 760) } },
    vertexShader: 'varying vec3 vW;void main(){vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}',
    fragmentShader: `#define GS ${GN}
varying vec3 vW;uniform sampler2D uH,uNoise;uniform float uHalf,uTime,uCloud,uR;uniform vec3 uSun,uFog,uDay;uniform vec2 uFogR;${CLOUD}
      float gh(vec2 p){vec2 u=(p+uHalf)/(2.*uHalf)*float(GS)-.5;vec2 f=fract(u);u=(floor(u)+.5)/float(GS);float e=1./float(GS);return mix(mix(texture2D(uH,u).r,texture2D(uH,u+vec2(e,0.)).r,f.x),mix(texture2D(uH,u+vec2(0.,e)).r,texture2D(uH,u+e).r,f.x),f.y);}
      void main(){vec2 p=vW.xz;float r=length(p);vec2 dir=p/max(r,1.);float sea=smoothstep(uR+6.,uR+20.,r);
      float gd=max(abs(p.x),abs(p.y))<uHalf-1.?gh(p):-5.5;float dep=max(0.,vW.y-gd);
      vec2 fl=dir*uTime*mix(1.5,.35,sea);vec2 q=p-fl;
      float a=texture2D(uNoise,q*.045).g,b=texture2D(uNoise,q*.11+vec2(uTime*.012,-uTime*.009)).g,c=texture2D(uNoise,p*.021+vec2(-uTime*.006,uTime*.008)).r;
      float e=.006;float h0=b+a;vec3 N=normalize(vec3((h0-texture2D(uNoise,q*.11+vec2(uTime*.012+e,-uTime*.009)).g-texture2D(uNoise,q*.045+vec2(e*.5,0.)).g)*2.2,1.,(h0-texture2D(uNoise,q*.11+vec2(uTime*.012,-uTime*.009+e)).g-texture2D(uNoise,q*.045+vec2(0.,e*.5)).g)*2.2));
      vec3 V=normalize(cameraPosition-vW),L=normalize(uSun);float fr=pow(1.-max(0.,dot(N,V)),4.);
      vec3 col=mix(vec3(.13,.52,.5),vec3(.025,.2,.33),smoothstep(.15,2.6,dep+c*.5-.2));col=mix(col,vec3(.012,.115,.235),smoothstep(3.,5.2,dep));
      col*=.86+.3*a;col=mix(col,vec3(.55,.75,.88),fr*.6);
      float sp=pow(max(0.,dot(reflect(-L,N),V)),110.);col+=vec3(1.,.93,.75)*sp*2.2;col+=vec3(1.,.95,.8)*smoothstep(.77,.86,b*.6+a*.5)*.16;
      float w=dep*1.5-uTime*.28+a*.9;float foam=smoothstep(.55,.02,dep-.14*b)*.75*smoothstep(.3,.55,b+.18)+smoothstep(.8,.97,sin(w*6.2832)*.5+.5)*smoothstep(1.15,.2,dep)*smoothstep(.35,.6,b)*.65*mix(.45,1.,sea);
      foam+=(1.-sea)*smoothstep(.66,.8,texture2D(uNoise,vec2(atan(p.y,p.x)*9.,r*.02-uTime*.045)).b)*.22;
      col=mix(col,vec3(.93,.98,.97),clamp(foam,0.,1.));col*=cloudShade(p)*uDay;
      float al=mix(smoothstep(0.,.5,dep)*.88,1.,max(sea*.7,smoothstep(1.,2.6,dep)));al=max(al,clamp(foam,0.,.95)*smoothstep(0.,.05,dep));
      float f=smoothstep(uFogR.x,uFogR.y,length(cameraPosition-vW));gl_FragColor=vec4(mix(col,uFog,f),max(al,f));
      #include <tonemapping_fragment>
      #include <encodings_fragment>
      }`
  });
  const water = new T.Mesh(new T.PlaneGeometry(2600, 2600).rotateX(-Math.PI / 2), wm); water.position.y = WATER; water.renderOrder = 1; group.add(water);

  /* placement par secteurs de 66 m : seuls les secteurs visibles sont dessinés, les lointains en version légère */
  const dm = new T.Object3D(), CH = 66, spots = {}, put = (k, x, z, s, ry, y, tint) => { const c = k + '|' + Math.floor(x / CH) + '|' + Math.floor(z / CH); (spots[c] = spots[c] || { k, l: [] }).l.push([x, y === undefined ? vh(x, z) - .1 : y, z, s, ry === undefined ? rnd() * 6.28 : ry, tint || 0]); };
  const seg2 = (x, z) => map.roadD(x, z), taken = new Map(), near = (x, z, d) => { const a = Math.floor(x / 4), b = Math.floor(z / 4); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const q of taken.get((a + i) * 1000 + b + j) || []) if ((q[0] - x) ** 2 + (q[1] - z) ** 2 < d * d) return true; return false; }, mark = (x, z) => { const k = Math.floor(x / 4) * 1000 + Math.floor(z / 4); if (!taken.has(k)) taken.set(k, []); taken.get(k).push([x, z]); };
  const siteD = (x, z) => { let d = 99; for (const s of map.sites) d = Math.min(d, hyp(x - s.x, z - s.z) - s.r); return d; };
  const free = (x, z, m) => seg2(x, z) > m && map.baseD(x, z) > 19 && map.mineD(x, z) > 5 && siteD(x, z) > 1 && map.riverD(x, z) > 1.6 && map.lakeD(x, z) > 1.4 && vh(x, z) > .05;
  // forêts denses, arbres isolés, lisière côtière
  const plant = (x, z, s) => { const c = vn(x * .02 + 3, z * .02 + 8), y = vh(x, z); put(y > 5 || c > .56 ? 'pine' : c > .34 ? 'oak' : 'birch', x, z, s, undefined, undefined, .82 + rnd() * .36); mark(x, z); };
  for (const w of map.woods) { const m = Math.min(130, w.r * w.r * .55); for (let i = 0, g = 0; i < m && g < m * 6; g++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * w.r * 1.12, x = w.x + Math.cos(a) * r, z = w.z + Math.sin(a) * r; if (map.woodAt(x, z) < .05 || !free(x, z, 1.6) || near(x, z, 2.5) || map.peakAt(x, z) > 5) continue; plant(x, z, .85 + rnd() * .55); i++; } }
  const area = R * R / 5000; for (let i = 0, g = 0; i < area * 26 && g < 9000; g++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * (R + 14), x = Math.cos(a) * r, z = Math.sin(a) * r; if (!free(x, z, 3) || near(x, z, 6) || r < R - 26 && rnd() < .55 || vh(x, z) < .3) continue; plant(x, z, .9 + rnd() * .6); i++; }
  for (let i = 0, g = 0; i < area * 34 && g < 9000; g++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * (R + 8), x = Math.cos(a) * r, z = Math.sin(a) * r; if (!free(x, z, 1.2)) continue; put('bush', x, z, .8 + rnd() * .9, undefined, undefined, .8 + rnd() * .5); i++; }
  /* rochers, éboulis au pied des montagnes et sur les berges */
  for (const p of map.peaks) { const m = 5 + p.r * .5; for (let i = 0; i < m; i++) { const a = rnd() * 6.283, d = p.r * (.85 + rnd() * .5), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (map.riverD(x, z) < .2 || seg2(x, z) < 1.4 || map.baseD(x, z) < 17) continue; put('rock' + (rnd() * 3 | 0), x, z, .6 + rnd() * 1.5); } }
  for (let k = 0; k < n; k++) for (let r = map.start + 3; r < R + 14; r += 2.6) { const s = rnd() < .5 ? -1 : 1, w = map.riverW(r) + (rnd() - .6) * 1.3, a = map.riverA(r, k) + s * w / r, x = Math.cos(a) * r, z = Math.sin(a) * r; if (map.onBridge(x, z) || rnd() < .4) continue; put('rock' + (rnd() * 3 | 0), x, z, .35 + rnd() * .7, undefined, Math.max(WATER - .25, vh(x, z) - .1)); }
  for (let i = 0; i < n * 5; i++) { const a = rnd() * 6.283, r = R + 24 + rnd() * 26, x = Math.cos(a) * r, z = Math.sin(a) * r; if (map.riverD(x, z) > 6) put('crag', x, z, .7 + rnd() * 1.1, undefined, Math.max(-2.2, vh(x, z) - .4)); }
  for (const q of map.peaks) if (!q.fall) { const a = rnd() * 6.283; if (rnd() < .4) put('crag', q.x + Math.cos(a) * q.r * .5, q.z + Math.sin(a) * q.r * .5, .8 + rnd() * .5); }
  /* lieux habités */
  const smokes = [], mills = [], flocks = [], at = (s, dx, dz) => [s.x + Math.cos(s.a) * dz - Math.sin(s.a) * dx, s.z + Math.sin(s.a) * dz + Math.cos(s.a) * dx];
  map.sites.forEach((s, si) => { const ry = Math.atan2(Math.cos(s.a), Math.sin(s.a)), P2 = (k, dx, dz, sc = 1, r = 0) => { const [x, z] = at(s, dx, dz); put(k, x, z, sc, ry + r, vh(x, z) - .08); mark(x, z); return [x, z]; };
    if (s.k === 'village') { P2('well', 0, 0, 1.1); [['house2', -5.6, -3.4, 1.35], ['house0', -5.8, 3.6, 1.75], ['church', .4, -6.6, 0], ['house1', 5.6, -3.6, -1.2], ['house0', 5.8, 3, -1.7], ['house1', .4, 7.4, 3.1]].forEach(([k, x, z, r], i) => { const q = P2(k, x, z, 1.12, r); if (i % 2) smokes.push([q[0], vh(q[0], q[1]) + 5, q[1]]); }); P2('cart', 2.6, 2.6, 1.1, .7); P2('hay', -2.8, 1.8, .8, .4); for (let i = 0; i < 5; i++) P2('fence', 9.2, -6 + i * 3.1, 1, 1.57); }
    else if (s.k === 'farm') { const m = P2('mill', -4.6, -3.6, 1.3, .3), y = vh(...m), f = ry + .3; mills.push({ x: m[0] + Math.sin(f) * 2.95, y: y + 7.6, z: m[1] + Math.cos(f) * 2.95, f }); P2('barn', 5, -4, 1.1, -.5); P2('stack', 1, -7, 1); P2('hay', 1.3, -2, .95, 1); P2('hay', 2.6, -.6, .95, .2); P2('cart', -.8, -1, 1.1, 2); for (let i = -2; i <= 2; i++) { P2('fence', i * 3.1, 9.6, 1); P2('fence', i * 3.1, 1.6, 1); } for (const x of [-7.8, 7.8]) for (let i = 0; i < 3; i++) P2('fence', x, 2.9 + i * 2.8, 1, 1.57); flocks.push(s); for (let i = 0; i < 7; i++) P2('sheep', -6 + rnd() * 5.5, 3 + rnd() * 5.5, 1.15 + rnd() * .3, rnd() * 6); }
    else if (s.k === 'ruin') P2('ruin', 0, 0, 1.15); else { P2('fire', 0, 0, 1.1); [[-3.4, -1, 1.2], [3.2, -1.8, -1.1], [.3, 4, 3.1]].forEach(q => P2('tent', q[0], q[1], 1.15, q[2])); const q = at(s, 0, 0); smokes.push([q[0], vh(...q) + 1.4, q[1], 1]); } });
  for (let k = 0; k < Math.min(n, 5); k++) { const a = map.bases[k].a + .32, r = R + 62; put('boat', Math.cos(a) * r, Math.sin(a) * r, 2, a + 1, WATER - .15); }
  map.bridges.forEach(b => put('bridge', b.x, b.z, 1, -b.a, 0)); for (const q of map.mines) put('mine', q.x, q.z, q.base < 0 ? 1.12 : .82, q.base < 0 ? 0 : Math.PI / 2 - q.a, q.base < 0 ? .3 : vh(q.x, q.z) - .1);
  /* maillages */
  const still = World.mat || (World.mat = Fig.material(null, { big: 1 })), [lm, ld] = leafMat(), chunks = [], c3 = new T.Color();
  for (const key in spots) {
    const { k, l } = spots[key], leaf = k === 'oak' || k === 'birch' || k === 'pine' || k === 'bush', geos = leaf ? [tree(k, 0), tree(k, 1)] : lib[k], bs = new T.Box3(), v = new T.Vector3(); let top = 0; geos[0].computeBoundingBox(); const bb = geos[0].boundingBox, rad = Math.max(bb.max.x, -bb.min.x, bb.max.z, -bb.min.z); l.forEach(q => { bs.expandByPoint(v.set(q[0] - rad * q[3], q[1] + bb.min.y * q[3], q[2] - rad * q[3])); bs.expandByPoint(v.set(q[0] + rad * q[3], q[1] + bb.max.y * q[3], q[2] + rad * q[3])); }); void top;
    const im = new T.InstancedBufferAttribute(new Float32Array(l.length * 16), 16), ic = leaf ? new T.InstancedBufferAttribute(new Float32Array(l.length * 3), 3) : null; l.forEach((q, i) => { dm.position.set(q[0], q[1], q[2]); dm.rotation.set(0, q[4], 0); dm.scale.setScalar(q[3]); dm.updateMatrix(); dm.matrix.toArray(im.array, i * 16); if (ic) { const t = q[5] || 1, w = vn(q[0] * .03, q[2] * .03 + 50); c3.setRGB(t * (.9 + w * .55), t, t * (.95 - w * .3)); ic.setXYZ(i, c3.r, c3.g, c3.b); } });
    const ms = geos.map((g, li) => { const h = new T.BufferGeometry(); for (const a in g.attributes) h.setAttribute(a, g.attributes[a]); h.index = g.index; if (!leaf) h.setAttribute('iC', new T.InstancedBufferAttribute(new Float32Array(l.length * 4).fill(1).map((_, i) => i % 4 === 3 ? 0 : 1), 4)); h.boundingSphere = bs.getBoundingSphere(new T.Sphere()); const m = new T.InstancedMesh(h, leaf ? lm : still, l.length); m.instanceMatrix = im; if (ic) m.instanceColor = ic; if (leaf) m.customDepthMaterial = ld; m.castShadow = k !== 'sheep' || !li; m.receiveShadow = true; m.visible = !li; group.add(m); return m; });
    chunks.push({ ms, c: ms[0].geometry.boundingSphere.center, r: ms[0].geometry.boundingSphere.radius, far: k === 'bush' || k.startsWith('rock') ? 190 : 1e9, lod: leaf ? 75 : 60 });
  }
  // ailes de moulin, oiseaux
  const bl = lib.blades[0].clone(); bl.setAttribute('iC', new T.InstancedBufferAttribute(new Float32Array(mills.length * 4).map((_, i) => i % 4 === 3 ? 0 : 1), 4)); const bm = new T.InstancedMesh(bl, still, Math.max(1, mills.length)); bm.count = mills.length; bm.castShadow = true; bm.frustumCulled = false; group.add(bm);
  const bn = 5 * n, bg = new T.InstancedBufferGeometry(); bg.setAttribute('position', new T.Float32BufferAttribute([0, 0, .5, -.12, 0, -.3, .12, 0, -.3, 0, 0, .15, 1.3, 0, -.15, 0, 0, -.2, 0, 0, .15, 0, 0, -.2, -1.3, 0, -.15], 3)); bg.setAttribute('aB', new T.InstancedBufferAttribute(new Float32Array(bn * 4).map((_, i) => { const f = Math.floor(i / 20); return [Math.cos(f * 2.1) * R * .55, Math.sin(f * 2.1) * R * .55, 18 + f % 3 * 5, rnd() * 6 + f][i % 4] + (i % 4 < 3 ? (rnd() - .5) * 9 : 0); }), 4)); bg.instanceCount = bn;
  const birds = new T.Mesh(bg, new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { ...shared }, vertexShader: 'attribute vec4 aB;uniform float uTime;varying float vS;void main(){float t=uTime*.16+aB.w*.35;vec3 q=position;q.y+=abs(q.x)*sin(uTime*7.+aB.w*9.)*.55;float a=-t;q.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*q.xz;vec3 c=vec3(aB.x+cos(t)*26.,aB.z,aB.y+sin(t)*26.);vS=q.y;gl_Position=projectionMatrix*viewMatrix*vec4(c+q*.95,1.);}', fragmentShader: 'uniform vec3 uDay;void main(){gl_FragColor=vec4(vec3(.82,.84,.86)*uDay,1.);}' })); birds.frustumCulled = false; group.add(birds);
  /* prairie : touffes recentrées sur la caméra, posées sur le relief par le GPU */
  const tuft = (() => { const p = [], u = [], ix = [], Q = rng(4); for (let i = 0; i < 9; i++) { const a = Q() * 6.28, d = Q() * .42, x = Math.cos(a) * d, z = Math.sin(a) * d, b = Q() * 6.28, w = .045 + Q() * .025, h = .55 + Q() * .6, lx = Math.cos(b) * .3 * Q(), lz = Math.sin(b) * .3 * Q(), cx = Math.cos(b + 1.57) * w, cz = Math.sin(b + 1.57) * w, o = p.length / 3; p.push(x - cx, 0, z - cz, x + cx, 0, z + cz, x + lx * .4 - cx * .7, h * .55, z + lz * .4 - cz * .7, x + lx * .4 + cx * .7, h * .55, z + lz * .4 + cz * .7, x + lx * 1.2, h, z + lz * 1.2); u.push(0, 0, .55, .55, 1); ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4); } return { p, u, ix }; })();
  const GC = 15000, GL = 104, gg = new T.InstancedBufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(tuft.p, 3)); gg.setAttribute('aT', new T.Float32BufferAttribute(tuft.u, 1)); gg.setIndex(tuft.ix); { const o = new Float32Array(GC * 4); for (let i = 0; i < GC; i++) { o[i * 4] = rnd() * GL; o[i * 4 + 1] = rnd() * GL; o[i * 4 + 2] = rnd() * 6.283; o[i * 4 + 3] = rnd(); } gg.setAttribute('aO', new T.InstancedBufferAttribute(o, 4)); } gg.instanceCount = GC;
  const gu = { uC: { value: new T.Vector2() }, uH: { value: htex }, uHalf: { value: half }, uGS: { value: 1 } }, gmat = new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: .9, envMapIntensity: .5 });
  gmat.onBeforeCompile = s => { Object.assign(s.uniforms, shared, gu); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      uniform sampler2D uH,uNoise;uniform float uHalf,uTime,uGS;uniform vec2 uC;attribute vec4 aO;attribute float aT;varying vec3 vC;varying float vTt;varying vec2 vP;${MACRO}
      vec2 hm(vec2 p){vec2 u=(p+uHalf)/(2.*uHalf)*${(GN - 1).toFixed(1)};vec2 f=fract(u);ivec2 i=ivec2(floor(u));return mix(mix(texelFetch(uH,i,0).rg,texelFetch(uH,i+ivec2(1,0),0).rg,f.x),mix(texelFetch(uH,i+ivec2(0,1),0).rg,texelFetch(uH,i+ivec2(1,1),0).rg,f.x),f.y);}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normalize(vec3(position.x*.5,1.,position.z*.5));')
      .replace('#include <begin_vertex>', `vec2 o=mod(aO.xy-uC+${(GL / 2).toFixed(1)},${GL.toFixed(1)})-${(GL / 2).toFixed(1)};vec2 wp=uC+o;vec2 h=hm(wp);float ed=smoothstep(${(GL / 2).toFixed(1)},${(GL * .36).toFixed(1)},length(o));float pr=texture2D(uNoise,wp*.03).g;float sc=ed*uGS*smoothstep(.25+aO.w*.5,.45+aO.w*.5,h.y)*(.55+.75*aO.w)*mix(.55,1.35,pr);
      float ca=cos(aO.z),sa=sin(aO.z);vec3 transformed=position*sc;transformed.xz=mat2(ca,-sa,sa,ca)*transformed.xz;float w=texture2D(uNoise,wp*.02-uTime*vec2(.03,.02)).r;transformed.xz+=vec2(.7,.45)*(w-.35)*aT*aT*sc*.9;transformed+=vec3(wp.x,h.x-.03,wp.y);vP=wp;vTt=aT;
      vec3 bc=macroG(wp);vC=mix(vec3(.05,.085,.017),mix(vec3(.165,.23,.045),vec3(.3,.31,.09),pr*aO.w),aT)*bc*1.12;float fz=texture2D(uNoise,wp*.0115+.3).g,fk=texture2D(uNoise,wp*.006+.7).r;if(aO.w>mix(.985,.74,smoothstep(.56,.68,fz))&&aT>.9){float t=fract(aO.z*5.)*.35+fk;vC=t<.5?vec3(.9,.74,.1):t<.62?vec3(.9,.87,.82):t<.74?vec3(.78,.13,.12):vec3(.4,.24,.8);}`); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vC;varying float vTt;varying vec2 vP;uniform sampler2D uNoise;uniform float uTime,uCloud;${CLOUD}`).replace('#include <color_fragment>', 'diffuseColor.rgb=vC;').replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 geometryNormal=normal;').replace('#include <output_fragment>', 'outgoingLight*=cloudShade(vP);\n#include <output_fragment>'); };
  const grass = new T.Mesh(gg, gmat); grass.frustumCulled = false; grass.receiveShadow = true; group.add(grass);
  // blé des fermes
  const wl = []; map.sites.forEach(s => { if (s.k !== 'farm') return; for (let i = 0; i < 26; i++) for (let j = 0; j < 9; j++) { const [x, z] = at(s, .6 + i * .27 + (rnd() - .5) * .15, 3 + j * .7); wl.push([x, vh(x, z) - .05, z, 1.15 + rnd() * .35]); } }); if (wl.length) { const wg = new T.BufferGeometry(); wg.setAttribute('position', new T.Float32BufferAttribute(tuft.p, 3)); wg.setAttribute('normal', new T.Float32BufferAttribute(new Array(tuft.p.length / 3).fill([0, 1, 0]).flat(), 3)); wg.setAttribute('color', new T.Float32BufferAttribute(tuft.u.flatMap(t => [.2 + t * .5, .14 + t * .32, .03 + t * .07]), 3)); wg.setIndex(tuft.ix); const wmsh = new T.InstancedMesh(wg, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 1 }), wl.length); wl.forEach((q, i) => { dm.position.set(q[0], q[1], q[2]); dm.rotation.set(0, i, 0); dm.scale.setScalar(q[3]); dm.updateMatrix(); wmsh.setMatrixAt(i, dm.matrix); }); wmsh.frustumCulled = false; wmsh.receiveShadow = true; group.add(wmsh); }
  /* cascades : nappe d'eau qui suit la pente jusqu'à la source de la rivière */
  { const pos = [], uv = [], ix = []; for (const p of map.peaks) if (p.fall !== undefined) { const c = Math.cos(p.fall), s = Math.sin(p.fall), M = 26, o0 = pos.length / 3; let py = 1e9; for (let i = 0; i <= M; i++) { const t = i / M, d = p.r * (.12 + t * 1.12), w = 1.0 + t * 1.0; let y = 0; for (const k of [-1, 0, 1]) y = Math.max(y, vh(p.x + c * d - s * w * k * .8, p.z + s * d + c * w * k * .8)); y = Math.min(py, Math.max(y + .22, WATER + .06)); py = y; for (let k = -2; k <= 2; k++) { const q = k / 2; pos.push(p.x + c * d - s * w * q, y + .16 * (1 - q * q), p.z + s * d + c * w * q); uv.push(q * .5 + .5, t * p.r * .3); } } for (let i = 0; i < M; i++) for (let k = 0; k < 4; k++) { const a = o0 + i * 5 + k; ix.push(a, a + 1, a + 5, a + 1, a + 6, a + 5); } smokes.push([p.x + c * p.r * 1.12, WATER + .4, p.z + s * p.r * 1.12, 2]); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, side: T.DoubleSide, depthWrite: false, uniforms: { ...shared }, vertexShader: 'varying vec2 vU;varying vec3 vW;void main(){vU=uv;vW=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 vU;varying vec3 vW;uniform sampler2D uNoise;uniform vec3 uDay;uniform float uTime,uCloud;${CLOUD}void main(){float a=texture2D(uNoise,vec2(vU.x*.55,vU.y*.22-uTime*.42)).b,b=texture2D(uNoise,vec2(vU.x*1.3+.3,vU.y*.35-uTime*.6)).g;float f=smoothstep(.35,.8,a*.65+b*.5);float e=smoothstep(0.,.2,vU.x+(b-.5)*.14)*smoothstep(1.,.8,vU.x+(a-.5)*.14);vec3 c=mix(vec3(.22,.5,.56),vec3(.95,1.,1.),f);gl_FragColor=vec4(c*uDay*cloudShade(vW.xz),e*(.72+.28*f));}` })); m.renderOrder = 2; m.frustumCulled = false; group.add(m); }
  const bridgeH = (x, z) => { for (const b of map.bridges) { const dx = x - b.x, dz = z - b.z, across = -dx * Math.sin(b.a) + dz * Math.cos(b.a), along = dx * Math.cos(b.a) + dz * Math.sin(b.a); if (Math.abs(along) < 2.8 && Math.abs(across) < 8.2) return 1.46 - across * across * .0215; } return -9; };
  const ground = (x, z) => { let y = Math.max(vh(x, z), bridgeH(x, z)); for (const q of map.mines) { const k = q.base < 0 ? 1 : .73, a = q.base < 0 ? 0 : Math.PI / 2 - q.a, r2 = ((x - q.x + Math.sin(a) * k) ** 2 + (z - q.z + Math.cos(a) * k) ** 2) / (k * k); if (r2 < 14) y = Math.max(y, .3 + 2.7 * k * Math.sqrt(1 - r2 / 14)); } return y; };
  let lvl = -1; const gN = grass.geometry.instanceCount ?? 0, ter = group.children.find(o => o.isMesh && !o.isInstancedMesh && o.castShadow);
  const tick = (dt, t, cam, tgt, dist, menu, emit) => {
    if (lvl !== api.lv) { lvl = api.lv; if (gN) grass.geometry.instanceCount = gN * [1, .8, .5, .3, .15][lvl] | 0; if (ter) ter.castShadow = lvl < 2; }
    const LK = [.85, .75, .5, .28, .15][lvl];
    for (const c of chunks) { const d = Math.max(0, hyp(c.c.x - cam.position.x, c.c.z - cam.position.z) - c.r), v = d < c.far; if (c.ms.length > 1) { const near = d < c.lod * LK; c.ms[0].visible = v && near; c.ms[1].visible = v && !near; } else c.ms[0].visible = v; }
    gu.uC.value.set(tgt.x, tgt.z); gu.uGS.value = 1 - sm(70, 125, dist); grass.visible = gu.uGS.value > .02;
    mills.forEach((m, i) => { dm.position.set(m.x, m.y, m.z); dm.rotation.set(0, m.f, t * .7 + i, 'YXZ'); dm.scale.setScalar(1.25); dm.updateMatrix(); bm.setMatrixAt(i, dm.matrix); }); dm.rotation.order = 'XYZ'; bm.instanceMatrix.needsUpdate = true;
    for (const s of smokes) if (Math.random() < dt * (s[3] === 2 ? 5 : 1.6) && hyp(s[0] - tgt.x, s[2] - tgt.z) < dist * 1.6 + 20) emit(s);
  };
  const api = { map, group, ground, vh, half, lv: 0, S, GN, water: wm, tick, dispose() { group.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry) o.geometry.dispose(); }); htex.dispose(); splat.dispose(); tm.dispose(); rockMat.dispose(); gmat.dispose(); wm.dispose(); } }; return api;
}

/* ---------- Ciel et nuages (indépendants de la carte) ---------- */
function sky(sun) {
  const g = new T.Group(), mat = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { ...shared, uSun: { value: sun } }, vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=(projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.)).xyww;}',
    fragmentShader: `varying vec3 vD;uniform vec3 uSun;uniform sampler2D uNoise;uniform float uTime,uDusk;void main(){vec3 d=normalize(vD);float s=max(0.,dot(d,normalize(uSun)));vec3 c=mix(vec3(.62,.79,.92),vec3(.2,.5,.9),smoothstep(-.02,.22,d.y));c=mix(c,vec3(.08,.28,.7),smoothstep(.25,.9,d.y));vec3 dk=mix(mix(vec3(1.,.44,.2),vec3(.95,.55,.45),.3),vec3(.36,.24,.5),smoothstep(-.02,.3,d.y));dk=mix(dk,vec3(.07,.09,.26),smoothstep(.25,.9,d.y));c=mix(c,dk,uDusk);
      c+=vec3(1.,.72,.38)*pow(s,7.)*.32+vec3(1.,.9,.65)*pow(s,90.)*.8+vec3(1.,.97,.85)*smoothstep(.9985,.9992,s)*3.;
      if(d.y>.015){vec2 p=d.xz/(d.y+.12)*.16+uTime*.0012;float n=texture2D(uNoise,p).r*.62+texture2D(uNoise,p*3.1).g*.38;float k=smoothstep(.55,.72,n)*smoothstep(.015,.14,d.y);c=mix(c,mix(vec3(.78,.83,.9),vec3(1.05,1.02,.96),smoothstep(.5,.8,n)+s*.3),k*.9);}
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <encodings_fragment>
      }` });
  const dome = new T.Mesh(new T.SphereGeometry(1, 32, 20), mat); dome.frustumCulled = false; dome.renderOrder = -10; g.add(dome); g.dome = dome; return g;
}
function clouds(R) {
  const N = 22, per = 9, cnt = N * per, geo = new T.InstancedBufferGeometry(); const q = new T.PlaneGeometry(1, 1); geo.index = q.index; geo.setAttribute('position', q.attributes.position); geo.setAttribute('uv', q.attributes.uv); const off = new Float32Array(cnt * 4), id = new Float32Array(cnt * 2), Q = rng(3);
  for (let i = 0; i < N; i++) { const cx = (Q() - .5) * 2.7, cz = (Q() - .5) * 2.5, y = 27 + Q() * 9; for (let k = 0; k < per; k++) { const j = i * per + k, a = Q() * 6.28, r = Math.sqrt(Q()); off.set([cx * R + Math.cos(a) * r * 15, y + (1 - r) * 3 + Q() * 1.5, cz * R + Math.sin(a) * r * 6.5, 9 + (1 - r) * 10 + Q() * 4], j * 4); id.set([.7 + Q() * .5, Q()], j * 2); } }
  geo.setAttribute('aO', new T.InstancedBufferAttribute(off, 4)); geo.setAttribute('aI', new T.InstancedBufferAttribute(id, 2)); geo.instanceCount = cnt;
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...shared, uSpan: { value: R * 1.45 }, uOp: { value: .4 } },
    vertexShader: `attribute vec4 aO;attribute vec2 aI;varying vec2 vU;varying float vA,vS;uniform float uTime,uSpan;void main(){vU=uv;vec3 c=aO.xyz;c.x=mod(c.x+uTime*1.15+uSpan,uSpan*2.)-uSpan;vA=smoothstep(uSpan,uSpan*.8,abs(c.x));vS=aI.y;vec4 v=viewMatrix*vec4(c,1.);vA*=smoothstep(9.,26.,-v.z);v.xy+=position.xy*aO.w*vec2(1.35,.95);gl_Position=projectionMatrix*v;}`,
    fragmentShader: `varying vec2 vU;varying float vA,vS;uniform sampler2D uNoise;uniform vec3 uDay;uniform float uOp,uTime,uDusk;void main(){vec2 p=vU-.5;float d=length(p)*2.;float n=texture2D(uNoise,vU*.32+vS*7.+uTime*.002).g;float a=smoothstep(1.,.15,d+(n-.5)*.75)*vA*uOp;vec3 c=mix(vec3(.72,.79,.88),vec3(1.,.98,.94),smoothstep(-.35,.3,p.y-p.x*.4+(n-.5)*.4));c=mix(c,c*vec3(1.1,.72,.62),uDusk*.8)*mix(vec3(1.),uDay,.5);gl_FragColor=vec4(c,a);
      #include <tonemapping_fragment>
      #include <encodings_fragment>
      }` });
  const mesh = new T.Mesh(geo, m); mesh.frustumCulled = false; mesh.renderOrder = 20; return mesh;
}
const World = window.World = { build, sky, clouds, noise, WATER, sm, rng, lin };
})();
