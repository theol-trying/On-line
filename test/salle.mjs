// Test de la SALLE : bannissement, tournoi, traînées de Tron en suites, fin par le temps à Tanks, fusion des records.
//
//    node test/salle.mjs          (npm test le lance après test/bomberman-coincement.mjs)
//
// Garde les règles de la salle ajoutées le 22/12 (tournoi sur mesure, bots gardés d'un jeu à l'autre, joueur absent remplacé par un
// bot, pronostics des éliminés) et les corrections du même jour, trouvées en relisant tout le projet :
//   1. un joueur banni revenait en ouvrant un nouvel onglet (seule son identité, propre à l'onglet, était retenue) ;
//   2. tournoi : sans pseudo on n'était jamais classé, deux pseudos identiques cumulaient ;
//   3. Tron renvoyait toute la traînée à chaque pas (46 Ko/s par joueur à 10, 7 depuis) : seule la suite part, et le client doit
//      reconstruire exactement le même tracé ;
//   4. une manche de Tanks entre absents ne finissait jamais ;
//   5. un record de tour battu avant la lecture de la sauvegarde était perdu à la fusion.
// Vrais serveurs, dossier temporaire, clé admin de test. Sort en code 1 au moindre échec.
// Sans argument, les blocs tournent EN MÊME TEMPS, chacun avec son serveur (ports 3981 et suivants) ; `node test/salle.mjs bots` n'en lance qu'un.
import { spawn } from 'child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BLOCS = ['ban', 'tournoi', 'bots', 'tron', 'tanks', 'records'], voulu = process.argv[2];
if (!voulu) {
  const res = await Promise.all(BLOCS.map(b => new Promise(r => {
    const p = spawn(process.execPath, [fileURLToPath(import.meta.url), b], { cwd: ROOT }); let s = '';
    p.stdout.on('data', d => { s += d; }); p.stderr.on('data', d => { s += d; }); p.on('exit', code => { console.log(s.trimEnd()); r(code); });
  })));
  const n = res.filter(c => c !== 0).length;
  console.log(n ? '\n✗ ' + n + ' bloc(s) en échec' : '\n✅ Salle : bannissement, tournoi, absents, pronostics, suites, temps et records conformes');
  process.exit(n ? 1 : 0);
}
const PORT = Number(process.env.SALLE_PORT || 3981 + BLOCS.indexOf(voulu)), CLE = 'cle-de-test';
const TMP = mkdtempSync(join(tmpdir(), 'online-salle-'));
for (const k of ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'LEADERBOARD_KEY', 'AVATAR_KEY', 'ADMIN_KEY', 'LEADERBOARD_FILE']) delete process.env[k];
const wait = ms => new Promise(r => setTimeout(r, ms));
const attendre = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await wait(40); } return !!f(); };
let echecs = 0;
const ok = (nom, cond, detail) => { console.log((cond ? '  ✓ ' : '  ✗ ') + nom + (cond || !detail ? '' : ' — ' + detail)); if (!cond) echecs++; };
const bloc = (cle, titre) => { if (voulu !== cle) return false; console.log(titre); return true; };
const appareil = n => String(n).padStart(32, '0');

const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), ADMIN_KEY: CLE, SALLE_VITE: '1', REGLE_SURPRISE: 'jamais', LEADERBOARD_FILE: join(TMP, 'lb.json') } });
let journal = ''; srv.stdout.on('data', d => { journal += d; }); srv.stderr.on('data', d => { journal += d; });
if (!await attendre(() => /démarrée/.test(journal), 8000)) { console.log('✗ le serveur ne démarre pas\n' + journal); process.exit(1); }

/* o : { d: appareil, t: jeton, v: 2 = lit les suites, cle } */
function client(nom, o = {}) {
  const c = { etat: null, lb: {}, notes: [], suites: 0, octets: 0, ecarts: 0, controles: 0 };
  const q = [o.v ? 'v=' + o.v : '', o.d ? 'd=' + o.d : '', o.t ? 't=' + o.t : ''].filter(Boolean).join('&');
  c.ws = new WebSocket('ws://localhost:' + PORT + '/' + (q ? '?' + q : ''));
  c.envoie = m => { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(m)); };
  c.jeu = m => c.envoie({ t: 'g', m });
  c.ws.onclose = () => { c.ferme = true; };
  c.ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.t === 'hello') { c.id = m.you.id; c.jeton = m.you.token; } else if (m.t === 'room') c.salle = m; else if (m.t === 'tour') { c.tour = m; if (c.surTour) c.surTour(m); }
    else if (m.t === 'absent') c.absent = m.etat; else if (m.t === 'pronos') { if (m.l) c.pronos = m.l; if (m.res) c.res = m.res; } else if (m.t === 'lb') c.lb[m.g] = m.board;
    else if (m.t === 'exclu') c.exclu = m.min; else if (m.t === 'note') c.notes.push(m.m);
    if (m.t !== 'state') return;
    if (m.gs === undefined && c.etat && c.etat.gs === 'play') c.octets += e.data.length;
    const av = c.etat, s = Object.assign({}, av, m);
    if (m.players && av && av.gs === 'play' && s.gs === 'play') {       // instantané complet en pleine manche : le tracé reconstruit doit être le même (au dernier point près : un pas de plus)
      m.players.forEach((p, i) => { const a = av.players[i].path || [], n = a.length - 1; if (n < 5) return; c.controles++; if (JSON.stringify(a.slice(0, n)) !== JSON.stringify((p.path || []).slice(0, n))) c.ecarts++; });
    }
    if (m.pd && av && av.players) {
      const arr = av.players.slice();
      for (const [i, d, sx] of m.pd) { const x = Object.assign({}, arr[i], d); if (sx) for (const f in sx) { c.suites++; x[f] = arr[i][f].slice(0, sx[f][0]).concat(sx[f][1]); } arr[i] = x; }
      s.players = arr;
    }
    delete s.pd; c.etat = s;
  };
  c.pret = new Promise(r => { c.ws.onopen = () => { if (o.cle) c.envoie({ t: 'auth', key: o.cle }); if (nom) c.envoie({ t: 'name', name: nom }); r(); }; });
  return c;
}
const fermer = async cs => { for (const c of cs) c.ws.close(); await wait(250); };
const entre = async c => { await attendre(() => c.exclu !== undefined || c.salle, 1500); return c.exclu === undefined && !!c.salle; };

if (bloc('ban', '\n▶ bannissement')) {
  const gm = client('Arbitre', { d: appareil(1), cle: CLE }), a = client('Vilain', { d: appareil(2) }), a2 = client('Vilain bis', { d: appareil(2) });
  await Promise.all([gm.pret, a.pret, a2.pret]); await wait(300);
  gm.envoie({ t: 'kick', id: a.id, ban: 600 });
  ok('le banni est coupé, ses autres onglets aussi', await attendre(() => a.ferme && a2.ferme, 2000));
  const neuf = client('Innocent ?', { d: appareil(2) }), meme = client('Vilain', { d: appareil(2), t: a.jeton }), ami = client('Ami', { d: appareil(3) });
  ok('nouvel onglet du même navigateur : refusé, avec la durée restante', !await entre(neuf) && neuf.exclu === 10, 'exclu=' + neuf.exclu);
  ok('même onglet : refusé', !await entre(meme));
  ok('un autre joueur entre normalement', await entre(ami));
  gm.envoie({ t: 'kick', id: ami.id, ban: 0 }); await attendre(() => ami.ferme, 2000);
  const retour = client('Ami', { d: appareil(3), t: ami.jeton });
  ok('expulsé (sans bannissement) : il revient tout de suite', ami.exclu === 0 && await entre(retour));
  const essai = client('Essai', { d: appareil(1) }); await essai.pret; await wait(200);     // le game master essaie dans un 2e onglet du même navigateur
  gm.envoie({ t: 'kick', id: essai.id, ban: 600 }); await attendre(() => essai.ferme, 2000);
  const gm2 = client('Arbitre', { d: appareil(1), t: gm.jeton, cle: CLE });
  ok('bannir un de ses propres onglets ne ferme pas la porte au game master', await entre(gm2));
  await fermer([gm, gm2, neuf, meme, ami, retour, essai]);
}

if (bloc('tournoi', '\n▶ tournoi sur mesure à 10 (deux sans pseudo, deux « Zoé »)')) {
  const noms = ['Zoé', 'Zoé', '', '', 'Ana', 'Bob', 'Cleo', 'Dan', 'Eve', 'Fred'], cs = [];
  for (const [i, n] of noms.entries()) { const c = client(n, { d: appareil(20 + i), v: 2 }); await c.pret; cs.push(c); await wait(40); }
  await wait(300); const h = cs[0], vus = [];
  const la = setInterval(() => cs.forEach(c => c.envoie({ t: 'png', ts: 1, a: 1 })), 500);        // présents (sinon des bots les remplacent), mais personne ne tourne : manches courtes
  h.surTour = m => { if (m.on && vus[m.idx] === undefined) vus[m.idx] = m.game; };
  h.envoie({ t: 'tour', jeux: ['tron', 'snake', 'constructor'], n: 3 });
  ok('2 jeux choisis, 3 manches', await attendre(() => h.tour && h.tour.on && h.tour.total === 3 && ['tron', 'snake'].includes(h.tour.game), 1500), JSON.stringify(h.tour));
  ok('la 1re manche part toute seule (personne n\'a cliqué sur « Prêt »)', await attendre(() => h.etat && h.etat.gs === 'play', 6000), h.etat && h.etat.gs);
  await attendre(() => h.tour.scores.length, 15000);
  const noms2 = h.tour.scores.map(s => s.name);
  ok('les 10 joueurs sont classés', noms2.length === 10, noms2.join(', '));
  ok('sans pseudo : « Joueur 1 » et « Joueur 2 »', noms2.includes('Joueur 1') && noms2.includes('Joueur 2'), noms2.join(', '));
  ok('pseudos identiques : deux lignes distinctes', noms2.includes('Zoé') && noms2.includes('Zoé (2)'), noms2.join(', '));
  ok('chacun a au moins 1 point', h.tour.scores.every(s => s.pts >= 1));
  ok('les 3 manches s\'enchaînent, jamais deux fois le même jeu de suite', await attendre(() => h.tour.done, 45000) && vus.length === 3 && vus[0] !== vus[1] && vus[1] !== vus[2], vus.join(', '));
  clearInterval(la); await fermer(cs);
}

if (bloc('bots', '\n▶ bots gardés, joueur absent, pronostics')) {
  const a = client('Ana', { v: 2, d: appareil(50) }); await a.pret; await wait(100);        // première arrivée : c'est elle l'hôte
  const b = client('Bob', { v: 2, d: appareil(51) }); await b.pret; await wait(300);
  a.envoie({ t: 'pick', id: 'sumo' }); await wait(200);
  for (let i = 0; i < 4; i++) { a.jeu({ t: 'bots' }); await wait(60); } a.jeu({ t: 'botdiff' }); await wait(500);
  ok('4 bots en « Difficile » au Sumo', a.etat.botCount === 4 && a.etat.botDiff === 2, a.etat.botCount + ' / ' + a.etat.botDiff);
  a.envoie({ t: 'pick', id: 'tank' }); ok('gardés à Tanks', await attendre(() => a.etat.winTarget !== undefined && a.etat.botCount === 4 && a.etat.botDiff === 2, 1500), a.etat.botCount + ' / ' + a.etat.botDiff);
  a.envoie({ t: 'pick', id: 'pong' }); ok('gardés à Pong (échelle « hard »)', await attendre(() => a.etat.opts && a.etat.botCount === 4 && a.etat.opts.botDiff === 'hard', 1500), a.etat.botCount + ' / ' + (a.etat.opts && a.etat.opts.botDiff));
  a.envoie({ t: 'pick', id: 'sumo' }); await wait(200);
  a.envoie({ t: 'pick', id: 'foot' }); await wait(300);
  const siege = c => c.salle.players.find(p => p.id === c.id).s, bouge = setInterval(() => a.jeu({ t: 'input', up: Math.random() < 0.5 }), 300);
  a.envoie({ t: 'ready', v: true }); b.envoie({ t: 'ready', v: true });
  await attendre(() => a.etat.gs === 'play', 6000);
  const bob = () => a.etat.players[siege(b)], x0 = bob().x, y0 = bob().y;                  // Bob ne touche à rien ; Ana joue
  ok('l\'absent est prévenu', await attendre(() => b.absent === 1, 4000));
  ok('puis un bot tient son siège, qui reste le sien', await attendre(() => b.absent === 2 && bob().bot && bob().name === 'Bob', 3000));
  ok('la salle le sait', a.notes.some(n => /bot joue à la place de Bob/.test(n)) && a.salle.players.some(p => p.name === 'Bob' && p.abs === 2));
  ok('le bot joue vraiment', await attendre(() => Math.hypot(bob().x - x0, bob().y - y0) > 20, 4000), JSON.stringify([bob().x - x0, bob().y - y0]));
  ok('Ana, qui joue, n\'est pas remplacée', !a.absent && !a.etat.players[siege(a)].bot);
  b.envoie({ t: 'la' }); ok('au premier geste, Bob reprend la main', await attendre(() => b.absent === 0 && !bob().bot, 1500));
  const tient = setInterval(() => b.envoie({ t: 'png', ts: 1, a: 1 }), 500);
  const spec = client('Spec', { v: 2, d: appareil(52) }); await spec.pret; await attendre(() => spec.etat && spec.etat.gs === 'play', 2000);
  a.envoie({ t: 'prono', seat: siege(b) }); await wait(200); ok('un joueur encore en lice ne parie pas', !(a.pronos || []).length);
  spec.envoie({ t: 'prono', seat: siege(b) }); spec.envoie({ t: 'prono', seat: siege(a) });
  ok('un spectateur parie, une seule fois', await attendre(() => (a.pronos || []).length, 1500) && a.pronos.length === 1 && a.pronos[0].n === 'Spec' && a.pronos[0].s === siege(b), JSON.stringify(a.pronos));
  a.envoie({ t: 'pick', id: 'x' }); clearInterval(bouge); clearInterval(tient); a.jeu({ t: 'abort' }); await wait(200);
  a.envoie({ t: 'pick', id: 'tron' }); await wait(300); a.envoie({ t: 'ready', v: true }); b.envoie({ t: 'ready', v: true }); spec.envoie({ t: 'ready', v: true });   // manche courte jusqu'au bout
  await attendre(() => a.etat.gs === 'play', 6000); await attendre(() => { const p = a.etat.players[siege(a)]; return !p.alive; }, 8000);
  const cible = a.etat.players.find(p => p.playing && p.alive); if (cible) a.envoie({ t: 'prono', seat: cible.seat });
  ok('fin de manche : le résultat des pronostics est annoncé et compté', await attendre(() => a.res && a.lb.pronos && a.lb.pronos.some(e => e.name === 'Ana' && e.paris >= 1), 60000), JSON.stringify([a.res, a.lb.pronos]));
  if (a.res) ok('… et il est juste', a.res[0].ok === (a.etat.winner >= 0 && cible.team === a.etat.winner), JSON.stringify([a.res, a.etat.winner, cible.team]));
  await fermer([a, b, spec]);
}

if (bloc('tron', '\n▶ Tron : la traînée voyage en suites')) {
  const a = client('A', { v: 2, d: appareil(40) }); await a.pret; await wait(200);
  a.envoie({ t: 'pick', id: 'tron' }); await wait(200);
  for (let i = 0; i < 9; i++) { a.jeu({ t: 'bots' }); await wait(30); }
  let t0 = 0, manches = 0;
  for (; manches < 3 && a.controles < 5; manches++) {                    // une manche assez longue pour voir passer un complet (toutes les 10 s)
    a.jeu({ t: 'start' }); await attendre(() => a.etat && a.etat.gs === 'play', 6000); if (!t0) { t0 = Date.now(); a.octets = 0; }
    await attendre(() => a.controles >= 5 || a.etat.gs === 'over', 16000);
    if (a.controles < 5) { a.jeu({ t: 'abort' }); await wait(2200); }
  }
  ok('des suites sont reçues', a.suites > 100, a.suites + ' suites');
  ok('le tracé reconstruit est identique à celui du serveur', a.controles >= 5 && a.ecarts === 0, a.controles + ' contrôles, ' + a.ecarts + ' écarts');
  const vieux = client('Vieux', {}); await vieux.pret; await wait(400);   // onglet resté sur l'ancienne version
  vieux.suites = 0; a.suites = 0; await wait(900);
  ok('un onglet de l\'ancienne version dans la salle : plus aucune suite', vieux.suites === 0 && a.suites === 0, vieux.suites + ' / ' + a.suites);
  await fermer([a, vieux]);
}
ok('aucune erreur dans le journal du serveur', !/exception|non traité|Error/.test(journal), journal.slice(-400));
srv.kill();

if (bloc('tanks', '\n▶ Tanks : 5 minutes au plus')) {
  const G = (await import('../games/tank/server.js')).default;
  const partie = jouer => {
    const ms = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], g = G.create({ get members() { return ms; }, memberById: i => ms.find(m => m.id === i), broadcast() {}, send() {} });
    ms.forEach(m => g.onJoin(m)); g.onMessage(ms[0], { t: 'start' });
    let s, n = 0, tl = null; do { if (jouer && n % 9 === 0) g.onMessage(ms[0], { t: 'input', left: Math.random() < 0.4, right: Math.random() < 0.4, fwd: Math.random() < 0.6, fire: true }); s = g.tick(); if (s.tl != null) tl = tl == null ? s.tl : tl; } while (s.gs !== 'over' && ++n < 12000);
    return { s, sec: s.stats && s.stats.durationSec, tl, ps: s.players.filter(p => p.playing) };
  };
  const r = partie(false);
  ok('deux absents : match nul à 5 min, compte à rebours la dernière minute', r.s.gs === 'over' && r.sec === 300 && r.s.winner === -1 && r.tl === 60 && r.ps.every(p => p.place === 1), JSON.stringify({ sec: r.sec, w: r.s.winner, tl: r.tl }));
  let vus = 0, faux = 0;
  for (let i = 0; i < 60 && vus < 6; i++) { const q = partie(true); if (q.sec !== 300) continue; const [a, b] = q.ps, pa = a.lives * 1000 + a.kills, pb = b.lives * 1000 + b.kills; if (pa === pb) continue; vus++; const g = pa > pb ? a : b; if (q.s.winner !== g.team || g.place !== 1 || (g === a ? b : a).place !== 2) faux++; }
  ok('au temps, le plus de vies gagne', vus > 0 && faux === 0, vus + ' manches au temps, ' + faux + ' fausses');
}

if (bloc('records', '\n▶ classement : un record de tour survit à la fusion')) {
  const f = join(TMP, 'fusion.json');
  writeFileSync(f, JSON.stringify({ micro: { board: { Z: { name: 'Z', games: 3, wins: 1, bestLap: 30, bl: { x: 30, y: 20 } }, Y: { name: 'Y', games: 1, wins: 0, bestLap: 22, bl: { x: 22 } } }, history: [] } }));
  const L = await import('../leaderboard.js');
  Object.assign(L.board('micro'), { Z: { name: 'Z', games: 1, wins: 0, bestLap: 25, bl: { x: 25, y: 28, z: 40 } }, Y: { name: 'Y', games: 1, wins: 0, bestLap: 0, bl: {} } });
  const muet = console.log; console.log = () => {}; L.initLeaderboard(f); await wait(400); await L.flush(); console.log = muet;
  const { Z, Y } = L.board('micro');
  ok('le tour le plus rapide gagne, sur chaque circuit', Z.bestLap === 25 && Z.bl.x === 25 && Z.bl.y === 20 && Z.bl.z === 40 && Z.games === 4, JSON.stringify(Z));
  ok('« aucun tour » (0) n\'efface pas un record', Y.bestLap === 22 && Y.bl.x === 22, JSON.stringify(Y));
}
try { rmSync(TMP, { recursive: true, force: true }); } catch {}
if (echecs) console.log('✗ ' + echecs + ' échec(s)');
process.exit(echecs ? 1 : 0);
