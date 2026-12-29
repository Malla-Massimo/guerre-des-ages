// Le serveur de Guerre des âges : les fichiers du jeu, et une partie par table du hub.
import { createServer } from "node:http";
import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { extname, join } from "node:path";
import { WebSocketServer } from "ws";
import { Partie, texte } from "./partie.js";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8" };
const PUBLIC = join(import.meta.dirname, "public"), PARTIES_MAX = 50;
// Par adresse, en comptant large : sans le hub, toute une maison partage la même.
const PRISES_PAR_ADRESSE = 24, PARTIES_PAR_ADRESSE = 10, PRISES_MAX = 500;

// Tout est en mémoire, déjà compressé : rien d'autre que ces fichiers ne peut être demandé.
const fichiers = new Map();
for (const f of readdirSync(PUBLIC, { recursive: true, withFileTypes: true })) if (f.isFile() && TYPES[extname(f.name)]) {
  const chemin = join(f.parentPath, f.name), brut = readFileSync(chemin), url = chemin.slice(PUBLIC.length).replaceAll("\\", "/");
  fichiers.set(url, { brut, gzip: extname(f.name) === ".woff2" ? null : gzipSync(brut), type: TYPES[extname(f.name)], etag: `"${createHash("sha1").update(brut).digest("hex").slice(0, 16)}"` });
}
fichiers.set("/", fichiers.get("/index.html"));

const http = createServer((req, res) => {
  const f = fichiers.get(req.url.split("?")[0]);
  if (!f || (req.method !== "GET" && req.method !== "HEAD")) return void res.writeHead(f ? 405 : 404).end();
  const h = { "content-type": f.type, etag: f.etag, "cache-control": "no-cache", vary: "accept-encoding" };
  if (req.headers["if-none-match"] === f.etag) return void res.writeHead(304, h).end();
  const serre = f.gzip && /\bgzip\b/.test(req.headers["accept-encoding"] ?? ""), corps = serre ? f.gzip : f.brut;
  if (serre) h["content-encoding"] = "gzip";
  res.writeHead(200, { ...h, "content-length": corps.length }).end(req.method === "HEAD" ? undefined : corps);
});

const parties = new Map();
/** Oublie la partie en pause depuis le plus longtemps. Faux s'il n'y en a pas. */
const oublier = (liste) => { const [vieille] = liste.filter(([, p]) => p.vide !== null).sort(([, a], [, b]) => a.vide - b.vide); return !!vieille && parties.delete(vieille[0]); };
const prises = new WebSocketServer({ server: http, maxPayload: 8192 });
prises.on("connection", (ws, req) => {
  let partie = null, moi = "", jetons = 80, vu = Date.now();
  // Un instantané en retard ne sert à rien : on le saute si la connexion n'a pas fini d'envoyer les précédents.
  const envoyer = (m, sautable = false) => { if (ws.readyState !== 1 || (sautable && ws.bufferedAmount > 64_000)) return; if (ws.bufferedAmount > 1_000_000) return ws.terminate(); ws.send(m instanceof Uint8Array ? m : JSON.stringify(m)); };
  ws.vivant = true; ws.on("pong", () => (ws.vivant = true)); ws.on("error", () => ws.terminate());
  // Le hub donne une adresse par visiteur, en dernier dans cet en-tête.
  ws.adresse = (req.headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "").split(",").at(-1).trim();
  if (prises.clients.size > PRISES_MAX || [...prises.clients].filter((c) => c.adresse === ws.adresse).length > PRISES_PAR_ADRESSE) return ws.close(1013, "Trop de connexions");
  // Un message tordu ne doit jamais arrêter le serveur : il fait tourner les parties de tout le monde.
  ws.on("message", (brut) => { try { lire(brut); } catch (e) { console.error("Message refusé :", e); ws.terminate(); } });
  const lire = (brut) => {
    const t = Date.now(); jetons = Math.min(80, jetons + (t - vu) * 0.04); vu = t; if (jetons < 1) return; jetons--;
    let m; try { m = JSON.parse(brut); } catch { return; }
    if (m?.t === "entrer" && !partie) {
      const salle = texte(m.salle, 60); moi = texte(m.id, 40);
      if (!salle || !moi) return;
      if (!parties.has(salle)) {
        const siennes = [...parties].filter(([, p]) => p.adresse === ws.adresse);
        if ((siennes.length >= PARTIES_PAR_ADRESSE && !oublier(siennes)) || (parties.size >= PARTIES_MAX && !oublier([...parties]))) return ws.close(1013, "Trop de parties en cours");
        const neuve = new Partie(m); neuve.adresse = ws.adresse; parties.set(salle, neuve);
      }
      const p = parties.get(salle); if (!p.entrer(moi, m.nom, envoyer, t, texte(m.cle, 60))) return ws.close(4001, "Place déjà prise");
      partie = p;
    } else if (m?.t === "c" && partie) partie.ordre(moi, m.c);
    else if (m?.t === "encore" && partie) partie.encore(moi, t);
    else if (m?.t === "regler" && partie) partie.regler(moi, m, t);
  };
  ws.on("close", () => partie?.sortir(moi, envoyer, Date.now()));
});
setInterval(() => { for (const c of prises.clients) { if (!c.vivant) c.terminate(); else { c.vivant = false; c.ping(); } } }, 10_000);

setInterval(() => { const t = Date.now(); for (const [cle, p] of parties) { let garder = false; try { garder = p.avancer(t); } catch (e) { console.error("Partie arrêtée :", e); } if (!garder) parties.delete(cle); } }, 25);
http.listen(Number(process.env.PORT ?? 8080), "0.0.0.0", () => console.log("Guerre des âges est prêt"));
process.on("SIGTERM", () => process.exit(0));
