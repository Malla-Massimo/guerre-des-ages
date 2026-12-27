/* Multijoueur : un joueur héberge la simulation, tout passe par la « présence » du salon.
   Chaque joueur publie m:{c:identifiant, n:pseudo, q:[commandes non accusées]} ; l'hôte publie h:{e:époque, L:salon} ou h:{e, S:instantané, E:événements, N:joueurs}. */
(function () {
'use strict';
const G = GameCore;
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { return null; } };
let cid; try { cid = sessionStorage.getItem('gda-cid'); } catch (e) {} if (!cid) { cid = Math.random().toString(36).slice(2, 8); try { sessionStorage.setItem('gda-cid', cid); } catch (e) {} }
const cleanName = s => Array.from(String(s || '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, '').trim()).slice(0, 12).join('') || 'Joueur';
const b64 = b => { let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); }, unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const BOTS = ['Grokk', 'Morgane', 'Aramis', 'Tessa', 'Nexus', 'Brunhild', 'Zéphyr', 'Odalric'];

class Session { // une partie, solo ou en ligne
  constructor(o) { this.o = o; this.sim = null; this.host = false; this.room = null; this.me = -1; this.names = []; this.q = []; this.seq = null; this.epoch = 1; this.acc = 0; this.t = performance.now(); this.paused = false; this.last = null; this.ev = []; this.gone = {}; this.lobby = null; this.lostAt = 0; this.over = false; }
  /* ----- solo ----- */
  solo(name, n, diff) { this.names = this.mk([[cleanName(name), cid]], n); this.me = 0; this.host = true; this.sim = new G.Sim(n, this.names.map((q, i) => ({ bot: i > 0, diff }))); this.o.start(n, 0); this.emit(); }
  resume(j) { const v = G.decode(unb64(j.S)); this.names = j.N; this.me = j.me; this.host = true; this.sim = G.restore(v, j.E); this.o.start(v.n, this.me); this.emit(); }
  mk(h, n) { const r = h.slice(0, n), pool = BOTS.slice().sort(() => Math.random() - .5); while (r.length < n) r.push([pool.pop(), '']); return r; }
  /* ----- en ligne ----- */
  async open(lobbyRoom, code, name, create) {
    this.code = code; this.lr = lobbyRoom; this.name = cleanName(name); this.room = await lobbyRoom.join('gda-' + code); this.joinedAt = performance.now();
    if (create) { this.host = true; this.lobby = { n: create.n, diff: create.diff, P: [[this.name, cid]] }; this.o.lobby(this); }
    this.pub(); this.unsub = this.room.onPeers(() => this.poll(), e => { if (!this.over) this.o.lost('La connexion au salon a été coupée.'); });
  }
  pub() { if (!this.room) return; this.room.presence({ m: { c: cid, n: this.name, q: this.q } }).catch(() => {}); if (this.host) this.advert(); }
  advert() { const st = this.sim ? 1 : 0, P = this.sim ? this.names.filter(q => q[1]) : this.lobby.P; const g = this.over || this.sim && this.sim.winner >= 0 ? null : { c: this.code, h: this.name, k: P.length, n: this.sim ? this.sim.n : this.lobby.n, st, ids: P.map(q => q[1]) }, key = JSON.stringify(g); if (key !== this.adv) { this.adv = key; this.lr.presence({ g }).catch(() => {}); } }
  pubLobby() { this.room.presence({ h: { e: this.epoch, L: this.lobby } }).catch(() => {}); this.advert(); }
  setLobby(p) { Object.assign(this.lobby, p); this.lobby.n = Math.max(this.lobby.n, this.lobby.P.length, 2); this.pubLobby(); this.o.lobby(this); }
  begin() { const { n, diff, P } = this.lobby; this.names = this.mk(P, n); this.me = 0; this.sim = new G.Sim(n, this.names.map(q => ({ bot: !q[1], diff }))); this.lobby = null; this.o.start(n, 0); this.emit(); }
  poll() { // lecture de tous les participants ; appelé aussi par l'horloge, car un onglet masqué n'a pas d'images
    const R = this.room; if (!R || this.over) return; const peers = R.peers(), now = performance.now(); let hp = null;
    for (const p of peers) { const h = p.presence.h; if (h && typeof h === 'object' && Number.isInteger(h.e) && (!hp || h.e > hp.presence.h.e || h.e === hp.presence.h.e && p.peer < hp.peer)) hp = p; }
    if (this.host) {
      if (hp && !hp.sameTab && hp.presence.h.e > this.epoch) { this.host = false; this.sim = null; this.epoch = hp.presence.h.e; R.presence({ h: null }).catch(() => {}); this.lr.presence({ g: null }).catch(() => {}); return; }
      const here = {}; for (const p of peers) { const m = p.presence.m; if (m && typeof m.c === 'string' && m.c.length < 12 && !p.sameTab) here[m.c] = m; }
      if (!this.sim) { // salon d'attente
        const P = this.lobby.P.filter(q => q[1] === cid || here[q[1]]); let ch = P.length !== this.lobby.P.length; for (const c in here) { const q = P.find(q => q[1] === c), nm = cleanName(here[c].n); if (!q && P.length < 8) { P.push([nm, c]); ch = true; } } if (ch) this.setLobby({ P }); else if (!this.first) { this.first = 1; this.pubLobby(); }
      } else {
        for (const c in here) { let i = this.names.findIndex(q => q[1] === c); if (i < 0) { i = this.names.findIndex((q, k) => !q[1] && this.sim.players[k].alive); if (i < 0) continue; this.names[i] = [cleanName(here[c].n), c]; this.sim.players[i].ack = 0; this.advert(); } const p = this.sim.players[i]; p.bot = false; delete this.gone[i]; const q = here[c].q; if (Array.isArray(q)) for (const x of q.slice(0, 40)) if (Array.isArray(x) && Number.isInteger(x[0])) { const d = x[0] - p.ack & 65535; if (d > 0 && d < 32768) { p.ack = x[0] & 65535; this.sim.cmd(i, x[1]); } } }
        this.names.forEach((q, i) => { if (q[1] && q[1] !== cid && !here[q[1]] && !this.sim.players[i].bot) { this.gone[i] = this.gone[i] || now; if (now - this.gone[i] > 9000) { this.sim.players[i].bot = true; this.sim.players[i].diff = 1; } } });
      }
      return;
    }
    if (!hp) { if (this.last || this.lobby) this.orphan(now); else if (now - this.joinedAt > 9000) { this.over = true; this.o.lost('Cette partie n’est plus ouverte.'); } return; }
    const h = hp.presence.h; this.epoch = h.e;
    if (h.S) {
      if (h.S !== this.lastS) { this.lastS = h.S; this.freshAt = now; let v; try { v = G.decode(unb64(h.S)); } catch (e) { return; } if (Array.isArray(h.N)) this.names = h.N.map(q => [cleanName(q[0]), String(q[1] || '')]); const me = this.names.findIndex(q => q[1] === cid); this.lostAt = 0; this.lobby = null;
        if (!this.last || this.me !== me || this.last.n !== v.n) { if (!this.last && me < 0 && now - this.joinedAt < 2500) return; this.me = me; this.last = v; this.o.start(v.n, me); }
        this.last = v; if (me >= 0) { const a = v.players[me].ack; if (this.seq === null) this.seq = a; const k = this.q.length; this.q = this.q.filter(x => (x[0] - a & 65535) > 0 && (x[0] - a & 65535) < 32768); if (k !== this.q.length) this.pub(); } this.ev = Array.isArray(h.E) ? h.E : []; this.o.snap(v, this.ev, .2); }
      else if (now - this.freshAt > 7000 && R.connected()) this.orphan(now);
    } else if (h.L && Array.isArray(h.L.P)) { const k = JSON.stringify(h.L); if (k !== this.lk) { this.lk = k; this.lobby = h.L; this.o.lobby(this); } }
  }
  orphan(now) { // l'hôte a disparu : le premier joueur encore présent reprend la simulation
    this.lostAt = this.lostAt || now; if (now - this.lostAt < 3000) return; if (!this.last) { this.over = true; return this.o.lost('L’hôte a fermé la partie.'); }
    const here = new Set(this.room.peers().map(p => p.presence.m && p.presence.m.c)), i = this.names.findIndex(q => q[1] && here.has(q[1])); const wait = this.names.filter((q, k) => k < this.me && here.has(q[1])).length * 2500;
    if (this.me >= 0 && (i === this.me || now - this.lostAt > 3000 + wait)) { this.host = true; this.epoch++; this.sim = G.restore(this.last, this.ev); this.q.forEach(x => this.sim.cmd(this.me, x[1])); this.q = []; this.t = now; this.pub(); this.emit(); this.o.note('L’hôte est parti, tu héberges maintenant la partie.'); }
  }
  act(c) { if (this.host) { if (!this.sim || !this.sim.cmd(this.me, c)) return false; this.emit(true); return true; } if (this.me < 0) return false; this.seq = ((this.seq || 0) + 1) & 65535; this.q.push([this.seq, c]); if (this.q.length > 24) this.q.shift(); this.pub(); return true; }
  emit(local) {
    const s = this.sim, b = G.encode(s); this.o.snap(G.decode(b), s.events, .1); if (local) return; const S = b64(b);
    if (this.room) { this.room.presence({ h: { e: this.epoch, S, E: s.events, N: this.names } }).catch(() => {}); if (s.winner >= 0) this.advert(); }
    else if (s.tick % 100 === 0) store('gda-solo', s.winner >= 0 || !s.players[this.me].alive ? null : JSON.stringify({ S, E: s.events, N: this.names, me: this.me }));
  }
  tick() {
    const now = performance.now(); if (this.room) this.poll(); if (!this.host || !this.sim || this.over) { this.t = now; return; }
    if (this.paused || !this.room && document.hidden) { this.t = now; return; }
    this.acc += Math.min(1000, now - this.t); this.t = now; let k = 0; while (this.acc >= 50 && k++ < 20) { this.acc -= 50; this.sim.step(); if (this.sim.tick % 2 === 0) this.dirty = 1; } if (this.dirty) { this.dirty = 0; this.emit(); }
  }
  leave() { this.over = true; if (this.unsub) this.unsub(); if (this.room) { if (this.host) this.lr.presence({ g: null }).catch(() => {}); this.room.presence({ h: null, m: null }).catch(() => {}); this.room.leave().catch(() => {}); this.room = null; } }
}
/* horloge dans un worker : continue de battre quand l'onglet de l'hôte est masqué */
function ticker(fn) { try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),25)'], { type: 'text/javascript' }))); w.onmessage = fn; w.onerror = () => setInterval(fn, 25); } catch (e) { setInterval(fn, 25); } }
window.Net = { Session, ticker, store, cid, cleanName };
})();
