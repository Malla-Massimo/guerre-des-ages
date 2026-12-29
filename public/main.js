/* Interface, commandes, sons, boucle principale. */
{
const G = GameCore, F = G.F, $ = i => document.getElementById(i), hyp = G.hyp, esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), body = document.body;
const fmt = v => v < 10000 ? String(Math.floor(v)) : v < 1e6 ? (v / 1000).toFixed(v < 1e5 ? 1 : 0).replace('.', ',') + ' k' : (v / 1e6).toFixed(2).replace('.', ',') + ' M';
let view, ses = null, S = null, me = -1, tab = 'u', evSeq = 0, aim = false, demo = null, room = null, over = false, cfg = { n: 4, d: 1 }, started = 0, mute = Net.store('gda-mute') === '1', lastHurt = 0, ot = false, sd = false;
try { Object.assign(cfg, JSON.parse(Net.store('gda-cfg') || '{}')); } catch (e) {}
cfg.n = Math.min(8, Math.max(2, cfg.n | 0 || 4)); cfg.d = Math.min(2, Math.max(0, cfg.d | 0));

/* ---------- Sons synthétisés ---------- */
let AC, master, noiseB; const lastS = {};
function audio() { if (AC || mute) return; try { AC = new (window.AudioContext || webkitAudioContext)(); master = AC.createGain(); master.gain.value = .32; const c = AC.createDynamicsCompressor(); master.connect(c); c.connect(AC.destination); noiseB = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const d = noiseB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } catch (e) { AC = null; } }
function snd(k, p, s = 1) {
  if (!AC || mute || view.menu) return; const now = AC.currentTime; if (now - (lastS[k] || 0) < ({ hit: .07, bow: .07, shot: .06, laser: .07, boom: .09 }[k] || .03)) return; lastS[k] = now; let v = 1; if (p) { v = 1 - hyp(p.x - view.tgt.x, p.z - view.tgt.z) / (view.dist * 1.1); if (v <= .04) return; v *= Math.min(1, 50 / view.dist); }
  const env = (n, a, d) => { const g = AC.createGain(); g.gain.setValueAtTime(a * v, now); g.gain.exponentialRampToValueAtTime(.0008, now + d); n.connect(g); g.connect(master); }, no = (f, q, a, d, ty = 'bandpass', f2) => { const b = AC.createBufferSource(); b.buffer = noiseB; const l = AC.createBiquadFilter(); l.type = ty; l.Q.value = q; l.frequency.setValueAtTime(f, now); if (f2) l.frequency.exponentialRampToValueAtTime(f2, now + d); b.connect(l); env(l, a, d); b.start(now, Math.random() * .5, d + .05); }, os = (f, f2, a, d, ty = 'sine', at = 0) => { const o = AC.createOscillator(); o.type = ty; o.frequency.setValueAtTime(f, now + at); o.frequency.exponentialRampToValueAtTime(f2, now + at + d); const g = AC.createGain(); g.gain.setValueAtTime(.0001, now); g.gain.setValueAtTime(a * v, now + at); g.gain.exponentialRampToValueAtTime(.0008, now + at + d); o.connect(g); g.connect(master); o.start(now); o.stop(now + at + d + .02); }, r = .9 + Math.random() * .2;
  ({ hit: () => { no(3200 * r, 4, .25, .07); os(900 * r, 500, .06, .06, 'triangle'); }, thud: () => { os(130 * r, 50, .5, .14); no(700, 1, .2, .08); }, bow: () => no(1500 * r, 2, .22, .13, 'bandpass', 500), throw: () => no(500 * r, 1.5, .4, .28, 'bandpass', 180), shot: () => { no(1800 * r, .6, .4, .12, 'lowpass', 300); }, cannon: () => { os(120 * r, 34, .8, .3); no(900, .5, .5, .3, 'lowpass', 120); }, laser: () => os(1300 * r, 260, .12, .14, 'sawtooth'), boom: () => { os(90 * r, 28, .8 * Math.min(1.3, s), .5); no(700, .4, .6, .55, 'lowpass', 70); }, charge: () => os(160, 700, .22, .8, 'triangle'),
    coin: () => { os(990, 990, .14, .08, 'square'); os(1320, 1320, .12, .16, 'square', .07); }, buy: () => os(420 * r, 620, .16, .07, 'triangle'), no: () => os(170, 120, .2, .12, 'square'), up: () => [523, 659, 784].forEach((f, i) => os(f, f, .16, .16, 'triangle', i * .06)), age: () => [392, 523, 659, 784, 1047].forEach((f, i) => os(f, f, .22, .4, 'triangle', i * .09)), horn: () => { os(196, 196, .22, .7, 'sawtooth'); os(294, 294, .14, .7, 'sawtooth', .08); }, bad: () => [330, 277, 208].forEach((f, i) => os(f, f, .2, .3, 'sawtooth', i * .13)) }[k] || (() => {}))();
}

/* ---------- Accueil ---------- */
const nameI = $('name'); nameI.value = Net.store('gda-name') || ''; nameI.oninput = () => Net.store('gda-name', nameI.value); nameI.onkeydown = e => e.stopPropagation();
const myName = () => Net.cleanName(nameI.value);
function paintCfg() { $('n-val').textContent = cfg.n; document.querySelectorAll('#diff button').forEach(b => { b.classList.toggle('on', +b.dataset.d === cfg.d); b.setAttribute('aria-pressed', +b.dataset.d === cfg.d); }); Net.store('gda-cfg', JSON.stringify(cfg)); }
$('n-less').onclick = () => { cfg.n = Math.max(2, cfg.n - 1); paintCfg(); }; $('n-more').onclick = () => { cfg.n = Math.min(8, cfg.n + 1); paintCfg(); };
$('diff').onclick = e => { if (e.target.dataset.d) { cfg.d = +e.target.dataset.d; paintCfg(); } }; paintCfg(); if (innerWidth < 821) $('how').open = false;
const hub = window.hub, SALLE = hub ? 'Retour à la salle' : 'Retour au menu';
const session = () => new Net.Session({ start: onStart, snap: onSnap, lobby: onLobby, lost: m => { goHome(); modal('Partie interrompue', m, [['Retour au menu', 'red', closeModal]]); }, note: m => toast(m) });
$('b-solo').onclick = () => { audio(); ses = session(); ses.solo(myName(), cfg.n, cfg.d); };
$('b-resume').onclick = () => { audio(); try { const j = JSON.parse(Net.store('gda-solo')); ses = session(); ses.resume(j); } catch (e) { ses = null; Net.store('gda-solo', null); $('b-resume').hidden = true; } };
$('b-host').onclick = () => connect(Math.random().toString(36).slice(2, 7), { n: cfg.n, diff: cfg.d });
let busy = false;
async function connect(code, create) { if (busy || !room) return; audio(); busy = true; $('net-note').textContent = create ? 'Création du salon…' : 'Connexion à la partie…'; const s = ses = session(); try { await s.open(room, code, myName(), create); } catch (e) { s.over = true; if (ses === s) ses = null; $('net-note').textContent = e && e.code === 'not_permitted' ? 'Ton accès à cette page ne permet pas de rejoindre les salons.' : 'Le salon n’a pas répondu. Réessaie dans un instant.'; busy = false; return; } busy = false; netNote(); }
function netNote() { const n = $('net-note'), on = room && room.connected(); $('b-host').disabled = !on; n.textContent = !room ? 'Pour jouer à plusieurs, ouvre le jeu depuis le Hub.' : on ? 'En ligne. Les parties créées par tes amis apparaissent ci-dessous.' : 'Connexion au salon en ligne…'; }
function paintGames() { if (!body.classList.contains('menu')) return; const L = []; if (room) for (const p of room.peers()) { const g = p.presence.g; if (g && !p.sameTab && typeof g.c === 'string' && /^[a-z0-9]{1,8}$/.test(g.c)) L.push(g); } const el = $('games'); el.textContent = ''; if (!L.length) { const p = document.createElement('p'); p.textContent = 'Aucune pour l’instant. Crées-en une !'; el.append(p); }
  for (const g of L) { const d = document.createElement('div'), s = document.createElement('span'), b = document.createElement('button'), mine = Array.isArray(g.ids) && g.ids.includes(Net.cid); d.className = 'game'; s.textContent = Net.cleanName(g.h) + ' · ' + (g.k | 0) + '/' + (g.n | 0) + (g.st ? ' · en cours' : ''); b.textContent = mine ? 'Reprendre' : g.st ? 'Remplacer un bot' : 'Rejoindre'; b.onclick = () => connect(g.c); d.append(s, b); el.append(d); } }
claude_init(); async function claude_init() { $('b-host').disabled = true; if (hub) return; paintGames(); if (!window.claude || !claude.use) { $('b-host').hidden = $('games-box').hidden = true; return netNote(); } room = await claude.use('room'); netNote(); if (!room) return; room.onPeers(paintGames, () => { room = null; netNote(); paintGames(); }); room.onConnection(netNote); }
function onLobby(s) { if (ses !== s) return; $('p-home').hidden = true; $('p-lobby').hidden = false; const L = s.lobby, el = $('lob-list'); $('lob-title').textContent = 'Partie de ' + Net.cleanName(L.P[0] && L.P[0][0]); el.textContent = ''; for (let i = 0; i < L.n; i++) { const d = document.createElement('div'), c = document.createElement('i'), n = document.createElement('span'), e = document.createElement('em'), q = L.P[i]; d.className = 'slot'; c.style.background = TEAM.COLORS[i]; n.textContent = q ? Net.cleanName(q[0]) : 'Place libre'; e.textContent = q ? q[1] === Net.cid ? 'Toi' : i ? '' : 'Hôte' : 'bot si vide'; d.append(c, n, e); el.append(d); } $('lob-host').hidden = !s.host; $('lob-wait').hidden = s.host; $('l-val').textContent = L.n; }
$('l-less').onclick = () => ses.setLobby({ n: Math.max(2, ses.lobby.n - 1) }); $('l-more').onclick = () => ses.setLobby({ n: Math.min(8, ses.lobby.n + 1) }); $('b-start').onclick = () => ses.begin(); $('b-leave').onclick = goHome;
function goHome() { if (hub) return hub.quitter(); if (ses) ses.leave(); ses = null; S = null; closeModal(); body.className = 'menu'; $('p-home').hidden = false; $('p-lobby').hidden = true; $('b-resume').hidden = !Net.store('gda-solo'); netNote(); paintGames(); startDemo(); }
function startDemo() { demo = new G.Sim(5, Array.from({ length: 5 }, () => ({ bot: true, diff: 2 }))); demo.players.forEach((p, i) => { p.age = [3, 0, 5, 7, 9][i]; p.gold = 400 * G.COST[p.age]; }); for (let i = 0; i < 20 * 45 && demo.winner < 0; i++) demo.step(); view.menu = true; view.cols = [0, 1, 3, 4, 2, 5, 6, 7]; view.reset(5, -1); demo.t = 0; }

/* ---------- Partie ---------- */
function onStart(n, m) { demo = null; me = m; over = false; ot = sd = false; aim = false; S = null; evSeq = -1; started = performance.now(); view.menu = false; view.cols = [0, 1, 2, 3, 4, 5, 6, 7]; view.goal.d = innerWidth < 700 ? 66 : 56; view.reset(n, m); view.dist = 150; closeModal(); body.className = 'play'; $('toasts').textContent = ''; $('asks').textContent = ''; $('b-pause').hidden = !!ses.room; miniBg(n); buildPlayers(n); buildLabels(n); tab = 'u'; cardKey = ''; if (m < 0) toast('Tu regardes la partie en spectateur.'); else hint(matchMedia('(pointer:coarse)').matches ? 'Touche la carte pour envoyer ton armée' : 'Clique sur la carte pour envoyer ton armée, glisse pour sélectionner', 12); }
function onSnap(s, ev, delay) { if (!body.classList.contains('play')) return; const first = !S; S = s; view.snap(s, delay); events(ev, first); hud(); }
const act = (...c) => { if (!ses || !S || me < 0 || !S.players[me].alive) return false; const ok = ses.act(c); if (!ok) snd('no'); return ok; };
const nm = i => i === me ? 'Toi' : ses.names[i] ? ses.names[i][0] : '?';
const mineName = k => !k ? 'la mine centrale' : k === me + 1 ? 'ta mine' : 'la mine de ' + nm(k - 1);
function events(ev, first) {
  for (const e of ev) { if (e[0] <= evSeq) continue; evSeq = e[0]; if (first && e[1] !== 'win') continue; const [, k, a, b, c, d, f] = e;
    if (k === 'kill') { if (a === me) gain(b, c, d); } else if (k === 'tur') { if (a === me) { gain(b, c, d); snd('coin'); } }
    else if (k === 'age') toast(a === me ? 'Tu entres dans : ' + G.AGES[b] : nm(a) + ' passe à : ' + G.AGES[b], a, a === me);
    else if (k === 'sp') { view.special(a, b, c, d); if (a !== me) toast(nm(a) + ' lance ' + G.SPECIALS[b].name.toLowerCase(), a); }
    else if (k === 'zone') { if (a === me) { toast(b ? b === me + 1 ? 'Ta mine est de nouveau à toi !' : 'Tu prends ' + mineName(b) + ' !' : 'La mine centrale est à toi !', a, true); snd('up'); } else if (!b) toast(nm(a) + ' contrôle la mine centrale', a); else if (b === me + 1) toast(nm(a) + ' exploite ta mine !', a, true); }
    else if (k === 'lost') { if (a === me) { toast('Tu as perdu ' + mineName(c), a); snd('bad'); } }
    else if (k === 'ally') { if (a === me || b === me) { toast('Alliance secrète conclue avec ' + nm(a === me ? b : a), a === me ? b : a, true); snd('up'); } }
    else if (k === 'betray') { if (a === me || b === me) { toast(b === me ? nm(a) + ' rompt votre alliance !' : 'Tu romps ton alliance avec ' + nm(b), a, true); snd('horn'); } }
    else if (k === 'end') { if ((a === me || b === me) && S.players.filter(p => p.alive).length === 2) toast('Plus que deux joueurs : l’alliance prend fin !', a, true); }
    else if (k === 'dead') { if (b === me) { toast('Base de ' + nm(a) + ' rasée : +' + fmt(c) + ' or, ' + G.UPS[d].name + ' +1' + (f !== d ? ', ' + G.UPS[f].name + ' +1' : ''), a, true); snd('age'); } else toast(nm(b) + ' a rasé ' + (a === me ? 'ta base' : 'la base de ' + nm(a)), b, a === me); if (a === me && !over) { over = true; const left = S.players.filter(p => p.alive).length; setTimeout(() => left > 1 && ses && modal('Ta base est tombée', 'Tu as tenu ' + time(S.tick) + ' et vaincu ' + S.players[me].kills + ' ennemis.', [['Regarder la suite', 'blue', closeModal], [SALLE, 'red', goHome]]), 1800); snd('bad'); } }
    else if (k === 'win') { const w = a === me, s0 = ses; snd(w ? 'age' : 'bad'); setTimeout(() => { if (ses !== s0 || !S || S.winner < 0) return; const solo = !ses.room, p = S.players[me]; modal(w ? 'Victoire !' : nm(a) + ' l’emporte', (p ? 'Durée : ' + time(S.tick) + '\nEnnemis vaincus : ' + p.kills + '\nÂge atteint : ' + G.AGES[p.age] : 'Durée : ' + time(S.tick)), solo ? [['Rejouer', 'red', () => { ses.leave(); ses = session(); ses.solo(myName(), cfg.n, cfg.d); }], ['Retour au menu', 'grey', goHome]] : hub ? [['Rejouer ensemble', 'red', () => ses.encore()], [SALLE, 'grey', goHome]] : [['Retour au menu', 'red', goHome]]); }, 2200); }
  }
}
const time = t => { const s = Math.floor(t / 20); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function toast(m, who, hot) { const d = document.createElement('div'); d.textContent = m; if (who >= 0) d.style.setProperty('--c', TEAM.COLORS[who]); if (hot) d.className = 'hot'; const T = $('toasts'); T.append(d); while (T.children.length > (innerWidth < 700 ? 3 : 4)) T.firstChild.remove(); setTimeout(() => d.remove(), hot ? 5200 : 3600); }
let hintT; function hint(m, s) { $('hint').textContent = m; clearTimeout(hintT); if (s) hintT = setTimeout(() => $('hint').textContent = '', s * 1000); }
function modal(t, p, bs) { const m = $('modal'); m.querySelector('h2').textContent = t; m.querySelector('p').textContent = p; const b = m.querySelector('.btns'); b.textContent = ''; for (const [l, c, f] of bs) { const x = document.createElement('button'); x.className = 'big ' + c; x.textContent = l; x.onclick = f; b.append(x); } m.hidden = false; b.firstChild.focus({ preventScroll: true }); }
function closeModal() { $('modal').hidden = true; if (ses) ses.paused = false; }

/* étiquettes des bases et gains flottants */
let labs = [], gains = [];
function buildLabels(n) { const L = $('labels'); L.textContent = ''; gains = []; labs = []; for (let i = 0; i < n; i++) { const d = document.createElement('div'); d.innerHTML = '<span></span><div class="hp"><u></u></div>'; L.append(d); labs.push(d); } }
function gain(x, z, g) { if (gains.length > 14) return; const d = document.createElement('div'); d.className = 'gain'; d.textContent = '+' + g; $('labels').append(d); gains.push({ d, x, z, t: 0 }); }
function placeLabels(dt) {
  labs.forEach((d, i) => { const p = S.players[i], b = view.world.map.bases[i], q = view.screen(b.x, view.KH[p.age] + 2.2, b.z), on = p.alive && q.ok && q.x > -60 && q.x < innerWidth + 60 && q.y > 0 && q.y < innerHeight; d.style.display = on ? '' : 'none'; if (on) d.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`; });
  gains = gains.filter(g => { g.t += dt; if (g.t > 1.1) { g.d.remove(); return false; } const q = view.screen(g.x, 3 + g.t * 3, g.z); g.d.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`; g.d.style.opacity = q.ok ? Math.min(1, (1.1 - g.t) * 3) : 0; return true; });
}

/* liste des joueurs */
let rows = [];
function buildPlayers(n) { const P = $('players'); P.textContent = ''; rows = []; for (let i = 0; i < n; i++) { const d = document.createElement('div'); d.className = 'pl'; d.innerHTML = `<i style="background:${TEAM.COLORS[i]}"></i><button class="n"><b></b><small></small><div class="hp"><u></u></div></button>` + (i === me || me < 0 ? '' : '<button class="b al"><svg><use href="#i-pact"/></svg></button><button class="b at"><svg><use href="#i-sword"/></svg></button>'); d.querySelector('.n').onclick = () => { const b = view.world.map.bases[i]; view.focus(b.x, b.z); }; const al = d.querySelector('.al'), at = d.querySelector('.at'); if (al) { al.onclick = () => pact(i); at.onclick = () => attack(i); } P.append(d); rows.push(d); } }
function pact(j) { const p = S.players[me]; if (p.ally === j) modal('Rompre l’alliance ?', nm(j) + ' redeviendra ton ennemi tout de suite, et vos mines ne seront plus partagées.', [['Rompre', 'red', () => { act('k'); closeModal(); }], ['Garder l’alliance', 'grey', closeModal]]); else if (p.props >> j & 1) act('r', j); else if (act('p', j)) snd('buy'); }
function attack(j) { const p = S.players[me], ids = view.sel.size ? [...view.sel] : undefined, go = () => { if (act('o', 2, j, 0, ...(ids ? [ids] : []))) { const b = view.world.map.bases[j]; ping(b.x, b.z, '#e2453c'); route(b.x + Math.cos(b.inward) * 13, b.z + Math.sin(b.inward) * 13, '#ff5a48'); snd('horn'); } }; if (p.ally === j) modal('Attaquer ton allié ?', 'Attaquer ' + nm(j) + ' rompt votre alliance.', [['Trahir et attaquer', 'red', () => { go(); closeModal(); }], ['Annuler', 'grey', closeModal]]); else go(); }
const txt = (el, t) => { if (el.textContent !== t) el.textContent = t; }, cls = (el, c, on) => el.classList.toggle(c, !!on);

/* ---------- HUD ---------- */
let cardKey = '', goldPrev = 0, unitCount = 0;
function hud() {
  const s = S, p = s.players[me]; txt($('clock'), time(s.tick)); if (!ot && s.tick > 17 * 1200) { ot = true; toast('Crépuscule : les remparts s’affaiblissent de plus en plus !', -1, true); snd('horn'); } if (!sd && s.tick > G.SUDDEN * 1200) { sd = true; toast('Chute des empires : tiens le plus de mines, ou ta base s’effondre !', -1, true); snd('horn'); }
  s.players.forEach((q, i) => { const r = rows[i], n = r.querySelector('.n'); cls(r, 'me', i === me); cls(r, 'dead', !q.alive); txt(n.children[0], nm(i)); txt(n.children[1], q.alive ? p && p.ally === i ? 'Ton allié' : G.AGES[q.age].replace('Siècle des ', 'Les ') + (i === me && q.ally >= 0 ? ' + ' + nm(q.ally) : '') : 'éliminé'); n.children[2].style.display = q.alive ? '' : 'none'; n.querySelector('u').style.transform = `scaleX(${q.hpF.toFixed(3)})`; const l = labs[i]; txt(l.children[0], nm(i) + (p && p.ally === i ? ' (allié)' : '')); const u = l.querySelector('u'); u.style.transform = `scaleX(${q.hpF.toFixed(3)})`; u.style.background = TEAM.COLORS[i];
    const al = r.querySelector('.al'); if (al) { const at = r.querySelector('.at'), can = p.alive && q.alive; al.style.display = at.style.display = can ? '' : 'none'; if (can) { const mine = p.ally === i, few = s.players.filter(x => x.alive).length < 3; cls(al, 'on', mine); cls(al, 'ask', p.props >> i & 1); al.disabled = !mine && (few || p.ally >= 0); al.dataset.tip = al.ariaLabel = mine ? 'Rompre l’alliance avec ' + nm(i) : p.props >> i & 1 ? 'Annuler la proposition' : 'Proposer une alliance à ' + nm(i); cls(at, 'on', p.rally.k === 2 && p.rally.x === i); at.dataset.tip = at.ariaLabel = 'Attaquer ' + nm(i); } } });
  // les alliances des autres restent secrètes : on n'affiche que la sienne
  const zb = $('zonebar'), al = p ? p.ally : -1, own = z => p && z.owner >= 0 && (z.owner === me || z.owner === al), nb = s.mines.filter(own).length, hot = me >= 0 ? s.mines[me + 1] : null;
  if (zb.dataset.n !== String(s.n)) { zb.dataset.n = s.n; zb.innerHTML = '<div></div><span></span>'; s.mines.forEach((_, k) => { const b = document.createElement('button'); b.dataset.m = k; b.append(document.createElement('i')); zb.firstChild.append(b); }); }
  s.mines.forEach((z, k) => { const b = zb.firstChild.children[k], c = z.owner >= 0 ? TEAM.COLORS[z.owner] : z.cap >= 0 && z.prog ? TEAM.COLORS[z.cap] : '#ffe9a8'; b.className = (k ? '' : 'ctr ') + (k && k === me + 1 ? 'home ' : '') + (z.contested ? 'hot' : ''); b.firstChild.style.background = c; b.firstChild.style.transform = `scaleY(${z.owner < 0 && !z.prog ? 1 : Math.max(.12, z.prog / 100)})`; const t = (k ? k === me + 1 ? 'Ta mine' : 'Mine de ' + nm(k - 1) : 'Mine centrale') + ' : ' + (z.contested ? 'disputée' : z.owner >= 0 ? z.owner === me ? 'à toi' : 'tenue par ' + nm(z.owner) : 'libre'); if (b.dataset.tip !== t) b.dataset.tip = b.ariaLabel = t; });
  { const v = p && p.alive ? F.income(s, me) - F.passive(p) : 0; txt(zb.lastChild, !p || !p.alive ? 'Mines' : hot.owner >= 0 && !own(hot) ? 'Ta mine est prise !' : hot.contested ? 'Ta mine est attaquée !' : nb ? nb + (nb > 1 ? ' mines' : ' mine') + ' · +' + fmt(v) + '/s' : 'Aucune mine'); cls(zb, 'warn', p && p.alive && (hot.contested || hot.owner >= 0 && !own(hot))); }
  cls($('dock'), 'off', !p || !p.alive); $('shop').hidden = $('orders').hidden = $('gold').hidden = $('age').hidden = !p || !p.alive; if (!p || !p.alive) { $('asks').textContent = ''; return; }
  txt($('g-val'), fmt(p.gold)); txt($('g-inc'), '+' + F.income(s, me).toFixed(F.income(s, me) < 100 ? 1 : 0).replace('.', ',') + ' / s'); let pop = 0; unitCount = 0; for (const u of s.units) if (u.o === me) { pop += G.UNITS[u.t].pop; unitCount++; } for (const q of p.queue) pop += G.UNITS[q].pop; txt($('g-pop'), pop + '/' + F.cap(s.players));
  const at = $('age-track'); const ak = p.age + '|' + p.back; if (at.dataset.a !== ak) { at.dataset.a = ak; at.innerHTML = '<b>' + G.AGES[p.age] + '</b>' + G.AGES.map((_, i) => `<i class="${i <= p.age ? 'on' : ''}"></i>`).join(''); $('b-age').innerHTML = p.age < G.LAST ? `<span>Vers ${G.AGES[p.age + 1]}<br><b class="cost">${fmt(F.ageCost(p))}</b>${p.back ? `<em>−${Math.round(F.late(p) * 100)} %</em>` : ''}</span>` : ''; $('b-age').hidden = p.age >= G.LAST; } if (p.age < G.LAST) { const f = Math.min(1, p.gold / F.ageCost(p)); $('b-age').style.setProperty('--f', f.toFixed(3)); cls($('b-age'), 'ok', f >= 1); }
  // file de production
  const Q = $('queue'), qk = p.queue.join() + p.age + view.age0(p.age); if (Q.dataset.k !== qk) { Q.dataset.k = qk; Q.innerHTML = p.queue.map((t, i) => `<button data-q="${i}" data-tip="Annuler" aria-label="Annuler ${esc(G.UNITS[t].names[p.age])}"><img alt="${esc(G.UNITS[t].names[p.age])}" src="${view.portrait('u', t, p.age, me)}">${i ? '' : '<i></i>'}</button>`).join(''); } const qi = Q.querySelector('i'); if (qi) qi.style.transform = `scaleX(${p.qp.toFixed(2)})`;
  cards(p, pop);
  cls($('o-zone'), 'on', p.rally.k === 1 && p.rally.x === 0); cls($('o-home'), 'on', p.rally.k === 1 && p.rally.x === me + 1); cls($('o-def'), 'on', p.rally.k === 0); const sp = $('o-sp'), cost = F.spCost(p); sp.firstChild.style.transform = `scaleY(${(p.spCd / G.SP_CD).toFixed(3)})`; cls(sp, 'ok', p.spCd <= 0 && p.gold >= cost); txt(sp.lastChild, G.SPECIALS[p.age].name + (p.spCd > 0 ? ' (' + p.spCd + ' s)' : ' · ' + fmt(cost)));
  // propositions d'alliance reçues
  const A = $('asks'); s.players.forEach((q, i) => { let d = A.querySelector(`[data-i="${i}"]`); const on = q.alive && q.props >> me & 1 && p.ally < 0; if (on && !d) { d = document.createElement('div'); d.className = 'ask'; d.dataset.i = i; const t = document.createElement('span'), y = document.createElement('button'), n = document.createElement('button'); t.textContent = nm(i) + ' te propose une alliance'; y.textContent = 'Accepter'; n.textContent = 'Refuser'; y.onclick = () => act('p', i); n.onclick = () => { act('r', i); d.remove(); }; d.append(t, y, n); A.append(d); snd('up'); } else if (!on && d) d.remove(); });
  // alerte
  if (p.hpF < (hud.hp || 1) - .004 && performance.now() - lastHurt > 14000) { lastHurt = performance.now(); toast('Ta base est attaquée !', me, true); snd('horn'); } hud.hp = p.hpF;
}
function cards(p, pop) {
  const key = tab + p.age + view.age0(p.age) + '|' + (tab === 'u' ? '' : tab === 'k' ? p.up.join() : p.tur.map(t => t ? t.type + ':' + t.lvl : '-').join()); const C = $('cards');
  if (key !== cardKey) {
    const sx = C.scrollLeft; cardKey = key; document.querySelectorAll('#tabs button').forEach(b => cls(b, 'on', b.dataset.t === tab));
    if (tab === 'u') C.innerHTML = G.UNITS.map((u, t) => `<button class="card" data-a="t" data-v="${t}"><img alt="" src="${view.portrait('u', t, p.age, me)}"><kbd>${t + 1}</kbd><span class="t"><b>${esc(u.names[p.age])}</b><span class="cost">${fmt(F.unitCost(p, t))}</span></span></button>`).join('');
    else if (tab === 't') C.innerHTML = G.TURRETS.map((u, t) => `<button class="card" data-a="b" data-v="${t}"><img alt="" src="${view.portrait('t', t, p.age, me)}"><kbd>${t + 1}</kbd><span class="t"><b>${esc(u.names[p.age])}</b><span class="cost">${fmt(F.turCost(p, t))}</span></span></button>`).join('') + p.tur.map((t, i) => t ? `<div class="ts full"><b>${esc(G.TURRETS[t.type].names[p.age])}<br>Niveau ${t.lvl}</b>` + (t.lvl < G.TUR_MAX ? `<button class="go" data-a="v" data-v="${i}">Améliorer<br><span class="cost">${fmt(F.turUpCost(p, t))}</span></button>` : '<span>Niveau max</span>') + `<button class="sell" data-a="x" data-v="${i}">Vendre</button></div>` : `<div class="ts">Place libre</div>`).join('');
    else C.innerHTML = G.UPS.map((u, k) => `<button class="card up" data-a="u" data-v="${k}"><b>${u.name}</b><span class="lv">${p.up[k]}</span><small>${k === 3 ? '+' + (.85 * G.INC[p.age]).toFixed(1).replace('.', ',') + ' or / s' : esc(u.short)}</small>${p.up[k] < u.max ? `<span class="cost">${fmt(F.upCost(p, k))}</span>` : 'Max'}</button>`).join(''); cls(C, 'ups', tab === 'k'); C.scrollLeft = sx;
  }
  for (const b of C.querySelectorAll('[data-a]')) { const v = +b.dataset.v, a = b.dataset.a; let ok = true; if (a === 't') ok = p.gold >= F.unitCost(p, v) && pop + G.UNITS[v].pop <= F.cap(S.players) && p.queue.length < G.QMAX; else if (a === 'b') ok = p.gold >= F.turCost(p, v) && p.tur.some(t => !t); else if (a === 'u') ok = p.up[v] < G.UPS[v].max && p.gold >= F.upCost(p, v); else if (a === 'v') ok = p.tur[v] && p.gold >= F.turUpCost(p, p.tur[v]); cls(b, 'no', !ok); }
}
function buy(a, v) {
  if (!S || me < 0) return; const p = S.players[me]; let ok;
  if (a === 't') { ok = p.gold >= F.unitCost(p, v); let pop = 0; for (const u of S.units) if (u.o === me) pop += G.UNITS[u.t].pop; for (const q of p.queue) pop += G.UNITS[q].pop; if (ok && pop + G.UNITS[v].pop > F.cap(S.players)) { hint('Armée au complet : ' + F.cap(S.players) + ' places maximum', 2.5); snd('no'); return; } if (p.queue.length >= G.QMAX) { hint('File d’entraînement pleine', 2); snd('no'); return; } if (ok) ok = act('t', v); }
  else if (a === 'b') { const s = p.tur.findIndex(t => !t); if (s < 0) { hint('Les quatre emplacements sont pris', 2.5); snd('no'); return; } ok = p.gold >= F.turCost(p, v) && act('b', s, v); }
  else if (a === 'v') ok = p.tur[v] && p.gold >= F.turUpCost(p, p.tur[v]) && act('v', v); else if (a === 'x') ok = act('x', v); else if (a === 'u') { if (p.up[v] >= G.UPS[v].max) return; ok = p.gold >= F.upCost(p, v) && act('u', v); } else if (a === 'a') ok = p.gold >= F.ageCost(p) && act('a');
  if (ok) snd(a === 'u' || a === 'v' ? 'up' : 'buy'); else { hint('Pas assez d’or', 1.6); snd('no'); }
}
// pointerdown pour ne jamais perdre un clic quand les cartes se redessinent
let cp = null; $('cards').addEventListener('pointerdown', e => { const b = e.target.closest('[data-a]'); cp = b && { a: b.dataset.a, v: +b.dataset.v, x: e.clientX }; }); $('cards').addEventListener('pointerup', e => { if (cp && Math.abs(e.clientX - cp.x) < 10) buy(cp.a, cp.v); cp = null; }); $('cards').addEventListener('click', e => { if (e.detail === 0) { const b = e.target.closest('[data-a]'); if (b) buy(b.dataset.a, +b.dataset.v); } });
$('cards').addEventListener('wheel', e => { $('cards').scrollLeft += e.deltaY; }, { passive: true });
$('tabs').onclick = e => { if (e.target.dataset.t) { tab = e.target.dataset.t; hud(); } }; $('queue').onpointerdown = e => { const b = e.target.closest('[data-q]'); if (b) act('q', +b.dataset.q); };
$('b-age').onclick = () => buy('a'); $('o-zone').onclick = () => order(0, 0); $('o-home').onclick = () => { const m = view.world.map.mines[me + 1]; order(m.x, m.z); }; $('zonebar').onclick = e => { const b = e.target.closest('[data-m]'); if (b) { const m = view.world.map.mines[+b.dataset.m]; view.focus(m.x, m.z); } }; $('o-def').onclick = () => { const b = view.world.map.bases[me]; order(b.x, b.z); }; $('o-sp').onclick = () => power();
function power() { const p = S && S.players[me]; if (!p || !p.alive) return; if (aim) { aim = false; hint(''); } else if (p.spCd > 0) { hint('Prêt dans ' + p.spCd + ' s', 2); snd('no'); } else if (p.gold < F.spCost(p)) { hint('Pas assez d’or', 1.6); snd('no'); } else { aim = true; hint('Choisis où frapper'); } cls($('o-sp'), 'aim', aim); }
$('b-snd').onclick = () => { mute = !mute; Net.store('gda-mute', mute ? '1' : '0'); if (!mute) audio(); paintSnd(); }; const paintSnd = () => $('b-snd').querySelector('use').setAttribute('href', mute ? '#i-mute' : '#i-snd'); paintSnd();
$('b-pause').onclick = () => { ses.paused = true; modal('Pause', 'La partie reprend quand tu veux.', [['Continuer', 'red', closeModal], ['Quitter vers le menu', 'grey', goHome]]); };
$('b-exit').onclick = () => { if (!ses.room) ses.paused = true; modal('Quitter la partie ?', hub ? 'Un bot jouera à ta place. Tu pourras revenir dans la partie depuis la salle.' : ses.room ? 'Un bot prendra ta place. Tu pourras revenir depuis la liste des parties.' : 'Ta partie est sauvegardée, tu pourras la reprendre.', [['Rester', 'red', closeModal], ['Quitter', 'grey', goHome]]); };

/* ---------- Ordres et caméra ---------- */
let pings = []; const ping = (x, z, c) => pings.push({ x, z, c: World.lin(c), t: 0 });
// montre le chemin que prendront les troupes : du groupe concerné jusqu'à l'objectif
function route(x, z, c) { const map = view.world.map, L = [...view.u.values()].filter(v => v.o === me && (!view.sel.size || view.sel.has(v.id))); let sx = 0, sz = 0; if (L.length) { for (const v of L) { sx += v.x; sz += v.z; } sx /= L.length; sz /= L.length; let best = L[0]; for (const v of L) if (hyp(v.x - sx, v.z - sz) < hyp(best.x - sx, best.z - sz)) best = v; sx = best.x; sz = best.z; } else { const b = map.bases[me]; sx = b.x + Math.cos(b.inward) * 10.5; sz = b.z + Math.sin(b.inward) * 10.5; } if (hyp(sx - x, sz - z) > 14) view.route(map.path(sx, sz, x, z), c); }
const mineAt = (x, z) => view.world.map.mines.findIndex(m => hyp(x - m.x, z - m.z) < m.r - 1);
function order(x, z, sx, sy) { // un clic = mine, défense, attaque ou déplacement selon l'endroit
  if (!S || me < 0 || !S.players[me].alive) return; const map = view.world.map, ids = view.sel.size ? [...view.sel] : null; let k = 3, foe = null;
  if (sx !== undefined) { const al = S.players[me].ally; foe = view.aimed(sx, sy, o => o !== me && o !== al); if (foe && !ids && mineAt(foe.x, foe.z) >= 0) foe = null; if (foe) { x = foe.x; z = foe.z; } else { const i = view.castle(sx, sy); if (i >= 0 && i !== me) return attack(i); if (i === me) { x = map.bases[me].x; z = map.bases[me].z; } } }
  if (!foe) for (let i = 0; i < S.n; i++) if (S.players[i].alive && hyp(x - map.bases[i].x, z - map.bases[i].z) < 11) { if (i !== me) return attack(i); k = 0; } let mi = -1; if (!foe && k === 3 && (mi = mineAt(x, z)) >= 0) { k = 1; x = map.mines[mi].x; z = map.mines[mi].z; }
  const a = k === 1 ? ['o', 1, mi, 0] : ['o', k, Math.round(x * 10) / 10, Math.round(z * 10) / 10]; if (ids || foe) a.push(ids); if (foe) a.push(foe.id); if (act(...a)) { const c = foe ? '#ff6a4a' : k === 1 ? '#ffcb3d' : k === 0 ? '#7fd35c' : '#ffffff'; ping(x, z, c); route(x, z, c); snd('buy'); if (!unitCount) hint('Entraîne d’abord des troupes, elles iront là-bas', 3); }
}
// le pouvoir se centre sur la troupe ennemie visée à l'écran
const spot = (sx, sy, p) => { const al = S.players[me] ? S.players[me].ally : -1; return view.aimed(sx, sy, o => o !== me && o !== al) || p; };
const cv = $('view'), ptr = new Map(), keys = new Set(); let drag = null, pinch = 0, mouse = { x: 0, y: 0 };
const pan = (dx, dy) => { const k = view.dist * .00118 * (800 / innerHeight) * .85, c = Math.cos(view.rot), s = Math.sin(view.rot), y = dy * 1.25; view.goal.x -= (dx * c + y * s) * k; view.goal.z -= (-dx * s + y * c) * k; };
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => { if (view.menu) return; audio(); cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptr.size === 1) drag = { x: e.clientX, y: e.clientY, b: e.button, touch: e.pointerType === 'touch', mv: false }; else { drag = null; $('box').style.display = 'none'; const [a, b] = [...ptr.values()]; pinch = hyp(a.x - b.x, a.y - b.y); } });
cv.addEventListener('pointermove', e => {
  mouse.x = e.clientX; mouse.y = e.clientY; const o = ptr.get(e.pointerId); if (!o) return; const dx = e.clientX - o.x, dy = e.clientY - o.y; o.x = e.clientX; o.y = e.clientY;
  if (ptr.size > 1) { const [a, b] = [...ptr.values()], d = hyp(a.x - b.x, a.y - b.y); if (pinch) view.goal.d *= pinch / Math.max(20, d); pinch = d; pan(dx / 2, dy / 2); return; }
  if (!drag) return; if (!drag.mv && hyp(e.clientX - drag.x, e.clientY - drag.y) > (drag.touch ? 10 : 6)) drag.mv = true; if (!drag.mv) return;
  if (drag.touch || drag.b !== 0) pan(dx, dy); else if (me >= 0) { const B = $('box').style; B.display = 'block'; B.left = Math.min(drag.x, e.clientX) + 'px'; B.top = Math.min(drag.y, e.clientY) + 'px'; B.width = Math.abs(e.clientX - drag.x) + 'px'; B.height = Math.abs(e.clientY - drag.y) + 'px'; }
});
const up = e => {
  ptr.delete(e.pointerId); pinch = 0; const d = drag; if (ptr.size) return; drag = null; $('box').style.display = 'none'; if (!d || e.type === 'pointercancel' || view.menu || !S) return;
  if (d.mv) { if (!d.touch && d.b === 0 && me >= 0) { view.sel.clear(); const x0 = Math.min(d.x, e.clientX), x1 = Math.max(d.x, e.clientX), y0 = Math.min(d.y, e.clientY), y1 = Math.max(d.y, e.clientY); for (const v of view.u.values()) if (v.o === me) { const q = view.screen(v.x, v.y + 1, v.z); if (q.x > x0 && q.x < x1 && q.y > y0 && q.y < y1) view.sel.add(v.id); } if (view.sel.size) hint(view.sel.size + ' troupes sélectionnées. Clique pour les envoyer, Échap pour annuler'); else hint(''); } return; }
  const p = view.pick(e.clientX, e.clientY); if (!p) return;
  if (d.b === 2 && (aim || view.sel.size)) { aim = false; view.sel.clear(); hint(''); cls($('o-sp'), 'aim', false); return; } if (d.b === 1) return;
  if (aim) { aim = false; hint(''); cls($('o-sp'), 'aim', false); const q = spot(e.clientX, e.clientY, p); act('s', Math.round(q.x * 10) / 10, Math.round(q.z * 10) / 10); return; } order(p.x, p.z, e.clientX, e.clientY);
};
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('wheel', e => { e.preventDefault(); if (!view.menu) view.goal.d *= Math.exp(Math.max(-100, Math.min(100, e.deltaY)) * .0013); }, { passive: false });
const MOVE = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [1, 0], ArrowLeft: [1, 0], KeyD: [-1, 0], ArrowRight: [-1, 0] };
addEventListener('keydown', e => { if (view.menu || e.ctrlKey || e.metaKey) return; if (MOVE[e.code]) { keys.add(e.code); e.preventDefault(); return; } if (e.repeat || !$('modal').hidden) return; const d = /^(Digit|Numpad)([1-9])$/.exec(e.code); if (d) { const v = d[2] - 1, a = { u: 't', t: 'b', k: 'u' }[tab]; if (v < { u: 5, t: 3, k: G.UPS.length }[tab]) buy(a, v); } else if (e.code === 'Escape') { view.sel.clear(); aim = false; hint(''); cls($('o-sp'), 'aim', false); } else if (e.code === 'Space') { e.preventDefault(); if (me >= 0) { const b = view.world.map.bases[me]; view.focus(b.x, b.z); } } else if (e.code === 'Tab') { e.preventDefault(); tab = { u: 't', t: 'k', k: 'u' }[tab]; hud(); } else if (e.code === 'KeyR') power(); });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());

/* ---------- Infobulles ---------- */
const tip = $('tip'); let tipEl = null, tipXY = null, tipK = '';
const stat = (ic, n, l) => `<span class="st ${ic}"><svg><use href="#i-${ic}"/></svg><b>${n}</b>${l}</span>`, num = v => Math.round(v).toLocaleString('fr-FR');
function unitTip(p, t, age, f) { const h = F.unitHp(p, t, age); return `<h3>${esc(G.UNITS[t].names[age])}</h3><div>${stat('heart', f === undefined ? num(h) : num(Math.max(1, h * f)) + ' / ' + num(h), f === undefined ? 'vie' : '')}${stat(t === 3 ? 'plus' : 'sword', num(F.unitDmg(p, t, age)), t === 3 ? 'soin' : 'dégâts')}</div>`; }
// troupe du champ de bataille sous la souris
function unitAt(x, y) { let best = null, bd = 26; for (const v of view.u.values()) { const q = view.screen(v.x, v.y + 1.6, v.z); if (!q.ok) continue; const d = hyp(q.x - x, q.y - y); if (d < bd) { bd = d; best = v; } } return best; }
function showTip() {
  let h = '', x, y, below = false; const p = S && S.players[me];
  if (tipEl && tipEl.isConnected && !view.menu) {
    const r = tipEl.getBoundingClientRect(), a = tipEl.dataset.a, v = +tipEl.dataset.v; x = r.left + r.width / 2; y = (a ? $('shop').getBoundingClientRect().top : r.top) - 10; // au-dessus de la boutique, sans cacher les autres cartes
    if (y < 120) { y = r.bottom + 10; below = true; }
    if (tipEl.dataset.tip) h = `<p>${esc(tipEl.dataset.tip)}</p>`;
    else if (p && a === 't') h = unitTip(p, v, p.age);
    else if (p && a === 'b') h = `<h3>${esc(G.TURRETS[v].names[p.age])}</h3><div>${stat('sword', num(F.turDmg(p, { type: v, lvl: 1 })), 'dégâts')}</div><p>${esc(G.TURRETS[v].desc)}</p>`;
    else if (a === 'u') h = `<h3>${esc(G.UPS[v].name)}</h3><p>${esc(G.UPS[v].desc)}</p>`;
  } else if (tipXY && S && !view.menu && !drag && !aim) { const v = unitAt(tipXY.x, tipXY.y); if (v) { const q = view.screen(v.x, v.y + 4.4, v.z); x = q.x; y = q.y - 6; h = unitTip(S.players[v.o], v.t, v.age, v.hpF); } }
  if (h !== tipK) { tipK = h; tip.innerHTML = h; } tip.hidden = !h; if (!h) return;
  const w = tip.offsetWidth / 2 + 8, X = Math.max(w, Math.min(innerWidth - w, x)); cls(tip, 'below', below); tip.style.setProperty('--ax', (x - X).toFixed(1) + 'px'); tip.style.transform = `translate(${X.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,${below ? '0' : '-100%'})`;
}
addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') { tipEl = tipXY = null; return; } const el = e.target.closest ? e.target.closest('#hud [data-tip],#cards [data-a=t],#cards [data-a=b],#cards [data-a=u]') : null; tipXY = e.target === cv ? { x: e.clientX, y: e.clientY } : null; if (el !== tipEl) { tipEl = el; showTip(); } });
document.addEventListener('pointerleave', () => { tipEl = tipXY = null; });

/* ---------- Mini-carte ---------- */
const mc = $('mini'), mx = mc.getContext('2d'); let bg = null, mt = 0;
const MK = m => (m.R + 30) / 160;
function miniBg(n) { // vue d'avion tirée du vrai relief
  const w = view.world, m = w.map, c = bg = document.createElement('canvas'); c.width = c.height = 320; const x = c.getContext('2d'), im = x.createImageData(320, 320), k = MK(m), S = w.S, N = w.GN; for (let j = 0; j < 320; j++) for (let i = 0; i < 320; i++) { const u = (i - 160) * k, v = (j - 160) * k, q = (Math.round((v + w.half) / (2 * w.half) * (N - 1)) * N + Math.round((u + w.half) / (2 * w.half) * (N - 1))) * 4, h = w.vh(u, v), sh = Math.max(.6, Math.min(1.35, 1 + (w.vh(u + 1.6, v + 1.2) - w.vh(u - 1.6, v - 1.2)) * -.16)); let C = [112, 158, 66]; const mix = (d, t) => { C = C.map((a, z) => a + (d[z] - a) * t); }; if (S[q] > 90) mix([196, 142, 92], Math.min(1, S[q] / 170)); mix([46, 94, 48], S[q + 1] / 255 * .9); mix(h > 10 ? [235, 240, 246] : [134, 128, 118], S[q + 2] / 255); mix([222, 200, 150], S[q + 3] / 255); if (h < -.45) C = h < -3 ? [34, 104, 146] : [66, 158, 188]; else C = C.map(a => a * sh); im.data.set([...C, 255], (j * 320 + i) * 4); } x.putImageData(im, 0, 0);
  x.fillStyle = '#d8c8a8'; x.strokeStyle = '#4a4034'; x.lineWidth = 2; for (const b of m.bridges) { x.save(); x.translate(160 + b.x / k, 160 + b.z / k); x.rotate(b.a); x.fillRect(-3.5, -8, 7, 16); x.strokeRect(-3.5, -8, 7, 16); x.restore(); }
}
function mini() { if (!S || !bg) return; const k = MK(view.world.map), P = (x, z) => [x / k, z / k]; mx.setTransform(1, 0, 0, 1, 0, 0); mx.clearRect(0, 0, 320, 320); mx.translate(160, 160); mx.rotate(view.rot); mx.drawImage(bg, -160, -160); S.mines.forEach((z, i) => { const m = view.world.map.mines[i], [x, y] = P(m.x, m.z), r = i ? 9 : 14; mx.save(); mx.translate(x, y); mx.rotate(-view.rot + Math.PI / 4); mx.fillStyle = z.owner >= 0 ? TEAM.COLORS[z.owner] : '#ffe9a8'; mx.fillRect(-r * .8, -r * .8, r * 1.6, r * 1.6); mx.lineWidth = z.contested && S.tick % 20 < 10 ? 6 : 3; mx.strokeStyle = z.contested ? '#ffcb3d' : '#fff'; mx.strokeRect(-r * .8, -r * .8, r * 1.6, r * 1.6); mx.restore(); });
  S.players.forEach((p, i) => { const b = view.world.map.bases[i], [x, y] = P(b.x, b.z); mx.beginPath(); mx.arc(x, y, 13, 0, 7); mx.fillStyle = p.alive ? TEAM.COLORS[i] : '#4a4a45'; mx.fill(); mx.lineWidth = i === me ? 5 : 3; mx.strokeStyle = i === me ? '#fff' : '#1c2a20'; mx.stroke(); }); for (const v of view.u.values()) { const [x, y] = P(v.x, v.z); mx.fillStyle = '#1c2a20'; mx.fillRect(x - 4.5, y - 4.5, 9, 9); mx.fillStyle = TEAM.COLORS[v.o]; mx.fillRect(x - 3, y - 3, 6, 6); }
  const Rt = view.trailP; if (Rt) { mx.beginPath(); Rt.p.forEach((q, i) => { const [x, y] = P(q.x, q.z); i ? mx.lineTo(x, y) : mx.moveTo(x, y); }); mx.strokeStyle = '#fff'; mx.lineWidth = 4; mx.setLineDash([8, 6]); mx.stroke(); mx.setLineDash([]); }
  const [cx, cy] = P(view.tgt.x, view.tgt.z), w = view.dist * .36 * innerWidth / innerHeight / k, h = view.dist * .42 / k; mx.save(); mx.translate(cx, cy); mx.rotate(-view.rot); mx.strokeStyle = '#fff'; mx.lineWidth = 3; mx.strokeRect(-w, -h, w * 2, h * 2); mx.restore(); }
const mm = e => { if (!(e.buttons & 3) || !S) return; const r = mc.getBoundingClientRect(), k = MK(view.world.map) * 160 / (r.width / 2), u = (e.clientX - r.left - r.width / 2) * k, v = (e.clientY - r.top - r.height / 2) * k, c = Math.cos(-view.rot), s = Math.sin(-view.rot); const X = u * c - v * s, Z = u * s + v * c; if (e.buttons & 2) { if (e.type === 'pointerdown') order(X, Z); return; } view.focus(X, Z); }; mc.addEventListener('contextmenu', e => e.preventDefault()); mc.addEventListener('pointerdown', e => { mc.setPointerCapture(e.pointerId); mm(e); }); mc.addEventListener('pointermove', mm);

/* ---------- Boucle ---------- */
let lastT = 0, slow = 0, frames = 0, heavy = false;
function loop(t) {
  requestAnimationFrame(loop); const raw = (t - lastT) / 1000; lastT = t; const dt = Math.min(.1, Math.max(.001, raw));
  if (demo) { demo.t += dt; let k = 0; while (demo.t > .05 && k++ < 3) { demo.t -= .05; demo.step(); if (demo.tick % 2 === 0) view.snap(G.decode(G.encode(demo)), .15); } for (const e of demo.events) if (e[1] === 'sp' && !e.seen) { e.seen = 1; view.special(e[2], e[3], e[4], e[5]); } if (demo.winner >= 0 && (demo.end = (demo.end || 0) + dt) > 5) startDemo(); }
  else if (S) { let x = 0, y = 0; for (const k of keys) { x += MOVE[k][0]; y += MOVE[k][1]; } if (x || y) pan(x * dt * 900, y * dt * 900); }
  if (!view.world) return;
  if (heavy) { heavy = false; view.lighter(); } // juste avant de dessiner, sinon l'écran clignote
  view.frame(dt);
  if (tipEl && !tipEl.isConnected) { const s = ['a', 'v'].map(k => tipEl.dataset[k] === undefined ? '' : `[data-${k}="${tipEl.dataset[k]}"]`).join(''); tipEl = s ? document.querySelector('#cards ' + s) : null; } showTip();
  if (S && !demo) { placeLabels(dt); if ((mt += dt) > .1) { mt = 0; mini(); } }
  // qualité adaptative : on baisse la résolution avant de perdre en fluidité
  if (raw < 2 && !document.hidden) { slow += raw > .025 ? 1 : 0; if (++frames >= 50) { if (slow > 32) heavy = true; slow = frames = 0; } }
}
const unveil = () => { $('load').style.opacity = 0; $('load').style.pointerEvents = 'none'; };
// dans le Hub, pas de menu : on entre directement dans la partie de sa table
function startHub() { $('load').textContent = 'Connexion à la partie…'; ses = new Net.HubSession({ start: (n, m) => { onStart(n, m); setTimeout(unveil, 150); }, snap: onSnap, wait: t => { $('load').textContent = t; }, note: m => toast(m) }); }
const boot = async () => {
  const L = $('load'), say = t => L.textContent = t; try { say('Chargement du décor…'); await Fig.need('w'); say('Réveil des tribus…'); await Fig.need(0); } catch (e) { say('Le jeu n’a pas pu charger ses modèles. Recharge la page.'); console.error(e); return; }
  try { view = new View(cv); } catch (e) { $('load').textContent = 'Ce navigateur ne permet pas la 3D (WebGL). Essaie avec Chrome, Edge, Firefox ou Safari à jour.'; console.error(e); return; }
  view.start(); view.onSound = snd; const f0 = view.frame.bind(view); view.frame = dt => { view.extra = () => { pings = pings.filter(p => (p.t += dt) < .7); for (const p of pings) view.ring(p.x, p.z, 1 + p.t * 5, p.c, 1 - p.t / .7, 1); if (aim && S) { let p = view.pick(mouse.x, mouse.y); if (p) p = spot(mouse.x, mouse.y, p); if (p) view.ring(p.x, p.z, G.SP_R, World.lin('#ff6a4a'), 1, 2); } }; f0(dt); };
  addEventListener('resize', () => view.size()); $('b-resume').hidden = !Net.store('gda-solo'); if (hub) startHub(); else startDemo(); (async () => { for (const a of [3, 5, 7, 9, 1, 2, 4, 6, 8]) { try { await Fig.need(a); } catch (e) { console.error(e); } await new Promise(r => setTimeout(r, 60)); } })(); Net.ticker(() => ses && ses.tick()); requestAnimationFrame(loop); if (!hub) setTimeout(unveil, 150); window.game = { get view() { return view; }, get ses() { return ses; }, get S() { return S; } };
};
setTimeout(boot, 30);
}
