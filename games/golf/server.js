// Jeu MINI-GOLF — tout le monde putte EN MÊME TEMPS sur le même trou (aucune attente de tour). 1 à 10 joueurs, FFA ou équipes.
// Une manche = 3, 6 ou 9 trous tirés dans un des 6 décors. Règles (shared.js · REGLES) :
//   coups       le moins de coups au total gagne (à égalité : le plus rapide)
//   course      le premier dans le trou marque le plus de points
//   élimination le dernier de chaque trou sort du parcours (les 2 derniers tant qu'on est plus de 6), jusqu'au dernier joueur
//   bataille    arène entourée d'eau : on pousse les autres dehors, points selon l'ordre de chute, l'îlot fond de 25 s à 55 s
//   meilleure balle (équipes) tout le monde joue, puis l'équipe entière repart de sa balle la mieux placée
// Objets 🎁 (option « item ») : boîtes sur le green, un objet en réserve ; une fois rentré ou éliminé, on devient FARCEUR (obstacle, rafale).
// Physique partagée avec le client (public/games/golf/physique.js), 30 Hz ; un trou dure 60 s au plus (90 s pour un grand trou).
import { AR, BR, TICK_HZ, MAXC, TROU_S, GRAND_S, DELAI_S, CARTE_S, LONGUEURS, penalite, REGLES, OBJETS, COURSE, ELIM, BATAILLE, MEILLEURE, RAMASSE, RAYON_PLOT, RAYON_RAFALE,
  O_SUPER, O_COLLE, O_FANTOME, O_GEANTE, O_VENT, O_BROUILLE, O_RETRECI, O_SAVON, O_ANNULE, O_AIMANT, O_VISEE, M_VENT, M_BROUILLE, M_RETRECI, M_SAVON } from '../../public/games/golf/shared.js';
import { TROUS, PARCOURS, cleTrou } from '../../public/games/golf/parcours.js';
import { construire, mobiles, pas, frapper, distance, trouEn, zoneEn, dansPoly, dansIlot, balleNeuve, effacerEffets, copierEffets, rayon, F_ARENE } from '../../public/games/golf/physique.js';
import { commencer, essayer, coup, gauss } from './bots.js';
import { board, pushHistory, save, markDirty, reset, bumpDaily } from '../../leaderboard.js';
import { classerManche } from '../fin-manche.js';
import { creerMatch } from '../match.js';

const GID = 'golf', MAX_SEATS = 10;
const triche = p => !!(p && p.member && p.member.triche);   // mode triche du game master (clé admin, posé par le hub)
const COUNTDOWN_TICKS = 3 * TICK_HZ, CARTE_TICKS = CARTE_S * TICK_HZ, FIN_TICKS = Math.round(2.2 * TICK_HZ);
const BOTS_S = 10, PLOUF_TICKS = 26, ESSAIS_PAR_TICK = 14;               // balle à l'eau : replacée ~0,9 s plus tard · coups simulés par tick, tous bots confondus
const LOB_ANG = 0.035, LOB_FORCE = 0.05;                                  // imprécision d'un coup lobé (écarts-types)
const BOITE_TICKS = 7 * TICK_HZ, PLOT_TICKS = 15 * TICK_HZ, FARCE_TICKS = 3 * TICK_HZ, ATTENTE_TICKS = 10 * TICK_HZ;   // retour d'une boîte · vie d'un obstacle posé · délai entre deux farces · équipiers attendus (meilleure balle)
const VENT = 0.12;                                                       // force du vent (unités/tick²)
// poids de tirage des objets : [normal, meneur, dernière moitié] ; les coups de chance vont plutôt à ceux qui sont derrière
const POIDS = [[3, 2, 3], [3, 2, 4], [2, 1, 3], [2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 1, 3], [2, 0.5, 4], [3, 3, 2]];
const EN_ARENE = new Set([O_SUPER, O_GEANTE, O_COLLE, O_VENT, O_BROUILLE, O_SAVON]);
const BIT = { [O_VENT]: M_VENT, [O_BROUILLE]: M_BROUILLE, [O_RETRECI]: M_RETRECI, [O_SAVON]: M_SAVON };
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
const ESSAI = (process.env.GOLF_TROUS || '').split(',').filter(Boolean).map(Number).filter(i => TROUS[i]);   // mise au point : GOLF_TROUS=5,11,29 node server.js impose ces trous (numéros de parcours.js, à partir de 0)
const melange = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export function createGolf(room) {
  let players, gameState, tick, round, countdownUntil, winner, fx, pend, mode, nteams, nParts, endTick, botCount, botDiff, deaths;
  let parcoursSel, longueur, formule, chocs, objets;        // réglages : parcours (0 = hasard, 1..6, 7 = grand mélange), nombre de trous, règle, balles qui se cognent, objets et farces
  let regle;                                                // règle réellement jouée (à un seul joueur : toujours « coups »)
  let liste, ti, H, ht, limite, carteFin, finPrevue, arrivees;   // trous de la manche, indice courant, trou construit, ticks du trou, fin du trou, carte des scores, fin différée, ordre d'arrivée (ou de chute)
  let modeAvant = 'ffa';                                    // mode d'équipes d'avant « meilleure balle », rendu quand le game master passe à la règle suivante
  let boites, plots, equipe;                                // boîtes 🎁 { x, y, t } · obstacles des farceurs { x, y, fin } (recopiés dans H.plots) · meilleure balle : { x, y, c, t0 } par équipe
  let seatByMid = {}, surp = '';                            // surp : règle surprise de la manche (public/regles.js)
  const maBase = () => surp === 'petit' ? M_RETRECI : surp === 'glace' ? M_SAVON : 0;                     // trou minuscule, sol savonneux : le malus existant, à chaque coup, pour tout le monde
  const balle = (x, y) => { const b = balleNeuve(x, y); if (surp === 'geant') b.gea = true; return b; };

  function lbEntry(name) {
    const b = board(GID);
    return (Object.hasOwn(b, name) && b[name]) || (b[name] = { name, games: 0, wins: 0, kills: 0, coups: 0, trous: 0, hio: 0, birdies: 0, deaths: 0, survSum: 0, bestSurvivalSec: 0, rc: {}, rs: {} });
  }
  function recordRound() {
    if (nParts >= 2) for (const p of players) {              // entraînement en solo : rien au classement (sauf les records de trous, inscrits au fil du jeu)
      if (!p.playing || !p.name || p.bot || !p.member) continue;
      const e = lbEntry(p.name), won = winner >= 0 && p.place === 1;
      e.games++; if (won) e.wins++;
      if (regle === BATAILLE) e.kills = (e.kills || 0) + p.ko;
      else { e.coups = (e.coups || 0) + p.total; e.trous = (e.trous || 0) + p.cs.length; e.hio = (e.hio || 0) + p.hio; e.birdies = (e.birdies || 0) + p.birdies; }
      bumpDaily(p.name, { win: won, kills: p.ko, game: GID });
    }
    const champ = winner >= 0 ? players.find(p => p.playing && p.team === winner) : null;
    pushHistory(GID, { when: Date.now(), mode, preset: REGLES[regle].id, winner: champ ? (nteams < nParts ? 'Équipe ' + 'ABCDE'[winner] : (champ.name || ('P' + (champ.seat + 1)))) : 'Égalité', durationSec: Math.round(endTick / TICK_HZ), nParts });
    save(); markDirty(GID);
  }
  // Records d'un trou : le moins de coups (rc) et le temps le plus court (rs), par joueur. Jamais avec un objet, un bot, la triche ou l'équipe.
  function noterRecord(p) {
    if (surp === 'geant' || surp === 'glace' || regle === MEILLEURE || regle === BATAILLE || p.aide || p.bot || !p.member || !p.name || triche(p)) return;
    const k = cleTrou(liste[ti]), sec = r1(ht / TICK_HZ), b = board(GID), lire = (e, c) => (e && e[c] && typeof e[c] === 'object' && Object.hasOwn(e[c], k) && e[c][k] > 0 ? e[c][k] : 0);
    let mc = 0, ms = 0; for (const n in b) if (Object.hasOwn(b, n)) { const c = lire(b[n], 'rc'), t = lire(b[n], 'rs'); if (c && (!mc || c < mc)) mc = c; if (t && (!ms || t < ms)) ms = t; }
    const e = lbEntry(p.name); for (const c of ['rc', 'rs']) if (!e[c] || typeof e[c] !== 'object') e[c] = {};
    const vc = lire(e, 'rc'), vs = lire(e, 'rs'); let neuf = false;
    if (!vc || p.c < vc) { e.rc[k] = p.c; neuf = true; } if (!vs || sec < vs) { e.rs[k] = sec; neuf = true; }
    if (neuf) { save(); markDirty(GID); }
    if (mc && p.c < mc) fx.push({ type: 'record', seat: p.seat, k: 'coups', v: p.c }); else if (ms && sec < ms) fx.push({ type: 'record', seat: p.seat, k: 'temps', v: sec });
  }
  function makePlayers() {
    return Array.from({ length: MAX_SEATS }, (_, seat) => ({ seat, member: null, mid: null, name: '', team: 0, alive: false, playing: false, bot: false, score: 0, place: 0, elimTick: -1,
      b: balleNeuve(-99, -99), sx: 0, sy: 0, st: 0, c: 0, cs: [], total: 0, pts: 0, temps: 0, hio: 0, birdies: 0, ko: 0, fantome: true, plouf: 0, gratuit: false, ia: null, out: false,
      ob: -1, arm: -1, ma: 0, maN: 0, ven: null, aide: false, avant: null, fa: [0, 0], faT: 0, fin: 0, reste: 0, dern: -1, dernT: 0 }));
  }
  const match = creerMatch();
  function fullReset() {
    match.reinit(); players = makePlayers(); gameState = 'lobby'; tick = 0; round = 0; winner = null; fx = []; pend = []; mode = modeAvant = 'ffa'; nteams = 0; nParts = 0; endTick = 0; botCount = 0; botDiff = 1; deaths = 0; seatByMid = {};
    parcoursSel = 0; longueur = 3; formule = 0; regle = 0; chocs = true; objets = true; liste = [0]; ti = 0; H = trouPret(0); ht = 0; limite = TROU_S * TICK_HZ; carteFin = 0; finPrevue = 0; arrivees = 0; boites = []; plots = []; equipe = [];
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
  const enJeu = () => gameState === 'play' && !carteFin && !finPrevue;

  /* ---- trous ---- */
  function nbTrousElim() { let n = nteams, k = 0; while (n > 1 && k < 9) { n -= n > 6 ? 2 : 1; k++; } return Math.max(1, k); }
  function tirerTrous() {
    if (ESSAI.length && (regle === BATAILLE) === !!TROUS[ESSAI[0]].arene) return ESSAI.slice();
    if (regle === BATAILLE) { const A = TROUS.map((_, i) => i).filter(i => TROUS[i].arene); let L = []; while (L.length < longueur) L = L.concat(melange(A.slice())); return L.slice(0, longueur); }
    const n = regle === ELIM ? nbTrousElim() : longueur, tous = TROUS.map((_, i) => i).filter(i => !TROUS[i].arene), th = parcoursSel === 0 ? Math.floor(Math.random() * PARCOURS.length) : parcoursSel - 1;
    let L = th < PARCOURS.length ? melange(tous.filter(i => TROUS[i].th === th)) : melange(tous);
    if (L.length < n) L = L.concat(melange(tous.filter(i => L.indexOf(i) < 0)));         // parcours long : complété par les autres décors
    L = L.slice(0, n);
    return th < PARCOURS.length ? L.sort((a, b) => a - b) : L.sort((a, b) => TROUS[a].par - TROUS[b].par);   // du plus simple au plus retors
  }
  const degage = (x, y, m) => dansPoly(H.bord, x, y) && !dansIlot(H, x, y) && [0, 1, 2, 3, 4, 5, 6, 7].every(k => { const a = k * Math.PI / 4, u = x + Math.cos(a) * m, v = y + Math.sin(a) * m; return dansPoly(H.bord, u, v) && !dansIlot(H, u, v); });
  function placerBoites() {
    const pluie = surp === 'bonus'; boites = []; if (!objets && !pluie) return; const n = (H.def.grand ? 7 : Math.min(5, 3 + Math.floor(enLice().length / 4))) * (pluie ? 2 : 1), h = H.h;
    for (let i = 0; i < 400 && boites.length < n; i++) {
      const x = 40 + Math.random() * (H.W - 80), y = 40 + Math.random() * (H.L - 80), z = zoneEn(H, x, y, 1650), k = z ? z.k : '';
      if ((k && k !== 'pont' && k !== 'glace' && k !== 'sable') || !degage(x, y, 26) || !(distance(H, x, y, true) < 1e8)) continue;
      if (!H.arene && (Math.hypot(x - H.def.d[0], y - H.def.d[1]) < 85 || Math.hypot(x - h[0], y - h[1]) < 85)) continue;
      if (H.hm && [0, 0.2, 0.4, 0.6, 0.8, 1].some(u => Math.hypot(x - H.hm.x0 - (H.hm.x1 - H.hm.x0) * u, y - H.hm.y0 - (H.hm.y1 - H.hm.y0) * u) < 65)) continue;   // jamais sur le chemin d'un trou qui se promène
      if (H.p.some(o => Math.hypot(x - o[0], y - o[1]) < o[2] + 26) || boites.some(q => Math.hypot(x - q.x, y - q.y) < 120 * (i > 200 ? 0.6 : 1))) continue;
      boites.push({ x: Math.round(x), y: Math.round(y), t: 0 });
    }
  }
  function preparerTrou(i) {
    ti = i; H = trouPret(liste[i]); H.ouv = 0; H.plots = plots = []; ht = 0; limite = (H.def.grand ? GRAND_S : TROU_S) * TICK_HZ; carteFin = 0; finPrevue = 0; arrivees = 0; equipe = [];
    const L = enLice(), dec = Math.random() * 6.2832;
    L.forEach((p, k) => {
      const a = dec + k * 6.2832 / L.length, x = H.arene ? 420 + Math.cos(a) * H.def.ds : H.def.d[0], y = H.arene ? 420 + Math.sin(a) * H.def.ds : H.def.d[1];
      p.b = balle(x, y); p.sx = x; p.sy = y; p.st = 0; p.c = 0; p.fantome = !H.arene; p.plouf = 0; p.gratuit = false; p.ia = null; p.arm = -1; p.ma = maBase(); p.maN = 0; p.ven = null; p.aide = false; p.avant = null; p.dern = -1; p.dernT = 0; p.fin = 0;
    });
    for (const p of players) { p.fa = [0, 0]; p.faT = 0; if (p.playing && !p.alive && p.out && p.member) farceur(p); }
    if (regle === MEILLEURE) for (const t of equipes()) equipe[t] = { x: H.def.d[0], y: H.def.d[1], c: 0, t0: 0 };
    placerBoites();
  }
  function startGame() {
    if (!editable() || !canStart()) return;
    surp = room.regle || '';                           // règle surprise de cette manche (public/regles.js)
    for (const p of players) { p.playing = false; p.bot = false; p.alive = false; }
    match.debutManche(players);
    const parts = players.filter(p => p.member); let b = botCount;
    for (const p of players) { if (b <= 0) break; if (!p.member) { p.bot = true; p.name = 'Bot ' + (p.seat + 1); parts.push(p); b--; } }
    parts.sort((a, c) => a.seat - c.seat); nParts = parts.length;
    if (!validModes(nParts).includes(mode)) mode = 'ffa';
    nteams = numTeamsFor(mode, nParts);
    regle = nParts < 2 || (formule === MEILLEURE && nteams === nParts) ? (formule === COURSE ? COURSE : 0) : formule;
    parts.forEach((p, i) => { p.playing = true; p.alive = true; p.out = false; p.team = mode === 'ffa' ? i : i % nteams; p.place = 0; p.elimTick = -1; p.cs = []; p.total = 0; p.pts = 0; p.temps = 0; p.hio = 0; p.birdies = 0; p.ko = 0; p.ob = -1; });
    round++; winner = null; endTick = 0; liste = tirerTrous(); preparerTrou(0);
    fx = []; pend = []; gameState = 'countdown'; tick = 0; countdownUntil = COUNTDOWN_TICKS;
  }
  function backToLobby() { gameState = 'lobby'; winner = null; fx = []; pend = []; boites = []; H.plots = plots = []; H.ouv = 0; for (const p of players) raz(p); }
  function raz(p) { p.playing = false; p.alive = false; p.bot = false; p.out = false; p.st = 0; p.cs = []; p.c = 0; p.total = 0; p.pts = 0; p.ko = 0; p.hio = 0; p.birdies = 0; p.ob = -1; p.arm = -1; p.ma = p.maN = 0; p.fa = [0, 0]; }

  // le joueur a fini le trou : rentrée (vrai) ou abandon (temps écoulé, coups épuisés)
  function sortir(p, rentree) {
    const par = H.def.par, s = rentree ? Math.max(1, p.c) : penalite(p.c, par); p.st = 2; p.cs.push(s); p.total += s; p.temps += ht; p.fin = ht; p.ia = null; p.reste = rentree ? 0 : distance(H, p.b.x, p.b.y, ht < H.ouv); finCoup(p); p.arm = -1; p.ma = p.maN = 0;
    if (rentree) {
      const N = nParts; p.pts += Math.max(1, N - arrivees); arrivees++; if (s === 1) p.hio++; else if (s < par) p.birdies++;
      fx.push({ type: 'trou', x: r1(p.b.x), y: r1(p.b.y), seat: p.seat, c: s, par, r: arrivees }); noterRecord(p);
      // la moitié des HUMAINS est rentrée : les derniers ont 20 s (les bots, vite finis, ne pressent personne) ; plus aucun humain en jeu : 10 s pour les bots
      const humain = p => p.member && !p.bot, H1 = enLice().filter(humain), base = H1.length ? H1 : enLice(), reste = base.filter(p => p.st !== 2).length, s0 = !reste ? BOTS_S : base.length >= 2 && (base.length - reste) * 2 >= base.length ? DELAI_S : 0;
      if (s0 && actifs().length && limite - ht > s0 * TICK_HZ) { limite = ht + s0 * TICK_HZ; if (reste) fx.push({ type: 'delai', s: s0 }); }
    } else { fx.push({ type: 'rate', x: r1(p.b.x), y: r1(p.b.y), seat: p.seat, c: s }); p.b.vx = p.b.vy = 0; p.b.repos = true; }
    farceur(p);
  }
  const cleEquipe = t => {
    const M = enLice().filter(p => p.team === t), n = M.length || 1, s = f => M.reduce((a, p) => a + f(p), 0) / n;
    return regle === BATAILLE ? [-s(p => p.pts), -s(p => p.ko), -s(p => p.temps)] : regle === COURSE ? [-s(p => p.pts), s(p => p.total), s(p => p.temps)] : [s(p => p.total), s(p => p.temps), 0];
  };
  const cmp = (a, b) => { for (let i = 0; i < 3; i++) if (Math.abs(a[i] - b[i]) > 1e-9) return a[i] - b[i]; return 0; };
  function endRound() {
    if (gameState === 'over') return;
    gameState = 'over'; endTick = tick;
    const T = [...equipes()].map(t => ({ t, k: cleEquipe(t) })).sort((a, b) => cmp(a.k, b.k));
    winner = !T.length ? -1 : T.length > 1 && cmp(T[0].k, T[1].k) === 0 ? -1 : T[0].t;
    // places : même ordre que la règle (les éliminés et les partants ferment la marche, du dernier sorti au premier)
    const note = p => (!p.alive ? -1e12 + p.elimTick : regle === BATAILLE ? p.pts * 1e9 + p.ko * 1e6 + p.temps : regle === COURSE ? p.pts * 1e9 - p.total * 1e6 - p.temps : -p.total * 1e6 - p.temps);
    classerManche(players, winner, { score: note });
    if (winner >= 0) { players.forEach(p => { if (p.playing && p.team === winner) p.score++; }); match.apresManche(players, winner); }
    fx.push({ type: 'fin' }); recordRound();
  }
  // élimination : le dernier du trou (score, puis temps, puis distance au trou) quitte le parcours — les deux derniers tant qu'il reste plus de 6 camps
  function eliminer() {
    const moy = (t, f) => { const M = enLice().filter(p => p.team === t); return M.reduce((a, p) => a + f(p), 0) / (M.length || 1); };
    const T = melange([...equipes()]).map(t => ({ t, k: [moy(t, p => p.cs[p.cs.length - 1] || 99), moy(t, p => p.fin), moy(t, p => p.reste)] })).sort((a, b) => cmp(b.k, a.k)); if (T.length < 2) return;
    const n = T.length > 6 ? 2 : 1, s = [];
    T.slice(0, n).forEach((e, i) => { for (const p of enLice()) if (p.team === e.t) { p.alive = false; p.out = true; p.elimTick = tick - n + 1 + i; deaths++; s.push(p.seat); } });
    fx.push({ type: 'elim', s });
  }

  /* ---- balles ---- */
  // effets du prochain coup : bonus armé + malus subis (bot : le vent n'est pas « vu », il le subit comme un humain)
  function effets(p, bot) {
    const e = {}, a = p.arm; if (a === O_SUPER) e.sup = true; else if (a === O_COLLE) e.col = true; else if (a === O_FANTOME) e.fan = true; else if (a === O_GEANTE) e.gea = true; else if (a === O_AIMANT) e.aim = true;
    if (surp === 'geant') e.gea = true; if (p.ma & M_RETRECI) e.hr = 0.55; if (p.ma & M_SAVON) e.sav = true; if ((p.ma & M_VENT) && p.ven && !bot) e.ven = p.ven; return e;
  }
  function finCoup(p) { effacerEffets(p.b); if (surp === 'geant') p.b.gea = true; p.arm = -1; p.ma = p.maN | maBase(); p.maN = 0; }        // le coup est joué : ses effets s'éteignent, les malus reçus pendant qu'elle roulait attendent le suivant
  function tirer(p, a, f, lob) {
    if (!p.playing || !p.alive || p.st !== 0 || !p.b.repos || carteFin || finPrevue || (!H.arene && p.c >= MAXC)) return false;
    p.avant = { x: p.b.x, y: p.b.y, c: p.c }; p.sx = p.b.x; p.sy = p.b.y; if (lob) { a += gauss() * LOB_ANG; f = Math.max(0.02, Math.min(1, f * (1 + gauss() * LOB_FORCE))); }
    effacerEffets(p.b); copierEffets(effets(p), p.b); frapper(p.b, a, f, lob, H.arene ? F_ARENE : 1); p.st = 1; p.c++; p.gratuit = false; p.fantome = false; p.ia = null;
    pend.push({ type: 'tir', x: r1(p.sx), y: r1(p.sy), seat: p.seat, p: Math.round(f * 100) / 100, l: lob ? 1 : 0, o: p.arm }); return true;
  }
  function plouf(p, k) {
    p.st = 3; p.plouf = PLOUF_TICKS; p.b.perdue = false; p.b.z = 0; p.b.vx = p.b.vy = p.b.vz = 0; p.b.repos = true; if (!p.gratuit && regle !== MEILLEURE) p.c++;   // poussée à l'eau par un autre : replacée sans pénalité
    fx.push({ type: 'plouf', x: r1(p.b.x), y: r1(p.b.y), seat: p.seat, k, g: p.gratuit || regle === MEILLEURE ? 1 : 0 }); finCoup(p);
  }
  function aimanter(b) { const h = trouEn(H, ht), dx = h[0] - b.x, dy = h[1] - b.y, d = Math.hypot(dx, dy); if (d < 95 && d > 1) { b.vx = b.vx * 0.86 + dx / d * 1.1; b.vy = b.vy * 0.86 + dy / d * 1.1; } }   // mode triche : le trou attire la balle
  const reveiller = (r, par) => { if (r.b.repos) { r.b.repos = false; r.b.nb = 0; r.b.age = 0; r.b.ox = null; r.st = 1; r.gratuit = true; r.sx = r.b.x; r.sy = r.b.y; } if (par >= 0) { r.dern = par; r.dernT = ht; } };
  function rouler() {
    const M = H.m.length ? mobiles(H, ht) : [], L = enLice().filter(p => p.st !== 2), tombes = [];
    for (const p of L) {
      if (p.st === 3) { if (--p.plouf <= 0) { p.b.x = p.sx; p.b.y = p.sy; p.b.repos = true; p.b.nb = 0; if (regle === MEILLEURE) { p.st = 4; p.nulle = true; } else { p.st = 0; if (p.c >= MAXC) sortir(p, false); } } continue; }
      if (p.st === 4 || p.st === 2 || (p.fantome && p.b.repos)) continue;    // attend ses équipiers, vient de finir avec eux, ou pas encore joué : rien ne la touche
      const ev = {}; if (triche(p) && !p.b.repos && H.h && !(p.b.z > 0)) aimanter(p.b); pas(H, p.b, M, ev, ht); const x = r1(p.b.x), y = r1(p.b.y);
      if (ev.mur > 2.2) fx.push({ type: 'mur', x, y, v: r1(ev.mur), seat: p.seat });
      if (ev.mob > 0.5) fx.push({ type: 'mob', x, y, v: r1(ev.mob), seat: p.seat });
      if (ev.pose > 1.5) fx.push({ type: 'pose', x, y, v: r1(ev.pose), seat: p.seat });
      if (ev.champi) fx.push({ type: 'champi', x, y, i: ev.champi - 1, seat: p.seat });
      if (ev.plot) { const q = plots.splice(ev.plot - 1, 1)[0]; if (q) fx.push({ type: 'plot', x: q[0], y: q[1], seat: p.seat, by: q[4] }); }
      if (ev.turbo && !p.surTurbo) fx.push({ type: 'turbo', x, y, seat: p.seat }); p.surTurbo = !!ev.turbo;
      if (ev.canon) fx.push({ type: 'canon', x, y, seat: p.seat, k: ev.canon });
      if (ev.bouton) { H.ouv = ht + H.o.d; fx.push({ type: 'porte', x, y, seat: p.seat }); }
      if (ev.tuyau) fx.push({ type: 'tuyau', x: ev.tuyau[0], y: ev.tuyau[1], x2: x, y2: y, seat: p.seat });
      if (ev.eau || p.b.perdue) { if (H.arene) { p.st = 2; tombes.push(p); } else plouf(p, ev.eau || 'eau'); continue; }
      if (ev.trou || p.b.dedans) { if (regle === MEILLEURE) equipeRentree(p); else sortir(p, true); continue; }
      if (!(p.b.z > 24) && p.ob < 0) for (const q of boites) if (!q.t && Math.hypot(q.x - p.b.x, q.y - p.b.y) < RAMASSE + rayon(p.b) - BR) { q.t = ht + (surp === 'bonus' ? 2 * TICK_HZ : BOITE_TICKS); p.ob = tirerObjet(p); fx.push({ type: 'boite', x: q.x, y: q.y, seat: p.seat, o: p.ob }); break; }
      if (p.b.repos) { if (p.st === 1) { if (regle === MEILLEURE) { p.st = 4; p.nulle = false; } else p.st = 0; p.gratuit = false; finCoup(p); if (p.st === 0 && !H.arene && p.c >= MAXC) sortir(p, false); } } else if (p.st === 0) p.st = 1;   // poussée par un mobile ou un choc
    }
    if (chocs || H.arene) for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {      // balles qui se cognent (une géante pèse 4 fois plus)
      const p = L[i], q = L[j]; if (p.fantome || q.fantome || p.st > 1 || q.st > 1 || p.b.fan || q.b.fan || p.b.can || q.b.can || (regle === MEILLEURE && p.team === q.team)) continue;
      const dx = q.b.x - p.b.x, dy = q.b.y - p.b.y, D = rayon(p.b) + rayon(q.b); if (Math.abs(dx) >= D || Math.abs(dy) >= D || Math.abs((p.b.z || 0) - (q.b.z || 0)) > D * 0.8) continue; const d = Math.hypot(dx, dy); if (d >= D || d < 1e-6) continue;
      const nx = dx / d, ny = dy / d, e = D - d, vn = (p.b.vx - q.b.vx) * nx + (p.b.vy - q.b.vy) * ny;
      if (vn <= 0) continue;                                // déjà en train de s'écarter ; deux balles au repos superposées restent jouables
      const ip = p.b.gea ? 0.25 : 1, iq = q.b.gea ? 0.25 : 1, S = ip + iq, k = (H.arene ? 1.7 : 1.9) * vn / S;
      p.b.x -= nx * e * ip / S; p.b.y -= ny * e * ip / S; q.b.x += nx * e * iq / S; q.b.y += ny * e * iq / S;
      p.b.vx -= k * ip * nx; p.b.vy -= k * ip * ny; q.b.vx += k * iq * nx; q.b.vy += k * iq * ny; reveiller(p, q.seat); reveiller(q, p.seat);
      if (vn > 1) fx.push({ type: 'choc', x: r1((p.b.x + q.b.x) / 2), y: r1((p.b.y + q.b.y) / 2), v: r1(vn), seat: p.seat, to: q.seat });
    }
    if (tombes.length) noyer(tombes);
    for (const q of boites) if (q.t && ht >= q.t) q.t = 0;
    for (let i = plots.length - 1; i >= 0; i--) if (ht >= plots[i][3]) plots.splice(i, 1);
  }
  // Bataille : balles tombées pendant ce tick (ensemble = même rang). Points = nombre d'adversaires tombés AVANT toi.
  function noyer(L) {
    for (const p of L) {
      const by = p.dern >= 0 && ht - p.dernT < 5 * TICK_HZ && players[p.dern].team !== p.team ? p.dern : -1; if (by >= 0) players[by].ko++;
      p.pts += arrivees; p.cs.push(arrivees); p.temps += ht; p.fin = ht; p.ia = null; p.b.repos = true; p.b.vx = p.b.vy = p.b.vz = p.b.z = 0; p.b.perdue = false; finCoup(p); p.arm = -1; p.ma = p.maN = 0; deaths++;
      fx.push({ type: 'ko', x: r1(p.b.x), y: r1(p.b.y), seat: p.seat, by, pts: arrivees }); farceur(p);
    }
    arrivees += L.length; if (new Set(actifs().map(p => p.team)).size <= 1) finArene();
  }
  function finArene() {                                      // ceux qui restent au sec se partagent la meilleure note
    const L = actifs(), v = arrivees + (L.length ? 1 : 0); for (const p of L) { p.st = 2; p.pts += v; p.cs.push(v); p.temps += ht; p.fin = ht; p.ia = null; p.b.vx = p.b.vy = p.b.vz = p.b.z = 0; p.b.repos = true; finCoup(p); }
    if (L.length) fx.push({ type: 'sec', s: L.map(p => p.seat), pts: v });
  }

  /* ---- meilleure balle ---- */
  function equipeRentree(p) {                                // une balle au fond : toute l'équipe a fini
    const E = equipe[p.team], c = (E ? E.c : 0) + 1, M = enLice().filter(q => q.team === p.team && q.st !== 2), h = trouEn(H, ht).slice(); p.c = c; const hio = c === 1;
    for (const q of [p].concat(M.filter(q => q !== p))) { q.c = c; if (q !== p) { q.b.x = h[0]; q.b.y = h[1]; q.b.z = 0; q.b.vx = q.b.vy = q.b.vz = 0; q.b.repos = true; q.b.can = 0; const a = arrivees, n = fx.length; arrivees = Math.max(0, arrivees - 1); sortir(q, true); arrivees = a; fx = fx.filter((f, i) => i < n || f.type !== 'trou'); if (hio) q.hio--; } else sortir(p, true); }
  }
  function tourEquipe() {
    for (const t of equipes()) {
      const E = equipe[t], M = enLice().filter(p => p.team === t && p.st !== 2); if (!E || !M.length) continue;
      const att = M.filter(p => p.st === 4), mvt = M.some(p => p.st === 1 || p.st === 3); if (!att.length) { E.t0 = 0; continue; } if (!E.t0) E.t0 = ht;
      if (mvt || (att.length < M.length && ht - E.t0 < ATTENTE_TICKS)) continue;           // on attend les équipiers, 10 s au plus
      let best = null, md = 1e9; for (const p of att) if (!p.nulle) { const d = distance(H, p.b.x, p.b.y, ht < H.ouv); if (d < md) { md = d; best = p; } }
      if (best) { E.x = best.b.x; E.y = best.b.y; } E.c++; E.t0 = 0;
      for (const p of M) { p.b = balle(E.x, E.y); p.sx = E.x; p.sy = E.y; p.c = E.c; p.st = 0; p.nulle = false; p.ia = null; p.fantome = false; }
      fx.push({ type: 'meilleure', x: r1(E.x), y: r1(E.y), team: t, seat: best ? best.seat : -1 });
      if (E.c >= MAXC) for (const p of M) sortir(p, false);
    }
  }

  /* ---- objets et farces ---- */
  const adversaires = p => enLice().filter(q => q.team !== p.team && q.st !== 2);
  function tirerObjet(p) {
    const L = enLice(), cle = q => (regle === COURSE || regle === BATAILLE ? -q.pts : q.total + q.c), r = L.filter(q => cle(q) < cle(p)).length, col = L.length < 2 ? 0 : r === 0 ? 1 : r >= L.length / 2 ? 2 : 0, seul = !L.some(q => q.team !== p.team);
    const W = OBJETS.map((o, i) => ((seul && o.k === 'malus') || (H.arene && !EN_ARENE.has(i)) || (regle === MEILLEURE && i === O_ANNULE) ? 0 : POIDS[i][col])); let x = Math.random() * W.reduce((a, b) => a + b, 0);
    for (let i = 0; i < W.length; i++) { x -= W[i]; if (x < 0) return i; } return O_SUPER;
  }
  function utiliser(p) {
    const o = p.ob; if (o < 0 || !enJeu() || !p.playing || !p.alive || p.st === 2) return false; const non = () => { pend.push({ type: 'refus', seat: p.seat, o }); return false; };
    if (o === O_ANNULE) {
      if (p.st !== 0 || !p.avant || p.c <= p.avant.c) return non(); const x = p.b.x, y = p.b.y; p.b = balle(p.avant.x, p.avant.y); p.sx = p.b.x; p.sy = p.b.y; p.c = p.avant.c; p.avant = null; p.ia = null;
      pend.push({ type: 'annule', x: r1(x), y: r1(y), x2: r1(p.b.x), y2: r1(p.b.y), seat: p.seat });
    } else if (OBJETS[o].k === 'bonus') { if (p.arm >= 0) return non(); p.arm = o; p.ia = null; pend.push({ type: 'arme', x: r1(p.b.x), y: r1(p.b.y), seat: p.seat, o }); }
    else {
      const L = adversaires(p); if (!L.length) return non(); const a = Math.random() * 6.2832;
      for (const q of L) { if (q.st === 0 || q.st === 4) q.ma |= BIT[o]; else q.maN |= BIT[o]; if (o === O_VENT) q.ven = [Math.cos(a) * VENT, Math.sin(a) * VENT]; q.ia = null; }
      pend.push({ type: 'malus', x: r1(p.b.x), y: r1(p.b.y), seat: p.seat, o, s: L.map(q => q.seat) });
    }
    p.ob = -1; p.aide = true; return true;
  }
  function farceur(p) { if (objets && nParts > 1) { const n = H.def.grand ? 2 : 1; p.fa = [n, n]; p.faT = ht + TICK_HZ; } }
  // k 0 : obstacle posé en (x, y) · 1 : rafale qui repousse les balles adverses autour de (x, y)
  function farce(p, k, x, y) {
    if (!enJeu() || !p.playing || (p.alive && p.st !== 2) || !(p.fa[k] > 0) || ht < p.faT) return false; const non = () => { pend.push({ type: 'refus', seat: p.seat, o: -1 }); return false; };
    const L = enLice().filter(q => q.st !== 2);
    if (k === 0) {
      const h = H.h ? trouEn(H, ht) : null, z = zoneEn(H, x, y, ht); if (!degage(x, y, RAYON_PLOT) || (z && (z.k === 'eau' || z.k === 'vide')) || (h && Math.hypot(x - h[0], y - h[1]) < 62) || (!H.arene && Math.hypot(x - H.def.d[0], y - H.def.d[1]) < 70)) return non();
      if (L.some(q => Math.hypot(q.b.x - x, q.b.y - y) < 40) || plots.length >= 8) return non();
      plots.push([Math.round(x), Math.round(y), RAYON_PLOT, ht + PLOT_TICKS, p.seat]);
    } else {
      let n = 0; for (const q of L) { if (q.team === p.team || q.fantome || q.st > 1 || q.b.can) continue; const dx = q.b.x - x, dy = q.b.y - y, d = Math.hypot(dx, dy); if (d >= RAYON_RAFALE) continue; const f = 2.5 + 5.5 * (1 - d / RAYON_RAFALE), u = d > 0.5 ? dx / d : 1, v = d > 0.5 ? dy / d : 0; reveiller(q, p.seat); q.b.vx += u * f; q.b.vy += v * f; n++; }
      if (!n) return non();
    }
    p.fa[k]--; p.faT = ht + FARCE_TICKS; pend.push({ type: 'farce', k, x: r1(x), y: r1(y), seat: p.seat }); return true;
  }
  function farcesDesBots() {
    if (!objets || ht % 15) return; for (const p of players) {
      if (!p.playing || !p.bot || !(p.fa[0] + p.fa[1]) || ht < p.faT || Math.random() > 0.09) continue; const L = adversaires(p).filter(q => !q.fantome); if (!L.length) continue;
      const q = L[(Math.random() * L.length) | 0], k = p.fa[0] && Math.random() < 0.5 ? 0 : p.fa[1] ? 1 : 0, h = H.h ? trouEn(H, ht) : [420, 420], a = Math.atan2(h[1] - q.b.y, h[0] - q.b.x), n = pend.length;
      if (k) farce(p, 1, q.b.x + Math.cos(a) * 50, q.b.y + Math.sin(a) * 50); else farce(p, 0, q.b.x + Math.cos(a) * 95, q.b.y + Math.sin(a) * 95);
      if (pend.length > n && pend[pend.length - 1].type === 'refus') pend.pop();
    }
  }

  /* ---- bots ---- */
  function objetDuBot(p) {
    const o = p.ob; if (o < 0) return; const d = distance(H, p.b.x, p.b.y, ht < H.ouv);
    if (o === O_ANNULE) { if (p.avant && p.c > p.avant.c && d > distance(H, p.avant.x, p.avant.y, ht < H.ouv) - 50) utiliser(p); }
    else if (OBJETS[o].k === 'malus') { if (Math.random() < 0.7 && adversaires(p).length) utiliser(p); }
    else if (p.arm < 0 && !(o === O_SUPER && d < 420 && !H.arene) && !(o === O_AIMANT && d > 420)) utiliser(p);
  }
  function reflechir() {
    const B = enLice().filter(p => p.bot && p.st === 0 && p.b.repos); if (!B.length) return;
    let reste = ESSAIS_PAR_TICK; const debut = ht % B.length;
    for (let i = 0; i < B.length; i++) {
      const p = B[(i + debut) % B.length]; if (!p.ia) { objetDuBot(p); if (p.st !== 0) continue; p.ia = commencer(H, p.b, botDiff, ht, effets(p, true)); if (p.ma & M_BROUILLE) p.ia.N = { ...p.ia.N, ang: p.ia.N.ang * 3 + 0.05 }; if (H.arene) p.ia.cibles = adversaires(p).filter(q => q.b.repos).map(q => ({ x: q.b.x, y: q.b.y })); }
      for (let k = Math.max(1, Math.ceil(ESSAIS_PAR_TICK / B.length)); k > 0 && reste > 0 && p.ia.n < p.ia.max; k--, reste--) essayer(H, p.b, p.ia);
      if (ht >= p.ia.quand) { const c = coup(p.ia); tirer(p, c.a, c.p, c.l); }
    }
  }
  function update() {
    fx = pend; pend = [];
    if (gameState === 'countdown') { if (++tick >= countdownUntil) { gameState = 'play'; tick = 0; } return; }
    if (gameState !== 'play') return;
    tick++;
    if (carteFin) { if (--carteFin <= 0) { if (ti + 1 < liste.length) { preparerTrou(ti + 1); fx.push({ type: 'suite', n: ti }); } else endRound(); } return; }
    ht++;
    if (finPrevue) {
      if (--finPrevue > 0) return; if (regle === ELIM) eliminer();
      if (ti + 1 >= liste.length || (nParts > 1 && equipes().size <= 1)) endRound(); else { carteFin = CARTE_TICKS; fx.push({ type: 'carte' }); } return;
    }
    reflechir(); farcesDesBots(); rouler(); if (regle === MEILLEURE) tourEquipe();
    if (ht >= limite) { if (H.arene) finArene(); else for (const p of actifs()) sortir(p, false); }
    if (!actifs().length) finPrevue = FIN_TICKS;            // on laisse voir la dernière balle tomber
  }

  function snapshot() {
    return {
      gs: gameState, count: gameState === 'countdown' ? Math.max(0, Math.ceil((countdownUntil - tick) / TICK_HZ)) : 0,
      round, winner, fx, connected: connectedCount(), botCount, bots: botCount, maxBots: maxBots(), botDiff, nteams,
      mode: gameState === 'lobby' && !validModes(Math.max(2, partCount())).includes(mode) ? 'ffa' : mode,
      ar: AR, trous: liste, ti, ht, tl: Math.max(0, Math.ceil((limite - ht) / TICK_HZ)), ph: carteFin ? 1 : finPrevue ? 2 : 0, ct: carteFin ? Math.ceil(carteFin / TICK_HZ) : 0,
      rg: gameState === 'lobby' ? formule : regle, ouv: H.ouv, bx: boites.map(q => [q.x, q.y, q.t ? 0 : 1]), pl: plots.map(q => [q[0], q[1], q[2]]),
      opt: { pc: parcoursSel, n: longueur, rg: formule, chocs: chocs ? 1 : 0, obj: objets ? 1 : 0 },
      match: match.etat(players),
      stats: gameState === 'over' ? { durationSec: Math.round(endTick / TICK_HZ), nParts, par: liste.slice(0, Math.max(1, ...players.map(p => (p.playing ? p.cs.length : 0)))).reduce((s, i) => s + TROUS[i].par, 0), solo: nParts === 1, match: match.gagne } : null,
      players: players.map(p => ({
        seat: p.seat, name: p.name, team: p.team, connected: !!p.member, playing: p.playing, alive: p.alive, bot: !!p.bot,
        x: r1(p.b.x), y: r1(p.b.y), z: r1(p.b.z || 0), st: p.st, f: p.fantome ? 1 : 0, c: p.c, cs: p.cs.slice(), tot: p.total, pts: p.pts, hio: p.hio, bir: p.birdies, ko: p.ko, score: p.score, place: p.place, elimTick: p.elimTick,
        out: p.out ? 1 : 0, ob: p.ob, arm: p.arm, ma: p.ma, ve: p.ma & M_VENT && p.ven ? r1(Math.atan2(p.ven[1], p.ven[0])) : 0, fa: p.fa.slice(), ai: p.aide ? 1 : 0, can: p.b.can | 0,
      })),
    };
  }

  /* ---- contrat plateforme ---- */
  function repriseSiegeBot(p) { raz(p); p.place = 0; p.score = 0; }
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
  function quitter(p) { p.alive = false; p.elimTick = tick; p.st = 2; p.ia = null; p.ob = -1; p.fa = [0, 0]; deaths++; pend.push({ type: 'part', x: r1(p.b.x), y: r1(p.b.y), seat: p.seat }); }
  const seulReste = () => nParts > 1 && gameState === 'play' && equipes().size <= 1;
  // un départ peut finir le trou en cours : arène où il ne reste qu'un camp au sec
  const apresDepart = () => { if (seulReste()) endRound(); else if (H.arene && enJeu() && new Set(actifs().map(p => p.team)).size <= 1) finArene(); };
  function onLeave(member) {
    const seat = seatOf(member); if (seat < 0) return; const p = players[seat]; p.member = null;
    if (enPartie()) { if (p.alive) quitter(p); if (connectedCount() === 0) fullReset(); else apresDepart(); }
    else if (connectedCount() === 0) fullReset();
  }
  function onRename(member) { const s = seatOf(member); if (s >= 0) players[s].name = member.name || ''; }
  function onMessage(member, m) {
    if (!m || typeof m !== 'object') return;
    const seat = seatOf(member), p = seat >= 0 ? players[seat] : null;
    if (m.t === 'tir') { if (p && !p.bot && gameState === 'play' && finite(m.a) && finite(m.p) && m.p > 0) tirer(p, Math.atan2(Math.sin(m.a), Math.cos(m.a)), Math.max(0.03, Math.min(1, m.p)), !!m.l); }
    else if (m.t === 'objet') { if (p && !p.bot) utiliser(p); }                                  // 🎁 : utilise l'objet en réserve
    else if (m.t === 'farce') { if (p && !p.bot && (m.k === 0 || m.k === 1) && finite(m.x) && finite(m.y)) farce(p, m.k, m.x, m.y); }
    else if (m.t === 'start') startGame();
    else if (m.t === 'pause') { if (gameState === 'play') gameState = 'paused'; else if (gameState === 'paused') gameState = 'play'; }
    else if (m.t === 'abort') backToLobby();
    else if (m.t === 'mode') { if (editable()) { const v = validModes(partCount()); mode = v[(v.indexOf(mode) + 1) % v.length] || 'ffa'; if (mode === 'ffa' && formule === MEILLEURE) formule = 0; } }
    else if (m.t === 'bots') { if (editable()) { const mx = maxBots(); botCount = mx <= 0 ? 0 : (botCount + 1) % (mx + 1); } }
    else if (m.t === 'botdiff') { if (editable()) botDiff = (botDiff + 1) % 3; }
    else if (m.t === 'circuit') { if (editable()) parcoursSel = (parcoursSel + 1) % (PARCOURS.length + 2); }   // hasard → 6 décors → grand mélange
    else if (m.t === 'laps') { if (editable()) longueur = LONGUEURS[(LONGUEURS.indexOf(longueur) + 1) % LONGUEURS.length]; }
    else if (m.t === 'formule') { if (editable()) { if (formule === MEILLEURE) mode = modeAvant; formule = (formule + 1) % REGLES.length; if (formule === MEILLEURE) modeAvant = mode; if (formule === MEILLEURE) { const v = validModes(partCount()); if (v.length < 2) formule = 0; else if (!v.includes(mode) || mode === 'ffa') mode = v[1]; } } }   // « meilleure balle » : seulement si des équipes sont possibles
    else if (m.t === 'bonus') { if (editable()) chocs = !chocs; }
    else if (m.t === 'item') { if (editable()) objets = !objets; }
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
    if (p.alive) quitter(p); apresDepart();
  }
  return { onJoin, onLeave, onRename, onMessage, onKick, onAbsent, sansRegles: () => formule === BATAILLE ? ['petit'] : [], tick: tick_, isIdle: editable };
}
export default { meta: { id: GID, name: 'Mini-golf', min: 1, max: 10, tickHz: TICK_HZ, desc: 'Tout le monde putte en même temps : 36 trous, lobs, canons, objets et farces — cinq règles, de la course à la bataille' }, create: createGolf };
