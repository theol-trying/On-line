// Jeu TANK COMBAT v2 — arènes à murs destructibles, power-ups, mines, collision tank-tank, FFA/équipes, mode manches.
import { ARENA as ARENA0, TANK_R, SHELL_R, BLK, G as G0, DECORS } from '../../public/games/tank/shared.js';
// Arène dimensionnée au nombre de participants : la taille des BLOCS ne change pas (les tanks gardent
// leur taille relative), c'est le NOMBRE de blocs qui augmente. Le client reçoit `ag` et se recale.
let G = G0, ARENA = ARENA0;
function setGridT(n, z = 1) {
  G = G0 + 2 * Math.max(0, Math.min(3, Math.ceil((n - 4) / 2)));   // ≤4 j : 15 · 5-6 j : 17 · 7-8 j : 19 · 9-10 j : 21 (impair = vrai centre)
  if (z !== 1) G = 1 + 2 * Math.round((G * z - 1) / 2);            // règle surprise « tout petit » (15 → 21) ou « géants » (15 → 11), toujours impair
  ARENA = G * BLK;
}
import { board, pushHistory, save, markDirty, reset, bumpDaily } from '../../leaderboard.js';
import { classerManche } from '../fin-manche.js';
import { tailleRegle } from '../../public/regles.js';
import { creerMatch } from '../match.js';
import { dailyRng } from '../../dayseed.js';

const GID = 'tank';
// mode triche du game master (clé admin, réglage du menu ; posé par le hub, jamais par le jeu) — 05/11
const triche = p => !!(p && p.member && p.member.triche);
const MAX_SEATS = 10;         // 10 depuis le 22/12, comme tous les jeux (8 avant) : l'arène passe à 21 blocs
const TICK_HZ = 30;
const COUNTDOWN_TICKS = 3 * TICK_HZ;
const TANK_SPD = 2.4, REV = 0.6, ROT = 0.085, SPEED_MUL = 1.5;
const SHELL_SPD = 6.5, SHELL_LIFE = 110, MAX_BOUNCE = 3, FIRE_COOL = 20, MAX_SHELLS = 2;
const LIVES = 3, INVULN = 45;
// Durée maximale d'une manche (22/12) : sans elle, des joueurs partis boire un verre bloquaient la salle pour toujours. 5 min =
// deux fois la plus longue manche jouée en vrai (147 s) : une partie normale ne la voit jamais. Compte à rebours la dernière minute.
const TIME_CAP = 300 * TICK_HZ;
const PU_EVERY = 6 * TICK_HZ, MAX_PU = 3, PU_R = 11;
const RAPID_T = 6 * TICK_HZ, TRIPLE_T = 8 * TICK_HZ, SPEED_T = 8 * TICK_HZ, PIERCE_T = 8 * TICK_HZ, SHIELD_CAP = 2;
const MINE_ARM = 20, MINE_R = 30, MINE_CAP = 3, MINE_CD = 8;   // MINE_CD : délai mini (ticks) entre 2 mines d'un même joueur
const EMP_T = 2 * TICK_HZ, EMP_R = BLK * 4;        // EMP : étourdit les ennemis proches
const HOMING_T = 8 * TICK_HZ, CAMO_T = 6 * TICK_HZ, RADAR_T = 10 * TICK_HZ, HOMING_TURN = 0.13; // power-ups avancés : missile guidé / camouflage / radar
const BARREL_COUNT = 4, BARREL_R = 11, BARREL_DMG_R = BLK * 1.25, BARREL_CHAIN = BLK * 1.6;      // barils explosifs : rayon collision / dégâts de zone / chaînage
const MUD_COUNT = 10, MUD_MUL = 0.5;               // zones de boue : ralentissent les tanks qui les traversent
const PU_TYPES = ['rapid', 'triple', 'shield', 'speed', 'pierce', 'mine', 'repair', 'emp', 'homing', 'camo', 'radar'];
// IA : Facile / Normale / Difficile. skip = réactivité (part de ticks sans réflexion) · fireA/fireP = fenêtre et probabilité de tir (Facile : visée « à l'œil »)
// nav = chemin autour des murs · lead = part d'anticipation de la cible · dodgeP/dodgeT = chance et préavis (ticks) d'esquive d'un obus · metal = chance de vérifier qu'un mur ne barre pas le tir
// look = ticks d'avance pour éviter une mine · stand = distance (blocs) à laquelle il s'arrête pour tirer · mineR/mineP = portée (blocs) et chance de poser une mine · rico = rebonds admis pour un tir (-1 : aucun calcul)
const TKDIFF = [
  { skip: 0.45, fireA: 0.14, fireP: 0.5, nav: 0, lead: 0, dodgeP: 0.1, dodgeT: 8, metal: 0.65, look: 4, stand: 1.3, mineR: 1.4, mineP: 0.03, rico: -1 },
  { skip: 0.12, fireA: 0.22, fireP: 0.9, nav: 1, lead: 0.8, dodgeP: 0.55, dodgeT: 16, metal: 1, look: 8, stand: 2, mineR: 2.2, mineP: 0.04, rico: 0 },
  { skip: 0, fireA: 0.3, fireP: 1, nav: 1, lead: 1, dodgeP: 0.9, dodgeT: 24, metal: 1, look: 12, stand: 3, mineR: 3, mineP: 0.06, rico: 1 },
];
const WIN_TARGETS = [1, 3, 5];
// Positions de départ calculées : 4 coins, puis milieux haut/bas, puis milieux gauche/droite.
// L'ordre des 6 premières reproduit exactement l'ancien tableau en dur (aucun changement à ≤ 6 joueurs).
// À 9 et 10 : deux départs par côté haut et bas, aux tiers, au lieu d'un au milieu (les écarts restent d'environ 6 blocs).
function spawnsFor(n) {
  const a = 1, b = G - 2, mx = (G - 1) / 2 | 0, my = (G - 1) / 2 | 0;
  if (n > 8) { const t = (b - a) / 3 | 0, t1 = a + t, t2 = b - t; return [[a, a], [b, b], [b, a], [a, b], [t1, a], [t2, b], [t2, a], [t1, b], [a, my], [b, my]].slice(0, n); }
  return [[a, a], [b, b], [b, a], [a, b], [mx, a], [mx, b], [a, my], [b, my]].slice(0, Math.max(2, n));
}
let SPAWNS = spawnsFor(MAX_SEATS);
const TEAM_COUNT = { ffa: 0, '2v2': 2, '2v2v2': 3, '3v3': 2, '4v4': 2, '2v2v2v2': 4, '3v3v3': 3, '5v5': 2, '2v2v2v2v2': 5 };
const numTeamsFor = (m, N) => (m === 'ffa' ? N : TEAM_COUNT[m]);
// modes d'équipe proposés selon le nombre EXACT de participants (humains + bots)
function validModes(N) {
  const v = ['ffa'];
  if (N === 4) v.push('2v2');
  if (N === 6) v.push('2v2v2', '3v3');
  if (N === 8) v.push('4v4', '2v2v2v2');
  if (N === 9) v.push('3v3v3');
  if (N === 10) v.push('5v5', '2v2v2v2v2');
  return v;
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const bidx = (gx, gy) => gy * G + gx;
const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const GEN_NAMES = ['Symétrique', 'Aléatoire', '4 coins'];
// génération procédurale des murs solides (sym180 / aléatoire / 4 coins) avec connectivité garantie
function genSolidSet(style, density, safe, rnd) {
  const cache = new Map();
  const canon = (x, y) => {
    if (style === 1) return x + ',' + y;                                  // aléatoire : chaque case décidée seule
    if (style === 0) { const bx = G - 1 - x, by = G - 1 - y; return (y < by || (y === by && x <= bx)) ? (x + ',' + y) : (bx + ',' + by); } // 180°
    return Math.min(x, G - 1 - x) + ',' + Math.min(y, G - 1 - y);         // 4 coins
  };
  const want = (x, y) => { const k = canon(x, y); if (!cache.has(k)) cache.set(k, rnd() < density); return cache.get(k); };
  const s = new Set();
  for (let y = 1; y < G - 1; y++) for (let x = 1; x < G - 1; x++) { const k = bidx(x, y); if (safe.has(k)) continue; if (want(x, y)) s.add(k); }
  return s;
}
function tankConnected(solid, spawns) {                 // BFS sur l'espace libre (bord inclus) : tout doit être atteignable
  const start = bidx(spawns[0][0], spawns[0][1]); if (solid.has(start)) return false;
  const seen = new Uint8Array(G * G); seen[start] = 1; const st = [start]; let cnt = 1; const freeTotal = G * G - solid.size;
  while (st.length) { const c = st.pop(), x = c % G, y = (c / G) | 0; for (const [dx, dy] of DIRS4) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= G || ny >= G) continue; const k = bidx(nx, ny); if (seen[k] || solid.has(k)) continue; seen[k] = 1; st.push(k); cnt++; } }
  for (const s of spawns) if (!seen[bidx(s[0], s[1])]) return false;   // tous les spawns reliés
  return cnt >= freeTotal * 0.6;                                        // gros bloc jouable (petites poches tolérées)
}

export function createTank(room) {
  let players, shells, mines, pickups, blocks, gameState, tick, round, countdownUntil, winner, fx, mode, nteams, nParts, deaths, endTick;
  let decorSel, decor = 0;                                          // décor : choix du game master (0 = au hasard, sinon indice + 1) ; décor de la manche (indice dans DECORS)
  let arenaStyle, ff, botCount, botDiff;   // ff = tir allié autorisé ; botCount = nb de bots IA ; botDiff = 0/1/2
  const match = creerMatch();                                       // match en N manches (games/match.js) : remplace winTarget/matchWon/matchWinner
  let lastGrid = '';                                                // dernière grille émise (delta : on n'émet que si changement)
  let barrels, mudSet;                                              // barils explosifs ; ensemble d'indices de cases boueuses
  let seatByMid = {};
  let daily = false;                                                // « Défi du jour » : piloté par le hub (hors fullReset, c'est un réglage de plateforme)

  function lbEntry(name) {
    const b = board(GID);
    return (Object.hasOwn(b, name) && b[name]) || (b[name] = { name, games: 0, wins: 0, kills: 0, dmg: 0, deaths: 0, survSum: 0, bestSurvivalSec: 0 });
  }
  function recordRound() {
    for (const p of players) {
      if (!p.playing || !p.name || p.bot) continue;   // les bots n'entrent pas au classement
      const e = lbEntry(p.name);
      e.games++;
      if (winner >= 0 && p.place === 1) e.wins++;
      bumpDaily(p.name, { win: winner >= 0 && p.place === 1, kills: p.kills, game: GID });   // classement du jour (tous jeux)
      e.kills += p.kills; e.dmg += p.dmg;
      const surv = (p.elimTick >= 0 ? p.elimTick : endTick) / TICK_HZ;
      e.survSum += surv; if (surv > e.bestSurvivalSec) e.bestSurvivalSec = surv;
      if (p.elimTick >= 0) e.deaths++;
    }
    const champ = winner >= 0 ? players.find(p => p.playing && p.team === winner) : null;
    pushHistory(GID, { when: Date.now(), mode, preset: 'tank',
      winner: champ ? (nteams < nParts ? 'Équipe ' + 'ABCDE'[winner] : (champ.name || ('P' + (champ.seat + 1)))) : 'Égalité',
      durationSec: Math.round(endTick / TICK_HZ), nParts });
    save(); markDirty(GID);
  }

  function makePlayers() {
    return Array.from({ length: MAX_SEATS }, (_, seat) => ({
      seat, member: null, mid: null, name: '', team: 0, alive: false, playing: false, bot: false,
      x: ARENA / 2, y: ARENA / 2, angle: 0, lives: LIVES, cool: 0, invulnUntil: 0, empUntil: 0, spawn: { x: 0, y: 0, angle: 0 },
      inputs: { left: false, right: false, fwd: false, back: false, fire: false },
      rapidUntil: 0, tripleUntil: 0, speedUntil: 0, pierceUntil: 0, shield: 0, mineN: 0, mineCd: 0,
      homingUntil: 0, camoUntil: 0, radarUntil: 0,
      kills: 0, dmg: 0, place: 0, elimTick: -1, score: 0,
    }));
  }
  function fullReset() {
    players = makePlayers(); shells = []; mines = []; pickups = []; blocks = new Array(G * G).fill(0);
    gameState = 'lobby'; tick = 0; round = 0; winner = null; fx = []; mode = 'ffa'; nteams = 0; nParts = 0; deaths = 0; endTick = 0;
    arenaStyle = 0; decorSel = 0; match.reinit(); ff = false; botCount = 0; botDiff = 1; barrels = []; mudSet = new Set(); seatByMid = {};
  }

  const connectedCount = () => players.filter(p => p.member).length;
  const maxBots = () => MAX_SEATS - connectedCount();
  const partCount = () => Math.min(connectedCount() + botCount, MAX_SEATS);
  const canStart = () => connectedCount() >= 1 && partCount() >= 2;
  const editable = () => gameState === 'lobby' || gameState === 'over';
  const seatOf = member => { for (const p of players) if (p.member === member) return p.seat; return -1; };
  const active = p => p.playing && p.alive;
  const aliveTeams = () => new Set(players.filter(active).map(p => p.team));

  function buildArena(parts) {
    const safe = new Set();
    parts.forEach((p, i) => { const [sx, sy] = SPAWNS[i]; [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => safe.add(bidx(sx + dx, sy + dy))); });
    const spawns = parts.map((p, i) => SPAWNS[i]);
    // « Défi du jour » : générateur déterministe dérivé de la date -> même carte pour tout le monde pendant 24 h
    const rnd = daily ? dailyRng('tank|' + arenaStyle + '|' + parts.length) : Math.random;
    let solid = null;
    for (let a = 0; a < 24; a++) { const s = genSolidSet(arenaStyle, 0.14, safe, rnd); if (tankConnected(s, spawns)) { solid = s; break; } } // murs procéduraux + connectivité garantie
    if (!solid) { solid = new Set(); for (let y = 1; y < G - 1; y++) for (let x = 1; x < G - 1; x++) if (x % 2 === 0 && y % 2 === 0 && !safe.has(bidx(x, y))) solid.add(bidx(x, y)); } // repli : piliers (toujours connecté)
    blocks = new Array(G * G).fill(0);
    for (const k of solid) blocks[k] = 1;
    for (let i = 0; i < blocks.length; i++) { const gx = i % G, gy = (i / G) | 0; if (gx > 0 && gy > 0 && gx < G - 1 && gy < G - 1 && blocks[i] === 0 && !safe.has(i) && rnd() < 0.42) blocks[i] = 2; }
    // barils explosifs + zones de boue : posés sur des cases libres, hors zones de spawn (n'affectent pas la connectivité : traversables)
    barrels = []; mudSet = new Set();
    const free = [];
    for (let i = 0; i < blocks.length; i++) { const gx = i % G, gy = (i / G) | 0; if (gx > 0 && gy > 0 && gx < G - 1 && gy < G - 1 && blocks[i] === 0 && !safe.has(i)) free.push(i); }
    for (let n = free.length - 1; n > 0; n--) { const j = Math.floor(rnd() * (n + 1)); const t = free[n]; free[n] = free[j]; free[j] = t; } // mélange
    let fi = 0;
    for (let b = 0; b < BARREL_COUNT && fi < free.length; b++, fi++) { const k = free[fi], gx = k % G, gy = (k / G) | 0; barrels.push({ x: (gx + 0.5) * BLK, y: (gy + 0.5) * BLK, dead: false }); }
    for (let mn = 0; mn < MUD_COUNT && fi < free.length; mn++, fi++) mudSet.add(free[fi]);
  }

  function spawnFor(i) { const [gx, gy] = SPAWNS[i]; const x = (gx + 0.5) * BLK, y = (gy + 0.5) * BLK; return { x, y, angle: Math.atan2(ARENA / 2 - y, ARENA / 2 - x) }; }
  function placeAtSpawn(p) { p.x = p.spawn.x; p.y = p.spawn.y; p.angle = p.spawn.angle; p.invulnUntil = tick + INVULN; }

  function startGame() {
    if (!editable() || !canStart()) return;
    surp = room.regle || '';                           // règle surprise de cette manche (public/regles.js)
    for (const p of players) { p.playing = false; p.bot = false; p.alive = false; p.place = 0; p.kills = 0; }   // fantôme : siège hors nouvelle manche remis à zéro
    if (botCount > maxBots()) botCount = maxBots();
    const parts = players.filter(p => p.member);
    let bots = botCount;
    for (const p of players) { if (bots <= 0) break; if (!p.member) { p.bot = true; parts.push(p); bots--; } } // complète avec des bots
    if (parts.length < 2) return;
    const N = parts.length;
    if (!validModes(N).includes(mode)) mode = 'ffa';
    nteams = numTeamsFor(mode, N);
    match.debutManche(players);                        // match gagné (ou cible changée) : scores remis à 0 avant cette manche
    setGridT(N, tailleRegle(surp)); SPAWNS = spawnsFor(N);          // arène + départs dimensionnés AVANT la génération (buildArena réalloue `blocks`)
    buildArena(parts);
    if (!decorSel) decor = (decor + 1 + Math.floor(Math.random() * (DECORS.length - 1))) % DECORS.length;   // au hasard, jamais deux fois de suite le même
    nParts = N; deaths = 0; endTick = 0; winner = null; fx = []; shells = []; mines = []; pickups = [];
    tick = 0;                       // remis à 0 AVANT placeAtSpawn : sinon l'invuln se calcule sur le tick (élevé) de la manche précédente -> joueurs invincibles au rematch
    parts.forEach((p, i) => {
      p.playing = true; p.alive = true; p.lives = LIVES; p.kills = 0; p.dmg = 0; p.place = 0; p.elimTick = -1; p.team = i % nteams; p.cool = 0;
      p.rapidUntil = 0; p.tripleUntil = 0; p.speedUntil = 0; p.pierceUntil = 0; p.shield = 0; p.mineN = 0; p.mineCd = 0; p.empUntil = 0;
      p.homingUntil = 0; p.camoUntil = 0; p.radarUntil = 0;
      p.botAvoidUntil = 0; p.botWanderUntil = 0; p.botWanderTurn = null;   // tick repart à 0 : purge l'état d'IA de la manche précédente
      if (p.bot) p.name = '🤖 Bot ' + (i + 1);
      p.spawn = spawnFor(i); placeAtSpawn(p);
      p.inputs = { left: false, right: false, fwd: false, back: false, fire: false };
    });
    round++; tick = 0; countdownUntil = COUNTDOWN_TICKS; gameState = 'countdown';
  }
  function backToLobby() {            // abandon : retour au lobby en pleine partie (même s'il ne reste que des bots)
    if (gameState !== 'play' && gameState !== 'countdown' && gameState !== 'paused') return;
    gameState = 'lobby'; winner = null; fx = []; shells = []; mines = []; pickups = [];
    for (const p of players) { p.playing = false; p.alive = false; p.inputs = { left: false, right: false, fwd: false, back: false, fire: false }; }
  }
  // temps : fin par le temps (TIME_CAP) → l'équipe qui a le plus de vies, puis le plus d'éliminations ; égalité parfaite = nul
  function endRound(temps) {
    gameState = 'over'; endTick = tick;
    const s = aliveTeams();
    if (temps && s.size > 1) {
      const pts = {}; for (const t of s) pts[t] = 0;
      for (const p of players) if (p.playing && s.has(p.team)) pts[p.team] += (p.alive ? Math.max(0, p.lives) * 1000 : 0) + p.kills;
      const max = Math.max(...Object.values(pts)), tete = [...s].filter(t => pts[t] === max);
      winner = tete.length === 1 ? tete[0] : -1;
      classerManche(players, winner, { score: p => (p.alive ? pts[p.team] : 0) });
      fx.push({ type: 'timeup' });
    } else {
      winner = s.size === 1 ? [...s][0] : -1;
      classerManche(players, winner);                  // places : une seule vérité, commune aux 7 jeux (games/fin-manche.js)
    }
    if (winner >= 0) { players.forEach(p => { if (p.playing && p.team === winner) p.score++; }); match.apresManche(players, winner); }   // match en N manches : games/match.js
    recordRound();
  }

  function cellSolid(gx, gy) { if (gx < 0 || gy < 0 || gx >= G || gy >= G) return true; return blocks[bidx(gx, gy)] !== 0; }
  function blockedTank(x, y, ignore) {
    if (x < TANK_R || y < TANK_R || x > ARENA - TANK_R || y > ARENA - TANK_R) return true;
    const r = TANK_R - 1;
    for (const cx of [x - r, x + r]) for (const cy of [y - r, y + r]) if (cellSolid(Math.floor(cx / BLK), Math.floor(cy / BLK))) return true;
    for (const q of players) { if (q === ignore || !active(q)) continue; if ((x - q.x) ** 2 + (y - q.y) ** 2 < (TANK_R * 2 - 3) ** 2) return q; }
    return false;
  }
  function moveTank(p) {
    if (p.empUntil > tick) return;     // EMP : immobilisé
    // 👟 Vitesse : s'applique à TOUS les déplacements, rotation comprise. La rotation en était
    // exclue — un tank « rapide » tournait à la vitesse normale, ce qui rendait le bonus peu lisible.
    const boost = p.speedUntil > tick ? SPEED_MUL : 1;
    if (p.inputs.left) p.angle -= ROT * boost;
    if (p.inputs.right) p.angle += ROT * boost;
    let base = TANK_SPD * boost;
    if (mudSet.has(bidx(Math.floor(p.x / BLK), Math.floor(p.y / BLK)))) base *= MUD_MUL;   // zone de boue : ralentit
    const s = p.inputs.fwd ? base : p.inputs.back ? -base * REV : 0;
    if (!s) return;
    const dx = Math.cos(p.angle) * s, dy = Math.sin(p.angle) * s;
    let bx = blockedTank(p.x + dx, p.y, p);
    if (!bx) p.x += dx; else if (bx !== true && bx.invulnUntil <= tick) { const nx = bx.x + dx * 0.5; if (!blockedTank(nx, bx.y, bx)) { bx.x = nx; p.x += dx * 0.5; } } // poussée légère
    let by = blockedTank(p.x, p.y + dy, p);
    if (!by) p.y += dy; else if (by !== true && by.invulnUntil <= tick) { const ny = by.y + dy * 0.5; if (!blockedTank(by.x, ny, by)) { by.y = ny; p.y += dy * 0.5; } }
  }
  function fire(p) {
    if (p.empUntil > tick) return;     // EMP : ne peut pas tirer
    if (!p.inputs.fire || tick < p.cool) return;
    const tr = triche(p);                                // triche : un obus tous les 3 ticks, sans la limite d'obus en vol (plafond 40 : la boucle reste légère)
    if (shells.filter(s => s.o === p.seat).length >= (tr ? 40 : MAX_SHELLS)) return;
    p.cool = tick + (tr ? 3 : p.rapidUntil > tick ? FIRE_COOL / 2 : FIRE_COOL);
    const angs = p.tripleUntil > tick ? [-0.18, 0, 0.18] : [0];
    for (const da of angs) {
      const a = p.angle + da, mx = p.x + Math.cos(a) * (TANK_R + SHELL_R + 1), my = p.y + Math.sin(a) * (TANK_R + SHELL_R + 1);
      shells.push({ x: mx, y: my, vx: Math.cos(a) * SHELL_SPD, vy: Math.sin(a) * SHELL_SPD, o: p.seat, team: p.team, bounces: 0, life: SHELL_LIFE, pWood: p.pierceUntil > tick ? 3 : 0, pMetal: p.pierceUntil > tick ? 1 : 0, homing: p.homingUntil > tick });
    }
    fx.push({ type: 'shot', x: p.x, y: p.y, seat: p.seat });
  }
  /* ---- IA des bots ----
     Un bot ne voit que ce qu'un joueur voit : tanks (sauf camouflés sans radar), obus, mines, barils, murs. La vitesse d'une cible est
     déduite de ses positions successives (aiVx/aiVy) : jamais lue dans ses entrées. Il simule les obus avec les VRAIES règles de rebond
     (aiStep) pour ne tirer que s'il touche (jamais dans le métal), viser devant la cible, esquiver, éviter les mines et contourner les murs. */
  const AI_H = 26, HIT_R = TANK_R + SHELL_R;                   // horizon d'esquive (ticks) ; distance de touche d'un obus
  const aiVx = new Array(MAX_SEATS).fill(0), aiVy = new Array(MAX_SEATS).fill(0), aiTm = new Array(MAX_SEATS).fill(0);   // vitesse observée, ticks avant mur
  const aiPx = new Array(MAX_SEATS).fill(NaN), aiPy = new Array(MAX_SEATS).fill(NaN);
  let aiTick = -1;
  const TR = { k: 'none', t: 0, b: 0, cell: -1 };              // résultat de shotTrace (objet réutilisé : aucune allocation)
  const DODGES = [];                                           // manœuvres d'esquive [rotation, avance, ticks de rotation] : 15 candidates
  for (const rot of [-1, 1]) for (const mv of [1, -1]) for (const rt of [5, 12, 99]) DODGES.push([rot, mv, rt]);
  DODGES.push([0, 1, 0], [0, -1, 0], [0, 0, 0]);
  const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const cellOf = (x, y) => bidx(clamp(Math.floor(x / BLK), 0, G - 1), clamp(Math.floor(y / BLK), 0, G - 1));
  const cellX = k => (k % G + 0.5) * BLK, cellY = k => (((k / G) | 0) + 0.5) * BLK;

  function wallBlockedAt(x, y, r) {                            // un tank de rayon r en (x,y) touche-t-il un mur ou le bord ? (les autres tanks ne comptent pas)
    if (x < r || y < r || x > ARENA - r || y > ARENA - r) return true;
    const e = r - 1;
    return cellSolid(Math.floor((x - e) / BLK), Math.floor((y - e) / BLK)) || cellSolid(Math.floor((x + e) / BLK), Math.floor((y - e) / BLK))
      || cellSolid(Math.floor((x - e) / BLK), Math.floor((y + e) / BLK)) || cellSolid(Math.floor((x + e) / BLK), Math.floor((y + e) / BLK));
  }
  function lineFirst(x0, y0, x1, y1) {                         // premier bloc sur le segment (point, comme un obus) : 0 libre · 1 métal · 2 bois
    const dx = x1 - x0, dy = y1 - y0, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 6));
    for (let i = 1; i <= n; i++) {
      const gx = Math.floor((x0 + dx * i / n) / BLK), gy = Math.floor((y0 + dy * i / n) / BLK);
      if (gx < 0 || gy < 0 || gx >= G || gy >= G) return 1;
      const b = blocks[bidx(gx, gy)]; if (b) return b;
    }
    return 0;
  }
  function lineSafe(x0, y0, x1, y1, dm) {                      // un TANK (largeur comprise) passe-t-il en ligne droite, sans mur ni mine adverse ?
    const dx = x1 - x0, dy = y1 - y0, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 8));
    for (let i = 1; i <= n; i++) {
      const x = x0 + dx * i / n, y = y0 + dy * i / n;
      if (wallBlockedAt(x, y, TANK_R + 2)) return false;
      for (const m of dm) if ((x - m.x) ** 2 + (y - m.y) ** 2 < (MINE_R + 6) ** 2) return false;
    }
    return true;
  }
  function minesFor(p) {                                       // mines qui me feraient exploser (celles des autres, hors alliés sans tir allié) : toutes visibles sur le terrain
    const out = [];
    for (const mn of mines) if (mn.owner !== p.seat && (mode === 'ffa' || ff || players[mn.owner].team !== p.team)) out.push(mn);
    return out;
  }
  function aiPrep() {                                          // vitesses observées (une fois par tick, par le premier bot qui réfléchit)
    if (aiTick === tick) return;
    const cont = aiTick === tick - 1; aiTick = tick;
    for (const q of players) {
      const s = q.seat, on = active(q);
      if (on && cont && aiPx[s] === aiPx[s]) {
        let dx = q.x - aiPx[s], dy = q.y - aiPy[s];
        if (dx * dx + dy * dy > 100) { dx = 0; dy = 0; }       // réapparition : pas une vitesse
        aiVx[s] = aiVx[s] * 0.5 + dx * 0.5; aiVy[s] = aiVy[s] * 0.5 + dy * 0.5;
      } else { aiVx[s] = 0; aiVy[s] = 0; }
      aiPx[s] = on ? q.x : NaN; aiPy[s] = q.y;
      let tm = 0;
      if (on && aiVx[s] * aiVx[s] + aiVy[s] * aiVy[s] > 0.09) { tm = 28; for (let u = 1; u <= 28; u++) if (wallBlockedAt(q.x + aiVx[s] * u, q.y + aiVy[s] * u, TANK_R)) { tm = u - 1; break; } }
      aiTm[s] = tm;
    }
  }
  function aiStep(s) {                                         // un pas d'obus simulé (règles de update/shellHitsCell, sans effet de bord) : 0 vivant · 1 mort sur du bois · 2 trop de rebonds
    s.n++; s.x += s.vx; s.y += s.vy;
    if (s.x < SHELL_R) { s.x = SHELL_R; s.vx = -s.vx; s.b++; } else if (s.x > ARENA - SHELL_R) { s.x = ARENA - SHELL_R; s.vx = -s.vx; s.b++; }
    if (s.y < SHELL_R) { s.y = SHELL_R; s.vy = -s.vy; s.b++; } else if (s.y > ARENA - SHELL_R) { s.y = ARENA - SHELL_R; s.vy = -s.vy; s.b++; }
    const gx = Math.floor(s.x / BLK), gy = Math.floor(s.y / BLK);
    if (gx >= 0 && gy >= 0 && gx < G && gy < G) {
      const k = bidx(gx, gy), b = blocks[k];
      if (b && s.gone.indexOf(k) < 0) {
        if (s.fc < 0) { s.fc = k; s.ft = s.n; }                  // premier bloc rencontré (et à quel pas)
        if (b === 2) { if (s.pw > 0) { s.pw--; s.gone.push(k); } else { s.hk = k; return 1; } }
        else if (s.pm > 0) { s.pm--; s.gone.push(k); }
        else {
          const ox = gx * BLK, oy = gy * BLK, nx = clamp(s.x, ox, ox + BLK), ny = clamp(s.y, oy, oy + BLK), dx = s.x - nx, dy = s.y - ny;
          if (Math.abs(dx) >= Math.abs(dy)) { s.vx = -s.vx; s.x = nx + Math.sign(dx || s.vx) * (SHELL_R + 0.5); }
          else { s.vy = -s.vy; s.y = ny + Math.sign(dy || s.vy) * (SHELL_R + 0.5); }
          s.b++;
        }
      }
    }
    return s.b > MAX_BOUNCE ? 2 : 0;
  }
  // Simule un obus tiré par p à l'angle `ang` et dit ce qu'il touchera : TR.k = foe (un ennemi, à TR.t ticks, après TR.b rebonds) · ally (un allié, tir allié actif)
  // · barrel+ (baril qui souffle un ennemi) · barrel- (baril qui nous souffle ou souffle un allié) · barrel0 · wood (meurt sur une caisse TR.cell) · none (métal / rebonds / rien).
  function shotTrace(p, ang, foes, allies, ox, oy) {      // (ox,oy) = point de départ (par défaut p)
    if (ox === undefined) { ox = p.x; oy = p.y; }
    const c = Math.cos(ang), sn = Math.sin(ang), pr = p.pierceUntil > tick;
    const s = { x: ox + c * (TANK_R + SHELL_R + 1), y: oy + sn * (TANK_R + SHELL_R + 1), vx: c * SHELL_SPD, vy: sn * SHELL_SPD, b: 0, pw: pr ? 3 : 0, pm: pr ? 1 : 0, gone: [], hk: -1, fc: -1, ft: 0, n: 0 };
    TR.k = 'none'; TR.t = 0; TR.b = 0; TR.cell = -1; TR.fc = -1; TR.ft = 0;
    const H2 = (HIT_R - 1) ** 2, BD2 = BARREL_DMG_R ** 2, BR2 = (BARREL_R + SHELL_R) ** 2;
    for (let t = 1; t <= SHELL_LIFE; t++) {
      const d = aiStep(s); TR.fc = s.fc; TR.ft = s.ft;
      if (d) { if (d === 1) { TR.k = 'wood'; TR.t = t; TR.cell = s.hk; } return TR; }
      for (const b of barrels) if ((s.x - b.x) ** 2 + (s.y - b.y) ** 2 < BR2) {
        TR.t = t; TR.b = s.b; TR.k = 'barrel0';
        if ((b.x - ox) ** 2 + (b.y - oy) ** 2 < (BARREL_DMG_R + 6) ** 2) { TR.k = 'barrel-'; return TR; }
        for (const a of allies) if ((b.x - a.x) ** 2 + (b.y - a.y) ** 2 < BD2) { TR.k = 'barrel-'; return TR; }
        for (const f of foes) { const u = t < f.tm ? t : f.tm; if ((b.x - f.x - f.vx * u) ** 2 + (b.y - f.y - f.vy * u) ** 2 < (BARREL_DMG_R - 6) ** 2) { TR.k = 'barrel+'; return TR; } }
        return TR;
      }
      for (const f of foes) {
        if (t < f.iv) continue;                                // tank invulnérable à l'arrivée : l'obus le traverse
        const u = t < f.tm ? t : f.tm, dx = s.x - f.x - f.vx * u, dy = s.y - f.y - f.vy * u;
        if (dx * dx + dy * dy < H2) { TR.k = 'foe'; TR.t = t; TR.b = s.b; return TR; }
      }
      if (ff) for (const a of allies) if ((s.x - a.x) ** 2 + (s.y - a.y) ** 2 < (HIT_R + 3) ** 2) { TR.k = 'ally'; TR.t = t; TR.b = s.b; return TR; }
    }
    return TR;
  }
  function shellPath(sh) {                                     // positions futures d'un obus en vol [x1,y1,x2,y2…] sur AI_H ticks (cache par tick)
    if (sh.pt === tick) return sh.pa;
    const s = { x: sh.x, y: sh.y, vx: sh.vx, vy: sh.vy, b: sh.bounces, pw: sh.pWood, pm: sh.pMetal, gone: [], hk: -1, fc: -1, ft: 0, n: 0 }, pa = [], n = Math.min(AI_H, sh.life);
    for (let t = 0; t < n; t++) { if (aiStep(s)) break; pa.push(s.x, s.y); }
    sh.pt = tick; sh.pa = pa; return pa;
  }
  function threatOf(p) {                                       // ticks avant le premier impact prévu sur p (0 = aucun) + trajectoires des obus proches
    let best = 0, near = null;
    for (const sh of shells) {
      if (sh.o === p.seat || (mode !== 'ffa' && !ff && sh.team === p.team)) continue;
      const pa = shellPath(sh); let hit = 0, close = false;
      for (let i = 0; i < pa.length; i += 2) { const d2 = (pa[i] - p.x) ** 2 + (pa[i + 1] - p.y) ** 2; if (d2 < 10000) close = true; if (!hit && d2 < (HIT_R + 4) ** 2) hit = i / 2 + 1; }
      if (close) (near || (near = [])).push(pa);
      if (hit && (!best || hit < best)) best = hit;
    }
    return near ? { t: best, near } : null;
  }
  function pickDodge(p, near, dm) {                            // essaie les 15 manœuvres sur AI_H ticks (tank + obus simulés) et garde la plus sûre
    const boost = p.speedUntil > tick ? SPEED_MUL : 1;
    let bi = -1, bs = -1e9;
    for (let ci = 0; ci < DODGES.length; ci++) {
      const c = DODGES[ci]; let x = p.x, y = p.y, a = p.angle, md = 1e9, hit = 0, mine = false;
      for (let t = 1; t <= AI_H; t++) {
        if (t <= c[2]) a += c[0] * ROT * boost;
        if (c[1]) { const s = c[1] > 0 ? TANK_SPD * boost : -TANK_SPD * boost * REV, nx = x + Math.cos(a) * s, ny = y + Math.sin(a) * s; if (!wallBlockedAt(nx, y, TANK_R)) x = nx; if (!wallBlockedAt(x, ny, TANK_R)) y = ny; }
        const i = (t - 1) * 2;
        for (const pa of near) if (i < pa.length) { const d2 = (pa[i] - x) ** 2 + (pa[i + 1] - y) ** 2; if (d2 < md) md = d2; if (!hit && d2 < (HIT_R + 2) ** 2) hit = t; }
        for (const m of dm) if ((x - m.x) ** 2 + (y - m.y) ** 2 < (MINE_R + 4) ** 2) mine = true;
      }
      const sc = (hit ? hit : 100 + Math.min(Math.sqrt(md), 60)) - (mine ? 300 : 0) + (ci === p.botDodgeIdx ? 4 : 0);
      if (sc > bs) { bs = sc; bi = ci; }
    }
    return bi;
  }
  function mineGuard(p, inp, dm, look) {                       // ne roule jamais sur une mine visible : sort d'une zone, s'arrête avant d'y entrer
    if (!dm.length) return;
    const R2 = (MINE_R + 5) ** 2;
    let near = null, nd = Infinity;
    for (const m of dm) { const d2 = (p.x - m.x) ** 2 + (p.y - m.y) ** 2; if (d2 < R2 && d2 < nd) { nd = d2; near = m; } }
    if (near) {                                                // déjà dans une zone (mine posée à mes pieds, pas encore armée) : on s'en éloigne
      const away = Math.atan2(p.y - near.y, p.x - near.x), diff = angDiff(away, p.angle);
      inp.left = inp.right = inp.fwd = inp.back = false;
      if (Math.abs(diff) > 1.57) inp.back = true; else inp.fwd = true;
      if (diff > 0.1) inp.right = true; else if (diff < -0.1) inp.left = true;
      return;
    }
    if (!inp.fwd && !inp.back) return;
    const boost = p.speedUntil > tick ? SPEED_MUL : 1, base = TANK_SPD * boost * (inp.fwd ? 1 : -REV);
    let x = p.x, y = p.y, a = p.angle, bad = null;
    for (let t = 1; t <= look && !bad; t++) {
      if (inp.left) a -= ROT * boost; if (inp.right) a += ROT * boost;
      x += Math.cos(a) * base; y += Math.sin(a) * base;
      for (const m of dm) if ((x - m.x) ** 2 + (y - m.y) ** 2 < R2) { bad = m; break; }
    }
    if (bad) {                                                 // arrêt, et on se tourne pour contourner
      inp.fwd = false; inp.back = false;
      if (!inp.left && !inp.right) { const cr = Math.cos(p.angle) * (bad.y - p.y) - Math.sin(p.angle) * (bad.x - p.x); if (cr > 0) inp.left = true; else inp.right = true; }
    }
  }
  function aiFoes(p, D) {                                      // ennemis visibles, avec leur vitesse observée × part d'anticipation du niveau
    const out = [];
    for (const q of players) {
      if (!active(q) || q === p || (mode !== 'ffa' && q.team === p.team)) continue;
      if (q.camoUntil > tick && p.radarUntil <= tick) continue;   // camouflé : invisible (sauf radar)
      const s = q.seat;
      out.push({ q, x: q.x, y: q.y, vx: aiVx[s] * D.lead, vy: aiVy[s] * D.lead, tm: D.lead ? aiTm[s] : 0, iv: q.invulnUntil - tick, d2: (q.x - p.x) ** 2 + (q.y - p.y) ** 2 });
    }
    return out;
  }
  function leadPoint(p, f) {                                   // où viser : la position de la cible quand l'obus l'atteindra
    let x = f.x, y = f.y;
    for (let i = 0; i < 3; i++) { const t = Math.max(0, Math.hypot(x - p.x, y - p.y) - HIT_R) / SHELL_SPD + 1, u = t < f.tm ? t : f.tm; x = f.x + f.vx * u; y = f.y + f.vy * u; }
    return [x, y];
  }
  function aiField(goals, dm) {                                // coût de chemin jusqu'aux cases-buts : bois +7 (à abattre), métal infranchissable, case de mine adverse +400 (voisines +5), boue +1
    const n = G * G, f = new Float32Array(n).fill(1e9), extra = new Float32Array(n), inq = new Uint8Array(n), q = [];
    for (const m of dm) {
      const gx = Math.floor(m.x / BLK), gy = Math.floor(m.y / BLK); if (gx < 0 || gy < 0 || gx >= G || gy >= G) continue;
      extra[bidx(gx, gy)] += 400;
      for (const [dx, dy] of DIRS4) { const nx = gx + dx, ny = gy + dy; if (nx >= 0 && ny >= 0 && nx < G && ny < G) extra[bidx(nx, ny)] += 5; }
    }
    for (const k of goals) { f[k] = 0; inq[k] = 1; q.push(k); }
    for (let qi = 0; qi < q.length; qi++) {
      const c = q[qi], cx = c % G, cy = (c / G) | 0; inq[c] = 0;
      const nd = f[c] + 1 + (blocks[c] === 2 ? 7 : 0) + extra[c] + (mudSet.has(c) ? 1 : 0);   // coût d'ENTRER dans c depuis un voisin
      for (const [dx, dy] of DIRS4) {
        const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= G || ny >= G) continue;
        const k = bidx(nx, ny); if (blocks[k] === 1) continue;
        if (nd < f[k]) { f[k] = nd; if (!inq[k]) { inq[k] = 1; q.push(k); } }
      }
    }
    return f;
  }
  function aiWay(p, f, dm) {                                   // prochain point à rejoindre : la case la plus lointaine du chemin atteignable en ligne droite ; wood = caisse à abattre devant
    const c0 = cellOf(p.x, p.y);
    if (f[c0] >= 1e8) return null;
    const cells = []; let cur = c0, wood = -1;
    for (let i = 0; i < 7 && f[cur] > 0; i++) {
      const cx = cur % G, cy = (cur / G) | 0; let bk = -1, bv = f[cur];
      for (const [dx, dy] of DIRS4) { const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= G || ny >= G) continue; const k = bidx(nx, ny); if (f[k] < bv) { bv = f[k]; bk = k; } }
      if (bk < 0) break;
      if (blocks[bk] === 2) { wood = bk; break; }
      cells.push(bk); cur = bk;
    }
    let wx = cellX(c0), wy = cellY(c0);
    if (cells.length) { wx = cellX(cells[0]); wy = cellY(cells[0]); }
    for (let i = cells.length - 1; i > 0; i--) if (lineSafe(p.x, p.y, cellX(cells[i]), cellY(cells[i]), dm)) { wx = cellX(cells[i]); wy = cellY(cells[i]); break; }
    return { x: wx, y: wy, wood };
  }
  function aiGoals(p, D, foes) {                               // cases à rejoindre : les ennemis visibles, ou un bonus proche, ou (sans rien en vue) un point de patrouille
    if (D.nav && pickups.length) {
      let pk = null, pd = Infinity;
      for (const k of pickups) { const d2 = (k.x - p.x) ** 2 + (k.y - p.y) ** 2; if (d2 < pd && (!foes.length || d2 < (BLK * 5) ** 2)) { pd = d2; pk = k; } }
      if (pk && foes.every(f => f.d2 > (BLK * 3.5) ** 2)) return [cellOf(pk.x, pk.y)];
    }
    if (foes.length) return foes.map(f => cellOf(f.x, f.y));
    const c0 = cellOf(p.x, p.y);
    if (!p.botGoal || p.botGoal.until <= tick || p.botGoal.k === c0) {
      let k = c0;
      for (let i = 0; i < 12; i++) { const gx = 1 + Math.floor(Math.random() * (G - 2)), gy = 1 + Math.floor(Math.random() * (G - 2)), c = bidx(gx, gy); if (blocks[c] === 0 && Math.abs(gx - (c0 % G)) + Math.abs(gy - ((c0 / G) | 0)) >= 4) { k = c; break; } }
      p.botGoal = { k, until: tick + 150 };
    }
    return [p.botGoal.k];
  }
  function layMine(p) { p.mineN--; p.mineCd = tick + MINE_CD; mines.push({ x: p.x, y: p.y, owner: p.seat, arm: tick + MINE_ARM }); fx.push({ type: 'mineset', x: p.x, y: p.y, seat: p.seat }); }

  function botThink(p) {                              // IA : Facile = direct + évitement aléatoire ; Normale/Difficile = chemin, anticipation, esquive (voir TKDIFF)
    aiPrep();
    const D = TKDIFF[botDiff] || TKDIFF[1];
    if (p.botRound !== round) {                       // nouvelle manche : purge de l'état d'IA
      p.botRound = round; p.botField = null; p.botFieldT = -99; p.botFieldKey = ''; p.botGoal = null; p.botRico = null; p.botRicoT = -99;
      p.botLastT = tick; p.botLastX = p.x; p.botLastY = p.y; p.botWant = 0; p.botStuck = 0; p.botIdle = 0; p.botPush = 0; p.botFired = false; p.botBrave = 0; p.botThreat = false; p.botDodgeOK = false; p.botDodgeIdx = -1;
    }
    if (D.skip && Math.random() < D.skip) { p.inputs.fire = false; return; }   // Facile : réagit moins souvent (garde ses inputs précédents, sauf le tir)
    const inp = { left: false, right: false, fwd: false, back: false, fire: false };
    if (p.empUntil > tick) { p.inputs = inp; return; }
    const brave = p.botBrave > tick, dm = brave ? [] : minesFor(p), foes = aiFoes(p, D);
    const allies = mode === 'ffa' ? [] : players.filter(q => active(q) && q !== p && q.team === p.team);
    const boost = p.speedUntil > tick ? SPEED_MUL : 1, band = Math.max(0.03, ROT * boost * 0.55);
    const steer = (tx, ty, b) => { const diff = angDiff(Math.atan2(ty - p.y, tx - p.x), p.angle); if (diff > b) inp.right = true; else if (diff < -b) inp.left = true; return diff; };
    let near = null; for (const f of foes) if (!near || f.d2 < near.d2) near = f;
    // 1. un obus arrive : esquive (prioritaire sur tout déplacement)
    let dodging = false;
    if (D.dodgeP && shells.length && p.invulnUntil <= tick) {
      const th = threatOf(p);
      if (th && th.t) {
        if (!p.botThreat) { p.botThreat = true; p.botDodgeOK = Math.random() < D.dodgeP; }
        if (p.botDodgeOK && th.t <= D.dodgeT) {
          const ci = pickDodge(p, th.near, dm);
          if (ci >= 0) { const c = DODGES[ci]; inp.left = c[0] < 0; inp.right = c[0] > 0; inp.fwd = c[1] > 0; inp.back = c[1] < 0; p.botDodgeIdx = ci; dodging = true; }
        }
      } else p.botThreat = false;
    } else p.botThreat = false;
    const ahead = blockedTank(p.x + Math.cos(p.angle) * (TANK_R + 10), p.y + Math.sin(p.angle) * (TANK_R + 10), p);
    let wc = -1, aimF = null, aimDiff = 9, rico = false;
    if (!dodging) {
      if (p.botAvoidUntil > tick) {                   // manœuvre en cours : on s'y tient quelques ticks
        inp[p.botAvoidDir] = true; inp.back = !!p.botAvoidBack; if (!ahead && !p.botAvoidBack) inp.fwd = true;
      } else if (!D.nav) {                            // Facile : tout droit vers l'ennemi le plus proche ; bloqué : choisit un côté (et parfois recule) puis s'y tient
        if (ahead) {
          p.botAvoidDir = Math.random() < 0.5 ? 'left' : 'right'; p.botAvoidBack = Math.random() < 0.4; p.botAvoidUntil = tick + 10 + Math.floor(Math.random() * 16);
          inp[p.botAvoidDir] = true; inp.back = !!p.botAvoidBack;
        } else if (near) {
          const diff = steer(near.x, near.y, 0.07);
          if (Math.abs(diff) < 1.1 && near.d2 > (BLK * D.stand) ** 2) inp.fwd = true;       // avance aussi pendant qu'il tourne
          aimF = near; aimDiff = diff;
        } else {                                      // pas de cible visible : errance (patrouille)
          if (!(p.botWanderUntil > tick)) { p.botWanderUntil = tick + 20 + Math.floor(Math.random() * 40); p.botWanderTurn = Math.random() < 0.35 ? (Math.random() < 0.5 ? 'left' : 'right') : null; }
          if (p.botWanderTurn) inp[p.botWanderTurn] = true;
          inp.fwd = true;
        }
      } else {
        // Normale / Difficile : on vise en priorité l'ennemi proche dont la ligne de tir (anticipée) est libre de tout bloc
        for (const f of foes) {
          const lp = leadPoint(p, f); f.ax = lp[0]; f.ay = lp[1];
          f.clear = lineFirst(p.x, p.y, f.ax, f.ay) === 0;
          if (f.clear && (!aimF || f.d2 < aimF.d2)) aimF = f;
        }
        let direct = false, dist = 0;
        if (aimF) { dist = Math.sqrt(aimF.d2); direct = lineSafe(p.x, p.y, aimF.x, aimF.y, dm); }
        if (!aimF && D.rico > 0 && foes.length) {         // Difficile : pas de tir direct -> cherche un tir par ricochet (balayage d'angles) ; canon prêt, au plus un essai de 12 ticks toutes les 40 ticks
          if (tick - p.botRicoT >= 40 && tick >= p.cool) {
            p.botRicoT = tick; p.botRico = null; let bd = 9;
            for (let i = 0; i < 96; i++) {
              const a = i / 96 * 6.2832 - Math.PI; shotTrace(p, a, foes, allies);
              if (TR.k === 'foe' && TR.b >= 1 && TR.b <= D.rico && TR.t <= 45) { const d = Math.abs(angDiff(a, p.angle)); if (d < bd) { bd = d; p.botRico = { a, until: tick + 12 }; } }
            }
          }
          if (p.botRico && p.botRico.until > tick) rico = true;
        }
        if (aimF && p.botPush <= tick && (direct || dist <= BLK * 6)) {        // combat : face à l'ennemi (devant lui), on s'arrête à la distance de tir
          aimDiff = steer(aimF.ax, aimF.ay, band);
          if (direct && dist > D.stand * BLK && Math.abs(aimDiff) < 1.1) inp.fwd = true;
          else if (dist < D.stand * BLK * 0.5 && D.rico > 0 && Math.abs(aimDiff) < 0.5) inp.back = true;   // Difficile : garde ses distances
        } else if (rico) {
          aimDiff = steer(p.x + Math.cos(p.botRico.a), p.y + Math.sin(p.botRico.a), band);
        } else {                                      // sinon : on contourne les murs vers l'ennemi, un bonus ou un point de patrouille
          const goals = aiGoals(p, D, foes), key = goals.join(',');
          if (!p.botField || (key !== p.botFieldKey && tick - p.botFieldT >= 4) || tick - p.botFieldT >= 12) { p.botField = aiField(goals, dm); p.botFieldKey = key; p.botFieldT = tick; }
          const way = aiWay(p, p.botField, dm);
          if (way) {
            if (way.wood >= 0 && Math.hypot(way.x - p.x, way.y - p.y) < 14) { wc = way.wood; steer(cellX(wc), cellY(wc), band); }   // devant une caisse qui barre la route : face à elle, on l'abat
            else if (Math.abs(steer(way.x, way.y, 0.07)) < 0.8) inp.fwd = true;
          } else { p.botGoal = null; inp.fwd = true; inp.left = true; }
        }
        if (inp.fwd && ahead) { inp.fwd = false; if (ahead !== true && ahead.team !== undefined) { p.botAvoidDir = Math.random() < 0.5 ? 'left' : 'right'; p.botAvoidBack = false; p.botAvoidUntil = tick + 8 + Math.floor(Math.random() * 10); } }   // un tank en travers : on le contourne
      }
    }
    // 2. tir : seulement si l'obus touchera (ou ouvre la route) ; jamais dans le métal
    if (tick >= p.cool) {
      if (!D.nav) {                                   // Facile : « à l'œil » dans la fenêtre fireA ; vérifie parfois (D.metal) qu'un métal ne barre pas le tir
        if (aimF && Math.abs(aimDiff) < D.fireA && Math.random() < D.fireP && (Math.random() >= D.metal || lineFirst(p.x, p.y, aimF.x, aimF.y) !== 1)) inp.fire = true;
      } else {
        let ok = false, bad = false;
        const fa = p.angle + (inp.right ? ROT * boost : inp.left ? -ROT * boost : 0), fspd = inp.fwd ? TANK_SPD * boost : inp.back ? -TANK_SPD * boost * REV : 0;   // pose au moment du tir : moveTank passe avant fire
        const fx0 = p.x + Math.cos(fa) * fspd, fy0 = p.y + Math.sin(fa) * fspd;
        for (const da of (p.tripleUntil > tick ? [0, -0.18, 0.18] : [0])) {
          shotTrace(p, fa + da, foes, allies, fx0, fy0);
          if ((TR.k === 'foe' && TR.b <= D.rico) || TR.k === 'barrel+' || (TR.k === 'barrel0' && aimF)) ok = true;   // (baril sans victime sur la ligne de tir : on le fait sauter)
          else if (TR.k === 'ally' || TR.k === 'barrel-') bad = true;
          else if (wc >= 0 && TR.fc === wc && TR.ft <= 14) ok = true;                                      // la caisse qui nous barre la route
        }
        if (!ok && p.homingUntil > tick && aimF && Math.abs(aimDiff) < 0.5) ok = true;                     // missile guidé : il se corrige tout seul…
        if (p.homingUntil > tick && ff && near && allies.some(a => (a.x - p.x) ** 2 + (a.y - p.y) ** 2 < near.d2 * 1.2)) bad = true;   // …vers le tank le plus proche : si c'est un allié (tir allié actif), on ne tire pas
        if (ok && !bad && Math.random() < D.fireP) inp.fire = true;
        if (bad && aimF && Math.random() < 0.15) { p.botAvoidDir = Math.random() < 0.5 ? 'left' : 'right'; p.botAvoidBack = Math.random() < 0.5; p.botAvoidUntil = tick + 8 + Math.floor(Math.random() * 10); }   // ligne de tir barrée par un baril trop proche : on se décale
      }
    }
    // 3. mine : posée quand un ennemi est proche
    if (p.mineN > 0 && tick >= p.mineCd && !dodging && near && near.d2 < (BLK * D.mineR) ** 2 && Math.random() < D.mineP) { layMine(p); }
    // 4. ne jamais rouler sur une mine visible (l'intention de bouger compte pour la détection de blocage, même si la garde l'annule)
    if (inp.fwd || inp.back) p.botWant++;
    if (inp.fire) p.botFired = true;
    if (!dodging && !brave) mineGuard(p, inp, dm, D.look);
    // 5. bloqué trop longtemps (tank en travers, recoin) : manœuvre aléatoire, puis on accepte les risques de mines
    if (tick - p.botLastT >= 20) {
      const moved = Math.hypot(p.x - p.botLastX, p.y - p.botLastY);
      p.botStuck = (p.botWant >= 12 && moved < 8) ? p.botStuck + 1 : 0;
      p.botIdle = (moved < 8 && !p.botFired) ? p.botIdle + 1 : 0; p.botFired = false;
      if (p.botIdle >= 5) { p.botPush = tick + 100; p.botIdle = 0; }   // 100 ticks sans bouger ni tirer (impasse à distance) : plus d'attente, il fonce
      p.botLastT = tick; p.botLastX = p.x; p.botLastY = p.y; p.botWant = 0;
      if (p.botStuck >= 2) { p.botAvoidDir = Math.random() < 0.5 ? 'left' : 'right'; p.botAvoidBack = Math.random() < 0.4; p.botAvoidUntil = tick + 10 + Math.floor(Math.random() * 16); }
      if (p.botStuck >= 5) { p.botBrave = tick + 150; p.botStuck = 0; p.botField = null; }
    }
    p.inputs = inp;
  }
  function shellHitsCell(sh) {
    const gx = Math.floor(sh.x / BLK), gy = Math.floor(sh.y / BLK);
    if (gx < 0 || gy < 0 || gx >= G || gy >= G) return null;
    const b = blocks[bidx(gx, gy)];
    if (!b) return null;
    // ➳ Obus perçant : traverse 3 caisses de bois OU 1 bloc de métal, en les détruisant.
    // Avant, il ne traversait qu'une seule caisse de bois et ignorait totalement le métal.
    if (b === 2) {                                       // bois (destructible)
      blocks[bidx(gx, gy)] = 0; fx.push({ type: 'wall', x: gx, y: gy });
      if (sh.pWood > 0) { sh.pWood--; return 'pass'; }
      return 'die';
    }
    if (sh.pMetal > 0) {                                 // métal : une seule fois, et l'obus continue
      sh.pMetal--; blocks[bidx(gx, gy)] = 0; fx.push({ type: 'wall', x: gx, y: gy });
      return 'pass';
    }
    const ox = gx * BLK, oy = gy * BLK, nx = clamp(sh.x, ox, ox + BLK), ny = clamp(sh.y, oy, oy + BLK), dx = sh.x - nx, dy = sh.y - ny;
    if (Math.abs(dx) >= Math.abs(dy)) { sh.vx = -sh.vx; sh.x = nx + Math.sign(dx || sh.vx) * (SHELL_R + 0.5); }
    else { sh.vy = -sh.vy; sh.y = ny + Math.sign(dy || sh.vy) * (SHELL_R + 0.5); }
    sh.bounces++; return 'bounce';
  }
  function damage(t, killer, x, y) {
    if (t.invulnUntil > tick) return;
    if (t.shield > 0) { t.shield--; fx.push({ type: 'shield', x, y, seat: t.seat }); return; }
    t.lives--;
    const kp = killer >= 0 ? players[killer] : null;
    if (kp && kp !== t) kp.dmg++;
    fx.push({ type: 'hit', x, y, seat: t.seat, by: killer });
    if (t.lives <= 0) { t.alive = false; t.elimTick = tick; t.place = nParts - deaths; deaths++; if (kp && kp !== t) kp.kills++; fx.push({ type: 'boom', x: t.x, y: t.y, seat: t.seat }); }
    else { placeAtSpawn(t); fx.push({ type: 'boom', x: t.x, y: t.y, seat: t.seat, small: true }); }
  }
  function applyPU(p, type) {
    if (type === 'rapid') p.rapidUntil = tick + RAPID_T;
    else if (type === 'triple') p.tripleUntil = tick + TRIPLE_T;
    else if (type === 'speed') p.speedUntil = tick + SPEED_T;
    else if (type === 'pierce') p.pierceUntil = tick + PIERCE_T;
    else if (type === 'shield') p.shield = Math.min(SHIELD_CAP, p.shield + 1);
    else if (type === 'mine') p.mineN = Math.min(MINE_CAP, p.mineN + 1);
    else if (type === 'repair') p.lives = Math.min(LIVES, p.lives + 1);   // 🔧 +1 vie (plafonné)
    else if (type === 'emp') { for (const q of players) if (active(q) && q !== p && (mode === 'ffa' || q.team !== p.team) && q.invulnUntil <= tick && (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < EMP_R * EMP_R) { q.empUntil = tick + EMP_T; q.inputs = { left: false, right: false, fwd: false, back: false, fire: false }; fx.push({ type: 'emp', x: q.x, y: q.y, seat: q.seat }); } } // ⚡ étourdit les ennemis proches
    else if (type === 'homing') p.homingUntil = tick + HOMING_T;   // 🚀 missile guidé
    else if (type === 'camo') p.camoUntil = tick + CAMO_T;         // 👁 camouflage
    else if (type === 'radar') p.radarUntil = tick + RADAR_T;      // 📡 radar (révèle les camouflés)
  }
  function explode(x, y, killer) {                  // explosion d'un baril : dégâts de zone à tous + casse les murs cassables autour
    fx.push({ type: 'barrel', x, y });
    for (const p of players) if (active(p) && (x - p.x) ** 2 + (y - p.y) ** 2 < BARREL_DMG_R * BARREL_DMG_R) damage(p, killer, x, y);
    const gx = Math.floor(x / BLK), gy = Math.floor(y / BLK);
    for (const [dx, dy] of [[0, 0], ...DIRS4]) { const nx = gx + dx, ny = gy + dy; if (nx < 0 || ny < 0 || nx >= G || ny >= G) continue; const k = bidx(nx, ny); if (blocks[k] === 2) { blocks[k] = 0; fx.push({ type: 'wall', x: nx, y: ny }); } }
  }
  function detonateBarrels(seed, killer) {          // chaîne : un baril en fait sauter d'autres à proximité
    const queue = [...seed];
    while (queue.length) { const b = queue.shift(); if (b.dead) continue; b.dead = true; explode(b.x, b.y, killer); for (const o of barrels) if (!o.dead && (o.x - b.x) ** 2 + (o.y - b.y) ** 2 < BARREL_CHAIN * BARREL_CHAIN) queue.push(o); }
    barrels = barrels.filter(b => !b.dead);
  }
  let surp = '';                                      // règle surprise de la manche
  function spawnPU() {
    if (pickups.length >= (surp === 'bonus' ? 14 : MAX_PU)) return;
    for (let t = 0; t < 14; t++) {
      const gx = 1 + Math.floor(Math.random() * (G - 2)), gy = 1 + Math.floor(Math.random() * (G - 2));
      if (blocks[bidx(gx, gy)] !== 0) continue;
      const x = (gx + 0.5) * BLK, y = (gy + 0.5) * BLK;
      if (pickups.some(k => k.x === x && k.y === y)) continue;
      pickups.push({ x, y, type: PU_TYPES[Math.floor(Math.random() * PU_TYPES.length)] });
      return;
    }
  }

  function update() {
    fx = [];
    if (gameState === 'countdown') { tick++; if (tick >= countdownUntil) { gameState = 'play'; tick = 0; } return; }
    if (gameState !== 'play') return;
    tick++;
    for (const p of players) if (active(p)) { if (p.bot) botThink(p); moveTank(p); fire(p); }
    // power-ups au sol
    for (const p of players) {
      if (!active(p)) continue;
      for (let i = pickups.length - 1; i >= 0; i--) { const k = pickups[i]; if ((p.x - k.x) ** 2 + (p.y - k.y) ** 2 < (TANK_R + PU_R) ** 2) { applyPU(p, k.type); pickups.splice(i, 1); fx.push({ type: 'pickup', x: k.x, y: k.y, kind: k.type, seat: p.seat }); } }
    }
    if (tick % (surp === 'bonus' ? TICK_HZ * 0.8 : PU_EVERY) === 0) spawnPU();
    // mines
    for (let i = mines.length - 1; i >= 0; i--) {
      const mn = mines[i]; if (tick < mn.arm) continue;
      let trig = false;
      for (const p of players) if (active(p) && p.seat !== mn.owner && (mode === 'ffa' || ff || players[mn.owner].team !== p.team) && (p.x - mn.x) ** 2 + (p.y - mn.y) ** 2 < MINE_R * MINE_R) { trig = true; break; }
      if (trig) { for (const p of players) if (active(p) && p.seat !== mn.owner && (mode === 'ffa' || ff || players[mn.owner].team !== p.team) && (p.x - mn.x) ** 2 + (p.y - mn.y) ** 2 < MINE_R * MINE_R) damage(p, mn.owner, mn.x, mn.y); mines.splice(i, 1); fx.push({ type: 'boom', x: mn.x, y: mn.y, seat: mn.owner }); }
    }
    // obus
    for (let i = shells.length - 1; i >= 0; i--) {
      const sh = shells[i]; sh.life--;
      if (sh.homing) {                              // missile guidé : braque vers l'ennemi le plus proche (vitesse conservée)
        let tg = null, bd = Infinity;
        for (const q of players) { if (!active(q) || q.seat === sh.o) continue; if (mode !== 'ffa' && !ff && q.team === sh.team) continue; if (q.invulnUntil > tick) continue; const d = (q.x - sh.x) ** 2 + (q.y - sh.y) ** 2; if (d < bd) { bd = d; tg = q; } }
        if (tg) { const want = Math.atan2(tg.y - sh.y, tg.x - sh.x), cur = Math.atan2(sh.vy, sh.vx); let df = Math.atan2(Math.sin(want - cur), Math.cos(want - cur)); df = clamp(df, -HOMING_TURN, HOMING_TURN); const na = cur + df, sp = Math.hypot(sh.vx, sh.vy) || SHELL_SPD; sh.vx = Math.cos(na) * sp; sh.vy = Math.sin(na) * sp; }
      }
      sh.x += sh.vx; sh.y += sh.vy;
      if (sh.x < SHELL_R) { sh.x = SHELL_R; sh.vx = -sh.vx; sh.bounces++; } else if (sh.x > ARENA - SHELL_R) { sh.x = ARENA - SHELL_R; sh.vx = -sh.vx; sh.bounces++; }
      if (sh.y < SHELL_R) { sh.y = SHELL_R; sh.vy = -sh.vy; sh.bounces++; } else if (sh.y > ARENA - SHELL_R) { sh.y = ARENA - SHELL_R; sh.vy = -sh.vy; sh.bounces++; }
      const r = shellHitsCell(sh);
      if (r === 'die' || sh.life <= 0 || sh.bounces > MAX_BOUNCE) { shells.splice(i, 1); continue; }
      let barrelHit = null;                         // un obus qui touche un baril le fait exploser (et propage)
      for (const b of barrels) if (!b.dead && (sh.x - b.x) ** 2 + (sh.y - b.y) ** 2 < (BARREL_R + SHELL_R) ** 2) { barrelHit = b; break; }
      if (barrelHit) { detonateBarrels([barrelHit], sh.o); shells.splice(i, 1); continue; }
      let consumed = false;
      for (const p of players) {
        if (!active(p) || p.seat === sh.o) continue;
        if (mode !== 'ffa' && !ff && p.team === sh.team) continue;
        if (p.invulnUntil > tick) continue;
        if ((sh.x - p.x) ** 2 + (sh.y - p.y) ** 2 < (TANK_R + SHELL_R) ** 2) { damage(p, sh.o, sh.x, sh.y); consumed = true; break; }
      }
      if (consumed) shells.splice(i, 1);
    }
    if (aliveTeams().size <= 1) endRound();
    else if (tick >= TIME_CAP) endRound(true);
  }

  function snapshot() {
    const g = blocks.join('');
    const sendGrid = g !== lastGrid || tick % 15 === 0 || gameState !== 'play';   // delta + refresh 2×/s (arrivants, auto-réparation)
    if (sendGrid) lastGrid = g;
    return {
      gs: gameState, count: gameState === 'countdown' ? Math.max(0, Math.ceil((countdownUntil - tick) / TICK_HZ)) : 0,
      tl: (gameState === 'play' && TIME_CAP - tick <= 60 * TICK_HZ) ? Math.max(0, Math.ceil((TIME_CAP - tick) / TICK_HZ)) : null,   // secondes restantes, la dernière minute seulement (comme Pong)
      round, winner, fx, connected: connectedCount(), botCount, maxBots: maxBots(), botDiff, mode, nteams, winTarget: match.cible, match: match.etat(players), gen: arenaStyle, ff, dec: decor, decSel: decorSel,
      ag: G,                                                                       // côté de la grille : le client recale ARENA = ag × BLK
      grid: sendGrid ? g : undefined,
      shells: shells.map(s => {                      // p / h : présents seulement s'ils sont vrais (absent = faux, lu par vérité côté client)
        const o = { x: Math.round(s.x), y: Math.round(s.y), vx: Math.round(s.vx * 10) / 10, vy: Math.round(s.vy * 10) / 10, o: s.o };
        if (s.pWood > 0 || s.pMetal > 0) o.p = true; if (s.homing) o.h = true;
        return o;
      }),
      mines: mines.map(m => ({ x: m.x, y: m.y, o: m.owner, armed: tick >= m.arm })),
      pickups: pickups.map(k => ({ x: k.x, y: k.y, t: k.type })),
      barrels: barrels.map(b => ({ x: Math.round(b.x), y: Math.round(b.y) })),
      mud: [...mudSet],
      stats: gameState === 'over' ? { durationSec: Math.round(endTick / TICK_HZ), nParts, match: match.gagne } : null,
      players: players.map(p => ({
        seat: p.seat, name: p.name, team: p.team, connected: !!p.member, playing: p.playing, alive: p.alive, bot: !!p.bot,
        x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, angle: Math.round(p.angle * 100) / 100,
        lives: Math.max(0, p.lives), score: p.score, invuln: p.invulnUntil > tick, emp: p.empUntil > tick,
        shield: p.shield, rapid: p.rapidUntil > tick, triple: p.tripleUntil > tick, speed: p.speedUntil > tick, pierce: p.pierceUntil > tick, mineN: p.mineN,
        homing: p.homingUntil > tick, camo: p.camoUntil > tick, radar: p.radarUntil > tick,
        buffs: [                                        // [clé, fraction restante] pour les timers dégressifs sur les cartes
          p.rapidUntil > tick && ['rapid', Math.round((p.rapidUntil - tick) / RAPID_T * 100) / 100],
          p.tripleUntil > tick && ['triple', Math.round((p.tripleUntil - tick) / TRIPLE_T * 100) / 100],
          p.speedUntil > tick && ['speed', Math.round((p.speedUntil - tick) / SPEED_T * 100) / 100],
          p.pierceUntil > tick && ['pierce', Math.round((p.pierceUntil - tick) / PIERCE_T * 100) / 100],
          p.homingUntil > tick && ['homing', Math.round((p.homingUntil - tick) / HOMING_T * 100) / 100],
          p.camoUntil > tick && ['camo', Math.round((p.camoUntil - tick) / CAMO_T * 100) / 100],
          p.radarUntil > tick && ['radar', Math.round((p.radarUntil - tick) / RADAR_T * 100) / 100],
        ].filter(Boolean),
        kills: p.kills, dmg: p.dmg, place: p.place, elimTick: p.elimTick,
      })),
    };
  }

  /* ---- contrat plateforme ---- */
  // Siège d'un bot pris par un humain entre deux manches : on efface ce que le BOT y avait gagné (ligne de l'écran de
  // fin, victoire, points de match), sinon l'arrivant apparaissait vainqueur d'une manche qu'il n'a pas jouée.
  function repriseSiegeBot(p) {
    p.playing = false; p.alive = false; p.place = 0; p.kills = 0;
    if ('score' in p) p.score = 0; if ('matchKills' in p) p.matchKills = 0;
  }
  function onJoin(member) {
    const cur = seatOf(member); if (cur >= 0) return { role: 'player', seat: cur, hello: { t: 'welcome', seat: cur } }; // déjà assis (reconnexion within grace)
    let seat = -1;
    const rid = seatByMid[member.id];
    if (rid != null && players[rid] && !players[rid].member && !players[rid].bot) seat = rid;
    if (seat < 0) { const free = players.find(p => !p.member && !p.bot && (editable() || !p.playing)) || (editable() ? players.find(p => !p.member) : null); if (free) seat = free.seat; }   // siège « en jeu » (fantôme parti en pleine manche) protégé tant que la manche tourne : nParts/deaths restent cohérents
    if (seat < 0) return { role: 'spectator', hello: { t: 'welcome', seat: -1 } };
    const p = players[seat]; if (p.bot) repriseSiegeBot(p);   /* hors partie, un siège de bot se libère (startGame redistribue les bots) : remis à neuf */
    p.member = member; p.bot = false; p.mid = member.id; p.name = member.name || ''; seatByMid[member.id] = seat;
    return { role: 'player', seat, hello: { t: 'welcome', seat } };
  }
  function onLeave(member) {
    const seat = seatOf(member); if (seat < 0) return;
    const p = players[seat]; p.member = null; p.inputs = { left: false, right: false, fwd: false, back: false, fire: false };
    if (gameState === 'play' || gameState === 'countdown' || gameState === 'paused') {
      if (p.alive) { p.alive = false; p.elimTick = tick; p.place = nParts - deaths; deaths++; }
      if (connectedCount() === 0) fullReset(); else if (gameState === 'play' && aliveTeams().size <= 1) endRound();
    } else if (connectedCount() === 0) fullReset();
  }
  function onRename(member) { const s = seatOf(member); if (s >= 0) players[s].name = member.name || ''; }
  function onMessage(member, m) {
    if (!m || typeof m !== 'object') return;
    const seat = seatOf(member); const p = seat >= 0 ? players[seat] : null;
    if (m.t === 'input' && p) p.inputs = { left: !!m.left, right: !!m.right, fwd: !!m.fwd, back: !!m.back, fire: !!m.fire };
    else if (m.t === 'mine' && p && active(p) && p.mineN > 0 && tick >= p.mineCd) { p.mineN--; p.mineCd = tick + MINE_CD; mines.push({ x: p.x, y: p.y, owner: p.seat, arm: tick + MINE_ARM }); fx.push({ type: 'mineset', x: p.x, y: p.y, seat: p.seat }); }
    else if (m.t === 'start') startGame();
    else if (m.t === 'pause') { if (gameState === 'play') gameState = 'paused'; else if (gameState === 'paused') gameState = 'play'; }
    else if (m.t === 'abort') backToLobby();
    else if (m.t === 'mode') { if (editable()) { const v = validModes(partCount()); mode = v[(v.indexOf(mode) + 1) % v.length] || 'ffa'; } }
    else if (m.t === 'bots') { if (editable()) { const mx = maxBots(); botCount = mx <= 0 ? 0 : (botCount + 1) % (mx + 1); } }
    else if (m.t === 'botdiff') { if (editable()) botDiff = (botDiff + 1) % 3; }
    else if (m.t === 'arena') { if (editable()) arenaStyle = (arenaStyle + 1) % 3; }
    else if (m.t === 'decor') { if (editable()) { decorSel = (decorSel + 1) % (DECORS.length + 1); if (decorSel) decor = decorSel - 1; } }   // au hasard → désert → neige → ville → jungle (visible tout de suite au salon)
    else if (m.t === 'match') { if (editable()) match.changer(players); }   // cycle manche simple → premier à 2 / 3 / 5 (GM_ONLY dans hub.js)
    else if (m.t === 'wintarget') { if (editable()) match.regler(WIN_TARGETS.find(c => c > match.cible) || WIN_TARGETS[0], players); }   // alias historique (ancien bouton d'objectif : 1 → 3 → 5)
    else if (m.t === 'ff') { if (editable()) ff = !ff; }
    else if (m.t === 'daily') daily = !!m.on;                       // poussé par le hub (réglage de plateforme, pas de gate `editable`)
    else if (m.t === 'lbreset') reset(GID);
  }
  function tick_() { for (const p of players) if (p.member) p.name = p.member.name || p.name || ''; update(); return snapshot(); }

  fullReset();
  // Joueur absent (le hub décide, cf. surveillerAbsents) : un bot tient son siège jusqu'à son retour, touches relâchées dans les
  // deux sens. p.bot vrai avec un p.member : ni classement ni points de tournoi pour cette manche, s'il ne revient pas.
  function onAbsent(seat, v) {
    const p = Number.isInteger(seat) ? players[seat] : null; if (!p || !p.member || !p.playing || !p.alive) return false;
    p.bot = !!v; p.inputs = { left: false, right: false, fwd: false, back: false, fire: false };
    return true;
  }
  function onKick(seat) {                              // le game master (clé admin) exclut un BOT : sortie comme un départ, un bot de moins ensuite
    const p = Number.isInteger(seat) ? players[seat] : null; if (!p || !p.bot || p.member) return;   // p.member : joueur absent remplacé, pas un vrai bot
    if (botCount > 0) botCount--;
    if (!p.playing || !(gameState === 'play' || gameState === 'countdown' || gameState === 'paused')) return;
    if (p.alive) { p.alive = false; p.elimTick = tick; p.place = nParts - deaths; deaths++; }
    if (gameState === 'play' && aliveTeams().size <= 1) endRound();
  }

  return { onJoin, onLeave, onRename, onMessage, onKick, onAbsent, tick: tick_, isIdle: editable };
}

export default { meta: { id: GID, name: 'Tanks', min: 2, max: 10, tickHz: TICK_HZ, desc: 'Combat de tanks — 2 à 10 · murs destructibles, power-ups, mines, FFA/équipes, manches' }, create: createTank };
