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
