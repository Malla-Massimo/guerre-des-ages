// Le vrai serveur, attaqué par de vraies connexions : il doit rester debout, et de la place pour les autres.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { WebSocket } from "ws";

const PORT = 20_000 + Math.floor(Math.random() * 20_000); let serveur;
before(async () => { serveur = spawn(process.execPath, ["serveur.js"], { cwd: new URL("..", import.meta.url), env: { ...process.env, PORT }, stdio: ["ignore", "pipe", "ignore"] }); await once(serveur.stdout, "data"); });
after(() => serveur.kill());

/** Ouvre une connexion, envoie ces messages, et attend la première réponse du jeu ou la fermeture. */
async function venir(adresse, ...messages) {
  const ws = new WebSocket(`ws://localhost:${PORT}/ws`, { headers: { "x-forwarded-for": adresse } }), v = { ws, code: 0, recus: [] };
  const fini = new Promise((ok) => { ws.on("message", (d, bin) => { if (!bin) v.recus.push(JSON.parse(d)); ok(); }); ws.on("close", (code) => { v.code = code; ok(); }); }); ws.on("error", () => {});
  await once(ws, "open"); for (const m of messages) ws.send(typeof m === "string" ? m : JSON.stringify(m)); if (messages.length) await fini; return v;
}
const entrer = (salle, id, cle = id) => ({ t: "entrer", salle, id, cle, nom: id, places: "2" });
const partir = async (v) => { v.ws.close(); if (!v.code) await once(v.ws, "close"); };

test("deux joueurs lancent une partie ; un message tordu n'arrête pas le serveur", async () => {
  const joueurs = [{ id: "a", nom: "A" }, { id: "b", nom: "B" }], a = await venir("10.0.0.1", { ...entrer("table", "a"), joueurs }), b = await venir("10.0.0.2", { ...entrer("table", "b"), joueurs });
  assert.equal(b.recus[0].t, "debut"); const piege = '{"toString":1,"valueOf":1}';
  const v = await venir("10.0.0.3", "null", "[", '{"t":"c"}', `{"t":"entrer","salle":${piege},"id":"x"}`, `{"t":"entrer","salle":"x","id":${piege}}`, `{"t":"entrer","salle":"x","id":"x","nom":${piege},"places":${piege},"joueurs":[{"id":"y","nom":${piege}}]}`, `{"t":"c","c":["o",3,${piege},1]}`, `{"t":"c","c":["s",${piege},1]}`);
  await once(a.ws, "message"); assert.equal((await fetch(`http://localhost:${PORT}/`)).status, 200); assert.equal(a.code, 0); for (const x of [a, b, v]) await partir(x);
});
test("connaître l'id d'un joueur ne donne pas sa place", async () => {
  const a = await venir("10.0.0.1", entrer("vol", "a", "secret")), voleur = await venir("10.0.0.2", entrer("vol", "a", "autre"));
  assert.equal(voleur.code, 4001); assert.equal(a.code, 0); await partir(a);
  const retour = await venir("10.0.0.1", entrer("vol", "a", "secret")); assert.equal(retour.recus[0].me, a.recus[0].me); await partir(retour);
});
test("un visiteur qui abandonne des parties ou ouvre trop de connexions ne bloque pas les autres", async () => {
  for (let i = 0; i < 60; i++) await partir(await venir("10.0.0.9", entrer("vide" + i, "z")));
  const prises = []; for (let i = 0; i < 40; i++) prises.push(await venir("10.0.0.9")); await new Promise((r) => setTimeout(r, 200));
  const ouvertes = prises.filter((v) => !v.code).length; assert.ok(ouvertes >= 16 && ouvertes < 40, ouvertes + " connexions");
  const ami = await venir("10.0.0.4", entrer("la nôtre", "ami")); assert.equal(ami.recus[0].t, "debut"); for (const v of [ami, ...prises]) await partir(v);
});
