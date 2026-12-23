// Jeu SNAKE multijoueur (Slither-like). 1 à 10 joueurs. FFA ou équipes.
// On grandit en mangeant ; toucher un mur ou un serpent (soi ou autre) = mort ; dernier en vie gagne. Solo = entraînement (score).
import { GW as GW0, GH as GH0 } from '../../public/games/snake/shared.js';
// Grille À L'ÉCHELLE du nombre de participants (chaque serpent occupe un nombre fixe de cases).
let GW = GW0, GH = GH0;
function setGrid(n, z = 1) {
  const side = Math.round(Math.min(58, Math.round(GW0 * (1 + 0.13 * (Math.max(2, n) - 2)))) * z);   // 2 j : 30 · 6 j : 46 · 10 j : 58 (plafond)
  GW = side; GH = side;
}
import { board, pushHistory, save, markDirty, reset, bumpDaily } from '../../leaderboard.js';
import { classerManche } from '../fin-manche.js';
import { tailleRegle } from '../../public/regles.js';
import { creerMatch } from '../match.js';

const GID = 'snake';
const MAX_SEATS = 10;
const TICK_HZ = 12;
const COUNTDOWN_TICKS = 3 * TICK_HZ;
const DIRS = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
const key = (x, y) => y * GW + x;
const INIT_LEN = 4;            // longueur de départ
const GROW_PER_FOOD = 2;       // segments gagnés par pastille
const FOOD_COUNT = 4;          // pastilles présentes en permanence (mode Survie)
const RUSH_FOOD = 12;          // food-rush : beaucoup plus de pastilles
const RUSH_TARGET = 20;        // food-rush : premier à ce score gagne
const GHOST_TICKS = 5 * TICK_HZ, SHRINK_AMT = 4, ROCK_COUNT = 16;
const VARIANT_NAMES = ['Classique', 'Murs traversants', 'Obstacles'];   // 0 / 1 / 2
const SNDIFF = [{ err: 0.15, look: false }, { err: 0.05, look: true }, { err: 0, look: true }];   // IA : Facile / Normale / Difficile (inattention, anticipation à 2 cases)
const TEAM_COUNT = { ffa: 0, '2v2': 2, '2v2v2': 3, '3v3': 2, '4v4': 2, '2v2v2v2': 4, '3v3v3': 3, '5v5': 2, '2v2v2v2v2': 5 };
const numTeamsFor = (m, N) => (m === 'ffa' ? N : TEAM_COUNT[m]);
// modes d'équipe proposés selon le nombre EXACT de participants (humains + bots) ; 5 équipes au maximum
function validModes(N) {
  const v = ['ffa'];
  if (N === 4) v.push('2v2');
  if (N === 6) v.push('2v2v2', '3v3');
  if (N === 8) v.push('4v4', '2v2v2v2');
  if (N === 9) v.push('3v3v3');
  if (N === 10) v.push('5v5', '2v2v2v2v2');
  return v;
}

// compression d'un chemin de cellules en sommets (mêmes que Tron) : on ne garde que les points de virage
function compressSeg(cells) {
  const n = cells.length; if (n === 0) return [];
  if (n <= 2) return cells.map(c => [c.x, c.y]);
  const out = [[cells[0].x, cells[0].y]];
  for (let i = 1; i < n - 1; i++) {
    const ax = cells[i].x - cells[i - 1].x, ay = cells[i].y - cells[i - 1].y;
    const bx = cells[i + 1].x - cells[i].x, by = cells[i + 1].y - cells[i].y;
    if (ax !== bx || ay !== by) out.push([cells[i].x, cells[i].y]);
  }
  out.push([cells[n - 1].x, cells[n - 1].y]);
  return out;
}
// variante murs traversants : on coupe le chemin à chaque wrap (saut > 1 case) et on sépare les segments par null
// (sinon le client trace une ligne droite d'un bord à l'autre = « queue qui traverse l'écran »)
function corners(cells) {
  const segs = []; let cur = [];
  for (const c of cells) {
    if (cur.length) { const pr = cur[cur.length - 1]; if (Math.abs(c.x - pr.x) > 1 || Math.abs(c.y - pr.y) > 1) { segs.push(cur); cur = []; } }
    cur.push(c);
  }
  if (cur.length) segs.push(cur);
  const out = [];
  segs.forEach((s, k) => { if (k) out.push(null); out.push(...compressSeg(s)); });
  return out;
}

export function createSnake(room) {
  let players, food, gameState, tick, round, countdownUntil, winner, fx, mode, nteams, nParts, deaths, endTick, variant, rocks, rush, botCount, botDiff;
  let seatByMid = {};

  function lbEntry(name) {
    const b = board(GID);
    return (Object.hasOwn(b, name) && b[name]) || (b[name] = { name, games: 0, wins: 0, kills: 0, deaths: 0, survSum: 0, bestSurvivalSec: 0, bestScore: 0 });
  }
  function recordRound() {
    if (nParts < 2) return;                         // le solo ne compte pas
    for (const p of players) {
      if (!p.playing || !p.name || p.bot) continue;   // les bots n'entrent pas au classement
      const e = lbEntry(p.name); e.games++;
      if (winner >= 0 && p.place === 1) e.wins++;
      bumpDaily(p.name, { win: winner >= 0 && p.place === 1, kills: p.kills, game: GID });   // classement du jour (tous jeux)
      e.kills += p.kills;
      const surv = (p.elimTick >= 0 ? p.elimTick : endTick) / TICK_HZ;
      e.survSum += surv; if (surv > e.bestSurvivalSec) e.bestSurvivalSec = surv;
      if (p.score > e.bestScore && surp !== 'bonus') e.bestScore = p.score;   // des pommes partout : pas un record
      if (p.elimTick >= 0) e.deaths++;
    }
    const champ = winner >= 0 ? players.find(p => p.playing && p.team === winner) : null;
    pushHistory(GID, { when: Date.now(), mode, preset: 'snake',
      winner: champ ? (nteams < nParts ? 'Équipe ' + 'ABCDE'[winner] : (champ.name || ('P' + (champ.seat + 1)))) : 'Égalité',
      durationSec: Math.round(endTick / TICK_HZ), nParts });
    save(); markDirty(GID);
  }

  function makePlayers() {
    return Array.from({ length: MAX_SEATS }, (_, seat) => ({
      seat, member: null, mid: null, name: '', team: 0, alive: false, playing: false, bot: false,
      dir: DIRS.right, pendingDir: null, nextDir: null, cells: [], grow: 0, score: 0, wins: 0, ghostUntil: 0,
      kills: 0, place: 0, elimTick: -1,
    }));
  }
  // Match en N manches (games/match.js) : ici `p.score` = pommes de la manche (remis à 0 à chaque départ), pas des manches gagnées → compteur
  // distinct `p.wins`, présenté au module par des vues (même forme que les joueurs : score/playing/team) qui lisent et écrivent `wins`.
  const match = creerMatch();
  const mp = () => players.map(p => ({ get score() { return p.wins; }, set score(v) { p.wins = v; }, get playing() { return p.playing; }, get team() { return p.team; } }));
  function fullReset() {
    match.reinit();
    players = makePlayers(); food = []; rocks = new Set();
    gameState = 'lobby'; tick = 0; round = 0; winner = null; fx = [];
    mode = 'ffa'; nteams = 0; nParts = 0; deaths = 0; endTick = 0; variant = 0; rush = false; botCount = 0; botDiff = 1; seatByMid = {};
  }

  const connectedCount = () => players.filter(p => p.member).length;
  const maxBots = () => MAX_SEATS - connectedCount();
  const partCount = () => Math.min(connectedCount() + botCount, MAX_SEATS);
  const canStart = () => connectedCount() >= 1;
  const editable = () => gameState === 'lobby' || gameState === 'over';
  const seatOf = member => { for (const p of players) if (p.member === member) return p.seat; return -1; };
  const aliveCount = () => players.filter(p => p.alive).length;
  const aliveTeams = () => new Set(players.filter(p => p.alive).map(p => p.team));
  const head = p => p.cells[p.cells.length - 1];

  const foodAt = (x, y) => food.some(f => f.x === x && f.y === y);
  const foodTypeAt = (x, y) => { const f = food.find(f => f.x === x && f.y === y); return f ? (f.t || 'apple') : 'apple'; };
  function removeFood(x, y) { for (let i = food.length - 1; i >= 0; i--) if (food[i].x === x && food[i].y === y) food.splice(i, 1); }
  function occupiedBySnake(x, y) { for (const p of players) if (p.alive) for (const c of p.cells) if (c.x === x && c.y === y) return true; return false; }
  const cellFree = (x, y) => !occupiedBySnake(x, y) && !foodAt(x, y) && !rocks.has(key(x, y));
  function pickFoodType() { const r = Math.random(); return r < 0.08 ? 'gold' : r < 0.13 ? 'shrink' : r < 0.18 ? 'ghost' : 'apple'; }
  let surp = '';                                      // règle surprise de la manche
  function replenishFood() {
    const base = rush ? RUSH_FOOD : FOOD_COUNT;
    const target = (base + Math.max(0, (nParts || 2) - 2) * (rush ? 2 : 1)) * (surp === 'bonus' ? (rush ? 2 : 5) : 1);   // plus de joueurs = plus de pastilles
    let guard = 0;
    while (food.length < target && guard++ < target) {
      let placed = false;
      for (let tries = 0; tries < 60; tries++) {
        const x = Math.floor(Math.random() * GW), y = Math.floor(Math.random() * GH);
        if (!cellFree(x, y)) continue;
        food.push({ x, y, t: pickFoodType() }); placed = true; break;
      }
      if (!placed) break;
    }
  }

  function spawnPlayers(parts) {
    food = [];
    const cx = GW / 2, cy = GH / 2, R = Math.min(GW, GH) * 0.3, N = parts.length;
    parts.forEach((p, i) => {
      const ang = i * 2 * Math.PI / N;
      let hx = Math.round(cx + R * Math.cos(ang));
      let hy = Math.round(cy + R * Math.sin(ang));
      hx = Math.max(INIT_LEN, Math.min(GW - 1 - INIT_LEN, hx));
      hy = Math.max(INIT_LEN, Math.min(GH - 1 - INIT_LEN, hy));
      const dx = cx - hx, dy = cy - hy;
      const dir = Math.abs(dx) >= Math.abs(dy) ? { x: Math.sign(dx) || 1, y: 0 } : { x: 0, y: Math.sign(dy) || 1 };
      p.dir = dir; p.pendingDir = null; p.nextDir = null; p.cells = [];
      for (let k = 0; k < INIT_LEN; k++) p.cells.push({ x: hx - dir.x * (INIT_LEN - 1 - k), y: hy - dir.y * (INIT_LEN - 1 - k) });
      p.alive = true; p.grow = 0; p.score = 0; p.kills = 0; p.place = 0; p.elimTick = -1; p.ghostUntil = 0;
    });
  }
  function placeRocks() {                            // variante Obstacles : rochers loin des têtes
    rocks = new Set();
    const heads = players.filter(p => p.playing).map(p => head(p));
    const target = Math.round(ROCK_COUNT * (GW * GH) / (GW0 * GH0));   // densité de rochers constante
    let placed = 0, guard = 0;
    while (placed < target && guard++ < 900) {
      const x = 1 + Math.floor(Math.random() * (GW - 2)), y = 1 + Math.floor(Math.random() * (GH - 2)), k = key(x, y);
      if (rocks.has(k) || occupiedBySnake(x, y)) continue;
      let near = false; for (const h of heads) if (Math.abs(h.x - x) + Math.abs(h.y - y) < 4) { near = true; break; }
      if (!near) { rocks.add(k); placed++; }
    }
  }

  function startGame() {
    if (!editable() || !canStart()) return;
    surp = room.regle || '';                           // règle surprise de cette manche (public/regles.js)
    // sièges ne participant pas à cette manche (ex. joueur parti sur l'écran de fin) : remis à zéro,
    // sinon leur ancien alive=true en fait un serpent fantôme dans la manche suivante (update() ne
    // filtre que sur alive, pas playing) et fausse aussi le compteur `deaths` du classement (B3).
    for (const p of players) { p.playing = false; p.bot = false; p.alive = false; p.cells = []; p.place = 0; p.kills = 0; p.pendingDir = null; p.nextDir = null; }
    if (botCount > maxBots()) botCount = maxBots();
    const parts = players.filter(p => p.member);
    let bots = botCount;
    for (const p of players) { if (bots <= 0) break; if (!p.member) { p.bot = true; parts.push(p); bots--; } } // complète avec des bots
    parts.forEach((p, i) => { if (p.bot) p.name = '🤖 Bot ' + (i + 1); });
    if (parts.length < 1) return;
    match.debutManche(mp());                           // match gagné (ou cible changée) : manches gagnées remises à 0 avant cette manche
    const N = parts.length;
    if (!validModes(N).includes(mode)) mode = 'ffa';
    nteams = numTeamsFor(mode, N);
    parts.forEach((p, i) => { p.playing = true; p.team = i % nteams; });
    nParts = N; deaths = 0; endTick = 0; winner = null; fx = [];
    setGrid(N, tailleRegle(surp));                                        // grille dimensionnée AVANT le placement
    spawnPlayers(parts); rocks = new Set(); if (variant === 2) placeRocks(); replenishFood();
    round++; tick = 0; countdownUntil = COUNTDOWN_TICKS; gameState = 'countdown';
  }
  const bestScoreTeam = () => { let champ = null; for (const p of players) if (p.playing) { if (!champ || p.score > champ.score) champ = p; } return champ ? champ.team : -1; };
  function endRound(forced) {
    gameState = 'over'; endTick = tick;
    let opts;
    if (rush) {
      // même vérité pour le classement ET le vainqueur : le tri (score décroissant, égalité => survie) fait
      // foi ; `forced` (bestScoreTeam, appelé par les sites d'appel) ne sert plus qu'à sortir tôt, cf. update().
      // Avant, `forced`/aliveTeams départageaient les égalités par ORDRE DE SIÈGE alors que le tri les
      // départageait par survie : à score nul partout, le « vainqueur » et la place 1 pouvaient diverger.
      const order = players.filter(p => p.playing).sort((a, b) => (b.score - a.score) || ((b.alive ? 1 : 0) - (a.alive ? 1 : 0)) || (b.elimTick - a.elimTick));
      winner = order.length ? order[0].team : -1;
      opts = { score: p => p.score };                  // mêmes clés de tri que ci-dessus : place 1 = équipe du vainqueur
    } else {
      if (forced != null) winner = forced;
      else { const s = aliveTeams(); winner = s.size === 1 ? [...s][0] : -1; }
    }
    if (winner >= 0) { players.forEach(p => { if (p.playing && p.team === winner) p.wins++; }); match.apresManche(mp(), winner); }   // manche gagnée (jamais sur une nulle)
    classerManche(players, winner, opts);              // places : une seule vérité, commune aux 7 jeux (games/fin-manche.js)
    recordRound();
  }
  function backToLobby() {            // abandon : retour au lobby en pleine partie
    if (gameState !== 'play' && gameState !== 'countdown' && gameState !== 'paused') return;
    gameState = 'lobby'; winner = null; fx = []; food = []; rocks = new Set();
    for (const p of players) { p.playing = false; p.alive = false; p.cells = []; p.pendingDir = null; p.nextDir = null; }
  }

  function botSafe(x, y) {                          // IA : la case (avec wrap éventuel) est-elle praticable ?
    let nx = x, ny = y;
    if (variant === 1) { nx = (nx + GW) % GW; ny = (ny + GH) % GH; }
    else if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) return null;
    if (rocks.has(key(nx, ny)) || occupiedBySnake(nx, ny)) return null;
    return { x: nx, y: ny };
  }
  function botThink(p) {                            // IA : éviter les obstacles, anticiper à 2 cases, viser la nourriture proche
    const D = SNDIFF[botDiff] || SNDIFF[1];
    if (D.err && Math.random() < D.err) return;                         // Facile : moments d'inattention (continue tout droit)
    const h = head(p), d = p.dir;
    const cands = [d, { x: d.y, y: -d.x }, { x: -d.y, y: d.x }];
    let best = null, bestScore = -Infinity;
    for (const c of cands) {
      const n = botSafe(h.x + c.x, h.y + c.y);
      if (!n) continue;
      let sc = c === d ? 0.5 : 0;                                       // inertie : préfère tout droit
      if (D.look && !botSafe(n.x + c.x, n.y + c.y)) sc -= 2;            // cul-de-sac probable à 2 cases (pas en Facile)
      let fd = Infinity;
      for (const f of food) { const dist = Math.abs(f.x - n.x) + Math.abs(f.y - n.y); if (dist < fd) fd = dist; }
      if (fd < Infinity) sc += 8 / (1 + fd);                            // attiré par la nourriture
      sc += Math.random() * 0.3;
      if (sc > bestScore) { bestScore = sc; best = c; }
    }
    if (best && best !== d) p.pendingDir = best;
  }

  function killSnake(p, killer, x, y, place) {
    // `place` fourni => mort groupée (tick avec plusieurs collisions simultanées) : même place pour tout le
    // groupe (sinon un choc mutuel final élit un faux gagnant à la place d'un nul, cf. checkOver DRAW_SINGLE_PLACE1).
    p.alive = false; p.elimTick = tick; p.place = place != null ? place : (nParts - deaths); if (place == null) deaths++;
    if (killer >= 0 && players[killer] && killer !== p.seat) players[killer].kills++;
    fx.push({ type: 'crash', seat: p.seat, x, y, by: killer });
    let dropped = 0;                                  // le corps devient de la nourriture (slither-like), 1 cellule sur 2, plafonné
    for (let i = p.cells.length - 1; i >= 0 && dropped < 15; i -= 2) { const c = p.cells[i]; if (cellFree(c.x, c.y)) { food.push({ x: c.x, y: c.y, t: 'apple' }); dropped++; } }
  }

  function update() {
    fx = [];
    if (gameState === 'countdown') { tick++; if (tick >= countdownUntil) { gameState = 'play'; tick = 0; } return; }
    if (gameState !== 'play') return;
    tick++;
    const alive = players.filter(p => p.alive);
    for (const p of alive) if (p.bot) botThink(p);
    // applique la direction en attente (interdit le demi-tour)
    for (const p of alive) { const pd = p.pendingDir; if (pd && !(pd.x === -p.dir.x && pd.y === -p.dir.y)) p.dir = pd; p.pendingDir = p.nextDir || null; p.nextDir = null; }
    // têtes suivantes + croissance prévue (mange une pastille ou reste à digérer)
    const nh = new Map(), willGrow = new Map();
    for (const p of alive) { const h = head(p); let nx = h.x + p.dir.x, ny = h.y + p.dir.y; if (variant === 1) { nx = (nx + GW) % GW; ny = (ny + GH) % GH; } const n = { x: nx, y: ny }; nh.set(p, n); willGrow.set(p, p.grow > 0 || foodAt(n.x, n.y)); }
    // cellules solides APRÈS mouvement (corps moins la queue libérée si pas de croissance) + propriétaire
    const solid = new Map();
    for (const p of alive) { const body = p.cells, start = willGrow.get(p) ? 0 : 1; for (let i = start; i < body.length; i++) solid.set(key(body[i].x, body[i].y), p.seat); }
    // collisions (résolution simultanée)
    const doomed = new Set(), killerOf = new Map();
    const tgt = new Map();
    for (const p of alive) { const n = nh.get(p), k = key(n.x, n.y); (tgt.get(k) || tgt.set(k, []).get(k)).push(p); }
    for (const [, list] of tgt) if (list.length > 1) for (const p of list) doomed.add(p);          // choc frontal (même case) : tous meurent
    for (const p of alive) {
      if (doomed.has(p)) continue;
      const n = nh.get(p);
      if (variant !== 1 && (n.x < 0 || n.y < 0 || n.x >= GW || n.y >= GH)) { doomed.add(p); killerOf.set(p, -1); continue; } // mur (sauf murs traversants)
      if (rocks.has(key(n.x, n.y))) { doomed.add(p); killerOf.set(p, -1); continue; }                // rocher (variante Obstacles)
      const o = solid.get(key(n.x, n.y));
      if (o !== undefined && !(p.ghostUntil > tick)) { doomed.add(p); killerOf.set(p, o !== p.seat ? o : -1); } // serpent (sauf fantôme)
    }
    if (doomed.size) { const place = nParts - deaths; for (const p of doomed) { const n = nh.get(p); killSnake(p, killerOf.has(p) ? killerOf.get(p) : -1, n.x, n.y, place); } deaths += doomed.size; }
    // déplacement des survivants
    for (const p of alive) {
      if (doomed.has(p)) continue;
      const n = nh.get(p);
      p.cells.push(n);
      if (foodAt(n.x, n.y)) {
        const ft = foodTypeAt(n.x, n.y); removeFood(n.x, n.y);
        if (ft === 'gold') { p.grow += GROW_PER_FOOD; p.score += 3; }                                  // pomme dorée : gros score
        else if (ft === 'shrink') { p.score += 1; const cut = Math.max(0, Math.min(SHRINK_AMT, p.cells.length - 3)); for (let s = 0; s < cut; s++) p.cells.shift(); } // champignon : raccourcit
        else if (ft === 'ghost') { p.grow += GROW_PER_FOOD; p.score += 1; p.ghostUntil = tick + GHOST_TICKS; } // fantôme : traverse les corps un moment
        else { p.grow += GROW_PER_FOOD; p.score++; }
        fx.push({ type: 'eat', x: n.x, y: n.y, seat: p.seat, ft });
      }
      if (p.grow > 0) p.grow--; else p.cells.shift();
    }
    replenishFood();
    if (rush) {                                       // food-rush : premier à RUSH_TARGET points gagne tout de suite
      let champ = null; for (const p of players) if (p.playing && p.score >= RUSH_TARGET) { if (!champ || p.score > champ.score) champ = p; }
      if (champ) { endRound(champ.team); return; }
    }
    if (nParts >= 2) { if (aliveTeams().size <= 1) endRound(rush ? bestScoreTeam() : undefined); }
    else if (aliveCount() === 0) endRound(rush ? bestScoreTeam() : undefined);
  }

  function snapshot() {
    return {
      gs: gameState, count: gameState === 'countdown' ? Math.max(0, Math.ceil((countdownUntil - tick) / TICK_HZ)) : 0,
      round, winner, fx, connected: connectedCount(), botCount, maxBots: maxBots(), botDiff, mode, nteams, variant, rush, match: match.cible > 1 ? match.etat(mp()) : null, rushTarget: RUSH_TARGET, gw: GW, gh: GH, rocks: [...rocks],
      food: food.map(f => ({ x: f.x, y: f.y, t: f.t || 'apple' })),
      stats: gameState === 'over' ? { durationSec: Math.round(endTick / TICK_HZ), nParts, solo: nParts < 2, match: match.gagne } : null,
      players: players.map(p => ({
        seat: p.seat, name: p.name, team: p.team, connected: !!p.member, playing: p.playing, alive: p.alive, bot: !!p.bot,
        head: p.cells.length ? { x: head(p).x, y: head(p).y } : { x: 0, y: 0 },
        path: corners(p.cells), len: p.cells.length, score: p.score, wins: p.wins, ghost: p.ghostUntil > tick,
        kills: p.kills, place: p.place, elimTick: p.elimTick,
      })),
    };
  }

  /* ---- contrat plateforme ---- */
  // Siège d'un bot pris par un humain entre deux manches : on efface ce que le BOT y avait gagné (ligne de l'écran de
  // fin, victoire, points de match), sinon l'arrivant apparaissait vainqueur d'une manche qu'il n'a pas jouée.
  function repriseSiegeBot(p) {
    p.playing = false; p.alive = false; p.place = 0; p.kills = 0;
    if ('score' in p) p.score = 0; if ('wins' in p) p.wins = 0; if ('matchKills' in p) p.matchKills = 0;
  }
  function onJoin(member) {
    const cur = seatOf(member); if (cur >= 0) return { role: 'player', seat: cur, hello: { t: 'welcome', seat: cur } }; // déjà assis (reconnexion within grace)
    let seat = -1;
    const rid = seatByMid[member.id];
    if (rid != null && players[rid] && !players[rid].member && !players[rid].bot) seat = rid;
    if (seat < 0) { const free = players.find(p => !p.member && !p.bot) || (editable() ? players.find(p => !p.member) : null); if (free) seat = free.seat; }   // siège de bot protégé
    if (seat < 0) return { role: 'spectator', hello: { t: 'welcome', seat: -1 } };
    const p = players[seat]; if (p.bot) repriseSiegeBot(p);   /* hors partie, un siège de bot se libère (startGame redistribue les bots) : remis à neuf */
    p.member = member; p.bot = false; p.mid = member.id; p.name = member.name || ''; seatByMid[member.id] = seat;
    return { role: 'player', seat, hello: { t: 'welcome', seat } };
  }
  function onLeave(member) {
    const seat = seatOf(member); if (seat < 0) return;
    const p = players[seat]; p.member = null; p.pendingDir = null; p.nextDir = null;
    if (gameState === 'play' || gameState === 'countdown' || gameState === 'paused') {
      if (p.alive) { p.alive = false; p.elimTick = tick; p.place = nParts - deaths; deaths++; }
      if (connectedCount() === 0) fullReset();
      else if (gameState === 'play') { if (nParts >= 2 ? aliveTeams().size <= 1 : aliveCount() === 0) endRound(rush ? bestScoreTeam() : undefined); }   // même règle de gagnant qu'en update (food-rush = meilleur score)
    } else if (connectedCount() === 0) fullReset();   // départ sur l'écran de fin : il reste affiché au podium ; startGame nettoie son siège
  }
  // File de 2 virages (24/09). Un virage n'occupait qu'une case, écrasée à chaque réception : « haut puis gauche »
  // dans le même tick (demi-tour serré, balayage du joystick) → « gauche » écrasait « haut » puis était refusé comme
  // demi-tour, et les DEUX virages étaient perdus. On compare désormais au DERNIER virage prévu : même direction →
  // ignorée ; direction opposée → correction du dernier virage prévu (demi-tour sur soi-même : ignoré) ; sinon
  // elle rejoint la file (2 au plus). Un virage est consommé par tick. Les bots n'écrivent que pendingDir.
  const memeDir = (a, b) => a.x === b.x && a.y === b.y, dirOpp = (a, b) => a.x === -b.x && a.y === -b.y;
  function virage(p, d) {
    const base = p.dir;
    const L = p.nextDir || p.pendingDir || base;
    if (memeDir(d, L)) return;
    if (dirOpp(d, L)) { if (p.nextDir) p.nextDir = d; else if (p.pendingDir) p.pendingDir = d; return; }
    if (!p.pendingDir) p.pendingDir = d; else if (!p.nextDir) p.nextDir = d;   // file pleine : ignoré
  }
  function onRename(member) { const s = seatOf(member); if (s >= 0) players[s].name = member.name || ''; }
  function onMessage(member, m) {
    if (!m || typeof m !== 'object') return;
    const seat = seatOf(member); const p = seat >= 0 ? players[seat] : null;
    if (m.t === 'dir' && p && p.alive && typeof m.d === 'string' && Object.hasOwn(DIRS, m.d)) virage(p, DIRS[m.d]);   // hasOwn : d:'constructor' diffusait une tête {x:null}
    else if (m.t === 'start') startGame();
    else if (m.t === 'pause') { if (gameState === 'play') gameState = 'paused'; else if (gameState === 'paused') gameState = 'play'; }
    else if (m.t === 'abort') backToLobby();
    else if (m.t === 'mode') { if (editable()) { const v = validModes(partCount()); mode = v[(v.indexOf(mode) + 1) % v.length] || 'ffa'; } }
    else if (m.t === 'variant') { if (editable()) variant = (variant + 1) % 3; }
    else if (m.t === 'rush') { if (editable()) rush = !rush; }
    else if (m.t === 'bots') { if (editable()) { const mx = maxBots(); botCount = mx <= 0 ? 0 : (botCount + 1) % (mx + 1); } }
    else if (m.t === 'botdiff') { if (editable()) botDiff = (botDiff + 1) % 3; }
    else if (m.t === 'match') { if (editable()) match.changer(mp()); }   // cycle manche simple → premier à 2 / 3 / 5 (GM_ONLY dans hub.js)
    else if (m.t === 'lbreset') reset(GID);
  }
  function tick_() { for (const p of players) if (p.member) p.name = p.member.name || p.name || ''; update(); return snapshot(); }

  fullReset();
  // Joueur absent (le hub décide, cf. surveillerAbsents) : un bot tient son siège jusqu'à son retour, touches relâchées dans les
  // deux sens. p.bot vrai avec un p.member : ni classement ni points de tournoi pour cette manche, s'il ne revient pas.
  function onAbsent(seat, v) {
    const p = Number.isInteger(seat) ? players[seat] : null; if (!p || !p.member || !p.playing || !p.alive) return false;
    p.bot = !!v; p.pendingDir = null; p.nextDir = null;
    return true;
  }
  function onKick(seat) {                              // le game master (clé admin) exclut un BOT : sortie comme un départ, un bot de moins ensuite
    const p = Number.isInteger(seat) ? players[seat] : null; if (!p || !p.bot || p.member) return;   // p.member : joueur absent remplacé, pas un vrai bot
    if (botCount > 0) botCount--;
    if (!p.playing || !(gameState === 'play' || gameState === 'countdown' || gameState === 'paused')) return;
    if (p.alive) { p.alive = false; p.elimTick = tick; p.place = nParts - deaths; deaths++; }
    if (gameState === 'play' && (nParts >= 2 ? aliveTeams().size <= 1 : aliveCount() === 0)) endRound(rush ? bestScoreTeam() : undefined);
  }

  return { onJoin, onLeave, onRename, onMessage, onKick, onAbsent, tick: tick_, isIdle: editable };
}

export default { meta: { id: GID, name: 'Snake', min: 1, max: 10, tickHz: TICK_HZ, desc: 'Serpents multijoueur — mange, grandis, évite murs et serpents ; dernier en vie gagne' }, create: createSnake };
