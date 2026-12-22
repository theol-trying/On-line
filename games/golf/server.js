// Jeu MINI-GOLF — tout le monde putte EN MÊME TEMPS sur le même trou (aucune attente de tour). 1 à 10 joueurs, FFA ou équipes.
// Une manche = un parcours de 3, 6 ou 9 trous tirés dans un des 4 décors. Règle « Coups » : le moins de coups au total gagne
// (à égalité : le plus rapide). Règle « Course » : le premier dans le trou marque le plus de points.
// Physique partagée avec le client (public/games/golf/physique.js), 30 Hz ; un trou dure 60 s au plus.
import { AR, BR, TICK_HZ, MAXC, TROU_S, DELAI_S, CARTE_S, LONGUEURS, penalite } from '../../public/games/golf/shared.js';
import { TROUS, PARCOURS } from '../../public/games/golf/parcours.js';
import { construire, mobiles, pas, frapper } from '../../public/games/golf/physique.js';
import { commencer, essayer, coup } from './bots.js';
import { board, pushHistory, save, markDirty, reset, bumpDaily } from '../../leaderboard.js';
import { classerManche } from '../fin-manche.js';
import { creerMatch } from '../match.js';

const GID = 'golf', MAX_SEATS = 10;
const triche = p => !!(p && p.member && p.member.triche);   // mode triche du game master (clé admin, posé par le hub)
const COUNTDOWN_TICKS = 3 * TICK_HZ, CARTE_TICKS = CARTE_S * TICK_HZ, FIN_TICKS = Math.round(2.2 * TICK_HZ);
const BOTS_S = 10, PLOUF_TICKS = 26, ESSAIS_PAR_TICK = 14;               // balle à l'eau : replacée ~0,9 s plus tard · coups simulés par tick, tous bots confondus
const TEAM_COUNT = { ffa: 0, '2v2': 2, '2v2v2': 3, '3v3': 2, '4v4': 2, '2v2v2v2': 4, '3v3v3': 3, '5v5': 2, '2v2v2v2v2': 5 };
const numTeamsFor = (m, N) => (m === 'ffa' ? N : TEAM_COUNT[m]);
function validModes(N) {
  const v = ['ffa'];
  if (N === 4) v.push('2v2'); if (N === 6) v.push('2v2v2', '3v3'); if (N === 8) v.push('4v4', '2v2v2v2'); if (N === 9) v.push('3v3v3'); if (N === 10) v.push('5v5', '2v2v2v2v2');
  return v;
}
const r1 = v => Math.round(v * 10) / 10;
const finite = v => typeof v === 'number' && Number.isFinite(v);
const CACHE = new Map();                                    // trous construits (géométrie, carte des distances) : une seule fois par serveur
const trouPret = i => { let H = CACHE.get(i); if (!H) { H = construire(TROUS[i]); CACHE.set(i, H); } return H; };

export function createGolf(room) {
  let players, gameState, tick, round, countdownUntil, winner, fx, pend, mode, nteams, nParts, endTick, botCount, botDiff, deaths;
  let parcoursSel, longueur, course, chocs;                 // réglages : parcours (0 = hasard, 1..4, 5 = grand mélange), nombre de trous, règle « Course », balles qui se cognent
  let liste, ti, H, ht, limite, carteFin, finPrevue, arrivees;   // trous de la manche, indice courant, trou construit, ticks du trou, fin du trou, carte des scores, fin différée, ordre d'arrivée
  let seatByMid = {};

  function lbEntry(name) {
    const b = board(GID);
    return (Object.hasOwn(b, name) && b[name]) || (b[name] = { name, games: 0, wins: 0, kills: 0, coups: 0, trous: 0, hio: 0, birdies: 0, deaths: 0, survSum: 0, bestSurvivalSec: 0 });
  }
  function recordRound() {
    if (nParts >= 2) for (const p of players) {              // entraînement en solo : rien au classement
      if (!p.playing || !p.name || p.bot || !p.member) continue;
      const e = lbEntry(p.name), won = winner >= 0 && p.place === 1;
      e.games++; if (won) e.wins++;
      e.coups = (e.coups || 0) + p.total; e.trous = (e.trous || 0) + p.cs.length; e.hio = (e.hio || 0) + p.hio; e.birdies = (e.birdies || 0) + p.birdies;
      bumpDaily(p.name, { win: won, kills: 0, game: GID });
    }
    const champ = winner >= 0 ? players.find(p => p.playing && p.team === winner) : null;
    pushHistory(GID, { when: Date.now(), mode, preset: 'golf', winner: champ ? (nteams < nParts ? 'Équipe ' + 'ABCDE'[winner] : (champ.name || ('P' + (champ.seat + 1)))) : 'Égalité', durationSec: Math.round(endTick / TICK_HZ), nParts });
    save(); markDirty(GID);
  }
  function makePlayers() {
    return Array.from({ length: MAX_SEATS }, (_, seat) => ({ seat, member: null, mid: null, name: '', team: 0, alive: false, playing: false, bot: false, score: 0, place: 0, elimTick: -1,
      b: { x: -99, y: -99, vx: 0, vy: 0, repos: true }, sx: 0, sy: 0, st: 0, c: 0, cs: [], total: 0, pts: 0, temps: 0, hio: 0, birdies: 0, fantome: true, plouf: 0, gratuit: false, ia: null }));
  }
  const match = creerMatch();
  function fullReset() {
    match.reinit(); players = makePlayers(); gameState = 'lobby'; tick = 0; round = 0; winner = null; fx = []; pend = []; mode = 'ffa'; nteams = 0; nParts = 0; endTick = 0; botCount = 0; botDiff = 1; deaths = 0; seatByMid = {};
    parcoursSel = 0; longueur = 3; course = false; chocs = true; liste = [0]; ti = 0; H = trouPret(0); ht = 0; limite = TROU_S * TICK_HZ; carteFin = 0; finPrevue = 0; arrivees = 0;
  }
  const connectedCount = () => players.filter(p => p.member).length;
  const maxBots = () => MAX_SEATS - connectedCount();
  const partCount = () => Math.min(connectedCount() + botCount, MAX_SEATS);
  const canStart = () => connectedCount() >= 1;              // seul sur le green : entraînement
  const editable = () => gameState === 'lobby' || gameState === 'over';
  const seatOf = member => { for (const p of players) if (p.member === member) return p.seat; return -1; };
  const enLice = () => players.filter(p => p.playing && p.alive);
  const equipes = () => new Set(enLice().map(p => p.team));
  const actifs = () => enLice().filter(p => p.st !== 2);     // pas encore sortis du trou courant

  /* ---- trous ---- */
  function tirerTrous() {
    const melange = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const tous = TROUS.map((_, i) => i), th = parcoursSel === 0 ? Math.floor(Math.random() * PARCOURS.length) : parcoursSel - 1;
    let L = th < PARCOURS.length ? melange(tous.filter(i => TROUS[i].th === th)) : melange(tous);
    if (L.length < longueur) L = L.concat(melange(tous.filter(i => L.indexOf(i) < 0)));   // parcours long : complété par les autres décors
    L = L.slice(0, longueur);
    return th < PARCOURS.length ? L.sort((a, b) => a - b) : L.sort((a, b) => TROUS[a].par - TROUS[b].par);   // du plus simple au plus retors
  }
  function preparerTrou(i) {
    ti = i; H = trouPret(liste[i]); ht = 0; limite = TROU_S * TICK_HZ; carteFin = 0; finPrevue = 0; arrivees = 0;
    for (const p of players) if (p.playing && p.alive) {
      p.b = { x: H.def.d[0], y: H.def.d[1], vx: 0, vy: 0, repos: true }; p.sx = p.b.x; p.sy = p.b.y; p.st = 0; p.c = 0; p.fantome = true; p.plouf = 0; p.gratuit = false; p.ia = null;
    }
  }
  function startGame() {
    if (!editable() || !canStart()) return;
    for (const p of players) { p.playing = false; p.bot = false; p.alive = false; }
    match.debutManche(players);
    const parts = players.filter(p => p.member); let b = botCount;
    for (const p of players) { if (b <= 0) break; if (!p.member) { p.bot = true; p.name = 'Bot ' + (p.seat + 1); parts.push(p); b--; } }
    parts.sort((a, c) => a.seat - c.seat); nParts = parts.length;
    if (!validModes(nParts).includes(mode)) mode = 'ffa';
    nteams = numTeamsFor(mode, nParts);
    parts.forEach((p, i) => { p.playing = true; p.alive = true; p.team = mode === 'ffa' ? i : i % nteams; p.place = 0; p.elimTick = -1; p.cs = []; p.total = 0; p.pts = 0; p.temps = 0; p.hio = 0; p.birdies = 0; });
    round++; winner = null; endTick = 0; liste = tirerTrous(); preparerTrou(0);
    fx = []; pend = []; gameState = 'countdown'; tick = 0; countdownUntil = COUNTDOWN_TICKS;
  }
  function backToLobby() { gameState = 'lobby'; winner = null; fx = []; pend = []; for (const p of players) { p.playing = false; p.alive = false; p.bot = false; p.st = 0; p.cs = []; p.c = 0; p.total = 0; p.pts = 0; } }

  // le joueur a fini le trou : rentrée (vrai) ou abandon (temps écoulé, coups épuisés)
  function sortir(p, rentree) {
    const par = H.def.par, s = rentree ? Math.max(1, p.c) : penalite(p.c, par); p.st = 2; p.cs.push(s); p.total += s; p.temps += ht; p.ia = null;
    if (rentree) {
      const N = nParts; p.pts += Math.max(1, N - arrivees); arrivees++; if (s === 1) p.hio++; else if (s < par) p.birdies++;
      fx.push({ type: 'trou', x: r1(p.b.x), y: r1(p.b.y), seat: p.seat, c: s, par, r: arrivees });
      // la moitié des HUMAINS est rentrée : les derniers ont 20 s (les bots, vite finis, ne pressent personne) ; plus aucun humain en jeu : 10 s pour les bots
      const humain = p => p.member && !p.bot, H1 = enLice().filter(humain), base = H1.length ? H1 : enLice(), reste = base.filter(p => p.st !== 2).length, s0 = !reste ? BOTS_S : base.length >= 2 && (base.length - reste) * 2 >= base.length ? DELAI_S : 0;
      if (s0 && actifs().length && limite - ht > s0 * TICK_HZ) { limite = ht + s0 * TICK_HZ; if (reste) fx.push({ type: 'delai', s: s0 }); }
    } else { fx.push({ type: 'rate', x: r1(p.b.x), y: r1(p.b.y), seat: p.seat, c: s }); p.b.vx = p.b.vy = 0; p.b.repos = true; }
  }
  const cleEquipe = t => { const M = enLice().filter(p => p.team === t), n = M.length || 1, s = f => M.reduce((a, p) => a + f(p), 0) / n; return course ? [-s(p => p.pts), s(p => p.total), s(p => p.temps)] : [s(p => p.total), s(p => p.temps), 0]; };
  const cmp = (a, b) => { for (let i = 0; i < 3; i++) if (Math.abs(a[i] - b[i]) > 1e-9) return a[i] - b[i]; return 0; };
  function endRound() {
    if (gameState === 'over') return;
    gameState = 'over'; endTick = tick;
    const T = [...equipes()].map(t => ({ t, k: cleEquipe(t) })).sort((a, b) => cmp(a.k, b.k));
    winner = !T.length ? -1 : T.length > 1 && cmp(T[0].k, T[1].k) === 0 ? -1 : T[0].t;
    // places : même ordre que la règle (les partants ferment la marche)
    const note = p => (!p.alive ? -1e12 + p.elimTick : course ? p.pts * 1e9 - p.total * 1e6 - p.temps : -p.total * 1e6 - p.temps);
    classerManche(players, winner, { score: note });
    if (winner >= 0) { players.forEach(p => { if (p.playing && p.team === winner) p.score++; }); match.apresManche(players, winner); }
    fx.push({ type: 'fin' }); recordRound();
  }

  /* ---- balles ---- */
  function tirer(p, a, f) {
    if (!p.playing || !p.alive || p.st !== 0 || !p.b.repos || carteFin || finPrevue || p.c >= MAXC) return false;
    p.sx = p.b.x; p.sy = p.b.y; frapper(p.b, a, f); p.st = 1; p.c++; p.gratuit = false; p.fantome = false; p.ia = null;
    pend.push({ type: 'tir', x: r1(p.sx), y: r1(p.sy), seat: p.seat, p: Math.round(f * 100) / 100 }); return true;
  }
  function plouf(p, k) {
    p.st = 3; p.plouf = PLOUF_TICKS; p.b.perdue = false; p.b.vx = p.b.vy = 0; p.b.repos = true; if (!p.gratuit) p.c++;   // poussée à l'eau par un autre : replacée sans pénalité
    fx.push({ type: 'plouf', x: r1(p.b.x), y: r1(p.b.y), seat: p.seat, k, g: p.gratuit ? 1 : 0 });
  }
  function aimanter(b) { const dx = H.h[0] - b.x, dy = H.h[1] - b.y, d = Math.hypot(dx, dy); if (d < 95 && d > 1) { b.vx = b.vx * 0.86 + dx / d * 1.1; b.vy = b.vy * 0.86 + dy / d * 1.1; } }   // mode triche : le trou attire la balle
  function rouler() {
    const M = H.m.length ? mobiles(H, ht) : [], L = enLice().filter(p => p.st !== 2);
    for (const p of L) {
      if (p.st === 3) { if (--p.plouf <= 0) { p.b.x = p.sx; p.b.y = p.sy; p.b.repos = true; p.b.nb = 0; p.st = 0; if (p.c >= MAXC) sortir(p, false); } continue; }
      if (p.fantome && p.b.repos) continue;                  // pas encore joué : rien ne la touche
      const ev = {}; if (triche(p) && !p.b.repos) aimanter(p.b); pas(H, p.b, M, ev);
      if (ev.mur > 2.2) fx.push({ type: 'mur', x: r1(p.b.x), y: r1(p.b.y), v: r1(ev.mur), seat: p.seat });
      if (ev.mob > 0.5) fx.push({ type: 'mob', x: r1(p.b.x), y: r1(p.b.y), v: r1(ev.mob), seat: p.seat });
      if (ev.champi) fx.push({ type: 'champi', x: r1(p.b.x), y: r1(p.b.y), i: ev.champi - 1, seat: p.seat });
      if (ev.turbo && !p.surTurbo) fx.push({ type: 'turbo', x: r1(p.b.x), y: r1(p.b.y), seat: p.seat }); p.surTurbo = !!ev.turbo;
      if (ev.tuyau) fx.push({ type: 'tuyau', x: ev.tuyau[0], y: ev.tuyau[1], x2: r1(p.b.x), y2: r1(p.b.y), seat: p.seat });
      if (ev.eau) { plouf(p, ev.eau); continue; }
      if (ev.trou || p.b.dedans) { sortir(p, true); continue; }
      if (p.b.repos) { if (p.st === 1) { p.st = 0; p.gratuit = false; if (p.c >= MAXC) sortir(p, false); } } else if (p.st === 0) p.st = 1;   // poussée par un mobile ou un choc
    }
    if (chocs) for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {      // balles qui se cognent (masses égales)
      const p = L[i], q = L[j]; if (p.fantome || q.fantome || p.st > 1 || q.st > 1) continue;
      const dx = q.b.x - p.b.x, dy = q.b.y - p.b.y, d = Math.hypot(dx, dy); if (d >= 2 * BR || d < 1e-6) continue;
      const nx = dx / d, ny = dy / d, e = (2 * BR - d) / 2, vn = (p.b.vx - q.b.vx) * nx + (p.b.vy - q.b.vy) * ny;
      if (vn <= 0) continue;                                // déjà en train de s'écarter ; deux balles au repos superposées restent jouables
      p.b.x -= nx * e; p.b.y -= ny * e; q.b.x += nx * e; q.b.y += ny * e;
      const k = vn * 0.95; p.b.vx -= k * nx; p.b.vy -= k * ny; q.b.vx += k * nx; q.b.vy += k * ny;
      for (const r of [p, q]) if (r.b.repos) { r.b.repos = false; r.b.nb = 0; r.b.ox = null; r.st = 1; r.gratuit = true; r.sx = r.b.x; r.sy = r.b.y; }
      if (vn > 1) fx.push({ type: 'choc', x: r1((p.b.x + q.b.x) / 2), y: r1((p.b.y + q.b.y) / 2), v: r1(vn), seat: p.seat, to: q.seat });
    }
  }
  function reflechir() {
    const B = enLice().filter(p => p.bot && p.st === 0 && p.b.repos); if (!B.length) return;
    let reste = ESSAIS_PAR_TICK; const debut = ht % B.length;
    for (let i = 0; i < B.length; i++) {
      const p = B[(i + debut) % B.length]; if (!p.ia) { p.ia = commencer(H, p.b, botDiff, ht); p.ia.debut = 0; }
      for (let k = Math.max(1, Math.ceil(ESSAIS_PAR_TICK / B.length)); k > 0 && reste > 0 && p.ia.n < p.ia.max; k--, reste--) essayer(H, p.b, p.ia);
      if (ht >= p.ia.quand) { const c = coup(p.ia); tirer(p, c.a, c.p); }
    }
  }
  function update() {
    fx = pend; pend = [];
    if (gameState === 'countdown') { if (++tick >= countdownUntil) { gameState = 'play'; tick = 0; } return; }
    if (gameState !== 'play') return;
    tick++;
    if (carteFin) { if (--carteFin <= 0) { if (ti + 1 < liste.length) { preparerTrou(ti + 1); fx.push({ type: 'suite', n: ti }); } else endRound(); } return; }
    ht++;
    if (finPrevue) { if (--finPrevue <= 0) { if (ti + 1 >= liste.length) endRound(); else { carteFin = CARTE_TICKS; fx.push({ type: 'carte' }); } } return; }
    reflechir(); rouler();
    if (ht >= limite) for (const p of actifs()) sortir(p, false);
    if (!actifs().length) finPrevue = FIN_TICKS;            // on laisse voir la dernière balle tomber
  }

  function snapshot() {
    return {
      gs: gameState, count: gameState === 'countdown' ? Math.max(0, Math.ceil((countdownUntil - tick) / TICK_HZ)) : 0,
      round, winner, fx, connected: connectedCount(), botCount, bots: botCount, maxBots: maxBots(), botDiff, nteams,
      mode: gameState === 'lobby' && !validModes(Math.max(2, partCount())).includes(mode) ? 'ffa' : mode,
      ar: AR, trous: liste, ti, ht, tl: Math.max(0, Math.ceil((limite - ht) / TICK_HZ)), ph: carteFin ? 1 : finPrevue ? 2 : 0, ct: carteFin ? Math.ceil(carteFin / TICK_HZ) : 0,
      opt: { pc: parcoursSel, n: longueur, course: course ? 1 : 0, chocs: chocs ? 1 : 0 },
      match: match.etat(players),
      stats: gameState === 'over' ? { durationSec: Math.round(endTick / TICK_HZ), nParts, par: liste.reduce((s, i) => s + TROUS[i].par, 0), solo: nParts === 1, match: match.gagne } : null,
      players: players.map(p => ({
        seat: p.seat, name: p.name, team: p.team, connected: !!p.member, playing: p.playing, alive: p.alive, bot: !!p.bot,
        x: r1(p.b.x), y: r1(p.b.y), st: p.st, f: p.fantome ? 1 : 0, c: p.c, cs: p.cs.slice(), tot: p.total, pts: p.pts, hio: p.hio, bir: p.birdies, score: p.score, place: p.place, elimTick: p.elimTick,
      })),
    };
  }

  /* ---- contrat plateforme ---- */
  function repriseSiegeBot(p) { p.playing = false; p.alive = false; p.place = 0; p.score = 0; p.cs = []; p.c = 0; p.total = 0; p.pts = 0; p.hio = 0; p.birdies = 0; p.st = 0; }
  function onJoin(member) {
    const cur = seatOf(member); if (cur >= 0) return { role: 'player', seat: cur, hello: { t: 'welcome', seat: cur } };
    let seat = -1; const rid = seatByMid[member.id];
    if (rid != null && players[rid] && !players[rid].member && !players[rid].bot) seat = rid;
    if (seat < 0) { const free = players.find(p => !p.member && !p.bot && (editable() || !p.playing)) || (editable() ? players.find(p => !p.member) : null); if (free) seat = free.seat; }
    if (seat < 0) return { role: 'spectator', hello: { t: 'welcome', seat: -1 } };
    const p = players[seat]; if (p.bot) repriseSiegeBot(p);
    p.member = member; p.bot = false; p.mid = member.id; p.name = member.name || ''; seatByMid[member.id] = seat;
    return { role: 'player', seat, hello: { t: 'welcome', seat } };
  }
  const enPartie = () => gameState === 'play' || gameState === 'countdown' || gameState === 'paused';
  // départ en pleine manche : sa balle disparaît, il est classé derrière ceux qui ont terminé
  function quitter(p) { p.alive = false; p.elimTick = tick; p.st = 2; p.ia = null; deaths++; pend.push({ type: 'part', x: r1(p.b.x), y: r1(p.b.y), seat: p.seat }); }
  const seulReste = () => nParts > 1 && gameState === 'play' && equipes().size <= 1;
  function onLeave(member) {
    const seat = seatOf(member); if (seat < 0) return; const p = players[seat]; p.member = null;
    if (enPartie()) { if (p.alive) quitter(p); if (connectedCount() === 0) fullReset(); else if (seulReste()) endRound(); }
    else if (connectedCount() === 0) fullReset();
  }
  function onRename(member) { const s = seatOf(member); if (s >= 0) players[s].name = member.name || ''; }
  function onMessage(member, m) {
    if (!m || typeof m !== 'object') return;
    const seat = seatOf(member), p = seat >= 0 ? players[seat] : null;
    if (m.t === 'tir') { if (p && !p.bot && gameState === 'play' && finite(m.a) && finite(m.p) && m.p > 0) tirer(p, Math.atan2(Math.sin(m.a), Math.cos(m.a)), Math.max(0.03, Math.min(1, m.p))); }
    else if (m.t === 'start') startGame();
    else if (m.t === 'pause') { if (gameState === 'play') gameState = 'paused'; else if (gameState === 'paused') gameState = 'play'; }
    else if (m.t === 'abort') backToLobby();
    else if (m.t === 'mode') { if (editable()) { const v = validModes(partCount()); mode = v[(v.indexOf(mode) + 1) % v.length] || 'ffa'; } }
    else if (m.t === 'bots') { if (editable()) { const mx = maxBots(); botCount = mx <= 0 ? 0 : (botCount + 1) % (mx + 1); } }
    else if (m.t === 'botdiff') { if (editable()) botDiff = (botDiff + 1) % 3; }
    else if (m.t === 'circuit') { if (editable()) parcoursSel = (parcoursSel + 1) % (PARCOURS.length + 2); }   // hasard → 4 décors → grand mélange
    else if (m.t === 'laps') { if (editable()) longueur = LONGUEURS[(LONGUEURS.indexOf(longueur) + 1) % LONGUEURS.length]; }
    else if (m.t === 'formule') { if (editable()) course = !course; }
    else if (m.t === 'bonus') { if (editable()) chocs = !chocs; }
    else if (m.t === 'match') { if (editable()) match.changer(players); }
    else if (m.t === 'lbreset') reset(GID);
  }
  function tick_() { for (const p of players) if (p.member) p.name = p.member.name || p.name || ''; update(); return snapshot(); }
  fullReset();
  function onAbsent(seat, v) {                               // joueur absent : un bot putte à sa place jusqu'à son retour
    const p = Number.isInteger(seat) ? players[seat] : null; if (!p || !p.member || !p.playing || !p.alive) return false;
    p.bot = !!v; p.ia = null; return true;
  }
  function onKick(seat) {
    const p = Number.isInteger(seat) ? players[seat] : null; if (!p || !p.bot || p.member) return;
    if (botCount > 0) botCount--;
    if (!p.playing || !enPartie()) return;
    if (p.alive) quitter(p); if (seulReste()) endRound();
  }
  return { onJoin, onLeave, onRename, onMessage, onKick, onAbsent, tick: tick_, isIdle: editable };
}
export default { meta: { id: GID, name: 'Mini-golf', min: 1, max: 10, tickHz: TICK_HZ, desc: 'Tout le monde putte en même temps : moulins, ponts, glace et trous noirs — le moins de coups gagne' }, create: createGolf };
