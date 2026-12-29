// Le serveur de Guerre des âges : les fichiers du jeu, et une partie par table du hub.
import { createServer } from "node:http";
import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { extname, join } from "node:path";
import { WebSocketServer } from "ws";
import { Partie } from "./partie.js";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8" };
const PUBLIC = join(import.meta.dirname, "public"), PARTIES_MAX = 50;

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
new WebSocketServer({ server: http, maxPayload: 8192 }).on("connection", (ws) => {
  let partie = null, moi = "", jetons = 80, vu = Date.now();
  // Un instantané en retard ne sert à rien : on le saute si la connexion n'a pas fini d'envoyer les précédents.
  const envoyer = (m, sautable = false) => { if (ws.readyState !== 1 || (sautable && ws.bufferedAmount > 64_000)) return; ws.send(m instanceof Uint8Array ? m : JSON.stringify(m)); };
  ws.vivant = true; ws.on("pong", () => (ws.vivant = true)); ws.on("error", () => ws.terminate());
  ws.on("message", (brut) => {
    const t = Date.now(); jetons = Math.min(80, jetons + (t - vu) * 0.04); vu = t; if (jetons < 1) return; jetons--;
    let m; try { m = JSON.parse(brut); } catch { return; }
    if (m?.t === "entrer" && !partie) {
      const cle = String(m.salle ?? "").slice(0, 60); moi = String(m.id ?? "").slice(0, 40);
      if (!cle || !moi) return;
      if (!parties.has(cle)) { if (parties.size >= PARTIES_MAX) return ws.close(1013, "Trop de parties en cours"); parties.set(cle, new Partie(m)); }
      partie = parties.get(cle); partie.entrer(moi, m.nom, envoyer, t);
    } else if (m?.t === "c" && partie) partie.ordre(moi, m.c);
    else if (m?.t === "encore" && partie) partie.encore(moi, t);
    else if (m?.t === "regler" && partie) partie.regler(moi, m, t);
  });
  ws.on("close", () => partie?.sortir(moi, envoyer, Date.now()));
}).on("connection", function () { this.battre ??= setInterval(() => { for (const c of this.clients) { if (!c.vivant) c.terminate(); else { c.vivant = false; c.ping(); } } }, 10_000); });

setInterval(() => { const t = Date.now(); for (const [cle, p] of parties) { let garder = false; try { garder = p.avancer(t); } catch (e) { console.error("Partie arrêtée :", e); } if (!garder) parties.delete(cle); } }, 25);
http.listen(Number(process.env.PORT ?? 8080), "0.0.0.0", () => console.log("Guerre des âges est prêt"));
process.on("SIGTERM", () => process.exit(0));
