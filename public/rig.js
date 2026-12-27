/* Squelettes et animations : marche avec appuis au sol, armes tenues par cinématique inverse, montures, équipages, véhicules. */
(function (root) {
'use strict';
const { NB, mI, mul, rot, app } = root.Fig, sin = Math.sin, cos = Math.cos, PI = Math.PI, max = Math.max, min = Math.min;
const B = Array.from({ length: NB }, mI), I = mI();
const J = { sh: [.205, 1.455, -.005], el: [.40, 1.27, -.01], wr: [.575, 1.105, .015], hip: [.1, .95, 0], kn: [.115, .52, .012], an: [.12, .095, -.02] };
const mir = p => [-p[0], p[1], p[2]], JR = J, JL = Object.fromEntries(Object.entries(J).map(([k, v]) => [k, mir(v)]));
const sm = (a, b, x) => { x = max(0, min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const L3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const T0 = mI(), T1 = mI();
// plus petite rotation de a vers b (unitaires), qui amène le pivot p en q
function arc(o, a, b, p, q) {
  const v = crs(a, b), c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2], k = 1 / max(1 + c, 1e-4);
  o[0] = v[0] * v[0] * k + c; o[1] = v[0] * v[1] * k - v[2]; o[2] = v[0] * v[2] * k + v[1];
  o[4] = v[1] * v[0] * k + v[2]; o[5] = v[1] * v[1] * k + c; o[6] = v[1] * v[2] * k - v[0];
  o[8] = v[2] * v[0] * k - v[1]; o[9] = v[2] * v[1] * k + v[0]; o[10] = v[2] * v[2] * k + c;
  for (let i = 0; i < 3; i++) o[i * 4 + 3] = q[i] - (o[i * 4] * p[0] + o[i * 4 + 1] * p[1] + o[i * 4 + 2] * p[2]); return o;
}
// deux os : S articulation, E coude, W extrémité au repos ; t cible, pole direction du coude
function ik(par, S, E, W, t, pole, a, b) {
  const A = Math.hypot(E[0] - S[0], E[1] - S[1], E[2] - S[2]), C = Math.hypot(W[0] - E[0], W[1] - E[1], W[2] - E[2]);
  let d = [t[0] - S[0], t[1] - S[1], t[2] - S[2]], l = Math.hypot(d[0], d[1], d[2]) || .01; const u = [d[0] / l, d[1] / l, d[2] / l]; l = min(l, (A + C) * .998); l = max(l, Math.abs(A - C) + .02);
  const x = (A * A - C * C + l * l) / (2 * l), h = Math.sqrt(max(0, A * A - x * x)), k = pole[0] * u[0] + pole[1] * u[1] + pole[2] * u[2], n = nrm([pole[0] - u[0] * k, pole[1] - u[1] * k, pole[2] - u[2] * k]);
  const e = [S[0] + u[0] * x + n[0] * h, S[1] + u[1] * x + n[1] * h, S[2] + u[2] * x + n[2] * h], w = [S[0] + u[0] * l, S[1] + u[1] * l, S[2] + u[2] * l];
  arc(T0, nrm([E[0] - S[0], E[1] - S[1], E[2] - S[2]]), nrm([e[0] - S[0], e[1] - S[1], e[2] - S[2]]), S, S); mul(a, par, T0);
  arc(T1, nrm([W[0] - E[0], W[1] - E[1], W[2] - E[2]]), nrm([w[0] - e[0], w[1] - e[1], w[2] - e[2]]), E, e); mul(b, par, T1); return w;
}
// repère d'arme : origine p, axe Y = up (pointe), axe Z au plus près de fwd
function frame(o, par, p, up, fwd) { const y = nrm(up), k = fwd[0] * y[0] + fwd[1] * y[1] + fwd[2] * y[2], z = nrm([fwd[0] - y[0] * k, fwd[1] - y[1] * k, fwd[2] - y[2] * k]), x = crs(y, z); T0[0] = x[0]; T0[1] = y[0]; T0[2] = z[0]; T0[3] = p[0]; T0[4] = x[1]; T0[5] = y[1]; T0[6] = z[1]; T0[7] = p[1]; T0[8] = x[2]; T0[9] = y[2]; T0[10] = z[2]; T0[11] = p[2]; return mul(o, par, T0); }

/* Tenue des armes. Chaque pose rend [main D, pointe, avant, main G, pointe, avant, torsion du buste, inclinaison]. a : attaque 0→1 (0 = repos), m : en joue 0→1 */
const swing = (a, w) => a <= 0 ? 0 : a < w ? -sm(0, w, a) : a < w + .22 ? -1 + 2 * sm(w, w + .22, a) : 1 - sm(w + .22, 1, a);
const mixP = (a, b, t) => a.map((v, i) => typeof v === 'number' ? v + (b[i] - v) * t : L3(v, b[i], t));
const SH = [[-.27, 1.2, .3], [0, 1, .05], [-.35, 0, 1]];
const PORT = [[.21, 1.0, .19], [-.62, .75, .12], [0, -.1, 1], [-.16, 1.36, .24], [0, 1, 0], [0, 0, 1], .0, 0], AIM = [[.085, 1.43, .24], [-.03, 0, 1], [0, 1, 0], [.05, 1.41, .62], [0, 1, 0], [0, 0, 1], -.32, .05];
const POSES = {
  melee(a, m, t) { const s = swing(a, .38), i = [[.35, 1.08 + sin(t * 2) * .008, .2], [.12, .9, .38], [0, -.3, 1], ...SH, 0, .02 + m * .06]; if (!s) return i; return s < 0 ? mixP(i, [[.36, 1.74, -.1], [.35, .5, -.75], [0, .8, .5], ...SH, .5, -.1], -s) : a < .6 ? mixP([[.36, 1.74, -.1], [.35, .5, -.75], [0, .8, .5], ...SH, .5, -.1], [[.0, 1.12, .5], [-.55, -.25, .8], [0, -1, .1], [-.36, 1.15, .1], [0, 1, 0], [-.6, 0, .8], -.5, .28], (s + 1) / 2) : mixP(i, [[.0, 1.12, .5], [-.55, -.25, .8], [0, -1, .1], [-.36, 1.15, .1], [0, 1, 0], [-.6, 0, .8], -.5, .28], s); },
  pike(a, m) { const s = max(0, swing(a, .3)), b = max(0, -swing(a, .3)), i = mixP(PORT, [[.2, 1.06, .02], [-.12, .2, .95], [0, 1, 0], [.1, 1.17, .5], [0, 1, 0], [0, 0, 1], -.35, .1], max(m, a > 0 ? 1 : 0)); i[0] = [i[0][0], i[0][1] + s * .1, i[0][2] + s * .42 - b * .15]; i[3] = [i[3][0] - .0, i[3][1] + s * .06, i[3][2] + s * .34 - b * .15]; i[7] += s * .22; return i; },
  aim(a, m) { const r = a > 0 && a < .35 ? sm(.35, 0, a) : 0, i = mixP(PORT, AIM, max(m, a > 0 && a < .6 ? 1 : 0)); i[0] = [i[0][0], i[0][1] + r * .02, i[0][2] - r * .09]; i[3] = [i[3][0], i[3][1] + r * .05, i[3][2] - r * .09]; i[1] = [i[1][0], i[1][1] + r * .14, i[1][2]]; i[7] -= r * .08; return i; },
  aim2(a, m) { const r = a > 0 && a < .3 ? Math.abs(sin(a * 42)) * sm(.3, 0, a) : 0, i = mixP([[.14, 1.2, .2], [-.42, -.28, .86], [0, 1, .2], [-.08, 1.08, .46], [0, 1, 0], [0, 0, 1], -.12, .05], [[.085, 1.41, .26], [-.04, 0, 1], [0, 1, 0], [.05, 1.36, .56], [0, 1, 0], [0, 0, 1], -.28, .09], max(m, a > 0 ? 1 : 0)); i[0] = [i[0][0], i[0][1], i[0][2] - r * .05]; i[3] = [i[3][0], i[3][1], i[3][2] - r * .05]; return i; },
  bow(a, m, t) { const k = max(m, a > 0 ? 1 : 0), dr = a > 0 ? a < .12 ? 0 : sm(.3, 1, a) : 1, i = [[.3, 1.0, .16], [-.1, -.55, .8], [0, 1, 0], [-.4, 1.0, .16], [.25, .9, .25], [-.2, 0, 1], 0, 0]; const aim = [[.06, 1.44, .5 - .38 * dr], [-.12, 0, 1], [0, 1, 0], [-.05, 1.44, .66], [.18, 1, 0], [-.05, 0, 1], -.55, 0]; return mixP(i, aim, k); },
  sling(a, m, t) { const k = max(m, a > 0 ? 1 : 0), w = t * 15, i = [[.38, 1.0, .1], [.05, -1, .1], [0, 0, 1], [-.36, 1.0, .12], [0, 1, 0], [0, 0, 1], 0, 0]; return mixP(i, a > 0 && a < .25 ? [[.15, 1.62, .5], [0, .1, 1], [0, 1, 0], [-.3, 1.2, -.05], [0, 1, 0], [0, 0, 1], -.4, .25] : [[.27, 1.82, .02], [sin(w), .3, cos(w)], [0, 1, 0], [-.3, 1.42, .4], [0, 1, 0], [0, 0, 1], .2, -.06], k); },
  throw(a, m) { const s = swing(a, .4), i = [[.35, 1.25, .1], [0, .92, .38], [0, 0, 1], ...SH, 0, 0], w = [[.36, 1.66, -.22], [-.05, .16, 1], [0, 1, 0], [-.32, 1.36, .36], [0, 1, 0], [-.3, 0, 1], .55, -.14], f = [[.12, 1.5, .55], [-.05, -.25, 1], [0, 1, 0], [-.38, 1.1, .02], [0, 1, 0], [-.7, 0, .7], -.5, .3]; return s < 0 ? mixP(i, w, -s) : a > 0 && a < .62 ? mixP(w, f, (s + 1) / 2) : mixP(i, f, s); },
  staff(a, m, t) { const k = a > 0 ? sin(min(1, a * 1.2) * PI) : 0; return [[.38, 1.12 + k * .34, .27 + k * .12], [-.02, 1, .03 + k * .28], [0, 0, 1], [-.22 - k * .14, 1.12 + k * .34, .32 + k * .1], [-.1, .82, .5], [0, -.4, 1], k * .1, -k * .08]; },
  spear(a, m) { const s = swing(a, .4), k = max(0, s), b = max(0, -s); return [[.33, 1.22 + b * .28, .14 + k * .42 - b * .2], [-.08, .12 - k * .2 + (1 - m) * .5, 1], [0, 1, 0], [-.22, 1.12, .34], [0, 1, 0], [0, 0, 1], b * .4 - k * .35, k * .2]; },
  lance(a, m) { const s = max(0, swing(a, .3)), k = max(m, a > 0 ? 1 : 0); return [[.3, 1.12, .12 + s * .28], [-.1, 1.3 - 1.28 * k, .25 + .75 * k], [0, .3, 1], [-.3, 1.17, .22], [0, 1, 0], [-.55, 0, .85], -.1 - s * .25, .05 + s * .2]; },
  saber(a, m) { const s = swing(a, .4), i = [[.36, 1.2 + m * .2, .22], [.1, .95, .3], [0, -.3, 1], [-.16, 1.1, .36], [0, 1, 0], [0, 0, 1], 0, .03], w = [[.4, 1.8, -.05], [.35, .6, -.7], [0, .8, .5], [-.16, 1.1, .36], [0, 1, 0], [0, 0, 1], .5, -.05], f = [[.42, 1.0, .5], [.35, -.35, .85], [0, -1, 0], [-.16, 1.1, .36], [0, 1, 0], [0, 0, 1], -.45, .25]; return s < 0 ? mixP(i, w, -s) : a > 0 && a < .62 ? mixP(w, f, (s + 1) / 2) : mixP(i, f, s); },
  crew(a, m, t) { return [[.32, 1.02 + sin(t * 1.7) * .02, .28], [0, 1, 0], [0, 0, 1], [-.32, 1.02 + sin(t * 1.7 + 1) * .02, .28], [0, 1, 0], [0, 0, 1], sin(t * .9) * .12, .06]; }
};
const WR = mI(), WC = mI(), WA = mI(), RT = mI();
// r : repère de départ, o : décalage des os
function human(r, off, pose, q) {
  const { t, a, m, mv, ph, amp } = q, p = (POSES[pose] || POSES.crew)(a, m, t), sit = q.sit, run = min(1, amp / .5), bob = mv * (.018 + .035 * run) * cos(ph * 2) - .012 * mv, br = sin(t * 2.1 + q.id) * .5 + .5, stance = q.stand ? 1 : max(m, a > 0 ? 1 : 0) * (1 - mv);
  const lean = mv * (.05 + .17 * run), hipY = sit ? 0 : bob - .035 * stance - .03 * run * mv;
  rot(WR, [0, .95, 0], lean * .5, mv * sin(ph) * .1 - stance * .18, mv * cos(ph) * .03, 0, hipY, 0); mul(B[off], r, WR);
  rot(WC, [0, 1.12, 0], lean * .5 + p[7] + br * .012, -mv * sin(ph) * .16 + p[6] + stance * .18, 0); mul(B[off + 1], B[off], WC);
  rot(WC, [0, 1.52, -.01], -lean * .7 - p[7] * .6 + (sit ? 0 : .02), -p[6] * .85 + sin(t * .6 + q.id * 2.1) * .13 * (1 - max(m, mv)), 0); mul(B[off + 2], B[off + 1], WC);
  // bras : cible des paumes dans le repère du buste
  const sw = pose === 'melee' || pose === 'staff' || pose === 'throw' || pose === 'sling' ? mv * .05 : mv * .012, hR = [p[0][0], p[0][1] + bob * .5, p[0][2] - sin(ph) * sw], hL = [p[3][0], p[3][1] + bob * .5, p[3][2] + sin(ph) * sw];
  for (const s of [0, 1]) { const Q = s ? JL : JR, h = s ? hL : hR, sg = s ? -1 : 1, d = nrm([h[0] - Q.sh[0], h[1] - Q.sh[1], h[2] - Q.sh[2]]), w = [h[0] - d[0] * .05, h[1] - d[1] * .05, h[2] - d[2] * .05], i = off + (s ? 6 : 3); ik(B[off + 1], Q.sh, Q.el, Q.wr, w, [sg * .55, -1, -.35], B[i], B[i + 1]); frame(B[i + 2], B[off + 1], h, s ? p[4] : p[1], s ? p[5] : p[2]); }
  // jambes : trajectoire de cheville, appui au sol la moitié du cycle
  for (const s of [0, 1]) {
    const Q = s ? JL : JR, sg = s ? -1 : 1, i = off + (s ? 12 : 9); let f = 0;
    if (sit) { ik(B[off], Q.hip, Q.kn, Q.an, [sg * .37, .47 + sin(ph * 2) * .01, .16], [sg * .5, .3, 1], B[i], B[i + 1]); f = -.25; }
    else {
      const c = ph + s * PI, z = cos(c) * amp * mv, up = max(0, -sin(c)), lift = up * mv * (.07 + .2 * run), back = max(0, -z) * .45; f = mv * (up * .9 * (cos(c) < 0 ? 1 : -.25) + (z < 0 ? -z * .5 : -z * .35));
      const zz = z + stance * (s ? .2 : -.17), x = sg * (.115 + stance * .05), an = [x, .095 + lift + back * .12 * run - hipY * 0, zz - .02];
      // cible au sol, exprimée hors du bassin
      ik(r, [Q.hip[0], Q.hip[1] + hipY, Q.hip[2]], [Q.kn[0], Q.kn[1] + hipY, Q.kn[2]], [Q.an[0], Q.an[1] + hipY, Q.an[2]], an, [sg * .12, .1, 1], B[i], B[i + 1]);
      rot(T0, [0, 0, 0], 0, 0, 0, 0, hipY, 0); mul(B[i], B[i], T0); mul(B[i + 1], B[i + 1], T0);
    }
    // pied : suit la cheville, garde l'orientation du corps
    const w = app(B[i + 1], Q.an), R0 = sit ? B[off] : r; rot(T0, [0, 0, 0], f, sg * (sit ? .3 : .12), 0); mul(B[i + 2], R0, T0); const v = app(B[i + 2], Q.an); B[i + 2][3] += w[0] - v[0]; B[i + 2][7] += w[1] - v[1]; B[i + 2][11] += w[2] - v[2];
  }
  rot(T0, [0, 1.46, -.1], .06 + mv * (.35 + .5 * run) + sin(t * 2.3 + q.id) * .04 + mv * sin(ph * 2) * .06, 0, sin(t * 1.7) * .03); mul(B[off + 15], B[off + 1], T0);
}
const HS = { horse: { f: [.155, 1.05, .5], fk: [.155, .62, .5], b: [.155, 1.1, -.52], bk: [.155, .5, -.6], n: [0, 1.35, .6], h: [0, 1.8, .92], tl: [0, 1.32, -.72], A: .62, seat: 1 }, elephant: { f: [.45, 1.6, .62], fk: [.45, .9, .62], b: [.45, 1.6, -.95], bk: [.45, .9, -.95], n: [0, 2.3, .8], h: [0, 2.4, .85], tl: [0, 2, -1.32], A: .34 } };
function beast(r, k, q) {
  const H = HS[k], { ph, mv, t, id } = q, g = k === 'horse', A = H.A * mv, run = min(1, q.amp / .5) * (g ? 1 : .2), pit = g ? sin(ph + .6) * .07 * run * mv : sin(ph * 2) * .012 * mv;
  rot(T1, [0, 1.2, 0], pit, 0, g ? 0 : sin(ph) * .025 * mv, 0, (g ? cos(ph) * .07 * run : Math.abs(sin(ph)) * .04) * mv, 0); mul(B[16], r, T1);
  const nod = sin(t * 1.1 + id) * .05 * (1 - mv);
  rot(T1, H.n, g ? -.05 + nod + mv * (.16 + .1 * sin(ph + 1.6)) : nod, sin(t * .5 + id) * .08 * (1 - mv), 0); mul(B[17], B[16], T1); rot(T1, H.h, g ? nod - mv * .12 : nod * 1.4 + sin(ph * 2) * .03 * mv - (q.a > 0 ? sin(q.a * PI) * .32 : 0), g ? 0 : sin(t * .7 + id) * .08, 0); mul(B[18], g ? B[17] : B[16], T1);
  rot(T1, H.tl, -.05 + mv * (g ? .55 : .1), sin(t * 1.9 + id) * .18, sin(t * 1.3 + id) * .1); mul(B[19], B[16], T1);
  for (let i = 0; i < 4; i++) {
    const fr = i < 2, s = i % 2 ? -1 : 1, hp = fr ? H.f : H.b, kn = fr ? H.fk : H.bk, P = [hp[0] * s, hp[1], hp[2]], K = [kn[0] * s, kn[1], kn[2]];
    const c = ph + (g ? [2.6, 3.3, .0, .7][i] * run + [0, PI, PI, 0][i] * (1 - run) : [0, PI, PI * .5, PI * 1.5][i]), sw = cos(c), li = max(0, -sin(c));
    rot(T1, P, -sw * A * (fr ? .95 : .8) - (fr ? li * .3 * mv : -.05 * mv), 0, 0); mul(B[20 + i * 2], B[16], T1);
    rot(T1, K, (fr ? 1 : -1) * li * (g ? 1.35 : .5) * mv * (fr ? 1 : .75) + (fr ? 0 : .22 * A * (1 - sw)), 0, 0); mul(B[21 + i * 2], B[20 + i * 2], T1);
  }
  if (!g) { rot(T1, [0, 2.2, 1.55], sin(t * 1.3 + id) * .09 - (q.a > 0 ? sin(q.a * PI) * .8 : 0), sin(t * .9 + id) * .12, 0); mul(B[28], B[18], T1); rot(T1, [0, 1, 1.92], sin(t * 1.6 + id + 1) * .22 - (q.a > 0 ? sin(q.a * PI) * .7 : 0), 0, 0); mul(B[29], B[28], T1); }
}
/* q : {t, a, m, mv, ph, amp, id, aim (cap de la tourelle relatif), roll} ; r : repère monde ; écrit une ligne de la texture d'os */
function pose(rig, r, q, out, row) {
  let n = 16;
  if (rig.k === 'human') human(r, 0, rig.pose, q);
  else if (rig.k === 'mount') {
    n = 32; beast(r, rig.beast, q); const s = rig.seat, w = rig.wheel;
    if (w) { rot(T1, [0, .5, -1.2], sin(q.ph * 2) * .018 * q.mv, 0, sin(q.ph) * .02 * q.mv, 0, 0, 0); mul(B[30], r, T1); rot(T1, w, q.roll / .5, 0, 0); mul(B[31], B[30], T1); }
    rot(RT, [0, 0, 0], 0, 0, 0, s[0], s[1] + (rig.beast === 'horse' && !w ? sin(q.ph * 1 + .9) * .035 * q.mv : 0), s[2]); mul(WA, w ? B[30] : B[16], RT); human(WA, 0, rig.pose, { ...q, mv: 0, sit: !rig.stand, stand: rig.stand });
  } else if (rig.k === 'mech') {
    n = 15; const { ph, mv, a, t } = q, bob = Math.abs(cos(ph)) * .09 * mv; rot(T1, [0, 1.8, 0], .04 * mv, sin(ph) * .06 * mv, cos(ph) * .035 * mv, 0, -bob - .02 + sin(t * 1.6 + q.id) * .015, 0); mul(B[0], r, T1); rot(T1, [0, 2, 0], a > 0 && a < .4 ? -.08 * sin(a * 7.8) : 0, q.aim - sin(ph) * .06 * mv, 0); mul(B[1], B[0], T1); rot(T1, [0, 2.5, 0], .03 * sin(t * 1.3 + q.id), 0, 0, 0, 0, a > 0 && a < .4 ? -.22 * sin(a * 7.8) : 0); mul(B[2], B[1], T1);
    for (const s of [0, 1]) { const g = s ? -1 : 1, x = .52 * g, i = s ? 12 : 9, c = ph + s * PI, z = cos(c) * .62 * mv, up = max(0, -sin(c)); const an = [x, .2 + up * .4 * mv, z - .1]; ik(r, [x, 1.75 - bob, 0], [x, .95 - bob, .18], [x, .2 - bob, -.1], an, [0, 0, 1], B[i], B[i + 1]); rot(T1, [0, 0, 0], 0, 0, 0, 0, -bob, 0); mul(B[i], B[i], T1); mul(B[i + 1], B[i + 1], T1); rot(T1, [x, .2, -.1], up * .5 * mv, 0, 0, 0, an[1] - .2, z); mul(B[i + 2], r, T1); }
  } else {
    const { a, t } = q, veh = rig.k === 'vehicle', kick = a > 0 ? sm(0, .05, a) * (1 - sm(.05, .6, a)) : 0; n = 2;
    if (rig.hover) rot(T1, [0, 0, 0], sin(t * 1.4 + q.id) * .015 + q.mv * .03, 0, sin(t * 1.1 + q.id) * .02, 0, .14 + sin(t * 2 + q.id) * .05, 0); else rot(T1, [0, 0, 0], sin(q.ph * 3) * .008 * q.mv - kick * .02, 0, 0, 0, Math.abs(sin(q.ph * 5)) * .012 * q.mv, 0); mul(B[0], r, T1);
    const pv = rig.turret || rig.arm;
    if (veh) { rot(T1, pv, rig.fire === 2 ? kick * .06 : 0, rig.spin ? t * .8 : q.aim, 0, 0, 0, 0); mul(B[1], B[0], T1); if (!rig.spin && rig.fire) { rot(T1, pv, -kick * .05, 0, 0, 0, 0, -kick * .1); mul(B[1], B[1], T1); } }
    else if (rig.throw) { const s = a <= 0 ? 0 : a < .14 ? sm(0, .14, a) : 1 - sm(.3, 1, a); rot(T1, pv, s * rig.throw, 0, 0); mul(B[1], B[0], T1); }
    else { rot(T1, pv, 0, 0, 0, 0, 0, -kick * (rig.recoil || .06)); mul(B[1], B[0], T1); }
    (rig.crew || []).forEach((c, k) => { rot(T1, [0, 0, 0], 0, c[3] || 0, 0, c[0], c[1], c[2]); mul(WA, r, T1); human(WA, 4 + 16 * k, 'crew', { ...q, a: 0, m: 0, id: q.id + k * 3 }); n = 20 + 16 * k; });
  }
  // écriture : les modèles sont symétrisés en x (droitiers), la matrice aussi
  let o = row * NB * 12; for (let i = 0; i < n; i++) { const b = B[i]; out[o] = b[0]; out[o + 1] = -b[1]; out[o + 2] = -b[2]; out[o + 3] = -b[3]; out[o + 4] = -b[4]; out[o + 5] = b[5]; out[o + 6] = b[6]; out[o + 7] = b[7]; out[o + 8] = -b[8]; out[o + 9] = b[9]; out[o + 10] = b[10]; out[o + 11] = b[11]; o += 12; }
}
// repère monde (déjà symétrisé : x et le cap changent de signe)
const world = (o, x, y, z, h, s, pit = 0, rol = 0) => { rot(o, [0, 0, 0], pit, -h, rol, -x, y, z); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 4 + j] *= s; return o; };
root.Rig = { pose, world, POSES };
})(typeof window !== 'undefined' ? window : globalThis);
