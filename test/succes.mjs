// SUCCÈS de la fiche joueur (games/succes.js, public/fiche.js, hub.js) — zéro dépendance.   node test/succes.mjs
//   1. le comptage (séries, jours, règles…) ; 2. la fiche : paliers, secrets cachés, titres, nouveautés ; 3. le vrai serveur : une manche gagnée est comptée.
import { spawn } from 'child_process';
import { mkdtempSync, rmSync, readFileSync } from 'fs';
import { tmpdir } from 'os';
import { fileURLToPath, pathToFileURL } from 'url';
import { dirname, join } from 'path';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), imp = p => import(pathToFileURL(join(ROOT, p)).href), wait = ms => new Promise(r => setTimeout(r, ms));
const { compter, tournoi, bilan, quand } = await imp('games/succes.js'), F = await imp('public/fiche.js');
let ko = 0; const ok = (nom, v, d) => { console.log((v ? '  ✓ ' : '  ✗ ') + nom + (v || d === undefined ? '' : ' — ' + JSON.stringify(d))); if (!v) ko++; };
const T = Date.parse('2026-12-23T18:00:00Z'), J = 86400000, m = (o, t) => Object.assign({ jeu: 'sumo', n: 4, gagne: false, nul: false, dernier: false, equipe: false, robots: false, regle: '', t: t || T }, o);

console.log('▶ comptage');
{ const e = {}; for (let i = 0; i < 4; i++) compter(e, m({ gagne: true })); compter(e, m({})); compter(e, m({ gagne: true })); ok('série de victoires : record 4, en cours 1', e.bestSuite === 4 && e.suite === 1, e); }
{ const e = {}; for (let i = 0; i < 5; i++) compter(e, m({ dernier: true })); compter(e, m({ gagne: true })); ok('5 défaites puis une victoire', e.phenix === 1 && e.bestDern === 5 && e.pertes === 0, e); compter(e, m({})); compter(e, m({ gagne: true })); ok('pas après une seule défaite', e.phenix === 1); }
{ const e = {}; compter(e, m({ gagne: true })); compter(e, m({ nul: true })); ok('un nul coupe la série sans être une défaite', e.suite === 0 && !e.pertes, e); }
{ const e = {}; compter(e, m({ gagne: true, n: 2, regle: 'noir' })); compter(e, m({ gagne: true, n: 10, equipe: true, robots: true, jeu: 'pong' })); ok('duel, foule, salle pleine, équipe, bots, règle', e.duel === 1 && e.foule === 1 && e.pleine === 1 && e.equipe === 1 && e.robots === 1 && e.rg_noir === 1 && e.bestGj === 2, e); }
{ const e = {}; compter(e, m({ gagne: true, jeu: 'a' })); compter(e, m({ gagne: true, jeu: 'b' })); compter(e, m({ jeu: 'c' }, T + J)); ok('journées : 2 jours, 2 jeux au plus le même jour', e.jours === 2 && e.bestJj === 2 && e.jj.length === 1 && e.gj.length === 0, e); }
{ const e = {}; compter(e, m({ gagne: true, n: 1 })); ok('seul en piste : ni victoire ni série', !e.suite && e.jours === 1, e); }
ok('heure de Paris : nuit, été comme hiver ; vendredi 13', quand(Date.parse('2026-12-23T23:30:00Z')).h === 0 && quand(Date.parse('2026-07-01T22:30:00Z')).h === 0 && quand(Date.parse('2026-11-13T12:00:00Z')).v13 && !quand(T).v13 && quand(Date.parse('2026-12-23T23:30:00Z')).jour === '2026-12-24');
{ const P = (seat, team, place, bot) => ({ seat, team, place, bot: !!bot, playing: true }), s = { winner: 0, botDiff: 2, players: [P(0, 0, 1), P(1, 1, 2, 1), P(2, 2, 3, 1), P(3, 3, 4, 1), P(4, 4, 5, 1)] };
  const g = bilan(s, 0, 'tron', 'vite', T); ok('bilan : gagner seul contre 4 bots difficiles', g.gagne && g.robots && !g.equipe && g.n === 5 && g.regle === 'vite', g);
  ok('bilan : siège tenu par un bot, vide ou inconnu : rien', bilan(s, 1, 'tron', '', T) === null && bilan(s, 9, 'tron', '', T) === null && bilan({ winner: -1 }, 0, 'x', '', T) === null);
  s.players[1].bot = false; const q = bilan(s, 1, 'tron', '', T); ok('bilan : perdant, pas dernier ; bots mêlés à un autre humain', !q.gagne && !q.dernier && !bilan(s, 0, 'tron', '', T).robots);
  const eq = { winner: 1, players: [P(0, 1, 1), P(1, 1, 1), P(2, 0, 3)] }; ok('bilan : victoire en équipe, dernière place, nul', bilan(eq, 0, 'x', '', T).equipe && bilan(eq, 2, 'x', '', T).dernier && bilan({ winner: -1, players: eq.players }, 0, 'x', '', T).nul); }
{ const e = tournoi(tournoi({}, true), false); ok('tournois joués et gagnés', e.tj === 2 && e.tg === 1, e); }

console.log('▶ fiche');
const jeux = ['pong', 'tron', 'tank', 'bomb', 'snake', 'sumo', 'foot', 'patate', 'micro', 'golf'].map(id => ({ id, name: id })), out = { esc: s => String(s), avatar: () => '' };
const B = { pong: [{ name: 'Zoé', games: 120, wins: 31, kills: 12, bounces: 1200 }, { name: 'Max', games: 3, wins: 0 }], succes: [{ name: 'Zoé', bestSuite: 5, rg_noir: 1, rg_vite: 5, nuit: 2, jours: 4 }], golf: [{ name: 'Zoé', games: 2, wins: 0, rc: { a: 2, b: 3 } }] };
const n0 = F.niveaux('Zoé', B, jeux), h = F.ficheHtml('Zoé', B, jeux, out);
ok('paliers', n0['Habitué'] === 2 && n0['Le mur'] === 2 && n0['En feu'] === 2 && n0['Nyctalope'] === 1 && n0['Pied au plancher'] === 2 && n0['Caméléon'] === 1 && n0['Oiseau de nuit'] === 1 && n0['Patron'] === 1 && n0['Fidèle'] === 1, n0);
ok('au moins 40 succès, noms tous différents', Object.keys(n0).length >= 40, Object.keys(n0).length);
ok('secret trouvé affiché, les autres cachés', h.includes('Oiseau de nuit') && !h.includes('Lanterne rouge') && h.includes('???'));
ok('titre et rang', /Confirmé|Amateur/.test(h) && h.includes('1er') && h.includes('À portée de main'));
ok('joueur inconnu, classements vides : fiche lisible, aucun NaN', !/NaN|undefined/.test(F.ficheHtml('Inconnu', {}, jeux, out) + h + F.ficheHtml('Max', B, jeux, out)));
{ const n1 = F.niveaux('Zoé', { ...B, succes: [{ ...B.succes[0], bestSuite: 10, phenix: 1 }] }, jeux), l = F.nouveaux(n0, n1); ok('nouveautés : or et secret', l.length === 2 && l[0].n === 'En feu' && l[0].m === 'or' && l[0].d.startsWith('10 ') && l[1].secret && l[1].m === 'or', l); }

console.log('▶ vrai serveur');
const TMP = mkdtempSync(join(tmpdir(), 'online-succes-')), PORT = Number(process.env.SUCCES_PORT || 3971), LB = join(TMP, 'lb.json');
for (const k of ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'LEADERBOARD_KEY', 'AVATAR_KEY', 'ADMIN_KEY']) delete process.env[k];
const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), LEADERBOARD_FILE: LB, REGLE_SURPRISE: 'vite' } });
let log = ''; srv.stdout.on('data', d => { log += d; }); srv.stderr.on('data', d => { log += d; });
const attendre = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await wait(40); } return !!f(); };
try {
  await attendre(() => /démarrée/.test(log), 8000); const c = { lb: {}, e: {} }; c.ws = new WebSocket('ws://localhost:' + PORT + '/?v=2'); const dire = o => c.ws.send(JSON.stringify(o));
  c.ws.onmessage = ev => { const x = JSON.parse(ev.data); if (x.t === 'lb') c.lb[x.g] = x.board; if (x.t === 'state') Object.assign(c.e, x); };
  await new Promise(r => { c.ws.onopen = r; }); dire({ t: 'name', name: 'Zoé' }); await wait(300); ok('classement « succes » envoyé à la connexion', Array.isArray(c.lb.succes));
  dire({ t: 'pick', id: 'sumo' }); await wait(300); for (let i = 0; i < 2; i++) { dire({ t: 'g', m: { t: 'bots' } }); await wait(60); } await wait(300); dire({ t: 'g', m: { t: 'start' } });
  await attendre(() => c.e.gs === 'play', 6000); const iv = setInterval(() => dire({ t: 'g', m: { t: 'input', up: true, left: false, right: false, down: false } }), 300);   // il sort tout seul du cercle : dernier
  await attendre(() => c.e.gs === 'over', 60000); clearInterval(iv); await wait(700);
  const z = (c.lb.succes || []).find(x => x.name === 'Zoé'); ok('manche comptée : jour, jeu, défaite ou victoire', z && z.jours === 1 && z.jj.join() === 'sumo' && (z.pertes === 1 || (z.suite === 1 && z.rg_vite === 1)), z);
  await wait(1500); let f = ''; try { f = readFileSync(LB, 'utf8'); } catch (e) {} ok('sauvegardée', f.includes('"succes"')); ok('serveur sans exception', !/exception/.test(log), log.slice(-300)); c.ws.close();
} finally { srv.kill(); await wait(200); try { rmSync(TMP, { recursive: true, force: true }); } catch (e) {} }
console.log(ko ? '\n✗ ' + ko + ' échec(s)' : '\n✓ succès : tout est bon'); process.exit(ko ? 1 : 0);
