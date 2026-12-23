// RÈGLES SURPRISES (public/regles.js, games/surprise.js, hub.js) — zéro dépendance.   node test/surprise.mjs
//   1. la liste et le tirage (sans jeu) ; 2. chaque jeu × chaque règle qui le modifie : la manche part, tourne et finit ;
//   3. le vrai serveur : réglage réservé au game master, commandes retournées, vitesse doublée à cadence réseau égale, pas de règle quand on est seul.
import { spawn } from 'child_process';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { fileURLToPath, pathToFileURL } from 'url';
import { dirname, join } from 'path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
for (const k of ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'LEADERBOARD_KEY', 'AVATAR_KEY', 'ADMIN_KEY', 'LEADERBOARD_FILE', 'REGLE_SURPRISE']) delete process.env[k];
const url = p => pathToFileURL(join(ROOT, p)).href, wait = ms => new Promise(r => setTimeout(r, ms));
const { REGLES, REGLES_DE, regleDe } = await import(url('public/regles.js'));
const { creerSurprise, inverser } = await import(url('games/surprise.js'));
let ko = 0;
const ok = (nom, v, detail) => { console.log((v ? '  ✓ ' : '  ✗ ') + nom + (v || !detail ? '' : ' — ' + detail)); if (!v) ko++; };
const JEUX = Object.keys(REGLES_DE);

console.log('▶ liste et tirage');
ok('10 jeux, 9 règles, textes complets', JEUX.length === 10 && REGLES.length === 9 && JEUX.every(j => REGLES_DE[j].every(r => { const x = regleDe(r, j); return x && x.i && x.nom && x.d; })));
ok('règle inconnue : rien', regleDe('constructor', 'pong') === null && regleDe('vite', 'constructor').nom === 'Vitesse double');
{ const s = creerSurprise(), vues = new Set(); let suite = 0, prec = '';
  for (let i = 0; i < 400; i++) { const r = s.tirer('sumo', 4); s.jouee(r); vues.add(r); if (r === prec) suite++; prec = r; }
  ok('à chaque manche : toutes les règles sortent, jamais deux fois de suite la même', vues.size === 9 && !vues.has('') && suite === 0, [...vues].join());
  ok('seul, ou manche commune à tous : pas de règle', s.tirer('sumo', 1) === '' && s.tirer('tank', 4, true) === '' && s.tirer('inconnu', 4) === '');
  ok('règle sans effet dans le mode choisi : écartée', Array.from({ length: 200 }, () => s.tirer('golf', 4, false, ['petit'])).every(r => r && r !== 'petit'));
  s.regler({ f: 1 }); let n = 0; for (let i = 0; i < 3000; i++) if (s.tirer('foot', 4)) n++; ok('une fois sur trois', n > 850 && n < 1150, n + ' / 3000');
  s.regler({ f: 0 }); ok('jamais', s.tirer('foot', 4) === '');
  s.regler({ f: 2, sans: REGLES.map(r => r.id).filter(x => x !== 'noir').concat(['x', 5, null]) }); ok('règles écartées par le game master', s.tirer('foot', 4) === 'noir' && s.tirer('foot', 4) === 'noir' && s.reglage().sans.length === 8);
  s.regler({ f: 'zut', sans: 'zut' }); ok('réglage illisible : ignoré', s.reglage().f === 2 && s.reglage().sans.length === 8);
  ok('vitesse', s.vitesse('vite', 0) === 2 && s.vitesse('', 0) === 1 && s.vitesse('vagues', 1000) === 1 && s.vitesse('vagues', 7000) === 2 && s.vitesse('vagues', 11000) === 1); }
{ const j = (g, m) => JSON.stringify(inverser(g, m)); const i4 = inverser('sumo', { t: 'input', up: true, left: true, down: false, right: false });
  ok('commandes inversées', inverser('tron', { t: 'dir', d: 'up' }).d === 'down' && inverser('snake', { t: 'dir', d: 'left' }).d === 'right' && !i4.up && i4.down && i4.right && !i4.left && inverser('pong', { t: 'input', up: true, dn: false }).dn === true && inverser('tank', { t: 'input', fwd: true, back: false }).back === true && inverser('micro', { t: 'input', mx: 0.5, my: -0.2 }).mx === -0.5);
  ok('le reste passe tel quel', j('golf', { t: 'tir', a: 1 }) === '{"t":"tir","a":1}' && j('bomb', { t: 'bomb' }) === '{"t":"bomb"}' && j('tron', { t: 'dir', d: 'constructor' }) === '{"t":"dir","d":"constructor"}'); }

console.log('▶ chaque jeu avec chaque règle qui le modifie (bots)');
const CAP = { pong: 605, tron: 200, tank: 305, bomb: 230, snake: 400, sumo: 185, foot: 365, patate: 205, micro: 410, golf: 890 };   // secondes de jeu (cf. fins-de-manche.mjs) ; Snake n'a pas de plafond : on arrête sans échec
const taille = s => [s.aw, s.gw, s.ar, s.ag].find(v => v > 5) || 0;
let g0 = 20261223; Math.random = () => { g0 = (g0 + 0x6D2B79F5) >>> 0; let t = Math.imul(g0 ^ (g0 >>> 15), g0 | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };   // mêmes manches à chaque lancement
for (const id of JEUX) {
  const G = (await import(url('games/' + id + '/server.js'))).default, hz = G.meta.tickHz, tailles = {}, pbs = [];
  for (const r of ['', 'petit', 'geant', 'bonus', 'glace']) for (const n of [3, G.meta.max]) {
    if (r && !REGLES_DE[id].includes(r)) continue;
    const m = { id: 'h', name: 'Humain', role: null }, members = [m], room = { members, memberById: () => m, broadcast() {}, send() {}, regle: r }, g = G.create(room), ou = (r || 'sans') + ' à ' + n;
    try {
      m.role = g.onJoin(m).role; g.onMessage({}, { t: 'daily', on: false });
      let s = g.tick(); for (let k = 0; k < 25 && s.botCount !== n - 1; k++) { g.onMessage(m, { t: 'bots' }); s = g.tick(); }
      g.onMessage(m, { t: 'start' }); s = g.tick();
      if (s.gs !== 'countdown') { pbs.push(ou + ' : la manche ne part pas'); continue; }
      tailles[r + n] = taille(s);
      let t = 0; for (; t < (CAP[id] + 4) * hz && s.gs !== 'over'; t++) { s = g.tick(); if (t % 50 === 0 && s.players.some(p => [p.x, p.y, p.pos].some(v => v !== undefined && !Number.isFinite(v)))) { pbs.push(ou + ' : position invalide'); break; } }
      if (s.gs !== 'over') { if (id !== 'snake') pbs.push(ou + ' : manche sans fin'); }
      else if (!s.players.some(p => p.playing && p.place === 1)) pbs.push(ou + ' : personne à la première place');
    } catch (e) { pbs.push(ou + ' : ' + String(e && e.stack).split('\n').slice(0, 2).join(' ')); }
    finally { if (g.dispose) g.dispose(); }
  }
  const T = tailles, N = G.meta.max, ech = id === 'golf' || id === 'micro' || (T.petit3 > T['3'] * 1.2 && T.geant3 < T['3'] * 0.85 && T['petit' + N] > T['' + N] && T['geant' + N] < T['' + N]);   // golf : trou et balles ; micro : caméra
  if (!ech) pbs.push('tailles ' + JSON.stringify(T));
  ok(id, !pbs.length, pbs.slice(0, 3).join(' | '));
}

console.log('▶ vrai serveur');
const TMP = mkdtempSync(join(tmpdir(), 'online-surprise-')), PORT = Number(process.env.SURPRISE_PORT || 3975);
const attendre = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await wait(30); } return !!f(); };
let srv = null;
async function serveur(regle, port) {
  let j = ''; srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(port), LEADERBOARD_FILE: join(TMP, 'lb.json'), REGLE_SURPRISE: regle } });
  srv.stdout.on('data', d => { j += d; }); srv.stderr.on('data', d => { j += d; });
  await attendre(() => /démarrée/.test(j), 8000); return () => j;
}
function client(nom, port) {
  const c = { n: 0, refus: 0, e: {} };
  c.ws = new WebSocket('ws://localhost:' + port + '/?v=2'); c.envoie = m => c.ws.send(JSON.stringify(m)); c.jeu = m => c.envoie({ t: 'g', m });
  c.ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.t === 'denied') c.refus++; if (m.t === 'room') c.salle = m; if (m.t !== 'state') return; c.n++;
    const av = c.e.players, s = Object.assign(c.e, m); if (m.pd && av) { s.players = av.slice(); for (const [i, d] of m.pd) s.players[i] = Object.assign({}, s.players[i], d); } };
  c.pret = new Promise(r => { c.ws.onopen = () => { c.envoie({ t: 'name', name: nom }); r(); }; });
  return c;
}
const partie = async (c, id, bots) => { c.envoie({ t: 'pick', id }); await wait(300); for (let i = 0; i < bots; i++) { c.jeu({ t: 'bots' }); await wait(50); } await wait(150); c.jeu({ t: 'start' }); return attendre(() => c.e.gs === 'play', 6000); };
try {
  let log = await serveur('', PORT); const a = client('Alex', PORT); await a.pret; await wait(250); const b = client('Bea', PORT); await b.pret; await wait(300);
  ok('réglage d\'origine annoncé', a.salle && a.salle.regles && a.salle.regles.f === 2 && a.salle.regles.d === 1, JSON.stringify(a.salle && a.salle.regles));
  b.envoie({ t: 'regles', f: 0 }); await wait(400); ok('réglage refusé à un autre joueur que le game master', b.refus >= 1 && a.salle.regles.f === 2);
  a.envoie({ t: 'regles', f: 2, sans: REGLES.map(r => r.id).filter(x => x !== 'inverse') }); await wait(400); ok('réglage du game master diffusé à tous', b.salle.regles.sans.length === 8 && !b.salle.regles.d);
  b.ws.close(); await wait(300);
  a.envoie({ t: 'pick', id: 'sumo' }); await wait(300); a.jeu({ t: 'bots' }); await wait(250); a.jeu({ t: 'start' }); await attendre(() => a.e.gs === 'countdown', 3000);
  ok('règle tirée annoncée dès le décompte', a.e.surp === 'inverse', a.e.surp);
  await attendre(() => a.e.gs === 'play', 6000); { const moi = () => a.e.players.find(p => p.name === 'Alex'), x0 = moi().x; a.jeu({ t: 'input', left: true, right: false, up: false, down: false }); await wait(350); ok('« gauche » envoie à droite', moi().x > x0 + 2, x0 + ' → ' + moi().x); }
  a.jeu({ t: 'abort' }); await wait(300); a.envoie({ t: 'pick', id: 'tron' }); await wait(300); ok('changer de jeu efface la règle', a.e.surp === '', a.e.surp);
  ok('serveur sans exception', !/exception/.test(log()), log().slice(-300)); a.ws.close(); srv.kill(); await wait(200);
  const cad = {};
  for (const [i, r] of ['jamais', 'vite'].entries()) {
    log = await serveur(r, PORT + 1 + i); const c = client('Cleo', PORT + 1 + i); await c.pret; await wait(250); await partie(c, 'foot', 5);
    const n0 = c.n, t0 = Date.now(); await wait(3000); cad[r] = c.n / ((Date.now() - t0) / 1000); cad[r + 'Sx'] = c.e.sx; cad[r + 'S'] = c.e.shz; c.ws.close(); srv.kill(); await wait(200);
  }
  ok('vitesse doublée : `sx` = 2, même débit réseau', cad.jamaisSx === 1 && cad.viteSx === 2 && Math.abs(cad.vite / cad.jamais - 1) < 0.2 && Math.abs(cad.viteS / cad.jamaisS - 1) < 0.1, JSON.stringify(cad));
} finally { if (srv) srv.kill(); await wait(200); try { rmSync(TMP, { recursive: true, force: true }); } catch (e) {} }
console.log(ko ? '\n✗ ' + ko + ' échec(s)' : '\n✓ règles surprises : tout est bon'); process.exit(ko ? 1 : 0);
