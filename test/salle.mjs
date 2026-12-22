// Test de la SALLE : bannissement, tournoi, traînées de Tron en suites, fin par le temps à Tanks, fusion des records.
//
//    node test/salle.mjs          (npm test le lance après test/bomberman-coincement.mjs)
//
// Chaque bloc garde une correction du 22/12, trouvée en relisant tout le projet :
//   1. un joueur banni revenait en ouvrant un nouvel onglet (seule son identité, propre à l'onglet, était retenue) ;
//   2. tournoi : sans pseudo on n'était jamais classé, deux pseudos identiques cumulaient, et à 9 ou 10 deux joueurs
//      restaient sans place (donc sans point) aux jeux limités à 8 ;
//   3. Tron renvoyait toute la traînée à chaque pas (46 Ko/s par joueur à 10, 7 depuis) : seule la suite part, et le client doit
//      reconstruire exactement le même tracé ;
//   4. une manche de Tanks entre absents ne finissait jamais ;
//   5. un record de tour battu avant la lecture de la sauvegarde était perdu à la fusion.
// Vrai serveur sur le port 3998, dossier temporaire, clé admin de test. Sort en code 1 au moindre échec.
import { spawn } from 'child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.SALLE_PORT || 3998), CLE = 'cle-de-test';
const TMP = mkdtempSync(join(tmpdir(), 'online-salle-'));
for (const k of ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'LEADERBOARD_KEY', 'AVATAR_KEY', 'ADMIN_KEY', 'LEADERBOARD_FILE']) delete process.env[k];
const wait = ms => new Promise(r => setTimeout(r, ms));
const attendre = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await wait(40); } return !!f(); };
let echecs = 0;
const ok = (nom, cond, detail) => { console.log((cond ? '  ✓ ' : '  ✗ ') + nom + (cond || !detail ? '' : ' — ' + detail)); if (!cond) echecs++; };
const appareil = n => String(n).padStart(32, '0');

const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), ADMIN_KEY: CLE, LEADERBOARD_FILE: join(TMP, 'lb.json') } });
let journal = ''; srv.stdout.on('data', d => { journal += d; }); srv.stderr.on('data', d => { journal += d; });
if (!await attendre(() => /démarrée/.test(journal), 8000)) { console.log('✗ le serveur ne démarre pas\n' + journal); process.exit(1); }

/* o : { d: appareil, t: jeton, v: 2 = lit les suites, cle } */
function client(nom, o = {}) {
  const c = { etat: null, notes: [], suites: 0, octets: 0, ecarts: 0, controles: 0 };
  const q = [o.v ? 'v=' + o.v : '', o.d ? 'd=' + o.d : '', o.t ? 't=' + o.t : ''].filter(Boolean).join('&');
  c.ws = new WebSocket('ws://localhost:' + PORT + '/' + (q ? '?' + q : ''));
  c.envoie = m => { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(m)); };
  c.jeu = m => c.envoie({ t: 'g', m });
  c.ws.onclose = () => { c.ferme = true; };
  c.ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.t === 'hello') { c.id = m.you.id; c.jeton = m.you.token; } else if (m.t === 'room') c.salle = m; else if (m.t === 'tour') c.tour = m;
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

console.log('\n▶ bannissement');
{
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

console.log('\n▶ tournoi à 10 (deux sans pseudo, deux « Zoé »)');
{
  const noms = ['Zoé', 'Zoé', '', '', 'Ana', 'Bob', 'Cleo', 'Dan', 'Eve', 'Fred'], cs = [];
  for (const [i, n] of noms.entries()) { const c = client(n, { d: appareil(20 + i), v: 2 }); await c.pret; cs.push(c); await wait(40); }
  await wait(300); const h = cs[0]; let bon = false;
  for (let k = 0; k < 80 && !bon; k++) { h.envoie({ t: 'tour' }); await wait(90); bon = !!(h.tour && h.tour.on && ['tron', 'snake'].includes(h.tour.game)); if (!bon) { h.envoie({ t: 'tour' }); await wait(90); } }
  ok('Tanks et Bomberman (8 places) sont retirés, et c\'est annoncé', h.tour.total === 7 && h.notes.some(n => /Tanks et Bomberman|Bomberman et Tanks/.test(n)), h.tour.total + ' jeux');
  h.envoie({ t: 'forcestart' }); await attendre(() => h.tour.scores.length, 15000);
  const noms2 = h.tour.scores.map(s => s.name);
  ok('les 10 joueurs sont classés', noms2.length === 10, noms2.join(', '));
  ok('sans pseudo : « Joueur 1 » et « Joueur 2 »', noms2.includes('Joueur 1') && noms2.includes('Joueur 2'), noms2.join(', '));
  ok('pseudos identiques : deux lignes distinctes', noms2.includes('Zoé') && noms2.includes('Zoé (2)'), noms2.join(', '));
  ok('chacun a au moins 1 point', h.tour.scores.every(s => s.pts >= 1));
  h.envoie({ t: 'tour' }); await fermer(cs);
}

console.log('\n▶ Tron : la traînée voyage en suites');
{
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

console.log('\n▶ Tanks : 5 minutes au plus');
{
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

console.log('\n▶ classement : un record de tour survit à la fusion');
{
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
console.log(echecs ? '\n✗ ' + echecs + ' échec(s)' : '\n✅ Salle : bannissement, tournoi, suites, temps et records conformes');
process.exit(echecs ? 1 : 0);
