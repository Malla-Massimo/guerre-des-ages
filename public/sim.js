/* Moteur de jeu : aucune dépendance au DOM, l'hôte l'exécute, tous les joueurs reçoivent ses instantanés. */
(function (root) {
'use strict';
const TPS = 20, DT = 1 / TPS;
const AGES = ['Préhistoire', 'Égypte ancienne', 'Rome antique', 'Moyen Âge', 'Japon féodal', 'Siècle des Lumières', 'Ère industrielle', 'Époque moderne', 'Futur', 'Ultra-futur'];
const LAST = AGES.length - 1;
const COST = [1, 1.5, 2.2, 3.3, 5, 7.5, 11, 17, 25, 38], STAT = [1, 1.27, 1.61, 2.05, 2.6, 3.3, 4.2, 5.3, 6.8, 8.6], INC = [1, 1.4, 1.95, 2.7, 3.8, 5.3, 7.4, 10.4, 14.5, 20];
const AGECOST = [740, 1250, 2100, 3350, 5200, 8100, 12200, 18500, 27500];
const LIGHT = 0, RANGED = 1, HEAVY = 2, PRIEST = 3, SIEGE = 4;
const UNITS = [
  { role: 'Infanterie', names: ['Guerrier à massue', 'Guerrier au khépesh', 'Légionnaire', 'Homme d’armes', 'Samouraï', 'Grenadier', 'Poilu', 'Fantassin', 'Cyber-lame', 'Lame quantique'], desc: 'Rapide et pas cher', cost: 8, hp: 68, dmg: 9.5, per: .8, range: 1.1, spd: 5.4, pop: 1, train: 1.1, r: .55, splash: 0 },
  { role: 'Distance', names: ['Frondeur', 'Archer du Nil', 'Vélite', 'Archer', 'Arquebusier', 'Fusilier', 'Tirailleur', 'Tireur d’élite', 'Blaster', 'Désintégrateur'], desc: 'Fragile, frappe de loin', cost: 14, hp: 43, dmg: 11.5, per: 1.2, range: 10, spd: 4.7, pop: 1, train: 1.6, r: .55, splash: 0 },
  { role: 'Lourd', names: ['Mammouth', 'Char de guerre', 'Éléphant de guerre', 'Chevalier', 'Samouraï à cheval', 'Hussard', 'Char à losange', 'Char d’assaut', 'Hoverchar', 'Marcheur titan'], desc: 'Encaisse et écrase', cost: 40, hp: 285, dmg: 26, per: 1.4, range: [1.6, 1.6, 1.6, 1.6, 1.6, 1.6, 4.5, 5, 5.5, 6], spd: 4.3, pop: 2, train: 3.6, r: 1.25, splash: 0 },
  { role: 'Prêtre', names: ['Chaman', 'Prêtre d’Anubis', 'Augure', 'Évêque', 'Moine guérisseur', 'Savant', 'Infirmière', 'Médecin', 'Nano-prêtre', 'Archonte'], desc: 'Soigne les alliés proches', cost: 22, hp: 58, dmg: 17, per: 1, range: 8, spd: 4.7, pop: 1, train: 2.2, r: .55, splash: 0 },
  { role: 'Siège', names: ['Lance-rocher', 'Bascule à blocs', 'Baliste', 'Catapulte', 'Canon de bronze', 'Canon de campagne', 'Obusier', 'Lance-missiles', 'Canon à plasma', 'Singularité'], desc: 'Triple dégâts aux bases', cost: 52, hp: 110, dmg: 40, per: 3, range: 16, spd: 3.3, pop: 2, train: 4.2, r: 1.2, splash: 2.2 }
];
const TURRETS = [
  { name: 'Tir rapide', names: ['Lance-pierres', 'Arc géant', 'Scorpion', 'Arbalète lourde', 'Arquebuse de rempart', 'Orgue à feu', 'Mitrailleuse', 'Tourelle double', 'Laser', 'Prisme'], desc: 'Cible unique, cadence élevée', cost: 70, dmg: 13, per: .7, range: 15 },
  { name: 'Mortier', names: ['Catapulte à os', 'Jarres de feu', 'Onagre', 'Trébuchet', 'Mortier de bronze', 'Obusier royal', 'Mortier lourd', 'Lance-roquettes', 'Canon ionique', 'Nova'], desc: 'Dégâts de zone, longue portée', cost: 130, dmg: 34, per: 2.6, range: 19, splash: 3.2 },
  { name: 'Entrave', names: ['Totem de boue', 'Statue des sables', 'Tour à filets', 'Tour de poix', 'Tour à fumée', 'Brumisateur', 'Barbelés électriques', 'Tour cryo', 'Champ de stase', 'Puits de gravité'], desc: 'Ralentit les assaillants', cost: 90, dmg: 9, per: 1.2, range: 14, splash: 3.6, slow: 2.2 }
];
const UPS = [
  { name: 'Armes', desc: '+10 % de dégâts des troupes', short: '+10 % dégâts', cost: 80, g: 1.42, max: 15 },
  { name: 'Armures', desc: '+10 % de vie des troupes', short: '+10 % de vie', cost: 80, g: 1.42, max: 15 },
  { name: 'Portée', desc: '+6 % de portée, troupes et tourelles', short: '+6 % de portée', cost: 95, g: 1.5, max: 12 },
  { name: 'Économie', desc: 'Plus d’or chaque seconde', short: '', cost: 60, g: 1.45, max: 15 },
  { name: 'Artillerie', desc: '+16 % de dégâts des tourelles', short: '+16 % tourelles', cost: 70, g: 1.38, max: 25 },
  { name: 'Remparts', desc: '+20 % de vie, base et tourelles', short: '+20 % vie base', cost: 70, g: 1.38, max: 25 },
  { name: 'Dégâts de zone', desc: 'Toutes les attaques éclaboussent autour, explosions +6 % plus larges', short: 'Éclaboussures', cost: 90, g: 1.5, max: 12 },
  { name: 'Vitesse d’attaque', desc: '+7 % de vitesse d’attaque, troupes et tourelles', short: '+7 % cadence', cost: 105, g: 1.52, max: 12 },
  { name: 'Déploiement', desc: 'Troupes déployées 20 % plus vite', short: '+20 % vitesse', cost: 45, g: 1.42, max: 12 }
];
const SPECIALS = ['Pluie de météores', 'Nuée de sauterelles', 'Foudre de Jupiter', 'Volée enflammée', 'Barrage de boulets', 'Bombardement royal', 'Tir de barrage', 'Frappe aérienne', 'Rayon orbital', 'Trou noir'].map(name => ({ name }));
const SP_CD = 70, SP_R = 8.5, SP_DUR = 3.6, SP_COST = 60;
const SUDDEN = 25;
const SAVE = [.42, .5, .55]; // part du revenu que les bots gardent pour l'âge suivant
const BOTGOLD = [.75, 1.2, 1.3]; // revenu des bots : facile, normal, difficile
const MINE_K = [1, .75, .55, .4, .3, .25, .2, .2, .2]; // rendement de la 1re, 2e, 3e mine…
const CATCH = .12, CATCH_MAX = .48; // remise sur l'âge suivant par âge de retard
const RETARGET = 6; // distance à laquelle un tir se reporte sur un voisin quand sa cible vient de tomber
const BOUNTY = 1; // part du prix d'une troupe gagnée par celui qui l'abat
const SLOTS = 4, BASE_R = 8.4, TUR_R = 1.5, TUR_MAX = 6, QMAX = 8;
const BT = 60000; // identifiants de cible des bâtiments
const POPCAP = [0, 0, 30, 28, 26, 24, 22, 20, 18];

const hyp = (x, z) => Math.sqrt(x * x + z * z);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

/* ---------- Carte ---------- */
const makeMap = root.GameMap.makeMap;

/* ---------- Formules partagées avec l'interface ---------- */
const F = {
  unitCost: (p, t) => Math.round(UNITS[t].cost * COST[p.age]),
  unitHp: (p, t, age = p.age) => UNITS[t].hp * STAT[age] * (1 + .1 * p.up[1]),
  unitDmg: (p, t, age = p.age) => UNITS[t].dmg * STAT[age] * (1 + .1 * p.up[0]),
  unitRange: (p, t, age = p.age) => { const r = UNITS[t].range; return (r.length ? r[age] : r) * (1 + .06 * p.up[2]); },
  // part des dégâts qui touche aussi les voisins, et rayon de l'éclaboussure
  splashR: (p, base) => p.up[6] || base ? (base || 1.5) * (1 + .06 * p.up[6]) : 0,
  splashK: (p, base) => (base ? .6 : 0) + .05 * p.up[6],
  rate: p => 1 + .07 * p.up[7],
  train: (p, t) => UNITS[t].train / (1 + .2 * p.up[8]),
  upCost: (p, k) => Math.round(UPS[k].cost * Math.pow(UPS[k].g, p.up[k])),
  turCost: (p, t) => Math.round(TURRETS[t].cost * COST[p.age]),
  turUpCost: (p, tu) => Math.round(TURRETS[tu.type].cost * COST[p.age] * .8 * Math.pow(1.5, tu.lvl - 1)),
  turHp: (p, tu) => 420 * STAT[p.age] * (1 + .25 * (tu.lvl - 1)) * (1 + .2 * p.up[5]),
  turDmg: (p, tu) => TURRETS[tu.type].dmg * STAT[p.age] * (1 + .25 * (tu.lvl - 1)) * (1 + .16 * p.up[4]),
  turRange: (p, tu) => TURRETS[tu.type].range * (1 + .06 * p.up[2]),
  baseHp: p => 9000 * STAT[p.age] * (1 + .2 * p.up[5]),
  passive: p => (5 + .85 * p.up[3]) * INC[p.age],
  // une mine rapporte selon l'âge de son propriétaire ; chaque mine de plus rapporte moins que la précédente
  mine: (p, k, tick, n) => (k ? 3 : 3.2 + n * .25 + .1 * tick / TPS / 60) * INC[p.age],
  mines(s, o) { let v = 0, j = 0; s.mines.forEach((z, k) => { if (z.owner === o) v += F.mine(s.players[o], k, s.tick, s.players.length) * MINE_K[j++]; }); return v; },
  siegeBonus: tick => { const M = tick / TPS / 60, m = Math.max(0, M - 17); return M < 9 ? .5 + M / 18 : 1 + .45 * m + .16 * m * m; }, // remparts neufs en début de partie, usés après 17 min
  cap: P => POPCAP[Math.max(2, P.reduce((c, p) => c + (p.alive ? 1 : 0), 0))], // la limite de troupes grandit quand des joueurs tombent
  spCost: p => Math.round(SP_COST * COST[p.age]),
  // rattrapage : un âge coûte moins cher à qui est distancé par le joueur le plus avancé
  late: p => Math.min(CATCH_MAX, CATCH * (p.back || 0)),
  ageCost: p => Math.round(AGECOST[p.age] * (1 - F.late(p))),
  // revenu total d'un joueur, zone et partage d'alliance compris
  income(s, i) {
    const p = s.players[i]; if (!p.alive) return 0;
    const a = p.ally, v = F.mines(s, i); // deux alliés mettent leurs mines en commun
    return F.passive(p) + (a >= 0 && s.players[a].alive ? (v + F.mines(s, a)) / 2 : v);
  }
};

/* ---------- Simulation ---------- */
function newPlayer(slot) {
  return { bot: !!slot.bot, diff: slot.diff ?? 1, alive: true, age: 0, gold: 120, hpF: 1, up: UPS.map(() => 0), ally: -1, props: 0, propT: [], spCd: 40, ack: 0, rally: { k: 0, x: 0, z: 0 }, queue: [], qp: 0, tur: [{ type: 0, lvl: 1, hpF: 1, cd: 1, shot: 0, tgt: 0 }, null, null, null], kills: 0, lastHit: -99, shot: 0, tgt: 0, cd: 0, bt: Math.random() * 1.5, style: Math.random() };
}
class Sim {
  constructor(n, slots) {
    this.n = n; this.map = makeMap(n); this.tick = 0; this.winner = -1;
    this.players = slots.map(newPlayer); this.units = []; this.byId = new Map(); this.nextId = 1;
    this.mines = this.map.mines.map(m => ({ owner: m.base, cap: m.base, prog: m.base < 0 ? 0 : 100, contested: false }));
    this.hits = []; this.lost = new Map(); this.specials = []; this.events = []; this.eseq = 0; this.cap = POPCAP[n]; this.w = { x: 0, z: 0 }; this.c = { x: 0, z: 0 };
  }
  ev(...a) { this.events.push([++this.eseq, ...a]); if (this.events.length > 9) this.events.shift(); }
  hostile(a, b) { return a !== b && this.players[a].ally !== b; }
  pop(i) { let c = 0; for (const u of this.units) if (u.o === i) c += UNITS[u.t].pop; for (const q of this.players[i].queue) c += UNITS[q].pop; return c; }
  aliveCount() { return this.players.reduce((c, p) => c + p.alive, 0); }

  cmd(i, c) {
    const p = this.players[i]; if (!p || !p.alive || this.winner >= 0 || !Array.isArray(c)) return false;
    const int = (v, m) => Number.isInteger(v) && v >= 0 && v < m, num = v => Number.isFinite(v) ? v : 0; // « +v » lèverait une erreur sur certains objets
    const pay = g => p.gold >= g && (p.gold -= g, true);
    switch (c[0]) {
      case 't': { const t = c[1]; if (!int(t, 5) || p.queue.length >= QMAX || this.pop(i) + UNITS[t].pop > this.cap || !pay(F.unitCost(p, t))) return false; p.queue.push(t); return true; }
      case 'q': { const k = c[1]; if (!int(k, p.queue.length)) return false; p.gold += F.unitCost(p, p.queue[k]); p.queue.splice(k, 1); if (!k) p.qp = 0; return true; }
      case 'u': { const k = c[1]; if (!int(k, UPS.length) || p.up[k] >= UPS[k].max || !pay(F.upCost(p, k))) return false; p.up[k]++; return true; }
      case 'b': { const [, s, t] = c; if (!int(s, SLOTS) || !int(t, 3) || p.tur[s] || !pay(F.turCost(p, t))) return false; p.tur[s] = { type: t, lvl: 1, hpF: 1, cd: 1, shot: 0, tgt: 0 }; return true; }
      case 'v': { const tu = int(c[1], SLOTS) && p.tur[c[1]]; if (!tu || tu.lvl >= TUR_MAX || !pay(F.turUpCost(p, tu))) return false; tu.lvl++; tu.hpF = Math.min(1, tu.hpF + .35); return true; }
      case 'x': { const tu = int(c[1], SLOTS) && p.tur[c[1]]; if (!tu) return false; p.gold += F.turCost(p, tu.type) * .5 * tu.hpF; p.tur[c[1]] = null; return true; }
      case 'a': { if (p.age >= LAST || !pay(F.ageCost(p))) return false; p.age++; p.hpF = Math.min(1, p.hpF + .15); this.ev('age', i, p.age); return true; }
      case 'o': {
        let [, k, x, z, ids, f] = c; if (!int(k, 4)) return false;
        x = num(x); z = num(z); if (k === 1 && !int(x, this.map.mines.length)) return false;
        if (k === 2) { if (!int(x, this.n) || x === i || !this.players[x].alive) return false; if (p.ally === x) this.breakAlly(i); }
        const r = hyp(x, z), M = this.map.R - 9; if (k === 3) { if (r > M) { x *= M / r; z *= M / r; } const f = this.map.free(x, z); x = f.x; z = f.z; }
        const o = { k, x, z, f: 0 }; let set = null;
        if (k === 3 && Number.isInteger(f)) { const v = this.byId.get(f); if (v && this.hostile(i, v.o)) o.f = f; } // troupe ennemie désignée : on la poursuit
        if (Array.isArray(ids) && ids.length) set = new Set(ids.slice(0, 60)); else p.rally = o;
        for (const u of this.units) if (u.o === i && (!set || set.has(u.id))) { u.ord = o; u.tgt = 0; }
        return true;
      }
      case 's': { if (!Number.isFinite(c[1]) || !Number.isFinite(c[2]) || p.spCd > 0 || !pay(F.spCost(p))) return false; const L = this.map.R * 2, x = clamp(c[1], -L, L), z = clamp(c[2], -L, L); p.spCd = SP_CD; this.specials.push({ o: i, age: p.age, x, z, t: -1, n: 0 }); this.ev('sp', i, p.age, Math.round(x * 10) / 10, Math.round(z * 10) / 10); return true; }
      case 'p': {
        const j = c[1]; if (!int(j, this.n) || j === i || p.ally >= 0 || !this.players[j].alive || this.aliveCount() < 3) return false;
        const q = this.players[j];
        if (q.props >> i & 1 && q.ally < 0) { p.ally = j; q.ally = i; p.props = q.props = 0; for (const o of this.players) { o.props &= ~(1 << i | 1 << j); } this.ev('ally', i, j); }
        else { p.props |= 1 << j; p.propT[j] = this.tick + 25 * TPS; this.ev('prop', i, j); }
        return true;
      }
      case 'r': { const j = c[1]; if (!int(j, this.n)) return false; this.players[j].props &= ~(1 << i); p.props &= ~(1 << j); return true; }
      case 'k': if (p.ally < 0) return false; this.breakAlly(i); return true;
    }
    return false;
  }
  breakAlly(i, quiet) { const p = this.players[i], j = p.ally; if (j < 0) return; p.ally = -1; this.players[j].ally = -1; this.ev(quiet ? 'end' : 'betray', i, j); }

  spawn(i, t) {
    const p = this.players[i], b = this.map.bases[i], s = (Math.random() - .5) * 3;
    while (this.byId.has(this.nextId)) this.nextId = this.nextId % 59998 + 1;
    const u = { id: this.nextId, o: i, t, age: p.age, hpF: 1, x: b.x + Math.cos(b.inward) * 10 - Math.sin(b.inward) * s, z: b.z + Math.sin(b.inward) * 10 + Math.cos(b.inward) * s, ord: p.rally, tgt: 0, cd: .3, shot: 0, mv: 0, slow: 0, calm: true, dead: false, dx: 0, dz: 0, px: undefined, pz: undefined, st: 0, sAt: -9 };
    this.nextId = this.nextId % 59998 + 1; this.units.push(u); this.byId.set(u.id, u); return u;
  }
  // cible -> position, rayon
  loc(id) {
    if (!id) return null;
    if (id < BT) { const u = this.byId.get(id); return u ? { x: u.x, z: u.z, r: UNITS[u.t].r, o: u.o, u, base: false, tu: null, s: 0 } : null; }
    const o = id - BT >> 3, s = id - BT & 7, p = this.players[o]; if (!p || !p.alive) return null; const b = this.map.bases[o];
    if (s === 7) return { x: b.x, z: b.z, r: BASE_R, o, u: null, base: true, tu: null, s: 0 };
    const tu = p.tur[s]; return tu ? { x: b.slots[s].x, z: b.slots[s].z, r: TUR_R, o, u: null, base: false, tu, s } : null;
  }
  hurt(id, dmg, by) {
    const L = this.loc(id); if (!L || !this.hostile(by, L.o)) return;
    const A = this.players[by], V = this.players[L.o];
    if (L.u) {
      const u = L.u; u.hpF -= dmg / F.unitHp(V, u.t, u.age);
      if (u.hpF <= 0 && !u.dead) { u.dead = true; this.lost.set(u.id, { x: u.x, z: u.z, t: this.tick }); const g = Math.round(UNITS[u.t].cost * COST[u.age] * BOUNTY); A.gold += g; A.kills++; this.byId.delete(u.id); this.ev('kill', by, Math.round(u.x), Math.round(u.z), g); }
    } else if (L.tu) {
      V.lastHit = this.tick; L.tu.hpF -= dmg * F.siegeBonus(this.tick) / F.turHp(V, L.tu);
      if (L.tu.hpF <= 0) { const g = Math.round(F.turCost(V, L.tu.type) * .6); A.gold += g; V.tur[L.s] = null; this.ev('tur', by, Math.round(L.x), Math.round(L.z), g); }
    } else {
      V.lastHit = this.tick; const f = Math.min(V.hpF, dmg * F.siegeBonus(this.tick) / F.baseHp(V)); V.hpF -= f;
      const loot = Math.min(V.gold, V.gold * f * .5); V.gold -= loot; A.gold += loot + f * 400 * COST[V.age];
      if (V.hpF <= 1e-6) this.destroy(L.o, by);
    }
  }
  destroy(v, by) {
    const V = this.players[v], A = this.players[by]; V.alive = false; V.hpF = 0;
    const g = Math.round(300 * COST[V.age] + V.gold * .6); A.gold += g; V.gold = 0; V.queue = []; V.tur = [null, null, null, null]; V.props = 0;
    for (const p of this.players) p.props &= ~(1 << v);
    let a = 0, b = 1, ks = UPS.map((_, k) => k).filter(k => A.up[k] < UPS[k].max);
    a = ks.length ? ks[Math.random() * ks.length | 0] : 0; ks = ks.filter(k => k !== a); b = ks.length ? ks[Math.random() * ks.length | 0] : a;
    A.up[a] = Math.min(UPS[a].max, A.up[a] + 1); if (b !== a) A.up[b]++;
    if (V.ally >= 0) this.breakAlly(v, true);
    for (const z of this.mines) if (z.owner === v || z.cap === v) { z.owner = z.cap = -1; z.prog = 0; }
    for (const u of this.units) if (u.o === v) { u.dead = true; this.byId.delete(u.id); }
    this.ev('dead', v, by, g, a, b);
    const alive = this.players.map((p, i) => p.alive ? i : -1).filter(i => i >= 0);
    if (alive.length === 2 && this.players[alive[0]].ally >= 0) this.breakAlly(alive[0], true);
    if (alive.length === 1) { this.winner = alive[0]; this.ev('win', alive[0]); }
  }
  splash(x, z, r, dmg, by, slow, bMul, skip) {
    for (const u of this.units) if (!u.dead && u.id !== skip && this.hostile(by, u.o)) {
      const d = hyp(u.x - x, u.z - z) - UNITS[u.t].r; if (d < r) { if (slow) u.slow = slow; this.hurt(u.id, dmg * (1 - .4 * Math.max(0, d) / r), by); }
    }
    if (bMul) for (let o = 0; o < this.n; o++) if (this.players[o].alive && this.hostile(by, o)) {
      const b = this.map.bases[o]; if (hyp(b.x - x, b.z - z) > BASE_R + r + 2) continue;
      for (let s = 0; s < SLOTS; s++) if (this.players[o].tur[s] && hyp(b.slots[s].x - x, b.slots[s].z - z) < r + TUR_R) this.hurt(BT + o * 8 + s, dmg * bMul, by);
      if (hyp(b.x - x, b.z - z) < BASE_R + r * .5) this.hurt(BT + o * 8 + 7, dmg * bMul, by);
    }
  }
  shoot(from, T, id, o) { // o: dmg, by, speed, splash, slow, bMul
    const d = Math.max(0, hyp(T.x - from.x, T.z - from.z) - (T.base ? BASE_R : 0)), t = o.speed ? d / o.speed : 0;
    this.hits.push({ at: this.tick + Math.round(t * TPS), id, x: T.x, z: T.z, ...o });
  }
  land(h) {
    let L = this.loc(h.id);
    if (!L) { // cible déjà tombée : le tir continue sur l'ennemi le plus proche, ou sur la base derrière la tourelle détruite
      if (h.id >= BT) { h.id |= 7; } else {
        const g = this.lost.get(h.id); if (g) { h.x = g.x; h.z = g.z; } let bd = RETARGET; h.id = 0;
        for (const v of this.units) if (!v.dead && this.hostile(h.by, v.o)) { const d = hyp(v.x - h.x, v.z - h.z) - UNITS[v.t].r; if (d < bd) { bd = d; h.id = v.id; } }
      }
      L = this.loc(h.id);
    }
    const x = L ? L.x : h.x, z = L ? L.z : h.z;
    if (L) { if (L.u && h.slow) L.u.slow = h.slow; this.hurt(h.id, h.dmg * (L.u ? 1 : h.bMul), h.by); }
    if (h.splash) this.splash(x, z, h.splash, h.dmg * h.sk, h.by, h.slow, 0, h.id);
  }
  // centre de l'ordre (this.c) et place de l'unité dans la formation (renvoyée)
  dest(u) {
    const b = this.map.bases[u.o], k = u.ord.k; let x, z;
    if (k === 0) { x = b.x + Math.cos(b.inward) * 15; z = b.z + Math.sin(b.inward) * 15; }
    else if (k === 1) { const m = this.map.mines[u.ord.x]; x = m.x; z = m.z; }
    else if (k === 2) { const e = this.map.bases[u.ord.x]; if (!this.players[u.ord.x].alive) { u.ord = { k: 1, x: 0, z: 0 }; return this.dest(u); } this.c.x = this.w.x = e.x; this.c.z = this.w.z = e.z; return this.w; }
    else { x = u.ord.x; z = u.ord.z; }
    this.c.x = x; this.c.z = z; const g = u.id * 2.39996, rr = 1.45 * Math.sqrt(u.id % 26 + .5) * (k === 1 ? 1.35 : 1.1);
    if (u.t === PRIEST || u.t === SIEGE) { const d = hyp(b.x - x, b.z - z) || 1, f = Math.min(1, 5 / d); x += (b.x - x) * f; z += (b.z - z) * f; }
    this.w.x = x + Math.cos(g) * rr; this.w.z = z + Math.sin(g) * rr; return this.w;
  }
  // troupes d'un même ordre : elles partagent l'itinéraire et règlent leur allure les unes sur les autres
  group(u) {
    if (!this.groups) this.groups = new Map(); const key = u.o + '|' + this.map.idx(this.c.x, this.c.z); let g = this.groups.get(key);
    // en ligne (« serveur »), un joueur a 12 itinéraires d'avance, puis 4 par seconde : personne n'y arrive en jouant, et le serveur n'est jamais débordé
    if (!g) { const p = this.players[u.o]; if (this.serveur && !p.bot) { const r = Math.max(p.route || 0, this.tick - 60) + 5; if (r > this.tick) return null; p.route = r; } g = { key, D: this.map.field(this.c.x, this.c.z), s: 0, c: 0, avg: null, idle: 0 }; this.groups.set(key, g); } return g;
  }
  // met dans w le prochain point de l'itinéraire, et renvoie l'allure
  suivre(u, w) {
    const g = this.group(u); if (!g) return 1;
    const left = this.map.flow(g.D, u.x, u.z, w); g.s += left; g.c++; return g.avg === null || !u.calm ? 1 : left < g.avg - 5 ? .68 : left > g.avg + 4 ? 1.22 : 1;
  }
  pick(u) {
    const p = this.players[u.o], rng = F.unitRange(p, u.t, u.age); let best = 0, bs = 1e9, nh = 1e9;
    for (const v of this.units) if (!v.dead && this.hostile(u.o, v.o)) { const d = hyp(v.x - u.x, v.z - u.z); if (d < nh) nh = d; }
    for (let i = 0; i < this.n; i++) if (this.players[i].alive && this.hostile(u.o, i)) nh = Math.min(nh, hyp(this.map.bases[i].x - u.x, this.map.bases[i].z - u.z) - 8);
    u.calm = nh > 26;
    if (u.t === PRIEST) {
      for (const v of this.units) if (v !== u && !v.dead && !this.hostile(u.o, v.o) && v.hpF < .985) { const d = hyp(v.x - u.x, v.z - u.z); if (d < rng + 5) { const s = v.hpF * 10 + d * .3; if (s < bs) { bs = s; best = v.id; } } }
      return best;
    }
    const see = Math.max(9, rng + 3), F0 = u.ord.f ? this.byId.get(u.ord.f) : null; if (F0 && !F0.dead && this.hostile(u.o, F0.o) && hyp(F0.x - u.x, F0.z - u.z) < see + 3) return F0.id;
    const D = this.dest(u), leash = u.ord.k === 0 ? 24 : u.ord.k === 1 ? 20 : u.ord.k === 3 ? 15 : 1e9, dx = D.x, dz = D.z;
    if (u.t !== SIEGE || u.ord.k !== 2) for (const v of this.units) if (!v.dead && this.hostile(u.o, v.o)) {
      const d = hyp(v.x - u.x, v.z - u.z); if (d > see || d > rng + 1.5 && hyp(v.x - dx, v.z - dz) > leash) continue;
      const s = d + (v.id === u.tgt ? -1.5 : 0); if (s < bs) { bs = s; best = v.id; }
    }
    if (best) return best;
    for (let o = 0; o < this.n; o++) if (this.players[o].alive && this.hostile(u.o, o)) {
      const b = this.map.bases[o]; if (u.ord.k === 2 ? u.ord.x !== o : !(u.ord.k === 3 && hyp(b.x - u.ord.x, b.z - u.ord.z) < 16)) continue;
      for (let s = 0; s < SLOTS; s++) if (this.players[o].tur[s]) { const d = hyp(b.slots[s].x - u.x, b.slots[s].z - u.z); if (d < see + 2 && d < bs) { bs = d; best = BT + o * 8 + s; } }
      if (!best || bs > rng + 5) { const d = hyp(b.x - u.x, b.z - u.z) - BASE_R; if (d < see && d < bs) { bs = d; best = BT + o * 8 + 7; } }
    }
    return best;
  }
  step() {
    this.tick++; const T = this.tick, P = this.players;
    if (this.winner >= 0) return;
    this.cap = F.cap(P); { let top = 0; for (const p of P) if (p.alive && p.age > top) top = p.age; for (const p of P) p.back = Math.max(0, top - p.age); }
    // économie, production, défenses
    for (let i = 0; i < this.n; i++) {
      const p = P[i]; if (!p.alive) continue;
      p.gold = Math.min(9999999, p.gold + F.income(this, i) * (p.bot ? BOTGOLD[p.diff] : 1) * DT); p.spCd = Math.max(0, p.spCd - DT);
      if (T - p.lastHit > 8 * TPS) { p.hpF = Math.min(1, p.hpF + .0012 * DT); for (const t of p.tur) if (t) t.hpF = Math.min(1, t.hpF + .02 * DT); }
      for (let j = 0; j < this.n; j++) if (p.props >> j & 1 && T > p.propT[j]) p.props &= ~(1 << j);
      if (p.queue.length) { p.qp += DT / F.train(p, p.queue[0]); if (p.qp >= 1) { this.spawn(i, p.queue.shift()); p.qp = 0; } }
      const b = this.map.bases[i];
      for (let s = 0; s <= SLOTS; s++) {
        const tu = s < SLOTS ? p.tur[s] : p; if (!tu) continue; if ((tu.cd -= DT) > 0) continue;
        const pos = s < SLOTS ? b.slots[s] : b, def = s < SLOTS ? TURRETS[tu.type] : null, rng = def ? F.turRange(p, tu) : 16.5;
        let best = null, bd = rng; for (const u of this.units) if (!u.dead && this.hostile(i, u.o)) { let d = hyp(u.x - pos.x, u.z - pos.z) - UNITS[u.t].r; if (def && def.slow && u.slow > .5) d += 5; if (d < bd) { bd = d; best = u; } }
        if (!best) { tu.tgt = 0; tu.cd = .2; continue; }
        tu.tgt = best.id; tu.shot = tu.shot + 1 & 3; tu.cd = (def ? def.per : 1) / F.rate(p);
        this.shoot(pos, best, best.id, { dmg: (def ? F.turDmg(p, tu) : 18 * STAT[p.age]) / Math.sqrt(F.siegeBonus(T)), by: i, speed: def && def.splash ? 22 : 38, splash: F.splashR(p, def ? def.splash : 1.8), sk: F.splashK(p, def ? def.splash : 1.8), slow: def ? def.slow : 0, bMul: 1 });
      }
    }
    // tirs en vol, pouvoirs
    if (this.hits.length) { const now = this.hits.filter(h => h.at <= T); this.hits = this.hits.filter(h => h.at > T); for (const h of now) this.land(h); }
    for (const s of this.specials) { s.t += DT; if (s.t > 0 && s.t > s.n * SP_DUR / 9) { s.n++; this.splash(s.x, s.z, SP_R, 17 * STAT[s.age] * (1 + .05 * P[s.o].up[0]), s.o, .7, 1.6); } }
    this.specials = this.specials.filter(s => s.n < 9);
    if (this.winner >= 0) return;
    // unités
    const U = this.units, w = { x: 0, z: 0 };
    if (T % 10 === 0) for (const u of U) { const o = u.ord; if (!o.f || o.at === T) continue; o.at = T; const v = this.byId.get(o.f); if (v && !v.dead) { o.x = v.x; o.z = v.z; } else o.f = 0; }
    if (T % 200 === 0) for (const [k, g] of this.lost) if (T - g.t > 200) this.lost.delete(k);
    for (const u of U) {
      if (u.dead) continue;
      const p = P[u.o], d = UNITS[u.t], rng = F.unitRange(p, u.t, u.age); u.cd -= DT; u.slow = Math.max(0, u.slow - DT);
      if ((T + u.id) % 5 === 0 || (u.tgt && !this.loc(u.tgt))) u.tgt = this.pick(u);
      const L = this.loc(u.tgt); let gx, gz, go = false, stop = .6;
      if (L) {
        const dist = hyp(L.x - u.x, L.z - u.z) - L.r - d.r;
        if (dist <= rng) {
          if (u.cd <= 0) {
            u.cd = d.per / F.rate(p); u.shot = u.shot + 1 & 3; u.st = u.tgt; u.sAt = T;
            if (u.t === PRIEST) { for (const v of U) if (!v.dead && !this.hostile(u.o, v.o) && hyp(v.x - L.x, v.z - L.z) < 2.6) v.hpF = Math.min(1, v.hpF + F.unitDmg(p, PRIEST, u.age) * (v === L.u ? 1 : .4) / F.unitHp(P[v.o], v.t, v.age)); }
            else { const sp = d.splash || (u.t === HEAVY && u.age > 5 ? 1.5 : 0); this.shoot(u, L, u.tgt, { dmg: F.unitDmg(p, u.t, u.age), by: u.o, speed: rng > 4 ? (u.t === SIEGE ? 20 : 38) : 0, splash: F.splashR(p, sp), sk: F.splashK(p, sp), bMul: u.t === SIEGE ? 3 : u.t === RANGED ? .35 : .55 }); }
          }
        } else { gx = L.x; gz = L.z; go = true; }
      } else { const D = this.dest(u); gx = D.x; gz = D.z; stop = 1; go = hyp(gx - u.x, gz - u.z) > (u.mv ? stop : 2.2); }
      u.mv = 0;
      if (go) {
        // vue dégagée : tout droit ; sinon on suit le champ d'itinéraire vers l'ordre
        const map = this.map, dl0 = hyp(gx - u.x, gz - u.z); let pace = 1; w.x = gx; w.z = gz;
        if (!L && u.ord.k !== 2) { this.dest(u); const cd = hyp(this.c.x - u.x, this.c.z - u.z); if (cd > 26 || !map.clear(u.x, u.z, gx, gz)) pace = this.suivre(u, w); }
        else if (dl0 > 16 && (u.ord.k === 2 && !L || !map.clear(u.x, u.z, gx, gz))) { this.dest(u); pace = this.suivre(u, w); }
        let dx = w.x - u.x, dz = w.z - u.z; const dl = hyp(dx, dz);
        if (dl > .05) {
          dx /= dl; dz /= dl;
          for (let i = 0; i < this.n; i++) if (P[i].alive) { const b = map.bases[i], bx = b.x - u.x, bz = b.z - u.z, bd = hyp(bx, bz); if (bd < BASE_R + 4 && !(L && L.o === i)) { const f = dx * bx / bd + dz * bz / bd; if (f > .2) { const sgn = dx * bz - dz * bx > 0 ? 1 : -1; dx = bz / bd * sgn; dz = -bx / bd * sgn; } } }
          // virage progressif
          const tr = d.r > 1 ? .22 : .38; u.dx = (u.dx || dx) + (dx - (u.dx || dx)) * tr; u.dz = (u.dz || dz) + (dz - (u.dz || dz)) * tr; const nl = hyp(u.dx, u.dz) || 1; dx = u.dx / nl; dz = u.dz / nl;
          const c = map.costAt(u.x, u.z), v = d.spd * pace * (u.slow > 0 ? .5 : 1) * (u.calm ? 1.5 : 1) * (c && c < 1 ? 1.2 : c > 1.5 ? .72 : 1), st = Math.min(dl0, v * DT);
          const nx = u.x + dx * st, nz = u.z + dz * st;
          if (map.costAt(nx, nz) || !map.costAt(u.x, u.z)) { u.x = nx; u.z = nz; } else if (map.costAt(nx, u.z)) u.x = nx; else if (map.costAt(u.x, nz)) u.z = nz;
          u.mv = 1;
        }
      } else u.dx = u.dz = 0;
    }
    if (this.groups) for (const g of this.groups.values()) { g.avg = g.c ? g.s / g.c : null; g.idle = g.c ? 0 : g.idle + 1; g.s = g.c = 0; if (g.idle > 100) this.groups.delete(g.key); }
    for (let i = 0; i < U.length; i++) {
      const a = U[i]; if (a.dead) continue; const ra = UNITS[a.t].r;
      for (let j = i + 1; j < U.length; j++) {
        const b = U[j]; if (b.dead) continue; const dx = b.x - a.x, m = ra + UNITS[b.t].r; if (dx > m || dx < -m) continue; const dz = b.z - a.z, d2 = dx * dx + dz * dz;
        if (d2 < m * m) { const d = Math.sqrt(d2) || .01, wa = UNITS[b.t].pop / (UNITS[a.t].pop + UNITS[b.t].pop), k = (m - d) / d * .35, ox = d2 ? dx : .01, oz = d2 ? dz : .006; a.x -= ox * k * wa; a.z -= oz * k * wa; b.x += ox * k * (1 - wa); b.z += oz * k * (1 - wa); }
      }
      for (let k = 0; k < this.n; k++) if (P[k].alive) { const b = this.map.bases[k], dx = a.x - b.x, dz = a.z - b.z, d = hyp(dx, dz) || 1, m = BASE_R + ra; if (d < m) { a.x = b.x + dx / d * m; a.z = b.z + dz / d * m; } }
      if (!this.map.costAt(a.x, a.z)) { const px = a.px, pz = a.pz; if (px !== undefined && this.map.costAt(px, pz)) { a.x = px; a.z = pz; } else { const f = this.map.free(a.x, a.z); a.x += (f.x - a.x) * .3; a.z += (f.z - a.z) * .3; } } a.px = a.x; a.pz = a.z;
    }
    this.units = U.filter(u => !u.dead);
    this.stepMines();
    // mort subite : après 25 min, seul le camp qui tient le plus de mines est épargné ; à égalité, chacun s'use deux fois moins vite
    const late = T / TPS / 60 - SUDDEN;
    if (late > 0) {
      const cnt = P.map((p, i) => p.alive ? this.mines.reduce((c, z) => c + (z.owner >= 0 && !this.hostile(i, z.owner)), 0) : -1), max = Math.max(...cnt), top = cnt.indexOf(max), tie = max < 1 || cnt.some((c, i) => c === max && this.hostile(i, top));
      for (let i = 0; i < this.n && this.winner < 0; i++) { const p = P[i]; if (!p.alive || cnt[i] === max && !tie) continue; p.lastHit = T; p.hpF -= .0016 * (1 + late) * DT * (cnt[i] === max ? .5 : 1); if (p.hpF <= .01) { if (!tie) this.destroy(i, top); else p.hpF = .01; } }
      // dernier recours : égalité sans fin, le camp qui a le moins combattu tombe toutes les 10 s
      if (late > 6 && tie && this.winner < 0 && T % (10 * TPS) === 0) { const L = P.map((p, i) => i).filter(i => P[i].alive).sort((a, b) => P[a].kills - P[b].kills); if (P[L[0]].hpF <= .011) this.destroy(L[0], L[L.length - 1]); }
    }
    for (let i = 0; i < this.n; i++) { const p = P[i]; if (p.alive && p.bot && (p.bt -= DT) <= 0) { p.bt = [2.6, 1.4, .7][p.diff]; this.think(i); } }
  }
  stepMines() { for (let k = 0; k < this.mines.length; k++) this.stepMine(k); }
  stepMine(k) {
    const z = this.mines[k], m = this.map.mines[k], c = new Array(this.n).fill(0); let tot = 0;
    for (const u of this.units) if (hyp(u.x - m.x, u.z - m.z) < m.r) { c[u.o] += UNITS[u.t].pop; tot++; }
    let top = -1; for (let i = 0; i < this.n; i++) if (c[i] && (top < 0 || c[i] > c[top])) top = i;
    z.contested = false; if (top < 0) { if (z.owner < 0) z.prog = Math.max(0, z.prog - 5 * DT); else z.prog = Math.min(100, z.prog + 5 * DT); return; }
    for (let i = 0; i < this.n; i++) if (c[i] && this.hostile(i, top)) { z.contested = true; return; }
    const rate = (10 + Math.min(10, tot) * 1.5) * DT * (m.base === top ? 1.6 : 1); // on reprend plus vite sa propre mine
    if (z.owner >= 0) { if (!this.hostile(top, z.owner)) z.prog = Math.min(100, z.prog + rate); else { z.prog -= rate; if (z.prog <= 0) { this.ev('lost', z.owner, top, k); z.owner = -1; z.prog = 0; z.cap = top; } } }
    else { if (z.cap !== top && (z.cap < 0 || !P2(this, z.cap, top))) { z.prog = Math.max(0, z.prog - rate); if (!z.prog) z.cap = top; } else { z.prog += rate; if (z.prog >= 100) { z.prog = 100; z.owner = z.cap; this.ev('zone', z.owner, k); } } }
  }

  /* ---------- Bots ---------- */
  power(i) { const p = this.players[i]; let s = 0; for (const u of this.units) if (u.o === i) s += UNITS[u.t].cost * Math.pow(STAT[u.age], 1.7) * u.hpF; return s * 1.9 * (1 + .1 * p.up[0]) * (1 + .1 * p.up[1]) * F.rate(p) * (1 + .04 * p.up[6]); }
  // où envoyer les troupes disponibles : la mine la plus utile, et une deuxième pour un petit groupe quand l'armée est grande
  mineGoals(i, home, count) {
    const p = this.players[i], M = this.map.mines, b = this.map.bases[i], pw = u => UNITS[u.t].cost * Math.pow(STAT[u.age], 1.7) * u.hpF;
    if (count < 3) return [i + 1, -1];
    const gp = home.reduce((s, u) => s + pw(u), 0), sc = this.mines.map((z, k) => {
      const m = M[k], ours = z.owner >= 0 && !this.hostile(i, z.owner); let foe = 0; for (const u of this.units) if (this.hostile(i, u.o) && hyp(u.x - m.x, u.z - m.z) < m.r + 9) foe += pw(u);
      const o = z.owner >= 0 ? this.players[z.owner] : null, lead = o && !ours ? Math.max(0, o.age - p.age) * .12 : 0; // on vise d'abord les mines de celui qui mène
      const v = lead + (ours ? foe ? (k === i + 1 ? 2.2 : 1.6) : k ? .2 : .4 : (k === i + 1 ? 1.9 : k ? 1 : 1.25) * Math.min(1, (gp * 1.15 / (foe + 1)) ** 2));
      return v - hyp(m.x - b.x, m.z - b.z) / this.map.RB * .35 + (p.goal === k ? .25 : 0) + (p.style * 7 + k * 2.3) % 1 * .15;
    });
    let a = 0, c = -1; sc.forEach((v, k) => { if (v > sc[a]) a = k; }); p.goal = a;
    if (home.length >= 10) sc.forEach((v, k) => { if (k !== a && v > .45 && (c < 0 || v > sc[c])) c = k; });
    return [a, c];
  }
  think(i) {
    const p = this.players[i], hard = p.diff, R = Math.random; p.sav = (p.sav || 0) + F.income(this, i) * BOTGOLD[hard] * [2.6, 1.4, .7][hard] * SAVE[hard]; const min = this.tick / TPS / 60, b = this.map.bases[i], alive = this.aliveCount();
    const mine = this.units.filter(u => u.o === i), used = this.pop(i), foes = this.players.map((_, j) => j).filter(j => this.players[j].alive && this.hostile(i, j));
    if (!foes.length) return;
    const near = this.units.filter(u => this.hostile(i, u.o) && hyp(u.x - b.x, u.z - b.z) < 36);
    // diplomatie
    if (alive > 2) {
      if (p.ally < 0) { const ask = this.players.findIndex((q, j) => q.alive && q.props >> i & 1 && q.ally < 0); if (ask >= 0) { if (R() < .3) this.cmd(i, R() < .7 ? ['p', ask] : ['r', ask]); } else if (min > 1 && R() < .012) this.cmd(i, ['p', foes[R() * foes.length | 0]]); }
      else if (min > 5 && R() < .002 * (1 + hard)) this.cmd(i, ['k']);
    }
    // dépenses
    const danger = near.length > 0, wantAge = p.age < LAST && !danger, reserve = p.age < LAST ? Math.min(F.ageCost(p), p.sav || 0) * (danger ? .5 : 1) : 0;
    if (wantAge && p.gold >= F.ageCost(p) && this.cmd(i, ['a'])) p.sav = 0;
    for (let g = 0; g < 2 + hard * 2; g++) {
      const free = p.gold - reserve; if (free <= 0) break;
      const tur = p.tur.filter(Boolean).length, r = R(), full = used >= this.cap * .85;
      if (used < 6 || danger && used < this.cap || (r < (full ? .05 : .68))) {
        const cnt = [0, 0, 0, 0, 0]; for (const u of mine) cnt[u.t]++;
        const tot = mine.length + 1, w = [.34 - cnt[0] / tot, .3 - cnt[1] / tot, .2 - cnt[2] / tot, .1 - cnt[3] / tot, (min > 2 ? .12 : -1) - cnt[4] / tot];
        if (!this.cmd(i, ['t', w.indexOf(Math.max(...w))])) this.cmd(i, ['t', R() < .5 ? 0 : 1]);
      } else if (r < .8 && tur < Math.min(4, 1 + min * .7)) { const s = p.tur.findIndex(t => !t); this.cmd(i, ['b', s, tur === 1 ? 1 : tur === 3 ? 2 : 0]); }
      else if (r < .86) { const s = R() * 4 | 0; if (p.tur[s]) this.cmd(i, ['v', s]); }
      else { const eco = p.up[3] < 4 + min * 1.6 && (hard || R() < .5); let k = eco && R() < .6 ? 3 : [0, 1, 0, 1, 2, 4, 5, 6, 7, 7, 8][R() * 11 | 0]; this.cmd(i, ['u', k]); }
    }
    // ordres
    const myP = this.power(i), held = this.players.map((_, j) => this.mines.reduce((c, z) => c + (z.owner === j), 0)), avg = this.players.reduce((c, q) => c + (q.alive ? q.age : 0), 0) / alive, set = (k, x) => { if (p.rally.k !== k || k === 2 && p.rally.x !== x) this.cmd(i, ['o', k, x || 0, 0]); };
    const incoming = near.reduce((s, u) => s + UNITS[u.t].cost, 0);
    if (incoming > 32) set(0);
    else {
      let best = -1, bs = -1e9; const mates = p.ally;
      for (const j of foes) { const q = this.players[j], def = this.power(j) + q.tur.reduce((s, t) => s + (t ? 34 * Math.pow(STAT[q.age], 1.7) * t.lvl ** .6 * 1.6 : 0), 0) + 150 * STAT[q.age]; const c = this.map.bases[j], sc = (q.age - avg) * .12 + (held[j] - 1) * .1 + myP * (.8 + p.style * .5) / def + (1 - q.hpF) * .8 - hyp(c.x - b.x, c.z - b.z) / this.map.RB * .15 + (mates === j ? -9 : 0) + (p.rally.k === 2 && p.rally.x === j ? .45 : 0); if (sc > bs) { bs = sc; best = j; } }
      // on attaque par vagues groupées, les renforts se rassemblent avant de repartir
      const front = mine.filter(u => u.ord.k === 2), lost = front.filter(u => !this.players[u.ord.x].alive || !this.hostile(i, u.ord.x) || front.length < 3 && min < 24), home = mine.filter(u => u.ord.k !== 2), ids = l => l.map(u => u.id);
      const go = bs > (min > 19 ? .6 : .85) || used >= this.cap * .8 && bs > .5 || min > 24;
      const [main, raid] = this.mineGoals(i, home, mine.length); p.rally = { k: 1, x: main, z: 0, f: 0 };
      const wait = home.concat(lost), A = [], B = []; for (const u of wait) { const side = raid >= 0 && u.id % 3 === 0; if (u.ord.k !== 1 || u.ord.x !== (side ? raid : main)) (side ? B : A).push(u); }
      if (A.length) this.cmd(i, ['o', 1, main, 0, ids(A)]); if (B.length) this.cmd(i, ['o', 1, raid, 0, ids(B)]);
      if (go && min > 2 && home.length >= Math.max(5, Math.min(12, this.cap * (front.length ? .25 : .32)))) this.cmd(i, ['o', 2, front.length > 2 && front[0].ord.k === 2 && this.players[front[0].ord.x].alive && this.hostile(i, front[0].ord.x) ? front[0].ord.x : best, 0, ids(home)]);
    }
    // pouvoir spécial
    if (p.spCd <= 0 && p.gold > F.spCost(p) * 2 && R() < .3 + hard * .25) {
      let bu = null, bc = 0; for (const u of this.units) if (this.hostile(i, u.o)) { let c = 0; for (const v of this.units) if (this.hostile(i, v.o) && hyp(u.x - v.x, u.z - v.z) < 7) c += UNITS[v.t].pop; if (c > bc) { bc = c; bu = u; } }
      if (bu && bc >= 6) this.cmd(i, ['s', bu.x, bu.z]);
    }
  }
}
function P2(s, a, b) { return !s.hostile(a, b); }

/* ---------- Instantanés binaires (< 2,2 Ko à 8 joueurs) ---------- */
function encode(s) {
  const buf = new DataView(new ArrayBuffer(24 + s.n * 67 + s.units.length * 11)); let o = 0;
  const u8 = v => buf.setUint8(o++, v), u16 = v => { buf.setUint16(o, v); o += 2; }, i16 = v => { buf.setInt16(o, clamp(Math.round(v * 140), -32767, 32767)); o += 2; };
  u8(4); u8(s.n); buf.setUint32(o, s.tick); o += 4; u8(s.winner & 255); for (const z of s.mines) { u8(z.owner & 255); u8(z.cap & 255); u8(Math.round(z.prog) | (z.contested ? 128 : 0)); }
  for (const p of s.players) {
    u8((p.alive ? 1 : 0) | (p.bot ? 2 : 0) | p.diff << 2 | p.shot << 4); u8(p.age); buf.setFloat32(o, p.gold); o += 4; u16(p.alive ? Math.max(1, Math.round(p.hpF * 65535)) : 0);
    for (const k of p.up) u8(k); u8(p.ally & 255); u8(p.props); u8(Math.ceil(p.spCd)); u16(p.ack); u8(p.rally.k); i16(p.rally.x); i16(p.rally.z);
    u8(p.queue.length); u8(Math.floor(p.qp * 255)); let q = 0; for (let i = 0; i < QMAX; i++) q = q * 8 + (p.queue[i] || 0); u8(q >> 16 & 255); u16(q & 65535);
    u16(p.tgt); u16(Math.min(65535, p.kills));
    for (const t of p.tur) { u8(t ? 1 + t.type | t.lvl << 2 | t.shot << 5 : 0); u8(t ? Math.max(1, Math.round(t.hpF * 255)) : 0); u16(t ? t.tgt : 0); }
  }
  u16(s.units.length);
  for (const u of s.units) { u16(u.id); u8(u.o | u.t << 3); u8(u.age | u.shot << 4 | u.mv << 6 | (u.slow > 0 ? 128 : 0)); i16(u.x); i16(u.z); u8(Math.max(1, Math.round(u.hpF * 255))); u16(s.tick - u.sAt < 3 ? u.st : u.tgt); }
  return new Uint8Array(buf.buffer, 0, o);
}
function decode(bytes) {
  const buf = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); let o = 0;
  const u8 = () => buf.getUint8(o++), idx = () => { const v = u8(); return v === 255 ? -1 : v; }, u16 = () => { o += 2; return buf.getUint16(o - 2); }, i16 = () => { o += 2; return buf.getInt16(o - 2) / 140; };
  if (u8() !== 4) throw Error('version'); const s = { n: u8() }; if (s.n < 2 || s.n > 8) throw Error('joueurs'); s.tick = buf.getUint32(o); o += 4; s.winner = idx(); s.mines = []; for (let k = 0; k <= s.n; k++) { const owner = idx(), cap = idx(), q = u8(); s.mines.push({ owner, cap, prog: q & 127, contested: q > 127 }); } s.players = [];
  for (let i = 0; i < s.n; i++) {
    const f = u8(), p = { alive: !!(f & 1), bot: !!(f & 2), diff: Math.min(2, f >> 2 & 3), shot: f >> 4 & 3, age: Math.min(LAST, u8()) }; p.gold = buf.getFloat32(o); o += 4; p.hpF = u16() / 65535; p.up = []; for (let k = 0; k < UPS.length; k++) p.up.push(u8());
    p.ally = idx(); p.props = u8(); p.spCd = u8(); p.ack = u16(); p.rally = { k: u8(), x: i16(), z: i16() }; const ql = u8(); p.qp = u8() / 255; let q = u8() * 65536 + u16(); p.queue = []; for (let k = QMAX - 1; k >= 0; k--) { p.queue[k] = q % 8; q = Math.floor(q / 8); } p.queue.length = Math.min(QMAX, ql);
    p.tgt = u16(); p.kills = u16(); p.tur = []; for (let k = 0; k < SLOTS; k++) { const t = u8(), h = u8() / 255, g = u16(); p.tur.push(t ? { type: Math.min(2, (t & 3) - 1), lvl: t >> 2 & 7, shot: t >> 5 & 3, hpF: h, tgt: g } : null); }
    s.players.push(p);
  }
  { let top = 0; for (const p of s.players) if (p.alive && p.age > top) top = p.age; for (const p of s.players) p.back = Math.max(0, top - p.age); }
  const n = u16(); s.units = [];
  for (let i = 0; i < n; i++) { const id = u16(), a = u8(), f = u8(); s.units.push({ id, o: a & 7, t: Math.min(4, a >> 3), age: Math.min(LAST, f & 15), shot: f >> 4 & 3, mv: f >> 6 & 1, slow: f >> 7 & 1, x: i16(), z: i16(), hpF: u8() / 255, tgt: u16() }); }
  return s;
}
// reprise par un nouvel hôte ou après rechargement
function restore(v, events) {
  const s = new Sim(v.n, v.players); s.tick = v.tick; s.winner = v.winner; s.mines = v.mines.map(z => ({ ...z }));
  v.players.forEach((q, i) => { const p = s.players[i]; Object.assign(p, { ...q, up: [...q.up], queue: [...q.queue], rally: { ...q.rally }, tur: q.tur.map(t => t && { ...t, cd: 1 }), propT: Array(8).fill(v.tick + 20 * TPS), cd: 1 }); });
  for (const q of v.units) { const u = { ...q, ord: s.players[q.o].rally, cd: .5, slow: 0, calm: true, dead: false, dx: 0, dz: 0, px: undefined, pz: undefined, st: 0, sAt: -9 }; s.units.push(u); s.byId.set(u.id, u); s.nextId = Math.max(s.nextId, u.id % 59998 + 1); }
  if (events && events.length) { s.events = events.slice(); s.eseq = events[events.length - 1][0]; }
  return s;
}
root.GameCore = { SUDDEN, TPS, DT, AGES, LAST, COST, STAT, INC, UNITS, TURRETS, UPS, SPECIALS, SP_CD, SP_R, SP_DUR, SLOTS, BASE_R, TUR_MAX, QMAX, BT, POPCAP, F, Sim, makeMap, encode, decode, restore, hyp, clamp };
})(typeof window !== 'undefined' ? window : globalThis);
