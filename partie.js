// Une partie : les joueurs d'une table du hub, et la simulation qui tourne ici, sur le serveur.
import "./public/map.js";
import "./public/sim.js";

export const G = globalThis.GameCore;
const BOTS = ["Grokk", "Morgane", "Aramis", "Tessa", "Nexus", "Brunhild", "Zéphyr", "Odalric"];
const PAS = 1000 / G.TPS, RIEN = { k: 0, x: 0, z: 0 };
export const DELAIS = {
  attente: 25_000, // on n'attend pas les retardataires plus longtemps : un bot garde leur base
  bot: 9_000,      // après une coupure, un bot prend le relais
  menage: 15 * 60_000, // plus personne : la partie est en pause, puis oubliée (comme dans le hub)
};
const GENS_MAX = 40; // joueurs et spectateurs
/** Ces événements ne regardent que les deux joueurs concernés : les alliances sont secrètes. */
const SECRETS = new Set(["ally", "betray", "end", "prop"]);

/** Un texte venu d'un navigateur : tout autre chose devient vide (String() lève une erreur sur certains objets). */
export const texte = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
export const nomPropre = (s) => Array.from(texte(s, 200).replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, "").trim()).slice(0, 16).join("") || "Joueur";
const entre = (v, a, b, sinon) => { const n = typeof v === "object" ? NaN : Math.trunc(Number(v)); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : sinon; };

export class Partie {
  /** gens : id -> { id, nom, cle (secrète, vide tant qu'il n'est pas venu), envoyer (null si absent), parti } */
  gens = new Map(); sim = null; places = []; numero = 0; tombes = []; classee = false;
  debut = null; vide = null; reste = 0; avant = 0; dits = 0;

  /** Dans le Hub, l'hôte règle la partie ici avant de la lancer. Sans hôte annoncé, elle part dès que tout le monde est là. */
  hote = null; dit = "";

  constructor(reglages = {}) {
    if (typeof reglages.hote === "string" && reglages.hote) this.hote = reglages.hote.slice(0, 40);
    this.taille = entre(reglages.places, 0, 8, 4); this.niveau = entre(reglages.bots, 0, 2, 1);
    // Ceux que le hub annonce à la table : leur base leur est réservée, même si leur page charge encore.
    for (const j of (Array.isArray(reglages.joueurs) ? reglages.joueurs : []).slice(0, 8)) if (typeof j?.id === "string" && j.id) this.gens.set(j.id.slice(0, 40), { id: j.id.slice(0, 40), nom: nomPropre(j.nom), envoyer: null, parti: 0 });
  }
  get la() { return [...this.gens.values()].filter((g) => g.envoyer); }
  tous(m) { for (const g of this.la) g.envoyer(m); }

  /** Faux si la place est à quelqu'un d'autre (tout le monde voit les id : c'est la clé qui prouve que c'est lui), ou s'il y a trop de monde. */
  entrer(id, nom, envoyer, t, cle = "") {
    let g = this.gens.get(id);
    if (g?.cle !== undefined && g.cle !== cle) return false;
    if (!g && this.la.length >= GENS_MAX) return false;
    if (!g) this.gens.set(id, (g = { id }));
    g.cle = cle; g.nom = nomPropre(nom); g.envoyer = envoyer; g.parti = 0; this.vide = null;
    if (!this.sim) { this.debut ??= t + DELAIS.attente; this.essayer(t); return true; }
    let i = this.places.findIndex((p) => p.id === id);
    if (i < 0) i = this.places.findIndex((p, k) => !p.id && this.sim.players[k].alive); // il prend la base d'un bot
    if (i >= 0) { this.places[i] = { id, nom: g.nom }; this.sim.players[i].bot = false; }
    this.annoncer(g); this.tous({ t: "noms", N: this.noms() });
    return true;
  }
  sortir(id, envoyer, t) {
    const g = this.gens.get(id); if (!g || g.envoyer !== envoyer) return;
    g.envoyer = null; g.parti = t;
    if (this.sim && !this.places.some((p) => p.id === id)) this.gens.delete(id); // il ne faisait que regarder
    if (!this.la.length) this.vide = t; else if (!this.sim) this.essayer(t);
  }
  essayer(t) {
    if (this.sim || !this.la.length) return;
    if (this.hote) return this.salon(t);
    if (this.la.length === this.gens.size || t >= this.debut) this.lancer(t);
    else this.tous({ t: "attente", ici: this.la.length, total: this.gens.size });
  }
  /** L'hôte ; s'il ne vient pas ou s'en va, le premier présent le remplace. */
  chef(t) { return this.gens.get(this.hote)?.envoyer || (!this.gens.get(this.hote)?.parti && t < this.debut) ? this.hote : this.la[0]?.id; }
  salon(t) {
    const bases = Math.max(2, this.taille, Math.min(8, this.la.length)), m = { t: "salon", chef: this.chef(t), bases, bots: this.niveau, gens: [...this.gens.values()].slice(0, 8).map((g) => [g.nom, g.id, !!g.envoyer]) }, dit = JSON.stringify([m, this.la.length]);
    if (dit !== this.dit) { this.dit = dit; this.tous(m); }
  }
  /** Les réglages de l'hôte. Une fois la partie gagnée, y revenir ramène tout le monde au salon. */
  regler(id, m, t) {
    if (!this.hote || this.chef(t) !== id || (this.sim && this.sim.winner < 0)) return;
    if (this.sim) { this.sim = null; this.places = []; for (const [k, g] of this.gens) if (!g.envoyer) this.gens.delete(k); this.dit = ""; }
    this.taille = entre(m.bases, 2, 8, this.taille); this.niveau = entre(m.bots, 0, 2, this.niveau);
    if (m.lancer === true) this.lancer(t); else this.salon(t);
  }
  lancer(t) {
    // Les présents d'abord ; les absents gardent leur base s'il reste de la place.
    const assis = [...this.gens.values()].sort((a, b) => !!b.envoyer - !!a.envoyer).slice(0, 8), n = Math.max(2, this.taille, assis.length);
    const bots = BOTS.toSorted(() => Math.random() - 0.5);
    this.places = Array.from({ length: n }, (_, i) => (assis[i] ? { id: assis[i].id, nom: assis[i].nom } : { id: "", nom: bots.pop() })).sort(() => Math.random() - 0.5);
    this.sim = new G.Sim(n, this.places.map((p) => ({ bot: !this.gens.get(p.id)?.envoyer, diff: this.niveau }))); this.sim.serveur = true;
    this.numero++; this.tombes = []; this.classee = false; this.avant = t; this.reste = 0; this.dits = 0;
    for (const g of this.la) this.annoncer(g);
  }
  noms() { return this.places.map((p) => [p.nom, p.id]); }
  annoncer(g) { g.envoyer({ t: "debut", no: this.numero, n: this.sim.n, me: this.places.findIndex((p) => p.id === g.id), N: this.noms() }); g.envoyer({ t: "e", E: this.evenements(g.id) }); g.envoyer(this.instantane(g.id)); }

  ordre(id, c) { const i = this.places.findIndex((p) => p.id === id); return i >= 0 && !!this.sim?.cmd(i, c); }
  encore(id, t) { if (this.sim?.winner >= 0 && this.gens.get(id)?.envoyer) { for (const [k, g] of this.gens) if (!g.envoyer) this.gens.delete(k); this.lancer(t); } }

  /** Appelé souvent. Faux quand la partie peut être oubliée. */
  avancer(t) {
    if (this.vide !== null) { this.avant = t; return t - this.vide < DELAIS.menage; } // personne ne regarde : pause
    if (!this.sim) { this.essayer(t); this.avant = t; return true; }
    this.places.forEach((p, i) => { const g = this.gens.get(p.id), q = this.sim.players[i]; if (g && !g.envoyer && !q.bot && t - g.parti > DELAIS.bot) { q.bot = true; q.diff = this.niveau; } });
    this.reste = Math.min(500, this.reste + t - this.avant); this.avant = t;
    let bouge = false;
    while (this.reste >= PAS) { this.reste -= PAS; if (this.sim.winner >= 0) continue; this.sim.step(); this.compter(); if (this.sim.tick % 2 === 0 || this.sim.winner >= 0) bouge = true; }
    if (bouge) this.montrer();
    if (!this.classee) this.classer();
    return true;
  }
  compter() { this.sim.players.forEach((p, i) => { if (!p.alive && !this.tombes.includes(i)) this.tombes.push(i); }); }
  montrer() {
    const neufs = this.sim.eseq !== this.dits; this.dits = this.sim.eseq;
    for (const g of this.la) { if (neufs) g.envoyer({ t: "e", E: this.evenements(g.id) }); g.envoyer(this.instantane(g.id), true); }
  }
  evenements(id) { const i = this.places.findIndex((p) => p.id === id); return this.sim.events.filter((e) => !SECRETS.has(e[1]) || e[2] === i || e[3] === i); }
  /** Chacun ne reçoit que ses propres alliances et propositions, et ni l'or, ni la file, ni les ordres des autres, pour qu'on ne puisse pas tricher en regardant le réseau. */
  instantane(id) {
    const i = this.places.findIndex((p) => p.id === id), s = this.sim, moi = i >= 0 ? 1 << i : 0;
    return G.encode({ n: s.n, tick: s.tick, winner: s.winner, mines: s.mines, units: s.units, players: s.players.map((p, k) => (k === i ? p : { ...p, gold: 0, queue: [], qp: 0, spCd: 0, rally: RIEN, ally: i >= 0 && p.ally === i ? i : -1, props: p.props & moi })) });
  }
  /** Le classement part dès qu'il ne peut plus changer : une seule base debout, ou plus aucun joueur en vie. */
  classer() {
    const humains = this.places.map((p, i) => ({ ...p, i })).filter((p) => p.id), debout = humains.filter((p) => this.sim.players[p.i].alive);
    if (this.sim.winner < 0 && debout.length) return;
    this.classee = true; this.compter();
    // Seul contre les bots et battu : il n'y a personne à classer.
    if (humains.length < 2 && !debout.length) return;
    const ordre = [...debout, ...this.tombes.toReversed().map((i) => humains.find((p) => p.i === i)).filter(Boolean)];
    this.tous({ t: "fin", R: ordre.map((p, k) => ({ id: p.id, rang: k + 1 })) });
  }
}
