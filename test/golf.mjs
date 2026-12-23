// Test des RÈGLES du Mini-golf — zéro dépendance, en mémoire (ni serveur ni réseau, aucun classement écrit).
//    node test/golf.mjs
// Joue des manches entières de bots dans chacune des cinq règles et vérifie ce qui les distingue : élimination (un camp de moins à chaque
// trou), bataille (points selon l'ordre de chute), meilleure balle (l'équipe repart groupée, même score), objets et farces, records par trou.
import { fileURLToPath, pathToFileURL } from 'url';
import { dirname, join } from 'path';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), imp = p => import(pathToFileURL(join(ROOT, p)).href);
for (const k of ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'LEADERBOARD_KEY', 'LEADERBOARD_FILE']) delete process.env[k];
let g = 20261223; Math.random = () => { g = (g + 0x6D2B79F5) >>> 0; let t = g; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };   // mêmes manches à chaque lancement
const golf = (await imp('games/golf/server.js')).default, { TROUS, cleTrou } = await imp('public/games/golf/parcours.js'), { OBJETS } = await imp('public/games/golf/shared.js'), F = await imp('public/games/golf/physique.js'), B = await imp('games/golf/bots.js'), { board } = await imp('leaderboard.js');
let echecs = 0; const ok = (nom, c, d) => { console.log('  ' + (c ? '✓' : '✗') + ' ' + nom + (c || d === undefined ? '' : ' — ' + d)); if (!c) echecs++; };
const fxVus = {}, objetsVus = new Set(), farces = [0, 0];
function salle(opts) {
  const o = opts || {}, S = golf.create({ broadcast() {}, sendTo() {} }), moi = { id: 'm1', name: 'Testeur' }; S.onJoin(moi); const dire = (t, x) => S.onMessage(moi, Object.assign({ t }, x)); let s = S.tick();
  for (let i = 0; i < (o.bots || 0); i++) dire('bots'); for (let i = 0; i < 2; i++) dire('botdiff');            // niveau : normale → facile → … (3 crans)
  const jusque = (msg, bon) => { for (let i = 0; i < 12; i++) { s = S.tick(); if (bon(s)) return true; dire(msg); } return false; };
  if (o.mode) jusque('mode', x => x.mode === o.mode); if (o.regle) jusque('formule', x => x.opt.rg === o.regle); if (o.pc !== undefined) jusque('circuit', x => x.opt.pc === o.pc); if (o.objets === false) jusque('item', x => !x.opt.obj); if (o.n) jusque('laps', x => x.opt.n === o.n);
  if (o.absent) { dire('start'); S.onAbsent(0, true); } else dire('start');
  return { S, dire, moi, tick() { s = S.tick(); for (const f of s.fx) { fxVus[f.type] = (fxVus[f.type] || 0) + 1; if (f.o >= 0) objetsVus.add(f.type + f.o); if (f.type === 'farce') farces[f.k]++; } return s; }, get s() { return s; } };
}
function jouer(R, chaque) { let n = 0; do { R.tick(); if (chaque) chaque(R.s); } while (R.s.gs !== 'over' && n++ < 30 * 1000); return n; }

{ // élimination à 8 : 8 → 6 → 5 → 4 → 3 → 2 → 1
  const R = salle({ bots: 7, regle: 2, absent: true }), restes = []; let tours = 0;
  jouer(R, s => { for (const f of s.fx) if (f.type === 'elim') { restes.push(s.players.filter(p => p.playing && p.alive).length); tours++; if (new Set(f.s).size !== f.s.length) ok('élimination : sièges distincts', false); } });
  ok('élimination : un ou deux camps de moins par trou', restes.join() === '6,5,4,3,2,1', restes.join()); const V = R.s.players.filter(p => p.playing), der = V.filter(p => p.alive);
  ok('élimination : le dernier en lice gagne', der.length === 1 && der[0].place === 1 && R.s.winner === der[0].team); ok('élimination : places toutes différentes', new Set(V.map(p => p.place)).size === 8, V.map(p => p.place).join());
}
{ // bataille à 6
  const R = salle({ bots: 5, regle: 3, absent: true }); let kos = 0; const n = jouer(R, s => { for (const f of s.fx) if (f.type === 'ko') kos++; }), V = R.s.players.filter(p => p.playing), g0 = V.filter(p => p.place === 1);
  ok('bataille : trois arènes jouées', R.s.trous.length === 3 && R.s.trous.every(i => TROUS[i].arene) && V.every(p => p.cs.length === 3), V.map(p => p.cs.length).join()); ok('bataille : des balles tombent, des points tombent', kos >= 9 && V.some(p => p.pts > 0), kos + ' chutes');
  ok('bataille : le mieux noté gagne', R.s.winner < 0 || g0.every(p => p.pts === Math.max(...V.map(q => q.pts))), V.map(p => p.place + ':' + p.pts).join()); ok('bataille : des chutes provoquées par un autre', V.reduce((a, p) => a + p.ko, 0) > 0); ok('bataille : durée bornée', n < 30 * 210, Math.round(n / 30) + ' s');
}
{ // meilleure balle en 2 contre 2
  const R = salle({ bots: 3, mode: '2v2', regle: 4, absent: true }); let groupes = 0, faux = 0;
  jouer(R, s => { for (const f of s.fx) if (f.type === 'meilleure') { groupes++; const E = s.players.filter(p => p.playing && p.team === f.team); if (E.some(p => p.c !== E[0].c || Math.hypot(p.x - f.x, p.y - f.y) > 0.2)) faux++; } });
  const V = R.s.players.filter(p => p.playing); ok('meilleure balle : règle active, équipes regroupées', R.s.rg === 4 && groupes > 2 && !faux, 'règle ' + R.s.rg + ', ' + groupes + ' regroupements, ' + faux + ' faux'); ok('meilleure balle : même carte pour toute l\'équipe', V.every(p => p.cs.join() === V.find(q => q.team === p.team).cs.join() && p.tot === V.find(q => q.team === p.team).tot), V.map(p => p.team + ':' + p.cs.join('-')).join(' '));
}
{ // un seul joueur : élimination et bataille retombent sur « coups » ; pas de malus sans adversaire ; records inscrits
  const R = salle({ regle: 3, objets: false, pc: 1 }); let H = null, i0 = -1; ok('seul : la bataille devient un parcours normal', R.s.gs === 'countdown' || R.tick().rg === 0);
  let n = 0; do {
    const s = R.tick(), p = s.players[0]; if (s.gs !== 'play' || s.ph || p.st !== 0) continue; if (s.trous[s.ti] !== i0) { i0 = s.trous[s.ti]; H = F.construire(TROUS[i0]); }
    H.ouv = s.ouv; const ia = B.commencer(H, p, 2, s.ht); ia.quand = s.ht + 1; while (ia.n < ia.max) B.essayer(H, p, ia); R.dire('tir', { a: ia.a, p: ia.p, l: ia.l ? 1 : 0 });
  } while (R.s.gs !== 'over' && n++ < 30 * 400);
  const e = board('golf').Testeur || {}, k = R.s.trous.map(cleTrou); ok('records : un par trou fini, en coups et en secondes', k.some(c => e.rc && e.rc[c] >= 1 && e.rs[c] > 0), JSON.stringify(e)); ok('seul : aucune victoire au classement', !e.games && !e.wins);
}
{ // objets et farces : tout sert au moins une fois en quelques manches de bots ; option coupée = rien
  for (let i = 0; i < 7; i++) jouer(salle({ bots: 7, regle: i % 2, pc: i % 7, n: 6, absent: true }));
  const vus = OBJETS.map((o, i) => (o.id === 'annule' ? (fxVus.annule > 0) : objetsVus.has((o.k === 'malus' ? 'malus' : 'arme') + i))); ok('objets : les onze ont servi', vus.every(Boolean), OBJETS.filter((o, i) => !vus[i]).map(o => o.nom).join(', ')); ok('farces : obstacles et rafales', farces[0] > 0 && farces[1] > 0, farces.join());
  const av = (fxVus.boite || 0) + (fxVus.farce || 0); jouer(salle({ bots: 5, objets: false, absent: true })); ok('objets coupés : ni boîte ni farce', (fxVus.boite || 0) + (fxVus.farce || 0) === av);
  ok('terrains : canon, porte, lob, champignon, tuyau ont tous joué', ['canon', 'pose', 'champi', 'turbo', 'plouf'].every(t => fxVus[t] > 0), JSON.stringify(fxVus));
}
console.log(echecs ? '\n✗ ' + echecs + ' échec(s)' : '\n✓ règles du Mini-golf cohérentes'); process.exit(echecs ? 1 : 0);
