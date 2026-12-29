/* Partie jouée dans le Hub : la simulation tourne sur le serveur, cette page envoie les ordres et affiche.
   Même forme que Net.Session, pour que main.js ne voie presque pas la différence. */
(function () {
'use strict';
if (!window.hub) return;
const G = GameCore, hub = window.hub;
class HubSession {
  constructor(o) { this.o = o; this.names = []; this.me = -1; this.room = true; this.host = false; this.paused = false; this.no = 0; this.ev = []; this.fresh = false; this.relier(); }
  relier() {
    const u = new URL('ws', location.href); u.protocol = u.protocol.replace('http', 'ws'); const ws = this.ws = new WebSocket(u); ws.binaryType = 'arraybuffer';
    ws.onopen = () => this.dire({ t: 'entrer', salle: hub.partie, id: hub.moi.id, nom: hub.moi.nom, joueurs: hub.joueurs.map(j => ({ id: j.id, nom: j.nom })), hote: (hub.joueurs.find(j => j.hote) || hub.moi).id });
    ws.onmessage = e => typeof e.data === 'string' ? this.lire(JSON.parse(e.data)) : this.voir(new Uint8Array(e.data));
    ws.onclose = () => { if (this.no) { if (!this.coupe) this.o.note('Connexion perdue, on te reconnecte…'); this.coupe = true; } else this.o.wait('Le jeu ne répond pas, on réessaie…'); setTimeout(() => this.relier(), 1000); };
  }
  dire(m) { if (this.ws.readyState !== 1) return false; this.ws.send(JSON.stringify(m)); return true; }
  lire(m) {
    if (m.t === 'salon') { this.no = 0; this.coupe = false; this.reglages = m; this.host = m.chef === hub.moi.id; this.o.salon(m, this.host); }
    else if (m.t === 'attente') this.o.wait('On attend tout le monde… ' + m.ici + ' sur ' + m.total);
    else if (m.t === 'noms') this.names = m.N;
    else if (m.t === 'e') this.ev = m.E;
    else if (m.t === 'debut') { this.names = m.N; this.ev = []; if (this.coupe) { this.coupe = false; this.o.note('Te revoilà dans la partie.'); } if (m.no !== this.no || m.me !== this.me || m.n !== this.n) { this.no = m.no; this.me = m.me; this.n = m.n; this.o.start(m.n, m.me); } }
    else if (m.t === 'fin') hub.fini(m.R);
  }
  voir(b) { this.o.snap(G.decode(b), this.ev, .2); }
  act(c) { return this.dire({ t: 'c', c }); }
  regler(m) { this.dire({ t: 'regler', ...m }); }
  encore() { this.dire({ t: 'encore' }); }
  tick() {} leave() {}
}
window.Net.HubSession = HubSession;
})();
