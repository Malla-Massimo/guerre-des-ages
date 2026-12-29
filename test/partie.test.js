import { test } from "node:test";
import assert from "node:assert/strict";
import { Partie, G, DELAIS } from "../partie.js";

const table = (...ids) => ids.map((id) => ({ id, nom: id.toUpperCase() }));
function ami(p, id, t = 0) { const recus = []; const envoyer = (m) => recus.push(m); p.entrer(id, id.toUpperCase(), envoyer, t); return { recus, sortir: (q) => p.sortir(id, envoyer, q), dernier: (t) => recus.findLast((m) => m.t === t), vue: () => G.decode(recus.findLast((m) => m instanceof Uint8Array)), get me() { return this.dernier("debut").me; } }; }
const passer = (p, de, a) => { for (let t = de; t <= a; t += 50) p.avancer(t); return a; };

test("on attend toute la table, puis on part ensemble, avec des bots pour compléter", () => {
  const p = new Partie({ places: "4", joueurs: table("a", "b") }), a = ami(p, "a");
  assert.deepEqual(a.dernier("attente"), { t: "attente", ici: 1, total: 2 });
  const b = ami(p, "b"); assert.equal(a.dernier("debut").n, 4); assert.notEqual(a.me, b.me);
  assert.equal(p.sim.players.filter((x) => x.bot).length, 2);
});
test("un retardataire garde sa base : un bot joue en l'attendant", () => {
  const p = new Partie({ places: "0", joueurs: table("a", "b", "c") }), a = ami(p, "a"); ami(p, "b");
  passer(p, 0, DELAIS.attente); assert.equal(a.dernier("debut").n, 3);
  const i = p.places.findIndex((x) => x.id === "c"); assert.equal(p.sim.players[i].bot, true);
  const c = ami(p, "c", 30_000); assert.equal(c.me, i); assert.equal(p.sim.players[i].bot, false);
});
test("coupure : un bot prend le relais, on retrouve sa place ; tout le monde parti : pause", () => {
  const p = new Partie({ places: "0", joueurs: table("a", "b") }), a = ami(p, "a"), b = ami(p, "b"), i = a.me;
  a.sortir(1000); passer(p, 1000, 5000); assert.equal(p.sim.players[i].bot, false); passer(p, 5050, 11_000); assert.equal(p.sim.players[i].bot, true);
  const a2 = ami(p, "a", 11_000); assert.equal(a2.me, i); assert.equal(p.sim.players[i].bot, false);
  a2.sortir(12_000); b.sortir(12_000); const tick = p.sim.tick; passer(p, 12_000, 20_000); assert.equal(p.sim.tick, tick);
  assert.equal(p.avancer(12_000 + DELAIS.menage + 1), false);
});
test("arriver en cours de partie prend la base d'un bot, ou regarde s'il n'y en a plus", () => {
  const p = new Partie({ places: "3", joueurs: table("a", "b") }); ami(p, "a"); ami(p, "b");
  assert.ok(ami(p, "c", 100).me >= 0); assert.equal(ami(p, "d", 100).me, -1);
});
test("les alliances ne sont envoyées qu'aux deux alliés", () => {
  const p = new Partie({ places: "0", joueurs: table("a", "b", "c") }), a = ami(p, "a"), b = ami(p, "b"), c = ami(p, "c");
  assert.ok(p.ordre("a", ["p", b.me])); passer(p, 0, 200); assert.ok(b.vue().players[a.me].props); assert.ok(!c.vue().players[a.me].props);
  assert.ok(p.ordre("b", ["p", a.me])); passer(p, 200, 400);
  assert.equal(a.vue().players[a.me].ally, b.me); assert.equal(b.vue().players[a.me].ally, b.me); assert.ok(c.vue().players.every((x) => x.ally < 0));
  assert.ok(b.dernier("e").E.some((e) => e[1] === "ally")); assert.ok(!c.recus.some((m) => m.t === "e" && m.E.some((e) => e[1] === "ally" || e[1] === "prop")));
});
test("fin : un classement, une seule fois, puis on rejoue", () => {
  const p = new Partie({ places: "0", joueurs: table("a", "b", "c") }), a = ami(p, "a"), b = ami(p, "b"), c = ami(p, "c"); let t = passer(p, 0, 200);
  const raser = (i) => { p.sim.players[i].alive = false; t = passer(p, t, t + 200); };
  raser(c.me); assert.equal(a.dernier("fin"), undefined); raser(a.me); p.sim.winner = b.me; t = passer(p, t, t + 500);
  assert.deepEqual(a.recus.filter((m) => m.t === "fin"), [{ t: "fin", R: [{ id: "b", rang: 1 }, { id: "a", rang: 2 }, { id: "c", rang: 3 }] }]);
  p.encore("a", t); assert.equal(a.dernier("debut").no, 2); assert.ok(p.sim.winner < 0);
});
test("des ordres absurdes ne cassent rien", () => {
  const p = new Partie({ places: "zut", bots: {}, joueurs: "x" }); ami(p, "a");
  for (const c of [null, 1, [], ["t", -1], ["t", "0"], ["u", 99], ["b", 9, 9], ["o", 2, 99], ["o", 3, "x", {}, [null]], ["s", null, {}], ["p", 50], ["q", 0], ["zzz"]]) p.ordre("a", c);
  passer(p, 0, 2000); assert.ok(p.sim.tick > 30);
});
test("un tir dont la cible vient de tomber se reporte sur l'ennemi voisin", () => {
  const s = new G.Sim(2, [{ bot: false }, { bot: false }]), a = s.spawn(0, 1), b = s.spawn(1, 0), c = s.spawn(1, 0);
  Object.assign(a, { x: 0, z: 0 }); Object.assign(b, { x: 8, z: 0 }); Object.assign(c, { x: 10, z: 0 });
  s.shoot(a, s.loc(b.id), b.id, { dmg: 5, by: 0, speed: 38, splash: 0, sk: 0, bMul: 1 }); s.hurt(b.id, 1e6, 0);
  s.land(s.hits[0]); assert.ok(b.dead && c.hpF < 1);
});
test("une troupe ennemie désignée est poursuivie et visée en priorité, pas une alliée", () => {
  const p = new Partie({ places: "3", joueurs: table("a", "b", "c") }), a = ami(p, "a"); ami(p, "b"); ami(p, "c");
  const s = p.sim, i = a.me, j = (i + 1) % 3, u = s.spawn(i, 1), v = s.spawn(j, 0), w = s.spawn(j, 0);
  Object.assign(u, { x: 0, z: 0 }); Object.assign(w, { x: 4, z: 0 }); Object.assign(v, { x: 8, z: 0 });
  assert.ok(p.ordre("a", ["o", 3, 8, 0, null, v.id])); assert.equal(s.pick(u), v.id);
  s.players[i].ally = j; s.players[j].ally = i; p.ordre("a", ["o", 3, 8, 0, null, v.id]); assert.equal(u.ord.f, 0);
});
test("chaque base a sa mine, une mine de plus rapporte moins, et le retardataire paie son âge moins cher", () => {
  const s = new G.Sim(3, [0, 0, 0].map(() => ({ bot: false }))); assert.deepEqual(s.mines.map((z) => z.owner), [-1, 0, 1, 2]);
  const un = G.F.mines(s, 0); s.mines[2].owner = 0; const deux = G.F.mines(s, 0); assert.ok(deux > un && deux < 2 * un);
  s.players[1].age = 3; s.step(); assert.ok(G.F.ageCost(s.players[0]) < 740); assert.equal(G.F.late(s.players[1]), 0);
  const v = G.decode(G.encode(s)); assert.equal(v.mines[2].owner, 0); assert.equal(v.players[0].back, 3);
});
test("dans le Hub, l'hôte règle la partie, les autres voient ses choix, et lui seul la lance", () => {
  const p = new Partie({ joueurs: table("a", "b"), hote: "a" }), b = ami(p, "b"); assert.equal(b.dernier("salon").chef, "a", "l'hôte charge encore : on l'attend"); const a = ami(p, "a");
  p.regler("b", { bases: 8, lancer: true }, 0); assert.equal(p.sim, null); p.regler("a", { bases: 5, bots: 2 }, 0); assert.deepEqual([b.dernier("salon").bases, b.dernier("salon").bots], [5, 2]);
  passer(p, 0, 60_000); assert.equal(p.sim, null, "rien ne part tout seul"); const recus = b.recus.length; passer(p, 60_000, 61_000); assert.equal(b.recus.length, recus, "rien de neuf, rien à dire");
  p.regler("a", { bases: "zut", bots: 9, lancer: true }, 61_000); assert.equal(b.dernier("debut").n, 5); p.regler("a", {}, 61_100); assert.ok(p.sim, "pas en pleine partie");
  p.sim.winner = a.me; p.regler("a", {}, 62_000); assert.equal(p.sim, null); assert.equal(b.recus.at(-1).t, "salon"); a.sortir(62_100); assert.equal(b.dernier("salon").chef, "b", "l'hôte est parti : un autre le remplace");
});
