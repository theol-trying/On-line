// Jeu MICRO MACHINES — course de voitures-jouets vue de dessus, sur des tables et des circuits miniatures. 1 à 10 joueurs.
// Deux formules : COURSE (1, 3 ou 5 tours ; places à l'arrivée ; 12 s après le premier, les autres sont classés à leur
// progression) et ÉLIMINATION (le « head to head » des Micro Machines : une fenêtre commune suit le meneur et rétrécit ;
// qui en sort est éliminé, le dernier dans le cadre gagne). FFA ou équipes. Géométrie partagée : public/games/micro/shared.js.
//
// Physique à 30 Hz : moteur, frein / marche arrière, adhérence latérale selon la surface (le lait et l'encre font
// glisser), chocs entre voitures (on se bouscule, on se fait tourner), murs et obstacles, CHUTE quand on quitte la table
// (ou dans une poche du billard) → réapparition à la dernière porte de contrôle franchie, fantôme 1,2 s.
// Les tours se comptent par portes de contrôle franchies DANS L'ORDRE : couper à travers la table ne fait rien gagner.
import { TICK_HZ, CAR_R, CAR_L, CAR_W, FALL_T, GHOST_T, LAPS, FORMULES, ELIM_HW0, ELIM_HW1, CIRCUITS, BUMPERS, ZONE_GLISSE, ZONE_FREIN, cleRecord, circuitParId, proche, surTable, dansTrou, zoneA, grilleDepart, mobile } from '../../public/games/micro/shared.js';
import { board, pushHistory, save, markDirty, reset, bumpDaily } from '../../leaderboard.js';
import { classerManche } from '../fin-manche.js';
import { tailleRegle } from '../../public/regles.js';
import { creerMatch } from '../match.js';
import '../../public/games/micro/circuits/index.js';   // enregistre les 12 définitions (le navigateur, lui, ne charge que le circuit joué)

const GID = 'micro';
// mode triche du game master (clé admin, réglage du menu ; posé par le hub, jamais par le jeu) — 05/11
const triche = p => !!(p && p.member && p.member.triche);
const MAX_SEATS = 10;
const COUNTDOWN_TICKS = 3 * TICK_HZ;                     // feux de départ : rouge, rouge, rouge… vert
// moteur (u/tick, u/tick²) : vitesse de pointe, accélération, frein, marche arrière ; virage : rad/tick à pleine vitesse
const VMAX = 11.5, ACC = 0.42, BRAKE = 0.8, REV = 0.32, VREV = 4.2, TURN = 0.105, TURN_V = 3.2, COAST = 0.986;
// surfaces : plafond de vitesse (× VMAX), accélération, adhérence latérale (part du glissement effacée par tick), traînée
const SURF = [
  { vmax: 1, acc: 1, grip: 0.36, drag: 0.012 },          // 0 piste
  { vmax: 0.6, acc: 0.75, grip: 0.3, drag: 0.04 },       // 1 hors piste (table, feutre, moquette, cahier)
  { vmax: 1, acc: 0.75, grip: 0.14, drag: 0.006 },       // 2 glisse (lait, encre, huile) — 29/10 : 0,035 → 0,14, on garde la main (trop punitif)
  { vmax: 0.45, acc: 0.6, grip: 0.42, drag: 0.08 },      // 3 freine (sucre, gomme, craie)
];
// zones : glisse (surface 2) ou freine (surface 3) — listes de shared.js, complétées par chaque circuit (zonesPhysiques)
const surfZone = k => Object.hasOwn(ZONE_GLISSE, k) ? 2 : Object.hasOwn(ZONE_FREIN, k) ? 3 : 1;
const SENS = ['normal', 'inverse', 'hasard'];          // sens de course (« hasard » : tiré à chaque manche)
// GRAND PRIX (02/11) : plusieurs courses d'affilée, une par circuit (tous différents, tirés au sort ; le circuit choisi,
// s'il y en a un, ouvre la série). Points selon la place à chaque course ; le total décide du vainqueur (équipes : somme
// de leurs pilotes ; à égalité, le plus de victoires). Exclusif avec le match « premier à N » de games/match.js.
const GP_COURSES = [0, 3, 5, -1];                       // 0 = course simple ; sinon nombre de courses (-1 = tous les circuits)
const GP_POINTS = [15, 12, 10, 8, 6, 5, 4, 3, 2, 1];    // points de la 1re à la 10e place
const MOB_E = 0.3, MOB_KICK = 0.8, MOB_SLIP = 0.6;       // obstacles mobiles : rebond mou + petite poussée (ils ne s'arrêtent pas pour vous)
const HIT_GRACE = 75;                                    // 2,5 s après un choc violent, revenir « plus loin » sur la piste n'est pas un raccourci
// FLÈCHES TURBO des circuits (H.boostAt) — 03/11 : l'ancien à-coup (+42 % d'un coup, retombé en 0,3 s : ~3 % de distance gagnée
// sur 3 s) ne valait pas le détour. Désormais une vraie fenêtre de turbo. ── RÉGLAGES (tout se règle ici) ──
const FLECHE = {
  boost: 0.4,       // +40 % de vitesse de pointe pendant la fenêtre (bots compris)
  duree: 1.5,       // durée de la fenêtre (s) ; une nouvelle flèche la relance
  reprise: 2,       // accélération ×2 pendant la fenêtre
  elan: 0.5,        // à l'entrée sur la flèche, la vitesse comble d'un coup cette part de l'écart avec le nouveau plafond
  repos: 0.8,       // délai avant qu'une flèche puisse se redéclencher pour la même voiture (s)
};
const FL_T = Math.round(FLECHE.duree * TICK_HZ), FL_V = 1 + FLECHE.boost, BOOST_CD = Math.round(FLECHE.repos * TICK_HZ);
// ASPIRATION (03/11) : rouler dans le sillage d'une voiture remplit une jauge ; pleine, elle donne un gros coup de boost pour la
// doubler et prendre un peu d'avance. Lancée au-dessus de la vitesse normale, la voiture DÉCROCHE si l'on braque trop fort trop
// longtemps (glisse + embardée) : le boost se prend en ligne droite. Hors du sillage la jauge redescend doucement.
// ── RÉGLAGES (tout se règle ici ; le client et l'aide n'affichent aucun de ces chiffres) ──
const ASPI = {
  boost: 0.5,       // +50 % de vitesse de pointe pendant le boost (bots compris)
  duree: 2.5,       // durée du boost (s)
  reprise: 2,       // accélération ×2 pendant le boost, pour atteindre vite la nouvelle vitesse
  charge: 3,        // temps passé dans le sillage pour déclencher le boost (s)
  repos: 2,         // après un boost, temps sans pouvoir recharger (s)
  braquage: 0.75,   // part du braquage maximal au-delà de laquelle, pendant le boost et au-dessus de la vitesse normale…
  braquageT: 4,     // …la voiture décroche si on la tient au moins ce nombre de ticks (un petit coup de volant passe)
  embardee: 0.07,   // rotation donnée au décrochage (rad/tick, s'amortit)
  glisse: 14,       // ticks d'adhérence perdue au décrochage
  distance: 260,    // le sillage : moins de 260 u derrière la voiture de devant…
  cone: 0.72,       // …dans son axe (cos 44°) et dans le même sens…
  vmin: 0.45,       // …à plus de 45 % de la vitesse de pointe
};
const ASP_T = Math.round(ASPI.duree * TICK_HZ), ASP_CHARGE = Math.round(ASPI.charge * TICK_HZ), ASP_CD = Math.round(ASPI.repos * TICK_HZ), ASP_V = 1 + ASPI.boost;
// Murs (29/10, jugés trop punitifs) : rebond moitié moins fort, la voiture glisse le long du mur au lieu d'y freiner, et le
// contact ne la fait presque plus tourner ni décrocher. Mesuré (banc d'essai, mur abordé à 45° à pleine vitesse) : renvoi vers
// l'extérieur 39° → 2°, retard sur 2 s 100 u → 49 u.
const REST = { bande: 0.35, plinthe: 0.2, rail: 0.12 };  // rebond des murs (défaut E_MUR) : les bandes du billard renvoient plus
const E_MUR = 0.15, E_ROC = 0.2, SLIP_MUR = 0.3, ROT_MUR = 0.35, FROT_MUR = 0.03;
const GRACE_S = 12;                                      // Course : temps laissé aux autres après le premier à l'arrivée
const ELIM_SHRINK_S = 60, ELIM_OUT = 6;                  // Élimination : la fenêtre rétrécit en 1 min, puis encore (mort subite) ; 0,2 s dehors = éliminé
const ELIM_HW2 = 170, ELIM_CAP_S = 150;                  // demi-côté au bout de 2 min (mort subite) ; filet : 2 min 30, le meneur gagne
const BUMP_CREDIT = 3 * TICK_HZ;                         // une chute dans les 3 s qui suivent un choc est créditée au cogneur
// ANTI-RACCOURCI. A : la voiture revient sur la piste AU-DELÀ de la porte suivante sans l'avoir franchie ; si elle a roulé
// moins de CUT_A de la distance de piste correspondante, c'est un raccourci → retour à la dernière porte franchie (comme une
// chute). Sinon (grand détour, voiture poussée au large) les portes sautées sont créditées sans pénalité.
// B : porte franchie après plus de CUT_OFF de l'intervalle roulé loin hors piste (> CUT_MARGE u du bord) ET un trajet plus
// court que CUT_B × l'espacement : la corde a été coupée par la table → vitesse plafonnée à PEN_V pendant PEN_T.
const CUT_A = 0.72, CUT_B = 0.75, CUT_OFF = 0.5, CUT_MARGE = 20, PEN_T = 36, PEN_V = 0.45, CUT_FALL = 18;
const BUMPER_KICK = 5.5;                                 // bumper de flipper : coup de pied (u/tick) en plus du rebond
// IA : vitesse de pointe, marge en virage, regard (u), bruit de volant, part de la ligne idéale, erreur (proba. par tick)
const MMDIFF = [
  { v: 0.8, lat: 0.78, look: 52, noise: 0.22, line: 0.45, err: 0.004 },
  { v: 0.9, lat: 0.9, look: 60, noise: 0.07, line: 0.8, err: 0.0012 },
  { v: 0.985, lat: 0.99, look: 66, noise: 0, line: 1, err: 0 },
];
const TEAM_COUNT = { ffa: 0, '2v2': 2, '2v2v2': 3, '3v3': 2, '4v4': 2, '2v2v2v2': 4, '3v3v3': 3, '5v5': 2, '2v2v2v2v2': 5 };
const numTeamsFor = (m, N) => (m === 'ffa' ? N : TEAM_COUNT[m]);
function validModes(N) {                                 // mêmes équipes que la Patate chaude (selon l'effectif EXACT)
  const v = ['ffa'];
  if (N === 4) v.push('2v2');
  if (N === 6) v.push('2v2v2', '3v3');
  if (N === 8) v.push('4v4', '2v2v2v2');
  if (N === 9) v.push('3v3v3');
  if (N === 10) v.push('5v5', '2v2v2v2v2');
  return v;
}
const r1 = v => Math.round(v * 10) / 10;
const r2 = v => Math.round(v * 100) / 100;
const finite = v => typeof v === 'number' && Number.isFinite(v);
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export function createMicro(room) {
  let players, gameState, tick, round, countdownUntil, winner, fx, pend, mode, nteams, nParts, endTick, botCount, botDiff;
  let circuit, C, laps, formule, finCount, finDeadline, leader, leadT, cam, lastBest;
  let circChoix = 'hasard', sensChoix = 'hasard', inverse = false;   // choix du game master (« hasard » par défaut pour les deux, 05/11) / circuit et sens joués
  let sac = [], dernier = '';                            // « Hasard » : circuits pas encore tirés (tous passent avant qu'un revienne) ; dernier circuit couru
  let gpChoix = 0, gpSeq = [], gpFait = 0, gpGagnants = [];   // Grand Prix : réglage, circuits de la série, courses courues, sièges vainqueurs
  const MOBP = [];                                       // positions des obstacles mobiles au tick courant
  let seatByMid = {}, clk = 0;                          // clk : horloge continue (le tick repart de 0 au départ)

  /* ---------- classement durable ---------- */
  function lbEntry(name) {
    const b = board(GID);
    return (Object.hasOwn(b, name) && b[name]) || (b[name] = { name, games: 0, wins: 0, podiums: 0, kos: 0, falls: 0, bestLap: 0, bl: {} });
  }
  function recordRound() {
    for (const p of players) {
      if (!p.playing || !p.name || p.bot) continue;            // les bots n'entrent pas au classement
      const e = lbEntry(p.name);
      e.games++;
      const win = winner >= 0 && p.place === 1;
      if (win) e.wins++;
      if (nParts >= 2 && p.place >= 1 && p.place <= 3) e.podiums = (e.podiums || 0) + 1;
      e.kos = (e.kos || 0) + p.kos; e.falls = (e.falls || 0) + p.falls;
      if (p.best > 0 && surp !== 'bonus' && surp !== 'glace') {                                        // meilleur tour : global et par circuit (secondes)
        const s = r2(p.best / TICK_HZ);
        if (!e.bestLap || s < e.bestLap) e.bestLap = s;
        if (!e.bl || typeof e.bl !== 'object') e.bl = {};
        const cr = cleRecord(circuit);                       // record rangé par version du tracé (circuits refaits le 02/11)
        if (!Object.hasOwn(e.bl, cr) || !(e.bl[cr] > 0) || s < e.bl[cr]) e.bl[cr] = s;
      }
      bumpDaily(p.name, { win, kills: p.kos, game: GID });     // classement du jour (tous jeux)
    }
    const champ = winner >= 0 ? players.find(p => p.playing && p.team === winner) : null;
    pushHistory(GID, { when: Date.now(), mode: formule + (nteams < nParts ? ' · ' + mode : ''), preset: circuit,
      winner: champ ? (nteams < nParts ? 'Équipe ' + 'ABCDE'[winner] : (champ.name || ('P' + (champ.seat + 1)))) : 'Égalité',
      durationSec: Math.round(endTick / TICK_HZ), nParts });
    save(); markDirty(GID);
  }

  function makePlayers() {
    return Array.from({ length: MAX_SEATS }, (_, seat) => ({
      seat, member: null, mid: null, name: '', team: 0, alive: false, playing: false, bot: false,
      x: 0, y: 0, a: 0, vx: 0, vy: 0, px: 0, py: 0, steer: 0, thr: 0, si: 0,
      inp: { up: false, down: false, left: false, right: false }, ana: null,
      pg: 0, lap: 0, lapStart: 0, best: 0, last: 0, fin: 0, ftick: 0, pos: 0,
      fall: 0, fallHole: 0, ghost: 0, outT: 0, wrong: false, surf: 0, drift: 0, boostCd: 0, inZone: null, bumpFx: 0, honkT: -1e9,
      bumpBy: -1, bumpT: -1e9, bumps: 0, kos: 0, falls: 0,
      lane: 0, forme: 1, stuck: 0, rev: 0, errT: 0, noiseT: 0, noise: 0,
      gLen: 0, gOff: 0, dTrack: 0, penT: 0, cuts: 0, w: 0, slip: 0, hitT: -1e9, fallGate: -1,
      item: -1, iu: 0, itemT: 0, tbT: 0, shT: 0, slowT: 0, slowV: 1, oilIn: 0, pouce: 1, useReq: false, aspC: 0, aspB: 0, aspCd: 0, aspBr: 0, flT: 0, phT: 0, encT: 0, juT: 0, grap: -1, grapT: 0,
      rs: 0, place: 0, elimTick: -1, score: 0, gpPts: 0, gpDer: 0, gpWins: 0,
    }));
  }
  const match = creerMatch();
  function setCircuit(id, inv) { circuit = id; inverse = !!inv; C = circuitParId(id, inverse); MOBP.length = 0; for (const m of C.mobs) MOBP.push(mobile(m, 0, {})); }
  function melange(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  const sensDe = () => (sensChoix === 'hasard' ? Math.random() < 0.5 : sensChoix === 'inverse');
  // circuit et sens de la manche : le choix du game master, ou un tirage quand il a choisi « 🎲 Hasard » (jamais deux fois de suite)
  function tirerCircuit() {
    let id = circChoix;
    if (circChoix === 'hasard') { remplirSac(); id = sac.shift(); }
    dernier = id;
    remplirSac();
    setCircuit(id, sensDe());
  }
  // le sac n'est jamais vide : son premier circuit (le prochain tirage) est annoncé aux clients (nx) pour qu'ils le préchargent
  function remplirSac() { if (!sac.length) { sac = melange(CIRCUITS.map(c => c.id)); if (sac.length > 1 && sac[0] === dernier) sac.push(sac.shift()); } }
  const prochain = () => (gpChoix ? (gpEnCours() ? gpSeq[gpFait] : '') : circChoix === 'hasard' ? sac[0] || '' : circChoix);
  /* ---------- Grand Prix ---------- */
  const gpTotal = () => Math.min(CIRCUITS.length, gpChoix < 0 ? CIRCUITS.length : gpChoix);
  const gpEnCours = () => gpChoix !== 0 && gpSeq.length > 0 && gpFait < gpSeq.length;
  function gpAnnuler() { gpSeq = []; gpFait = 0; gpGagnants = []; for (const p of players) { p.gpPts = 0; p.gpDer = 0; p.gpWins = 0; } }
  function gpNouveau() {                                 // nouvelle série : circuits tous différents, le circuit choisi en premier
    gpAnnuler();
    const ids = melange(CIRCUITS.map(c => c.id).filter(id => id !== circChoix));
    if (circChoix !== 'hasard') ids.unshift(circChoix);
    gpSeq = ids.slice(0, gpTotal());
  }
  function gpPoints(ps) {                                // fin d'une course du Grand Prix : points de la place, puis vainqueur après la dernière
    for (const p of ps) { p.gpDer = p.place >= 1 ? (GP_POINTS[p.place - 1] || 0) : 0; p.gpPts += p.gpDer; if (p.place === 1) p.gpWins++; }
    gpFait++;
    if (gpFait < gpSeq.length) return;
    const ins = players.filter(p => p.playing || p.gpPts > 0);
    if (nteams < nParts) {                               // équipes (celles de la dernière course) : somme des points de leurs pilotes
      const tot = {}, vic = {};
      for (const p of ins) if (p.playing) { tot[p.team] = (tot[p.team] || 0) + p.gpPts; vic[p.team] = (vic[p.team] || 0) + p.gpWins; }
      const eq = Object.keys(tot).map(Number).sort((a, b) => tot[b] - tot[a] || vic[b] - vic[a]);
      const nul = eq.length > 1 && tot[eq[0]] === tot[eq[1]] && vic[eq[0]] === vic[eq[1]];
      gpGagnants = eq.length && !nul ? ins.filter(p => p.playing && p.team === eq[0]).map(p => p.seat) : [];
    } else {
      const tri = ins.slice().sort((a, b) => b.gpPts - a.gpPts || b.gpWins - a.gpWins);
      const nul = tri.length > 1 && tri[0].gpPts === tri[1].gpPts && tri[0].gpWins === tri[1].gpWins;
      gpGagnants = tri.length && !nul ? [tri[0].seat] : [];
    }
  }
  function fullReset() {
    match.reinit();
    players = makePlayers();
    gameState = 'lobby'; tick = 0; round = 0; winner = null; fx = []; pend = [];
    mode = 'ffa'; nteams = 0; nParts = 0; endTick = 0; botCount = 0; botDiff = 1; seatByMid = {};
    circChoix = 'hasard'; sensChoix = 'hasard'; setCircuit(CIRCUITS[0].id, false); laps = 3; formule = 'course';
    sac = []; dernier = ''; remplirSac(); gpChoix = 0; gpSeq = []; gpFait = 0; gpGagnants = [];
    finCount = 0; finDeadline = 0; leader = -1; leadT = -1e9; cam = null; lastBest = null;
  }

  const connectedCount = () => players.filter(p => p.member).length;
  const maxBots = () => MAX_SEATS - connectedCount();
  const partCount = () => Math.min(connectedCount() + botCount, MAX_SEATS);
  const canStart = () => connectedCount() >= 1 && partCount() >= 1;
  const editable = () => gameState === 'lobby' || gameState === 'over';
  const seatOf = member => { for (const p of players) if (p.member === member) return p.seat; return -1; };
  const aliveTeams = () => new Set(players.filter(p => p.alive).map(p => p.team));
  const K = () => C.gates.length;
  const timeCap = () => (formule === 'elim' ? ELIM_CAP_S : 30 + 75 * laps) * TICK_HZ;

  /* ---------- départ ---------- */
  function startGame() {
    if (!editable() || !canStart()) return;
    surp = room.regle || '';                           // règle surprise de cette manche (public/regles.js)
    for (const p of players) { p.playing = false; p.bot = false; p.alive = false; }
    if (botCount > maxBots()) botCount = maxBots();
    const parts = players.filter(p => p.member);
    let bots = botCount;
    for (const p of players) { if (bots <= 0) break; if (!p.member) { p.bot = true; parts.push(p); bots--; } }
    parts.forEach((p, i) => { if (p.bot) p.name = '🤖 Bot ' + (i + 1); });
    if (!parts.length) return;
    match.debutManche(players);
    if (gpChoix) { if (!gpEnCours()) gpNouveau(); setCircuit(gpSeq[gpFait], sensDe()); }   // Grand Prix : la course suivante de la série
    else tirerCircuit();                               // « Hasard » : un nouveau circuit / sens à chaque manche
    const N = parts.length;
    if (!validModes(N).includes(mode)) mode = 'ffa';
    nteams = numTeamsFor(mode, N);
    // grille : ordre tiré au sort à chaque manche (personne n'est toujours en pole)
    const ordre = parts.slice();
    for (let i = ordre.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = ordre[i]; ordre[i] = ordre[j]; ordre[j] = t; }
    const g = grilleDepart(C, N);
    parts.forEach((p, i) => { p.playing = true; p.team = i % nteams; });
    ordre.forEach((p, k) => {
      const s = g[k];
      Object.assign(p, { x: s.x, y: s.y, px: s.x, py: s.y, a: s.a, vx: 0, vy: 0, steer: 0, thr: 0, si: s.i, ana: null,
        pg: 0, lap: 0, lapStart: 0, best: 0, last: 0, fin: 0, ftick: 0, pos: k + 1, fall: 0, fallHole: 0, ghost: 0, outT: 0,
        wrong: false, surf: 0, drift: 0, boostCd: 0, inZone: null, bumpFx: 0, bumpBy: -1, bumpT: -1e9, bumps: 0, kos: 0, falls: 0,
        lane: ((k * 37) % 9 - 4) / 4 * 0.22, forme: 1 + (Math.random() * 2 - 1) * 0.022, stuck: 0, rev: 0, errT: 0, noiseT: 0, noise: 0, rs: 0, place: 0, elimTick: -1, alive: true, gLen: 0, gOff: 0, dTrack: 0, penT: 0, cuts: 0, w: 0, slip: 0, hitT: -1e9, fallGate: -1,
        item: -1, iu: 0, itemT: 0, tbT: 0, shT: 0, slowT: 0, slowV: 1, oilIn: 0, pouce: 1, useReq: false, aspC: 0, aspB: 0, aspCd: 0, aspBr: 0, flT: 0, phT: 0, encT: 0, juT: 0, grap: -1, grapT: 0 });
      p.inp = { up: false, down: false, left: false, right: false };
    });
    nParts = N; endTick = 0; winner = null; finCount = 0; finDeadline = 0; leader = -1; leadT = -1e9; lastBest = null;
    boxT = C.boxes.map(() => 0); flaques = []; boules = []; toupies = []; bombes = []; petards = [];
    cam = formule === 'elim' ? { x: g.reduce((s, q) => s + q.x, 0) / N, y: g.reduce((s, q) => s + q.y, 0) / N, hw: ELIM_HW0 } : null;
    round++; tick = 0; countdownUntil = COUNTDOWN_TICKS; gameState = 'countdown';
  }
  function backToLobby() {            // abandon : retour au lobby en pleine partie
    if (gameState !== 'play' && gameState !== 'countdown' && gameState !== 'paused') return;
    gameState = 'lobby'; winner = null; fx = []; pend = []; cam = null; flaques = []; boules = []; toupies = []; bombes = []; petards = [];
    gpAnnuler();                                         // abandon en pleine course : le Grand Prix repart de zéro
    for (const p of players) { p.playing = false; p.alive = false; p.vx = 0; p.vy = 0; }
  }

  /* ---------- progression, classement en direct ---------- */
  function progress(p) {                                 // portes franchies + fraction vers la suivante (classement en direct)
    if (p.fin) return 1e6 - p.fin * 1000;
    const k = K(), ng = p.pg % k, gA = C.gates[(ng - 1 + k) % k].i, gB = C.gates[ng].i, n = C.n;
    const span = ((gB - gA) % n + n) % n || n, at = ((p.si - gA) % n + n) % n;
    const fr = at <= span ? clamp(at / span, 0, 0.99) : 0;
    return p.pg + (p.pg > 0 ? fr : 0);
  }
  function majPositions() {
    const ps = players.filter(p => p.playing);
    for (const p of ps) p.rs = progress(p);
    ps.sort((a, b) => (b.alive - a.alive) * (formule === 'elim' ? 1 : 0) || b.rs - a.rs || a.seat - b.seat);
    ps.forEach((p, i) => { p.pos = i + 1; });
    const top = ps.find(p => p.alive);
    if (top && top.seat !== leader) {
      const prev = leader; leader = top.seat;
      if (prev >= 0 && gameState === 'play' && tick - leadT > TICK_HZ && tick > 2 * TICK_HZ) { leadT = tick; fx.push({ type: 'lead', seat: leader }); }
    }
  }

  /* ---------- fin de manche ---------- */
  function endRound() {
    gameState = 'over'; endTick = tick; flaques = []; boules = []; toupies = []; bombes = []; petards = [];
    majPositions();
    const ps = players.filter(p => p.playing);
    if (formule === 'elim') {
      const s = aliveTeams();
      if (s.size === 1) winner = [...s][0];
      else if (s.size > 1) { const top = ps.filter(p => p.alive).sort((a, b) => b.rs - a.rs); winner = top.length && (top.length < 2 || top[0].rs - top[1].rs > 0.01) ? top[0].team : -1; }
      else winner = -1;
      for (const p of ps) p.rs = p.alive ? progress(p) + 1 : 0;   // en vie d'abord (par progression), puis éliminés (par ordre de sortie)
    } else {
      const sorted = ps.slice().sort((a, b) => b.rs - a.rs || a.seat - b.seat);
      if (nteams < nParts) {                             // équipes : points de place (N, N-1, …) cumulés ; à égalité, la meilleure voiture
        const pts = {}, best = {};
        sorted.forEach((p, i) => { pts[p.team] = (pts[p.team] || 0) + (nParts - i); if (!(p.team in best)) best[p.team] = i; });
        const teams = Object.keys(pts).map(Number).sort((a, b) => pts[b] - pts[a] || best[a] - best[b]);
        const egal = teams.length > 1 && pts[teams[0]] === pts[teams[1]] && best[teams[0]] === best[teams[1]];
        winner = teams.length && !egal && sorted[0].rs > 0 ? teams[0] : -1;
      } else if (sorted.length && (sorted[0].fin || (sorted.length === 1 ? false : sorted[0].rs - sorted[1].rs > 0.01))) winner = sorted[0].team;
      else winner = sorted.length === 1 && sorted[0].fin ? sorted[0].team : -1;
    }
    if (winner >= 0) players.forEach(p => { if (p.playing && p.team === winner) p.score++; });
    match.apresManche(players, winner);
    classerManche(players, winner, { score: p => p.rs });   // places : une seule vérité, commune aux jeux (games/fin-manche.js)
    if (gpEnCours()) gpPoints(ps);
    recordRound();
  }

  /* ---------- pilotage ---------- */
  function humanControl(p) {
    if (p.ana) {                                         // joystick analogique : CAP ABSOLU — la voiture tourne vers le stick
      const want = Math.atan2(p.ana.y, p.ana.x), m = Math.min(1, Math.hypot(p.ana.x, p.ana.y));
      let d = wrapA(want - p.a);
      const vf = p.vx * Math.cos(p.a) + p.vy * Math.sin(p.a);
      if (Math.abs(d) > 2.45 && vf < 1.5) { p.thr = -0.8 * m; p.steer = -clamp(Math.sign(d), -1, 1); }   // vers l'arrière, presque à l'arrêt : marche arrière en braquant
      else { p.steer = clamp(d * 2.6, -1, 1); p.thr = Math.abs(d) > 1.7 ? 0.35 * m : m; }
      return;
    }
    const i = p.inp, ts = (i.right ? 1 : 0) - (i.left ? 1 : 0);
    p.thr = (i.up ? 1 : 0) - (i.down ? 1 : 0);
    p.steer += clamp(ts - p.steer, -0.34, 0.34);        // volant progressif (clavier) : pas de coup sec
  }
  function rockSur(x, y, rr) {                           // un obstacle ou un trou sous le point (IA)
    const ids = C.near(x, y);
    for (let k = 0; k < ids.length; k++) {
      const id = ids[k];
      if (id >= 10000) { const r = C.rocks[id - 10000]; if ((x - r[0]) * (x - r[0]) + (y - r[1]) * (y - r[1]) < (r[2] + rr) * (r[2] + rr)) return true; }
    }
    for (let k = 0; k < C.holes.length; k++) { const h = C.holes[k]; if (Math.hypot(x - h[0], y - h[1]) < h[2] + rr) return true; }
    for (let k = 0; k < MOBP.length; k++) { const o = MOBP[k], r = C.mobs[k].r + rr + 16; if (Math.abs(x - o.x - o.vx * 12) < r && Math.abs(y - o.y - o.vy * 12) < r) return true; }   // mobile (et là où il sera dans 0,4 s)
    return false;
  }
  function botControl(p, cruise) {
    const D = MMDIFF[botDiff] || MMDIFF[1], n = C.n, c = Math.cos(p.a), s = Math.sin(p.a);
    const vf = p.vx * c + p.vy * s, sp = Math.abs(vf);
    if (p.rev > 0) { p.rev--; p.thr = -1; p.steer = p.steer >= 0 ? 1 : -1; return; }   // dégagement en marche arrière
    const la = Math.max(3, Math.round((D.look + sp * 6) / C.step)), ti = (p.si + la) % n, mi = (p.si + (la >> 1)) % n;
    // voie : ligne idéale + écart personnel ; on cherche la voie libre la plus proche (obstacles, trous)
    let off = C.ro[ti] * D.line + p.lane * C.W;
    for (const q of players) {                            // voiture lente juste devant : on la double par le côté le plus libre
      if (q === p || !q.alive || !q.playing || q.fall || q.ghost) continue;
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
      if (d > 90 || d < 1 || (dx * c + dy * s) / d < 0.75) continue;
      const qv = q.vx * c + q.vy * s;
      if (qv > vf - 0.5) continue;
      const lat = (dx * C.nx[p.si] + dy * C.ny[p.si]);
      off += lat > 0 ? -0.45 * C.W : 0.45 * C.W;
      break;
    }
    off = clamp(off, -0.62 * C.W, 0.62 * C.W);
    const libre = o => !rockSur(C.sx[ti] + C.nx[ti] * o, C.sy[ti] + C.ny[ti] * o, CAR_R + 10) && !rockSur(C.sx[mi] + C.nx[mi] * o, C.sy[mi] + C.ny[mi] * o, CAR_R + 8);
    if (!libre(off)) {
      let best = null;
      for (let k = 1; k <= 6 && best === null; k++) for (const sg of [1, -1]) { const o = clamp(off + sg * k * 0.2 * C.W, -0.75 * C.W, 0.75 * C.W); if (libre(o)) { best = o; break; } }
      if (best !== null) off = best;
    }
    const tx = C.sx[ti] + C.nx[ti] * off, ty = C.sy[ti] + C.ny[ti] * off;
    let d = wrapA(Math.atan2(ty - p.y, tx - p.x) - p.a);
    const ta = Math.atan2(C.ty[p.si], C.tx[p.si]);
    if (Math.cos(p.a - ta) < -0.2) {                     // à contresens : demi-tour vers le sens de course…
      d = wrapA(ta - p.a);
      if (Math.abs(d) > 2.2) {                           // …du côté où il y a de la place (vers l'axe de la piste), pas contre le rail
        const rx = -Math.sin(p.a), ry = Math.cos(p.a), side = (C.sx[p.si] - p.x) * rx + (C.sy[p.si] - p.y) * ry;
        d = (side >= 0 ? 1 : -1) * Math.abs(d);
      }
    }
    if (D.noise) { if (tick >= p.noiseT) { p.noiseT = tick + 8 + Math.floor(Math.random() * 10); p.noise = (Math.random() * 2 - 1) * D.noise; } }
    if (D.err && Math.random() < D.err) p.errT = tick + 6 + Math.floor(Math.random() * 10);   // Facile / Normale : un coup de volant de trop
    p.steer = clamp(d * 3.2 + (D.noise ? p.noise : 0) + (p.errT > tick ? 0.9 : 0) + (p.encT > tick ? Math.sin(tick * 0.35 + p.seat) * 0.5 : 0), -1, 1);
    // vitesse : la plus basse des vitesses de virage à venir, compte tenu de la distance de freinage
    let vt = VMAX * (cruise ? 0.7 : D.v * p.forme * Math.max(p.aspB > tick ? ASP_V : 1, p.flT > tick ? FL_V : 1));   // aspiration / flèche turbo : en ligne droite seulement (virages ci-dessous)
    for (let k = 0; k < 32; k += 2) {
      const j = (p.si + k) % n, vc = Math.min(VMAX, 0.9 * TURN * C.rayon[j] * D.lat);
      const allow = Math.sqrt(vc * vc + 2 * BRAKE * 0.7 * k * C.step);
      if (allow < vt) vt = allow;
    }
    p.thr = sp < vt - 0.3 ? 1 : sp > vt + 0.7 ? -1 : 0.25;
    if (Math.abs(d) > 1.1 && sp > 5) p.thr = Math.min(p.thr, 0);
    // coincé (contre un mur, un bol…) : marche arrière en contre-braquant
    // (10/11) en travers de la piste, nez contre un rail après une glissade : à l'arrêt le volant ne fait rien — on recule au
    // bout de 0,4 s au lieu de 1,3 s, et une vitesse qui tremblote entre 0 et 1 ne remet plus le compteur à zéro
    const travers = Math.abs(Math.cos(p.a - ta)) < 0.5;
    if (p.thr > 0 && sp < (travers ? 1.6 : 0.7)) { if (++p.stuck > (travers ? 12 : 40)) { p.stuck = 0; p.rev = 22; p.steer = -p.steer || 1; } } else p.stuck = 0;
  }

  /* ---------- physique ---------- */
  function surfaceDe(p) {
    const z = zoneA(C, p.x, p.y);
    let sf;
    if (z && z[4] !== 'boost') sf = surfZone(z[4]);
    else {
      sf = p.dTrack <= C.W + 4 ? 0 : 1;
    }
    if (z !== p.inZone) {                                // entrée dans une zone : éclaboussure / turbo (une fois par passage)
      p.inZone = z;
      if (z && z[4] === 'boost' && p.boostCd <= tick) {   // flèche turbo : fenêtre de turbo + élan immédiat dans l'axe de la voiture
        p.boostCd = tick + BOOST_CD; p.flT = tick + FL_T;
        const c = Math.cos(p.a), s = Math.sin(p.a), vf = p.vx * c + p.vy * s, cible = VMAX * FL_V;
        if (vf > 0 && vf < cible) { const dv = (cible - vf) * FLECHE.elan; p.vx += c * dv; p.vy += s * dv; }
        fx.push({ type: 'boost', seat: p.seat });
      }
      else if (z && z[4] !== 'boost') fx.push({ type: 'splash', seat: p.seat, k: z[4], x: r1(p.x), y: r1(p.y) });
    }
    return sf;
  }
  function drive(p) {
    const S = SURF[p.surf] || SURF[0], D = MMDIFF[botDiff] || MMDIFF[1];
    // lacet d'abord (il dépend de la vitesse longitudinale actuelle), puis on décompose la vitesse dans le NOUVEAU repère :
    // la part latérale qui reste est le dérapage, amorti selon l'adhérence de la surface
    let c = Math.cos(p.a), s = Math.sin(p.a);
    const vf0 = p.vx * c + p.vy * s, k = Math.min(1, Math.abs(vf0) / TURN_V);
    if (p.aspB > tick && vf0 > VMAX * 1.05 && Math.abs(p.steer) > ASPI.braquage) {   // boost d'aspiration : un coup de volant trop brusque à cette vitesse…
      if (++p.aspBr === ASPI.braquageT) { p.slip = Math.max(p.slip, ASPI.glisse); p.w += (p.steer > 0 ? 1 : -1) * ASPI.embardee; fx.push({ type: 'decroche', seat: p.seat, x: r1(p.x), y: r1(p.y) }); }   // …et elle décroche
    } else p.aspBr = 0;
    p.a = wrapA(p.a + p.steer * TURN * k * (vf0 >= 0 ? 1 : -1) * (Math.abs(vf0) > VMAX * 0.92 ? 0.9 : 1) + p.w);   // + rotation reçue d'un choc
    p.w *= p.slip > 0 ? 0.9 : 0.8;                       // rotation reçue d'un choc : s'éteint plus vite qu'avant (29/10 : 0,93 / 0,84)
    c = Math.cos(p.a); s = Math.sin(p.a);
    let vf = p.vx * c + p.vy * s, vr = -p.vx * s + p.vy * c;
    const tb = p.tbT > tick, asp = p.aspB > tick, fl = p.flT > tick;   // turbo (bonus) / aspiration / flèche : plafond et reprise relevés (le plus fort des trois, ils ne se multiplient pas) ; escargot : plafond abaissé
    const vB = Math.max(tb ? TURBO_V : 1, asp ? ASP_V : 1, fl ? FL_V : 1), aB = Math.max(asp ? ASPI.reprise : 1, fl ? FLECHE.reprise : 1);
    const cap = VMAX * S.vmax * (p.bot && !p.fin ? D.v * p.forme : 1) * (p.penT > tick ? PEN_V : 1) * vB * (p.slowT > tick ? p.slowV : 1) * (p.pouce || 1);   // forme du jour (±2 %) : deux bots du même niveau finissent par se séparer ; pénalité de coupe
    if (p.thr > 0 || tb) { if (vf < cap) vf += ACC * S.acc * (tb ? TURBO_A : p.thr) * aB * (p.pouce || 1) * (1 - Math.max(0, vf) / cap * 0.6); }
    else if (p.thr < 0) { if (vf > 0.3) vf -= BRAKE * -p.thr; else if (vf > -VREV) vf -= REV * -p.thr; }
    else vf *= COAST;
    vf *= 1 - S.drag;
    if (vf > cap) vf -= (vf - cap) * 0.07;               // trop vite pour la surface (sucre, hors piste) : ça freine
    vr *= 1 - S.grip * (p.slip > 0 ? GRIP_CHOC : 1) * (surp === 'glace' ? 0.3 : 1);     // après un choc, les pneus décrochent : la voiture glisse où on l'a poussée
    if (p.slip > 0) p.slip--;
    p.vx = c * vf - s * vr; p.vy = s * vf + c * vr;
    p.drift = Math.abs(vr);
    p.px = p.x; p.py = p.y;
    p.x += p.vx; p.y += p.vy;
  }
  // ── CONTACTS ────────────────────────────────────────────────────────────────────────────────────────────────────
  // La voiture n'est plus un disque plus petit que son dessin : DEUX disques (avant / arrière) couvrent ses 34 × 18 u.
  // Un choc transmet une impulsion (auto-tamponneuse : rebond 0,9), un COUPLE (frappée sur l'avant ou l'arrière, la voiture
  // tourne : vitesse de rotation `w` qui s'amortit) et une PERTE D'ADHÉRENCE (`slip`) proportionnelle à la violence du choc :
  // pendant ce temps les pneus ne « mangent » plus la poussée latérale — la voiture glisse là où on l'a envoyée (jusqu'au
  // bord de la table). Avant, l'adhérence effaçait la poussée en quelques ticks : « on touche, il ne se passe rien ».
  const CC_OFF = CAR_L * 0.25, CC_R = CAR_W * 0.5, INERTIE = (CAR_L * CAR_L + CAR_W * CAR_W) / 12;
  // 29/10 (jugés trop punitifs) : choc latéral à 10 u/tick sur une voiture à 8 — déport 244 u → ~55 u, rotation 177° → 16°,
  // retard sur 2 s 355 u → ~100 u. On se bouscule toujours, on ne se fait plus retourner ni éjecter de la table.
  const E_CAR = 0.6, ROT_K = 0.3, W_MAX = 0.16, SLIP_K = 1.8, SLIP_MAX = 18, RAM_K = 0.1, GRIP_CHOC = 0.3;
  const CA = [[0, 0], [0, 0]], CB = [[0, 0], [0, 0]];   // centres des disques (réutilisés : aucune allocation par tick)
  function disques(p, out) {
    const c = Math.cos(p.a), s = Math.sin(p.a);
    out[0][0] = p.x + c * CC_OFF; out[0][1] = p.y + s * CC_OFF; out[1][0] = p.x - c * CC_OFF; out[1][1] = p.y - s * CC_OFF;
    return out;
  }
  // impulsion j (u/tick, déjà par unité de masse) appliquée au point (cx, cy) le long de (nx, ny) : vitesse, rotation, glisse
  function impulsion(p, cx, cy, nx, ny, j, slipK, rot) {
    p.vx += nx * j; p.vy += ny * j;
    const rx = cx - p.x, ry = cy - p.y;
    p.w = clamp(p.w + clamp((rx * ny - ry * nx) * j / INERTIE * ROT_K * (rot == null ? 1 : rot), -W_MAX, W_MAX), -W_MAX, W_MAX);
    const sl = Math.min(SLIP_MAX, Math.round(Math.abs(j) * slipK));
    if (sl > p.slip) p.slip = sl;
    if (Math.abs(j) > 2.5) p.hitT = tick;             // choc violent : voir porteSautee (seuil abaissé avec les chocs plus doux)
  }
  // obstacle fixe (mur, objet, bumper) : chaque disque de la voiture est repoussé ; rebond `e`, frottement, petit couple
  function pousser(p, cx, cy, nx, ny, pen, e, kick) {
    p.x += nx * pen; p.y += ny * pen;
    const vn = p.vx * nx + p.vy * ny;
    if (vn < 0 || kick) {
      const j = (vn < 0 ? -(1 + e) * vn : 0) + (kick || 0);
      impulsion(p, cx, cy, nx, ny, j, kick ? 2.4 : SLIP_MUR, kick ? 1 : ROT_MUR);
      const tx = -ny, ty = nx, vt = p.vx * tx + p.vy * ty; p.vx -= vt * FROT_MUR * tx; p.vy -= vt * FROT_MUR * ty;
      if ((j > 1.9 || kick) && tick >= p.bumpFx) { p.bumpFx = tick + 5; fx.push({ type: 'bump', a: p.seat, b: -1, x: r1(cx - nx * CC_R), y: r1(cy - ny * CC_R), i: r2(Math.min(1, j / 9)), k: kick ? 1 : 0 }); }
    }
  }
  function murs(p) {
    disques(p, CA);
    for (let d = 0; d < 2; d++) {
      const px = CA[d][0], py = CA[d][1], ids = C.near(px, py);
      for (let k = 0; k < ids.length; k++) {
        const id = ids[k];
        if (id >= 10000) {
          if (p.juT > tick) continue;                    // ressort : par-dessus les obstacles ronds
          const r = C.rocks[id - 10000], dx = px - r[0], dy = py - r[1], dd = Math.hypot(dx, dy), rr = r[2] + CC_R;
          if (dd < rr && dd > 1e-6) {
            const bump = Object.hasOwn(BUMPERS, r[3]);     // bumper (punaise, pion, tampon…) : il RENVOIE (coup de pied en plus du rebond)
            pousser(p, px - dx / dd * CC_R, py - dy / dd * CC_R, dx / dd, dy / dd, rr - dd, bump ? 0.6 : E_ROC, bump ? BUMPER_KICK : 0);
            disques(p, CA);
          }
        } else {
          const w = C.walls[id], ex = w[2] - w[0], ey = w[3] - w[1], l2 = ex * ex + ey * ey || 1;
          const u = clamp(((px - w[0]) * ex + (py - w[1]) * ey) / l2, 0, 1), qx = w[0] + ex * u, qy = w[1] + ey * u;
          const dx = px - qx, dy = py - qy, dd = Math.hypot(dx, dy), rr = w[4] + CC_R;
          if (dd < rr && dd > 1e-6) { pousser(p, qx + dx / dd * w[4], qy + dy / dd * w[4], dx / dd, dy / dd, rr - dd, Object.hasOwn(REST, w[5]) ? REST[w[5]] : E_MUR, 0); disques(p, CA); }
        }
      }
      if (!intouchable(p)) for (let k = 0; k < MOBP.length; k++) {   // obstacles mobiles : masse « infinie », ils emportent la voiture (sauf fantôme / saut)
        const o = MOBP[k], rr = C.mobs[k].r + CC_R, dx = CA[d][0] - o.x, dy = CA[d][1] - o.y, dd = Math.hypot(dx, dy);
        if (dd >= rr || dd < 1e-6) continue;
        const nx = dx / dd, ny = dy / dd;
        p.x += nx * (rr - dd); p.y += ny * (rr - dd);
        const vn = (p.vx - o.vx) * nx + (p.vy - o.vy) * ny;
        if (vn < 0.5) { const j = -(1 + MOB_E) * Math.min(0, vn) + MOB_KICK; impulsion(p, o.x + nx * C.mobs[k].r, o.y + ny * C.mobs[k].r, nx, ny, j, MOB_SLIP); if (tick >= p.bumpFx) { p.bumpFx = tick + 6; fx.push({ type: 'bump', a: p.seat, b: -1, x: r1(o.x + nx * C.mobs[k].r), y: r1(o.y + ny * C.mobs[k].r), i: r2(Math.min(1, j / 8)), k: 1 }); } }
        disques(p, CA);
      }
    }
  }
  function choc(p, q) {                                  // deux voitures : la paire de disques la plus enfoncée décide du contact
    const dx0 = q.x - p.x, dy0 = q.y - p.y;
    if (dx0 * dx0 + dy0 * dy0 > (CAR_L + 6) * (CAR_L + 6)) return;
    disques(p, CA); disques(q, CB);
    let pen = 0, nx = 0, ny = 0, cx = 0, cy = 0;
    for (let i = 0; i < 2; i++) for (let k = 0; k < 2; k++) {
      const dx = CB[k][0] - CA[i][0], dy = CB[k][1] - CA[i][1], d = Math.hypot(dx, dy), o = 2 * CC_R - d;
      if (o > pen) { pen = o; nx = d > 1e-6 ? dx / d : 1; ny = d > 1e-6 ? dy / d : 0; cx = (CA[i][0] + CB[k][0]) / 2; cy = (CA[i][1] + CB[k][1]) / 2; }
    }
    if (!(pen > 0)) return;
    p.x -= nx * pen / 2; p.y -= ny * pen / 2; q.x += nx * pen / 2; q.y += ny * pen / 2;
    const vn = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
    if (vn >= 0) return;
    // qui pousse ? celui qui arrive le plus vite DANS le contact (avant l'échange d'élan) — pour le crédit des chutes
    const sp = p.vx * nx + p.vy * ny, sq = -(q.vx * nx + q.vy * ny);
    let j = -(1 + E_CAR) * vn / 2;
    j += RAM_K * Math.max(0, Math.max(sp, sq) - 4);      // percuter fort pousse un peu plus (le pare-chocs avant compte)
    const bp = p.shT > tick, bq = q.shT > tick;          // bouclier : le choc le secoue à peine (et ne le fait pas décrocher)
    impulsion(p, cx, cy, -nx, -ny, j * (bp ? 0.45 : bq ? 1.25 : 1), bp ? 0 : sp >= sq ? SLIP_K * 0.45 : SLIP_K);   // le percuté glisse plus longtemps que le percuteur
    impulsion(q, cx, cy, nx, ny, j * (bq ? 0.45 : bp ? 1.25 : 1), bq ? 0 : sp >= sq ? SLIP_K : SLIP_K * 0.45);
    if (j > 1.2) {
      if (sp >= sq) { q.bumpBy = p.seat; q.bumpT = tick; } else { p.bumpBy = q.seat; p.bumpT = tick; }
      if (tick >= p.bumpFx && tick >= q.bumpFx) { p.bumpFx = q.bumpFx = tick + 5; fx.push({ type: 'bump', a: p.seat, b: q.seat, x: r1(cx), y: r1(cy), i: r2(Math.min(1, j / 8)) }); }
      if (j > 2.5) { if (sp >= sq) p.bumps++; else q.bumps++; }
    }
  }
  function tomber(p, trou) {
    if (p.fall || p.fin) return;
    p.fall = FALL_T; p.fallHole = trou ? 1 : 0; p.falls++;
    const by = p.bumpBy >= 0 && tick - p.bumpT <= BUMP_CREDIT && players[p.bumpBy] && players[p.bumpBy].playing && players[p.bumpBy].team !== p.team ? p.bumpBy : -1;
    if (by >= 0) players[by].kos++;
    p.bumpBy = -1;
    fx.push({ type: 'fall', seat: p.seat, x: r1(p.x), y: r1(p.y), by, hole: p.fallHole });
  }
  function reapparaitre(p) {                             // à la dernière porte franchie (ou sur la grille avant la ligne) ; replacement : à la porte sautée
    const k = K(), n = C.n, g = p.fallGate >= 0 ? C.gates[p.fallGate] : p.pg > 0 ? C.gates[(p.pg - 1) % k] : null;
    p.fallGate = -1;
    let i = g ? (g.i - 2 + n) % n : (n - 6) % n, o = 0;
    for (const lat of [0, 0.42, -0.42, 0.7, -0.7]) {   // case libre : pas sur une autre voiture
      const x = C.sx[i] + C.nx[i] * lat * C.W, y = C.sy[i] + C.ny[i] * lat * C.W;
      if (!players.some(q => q !== p && q.alive && q.playing && !q.fall && Math.hypot(q.x - x, q.y - y) < 2 * CAR_R + 6)) { o = lat; break; }
    }
    p.x = p.px = C.sx[i] + C.nx[i] * o * C.W; p.y = p.py = C.sy[i] + C.ny[i] * o * C.W;
    p.a = Math.atan2(C.ty[i], C.tx[i]); p.vx = 0; p.vy = 0; p.si = i; p.steer = 0;
    p.fall = 0; p.ghost = GHOST_T; p.inZone = null; p.gLen = 0; p.gOff = 0; p.dTrack = 0; p.w = 0; p.slip = 0;
    fx.push({ type: 'respawn', seat: p.seat });
  }
  // raccourci (A) : comme une chute, mais la voiture « saute » de retour à la dernière porte (fallHole = 2 : rendu « téléporté »)
  function raccourci(p) {
    if (p.fall || p.fin) return;
    p.fall = CUT_FALL; p.fallHole = 2; p.cuts++; p.bumpBy = -1;
    fx.push({ type: 'coupe', seat: p.seat, x: r1(p.x), y: r1(p.y) });
  }
  // A : porte suivante dépassée sans avoir été franchie (la voiture est de retour sur la piste, plus loin)
  function porteSautee(p) {
    if (p.pg <= 0 || p.fin || p.dTrack > C.W + 30) return;
    const k = K(), n = C.n;
    let ng = p.pg % k, ahead = ((p.si - C.gates[ng].i) % n + n) % n;
    const esp = C.L / k;                                 // espacement réel des portes
    if (ahead >= n / 2 || ahead * C.step < esp * 0.9) return;
    const gp = C.gates[(ng - 1 + k) % k].i, dist = (((p.si - gp) % n + n) % n) * C.step;
    if (p.gLen < CUT_A * dist) {
      if (tick - p.hitT > HIT_GRACE) { raccourci(p); return; }
      // projeté par un choc : ni pénalité ni gain — la voiture est replacée juste avant la porte qu'elle a sautée
      p.fall = 8; p.fallHole = 3; p.fallGate = ng; fx.push({ type: 'replace', seat: p.seat }); return;
    }
    for (let guard = 0; guard < k && ahead < n / 2 && ahead * C.step >= esp * 0.5; guard++) {   // grand détour : portes créditées
      passerPorte(p, true);
      if (p.fin) return;
      ng = p.pg % k; ahead = ((p.si - C.gates[ng].i) % n + n) % n;
    }
  }
  function portes(p) {                                   // franchissement de la porte suivante, DANS LE SENS de la course
    const k = K(), ng = p.pg % k, G = C.gates[ng];
    const d0 = (p.px - G.x) * G.tx + (p.py - G.y) * G.ty, d1 = (p.x - G.x) * G.tx + (p.y - G.y) * G.ty;
    if (!(d0 < 0 && d1 >= 0)) return;
    const u = d0 / (d0 - d1), qx = p.px + (p.x - p.px) * u, qy = p.py + (p.y - p.py) * u;
    const lat = (qx - G.x) * -G.ty + (qy - G.y) * G.tx;
    if (Math.abs(lat) > G.h) return;
    passerPorte(p, false);
  }
  function passerPorte(p, credit) {                     // une porte de plus : coupe de virage (B), tours, arrivée
    const k = K(), ng = p.pg % k, n = C.n;
    if (!credit && p.pg > 0) {
      const gap = ((((C.gates[ng].i - C.gates[(ng - 1 + k) % k].i) % n) + n) % n) * C.step;
      if (p.gOff > CUT_OFF * gap && p.gLen < CUT_B * gap) { p.penT = tick + PEN_T; p.cuts++; fx.push({ type: 'penalite', seat: p.seat }); }
    }
    p.gLen = 0; p.gOff = 0;
    p.pg++;
    if (ng !== 0) return;
    // ligne d'arrivée : premier passage = départ du tour 1 ; ensuite chaque passage boucle un tour
    if (p.pg === 1) { p.lap = 1; p.lapStart = tick; return; }
    const t = tick - p.lapStart; p.last = t; p.lapStart = tick;
    const best = !p.best || t < p.best; if (best) p.best = t;
    const record = !lastBest || t < lastBest.t; if (record) lastBest = { seat: p.seat, t };
    if (formule === 'course' && p.pg >= laps * k + 1) {  // arrivée !
      p.fin = ++finCount; p.ftick = tick; p.ghost = 0;
      fx.push({ type: 'finish', seat: p.seat, pos: p.fin, sec: r2(tick / TICK_HZ), lap: r2(t / TICK_HZ) });
      if (p.fin === 1) finDeadline = tick + GRACE_S * TICK_HZ;
      return;
    }
    p.lap++;
    fx.push({ type: 'lap', seat: p.seat, lap: p.lap, sec: r2(t / TICK_HZ), best: best ? 1 : 0, rec: record ? 1 : 0, last: formule === 'course' && p.lap === laps ? 1 : 0 });
  }
  // ── BONUS / MALUS À RAMASSER (option `bonus`) ───────────────────────────────────────────────────────────────────
  // Rangées de boîtes 🎁 (c.boxes, réapparition BOX_T) ; un objet en réserve, lâché avec `objet`. Le TIRAGE dépend de la
  // place : le meneur reçoit surtout de quoi se défendre (huile, bouclier, petit turbo), les derniers de quoi revenir
  // (triple turbo, escargot qui ralentit tous ceux de devant). C'est le rattrapage : rien d'autre ne triche avec la vitesse.
  //   0 Turbo ⚡ 1,5 s (×1,4)       1 Triple turbo 🚀 (3 coups)      2 Flaque d'huile 🛢 (derrière soi, 12 s)
  //   3 Boule de papier 📄 (tirée devant, rebondit 3 fois, fait tourner la voiture touchée)
  //   4 Bouclier 🛡 5 s (ni huile, ni boule, ni escargot ; les chocs le secouent à peine)
  //   5 Escargot 🐌 (tous ceux de devant, d'autant plus qu'ils sont loin en tête — 03/11 : le meneur ×0,5 pendant 3 s, la voiture
  //     juste devant ×0,85 pendant 1,5 s ; avant : ×0,62 pendant 2,5 s pour tous)
  //   — ajoutés le 03/11 —
  //   6 Toupie chercheuse 🎯 (file au-dessus de tout vers le premier — le 2e si c'est soi — et le fait tourner)
  //   7 Bombe à eau 💧 (lancée en cloche devant : grande flaque glissante là où elle retombe)
  //   8 Pétard 🧨 (posé derrière : explose au bout d'1 s et repousse les voitures proches)
  //   9 Glaçon 🧊 (plaque de glace derrière soi : presque plus d'adhérence un instant)
  //  10 Grappin 🪝 (s'accroche à la voiture de devant à portée et vous tire vers elle, puis aspiration ; personne : lancé dans le vide)
  //  11 Fantôme 👻 3 s (on traverse voitures, obstacles mobiles, flaques, zones et objets ; pas les murs ni le vide)
  //  12 Encre de seiche 🦑 (vue brouillée 3 s pour tous ceux de devant ; un bot encré conduit moins bien)
  //  13 Ressort 🪀 (saut d'1 s par-dessus voitures, obstacles ronds et mobiles, flaques, zones et objets ; on retombe où l'on
  //     atterrit — dans le vide si c'est le vide)
  // LANCER INVERSÉ (msg `objet` { inv: 1 } — Ctrl ou Maj au clavier, bouton ↩ sur téléphone) : ce qui part devant part
  // derrière et inversement (boule, bombe, toupie → la voiture juste derrière ; huile, glaçon et pétard partent devant).
  // Sans effet pour les autres objets.
  const BOX_R = 24, BOX_T = 4 * TICK_HZ, TURBO_T = 45, TURBO_V = 1.4, TURBO_A = 1.6, SHIELD_T = 5 * TICK_HZ;
  // flaque d'huile (29/10, jugée trop punitive) : glisse 24 → 14 ticks, embardée 0,14 → 0,08 rad/tick (rotation 16° → 8°)
  const SLOW_V1 = 0.5, SLOW_T1 = 90, SLOW_V2 = 0.85, SLOW_T2 = 45;   // escargot : meneur … voiture juste devant (interpolé selon la place)
  const OIL_R = 44, OIL_T = 12 * TICK_HZ, OIL_SLIP = 14, OIL_SPIN = 0.08, BALL_V = 15, BALL_R = 9, BALL_T = 3 * TICK_HZ;
  // flaques posées (k) : 0 huile, 1 eau (bombe), 2 glace (glaçon) — rayon, durée, adhérence perdue (ticks), embardée (rad/tick)
  const FLAQ = [{ r: OIL_R, t: OIL_T, slip: OIL_SLIP, spin: OIL_SPIN }, { r: 62, t: 10 * TICK_HZ, slip: 12, spin: 0.03 }, { r: 52, t: 10 * TICK_HZ, slip: 24, spin: 0 }];
  const TOUPIE = { v: 24, vire: 0.16, vireP: 0.45, r: 14, t: 10 * TICK_HZ };   // vitesse (u/tick), virage (rad/tick ; vireP de près), rayon, durée de vie
  const BOMBE = { v: 20, vInv: 13, air: 14 };                                  // lancer devant / derrière (u/tick, + la moitié de la vitesse de la voiture), ticks en l'air
  const PETARD = { meche: TICK_HZ, r: 140, force: 9, vInv: 14, frein: 0.9 };    // mèche (ticks), rayon et force du souffle (u/tick), lancer devant (inversé)
  const GRAPPIN = { portee: 450, cone: 0.5, t: 45, tire: 0.7, vmax: 1.35 };     // portée (u), cône, durée max (ticks), traction (u/tick²), vitesse maxi tirée (× VMAX)
  const FANTOME_T = 3 * TICK_HZ, ENCRE_T = 3 * TICK_HZ, RESSORT_T = TICK_HZ;
  const ITEMS = ['turbo', 'triple', 'huile', 'boule', 'bouclier', 'escargot', 'toupie', 'bombe', 'petard', 'glacon', 'grappin', 'fantome', 'encre', 'ressort'];
  let surp = '';                                      // règle surprise de la manche
  const objetsOn = () => bonusOn || surp === 'bonus';
  let bonusOn = true, boxT = [], flaques = [], boules = [], toupies = [], bombes = [], petards = [], nextId = 1;
  const intouchable = q => q.phT > tick || q.juT > tick;   // fantôme ou en l'air : objets, flaques, voitures et mobiles passent sans toucher
  // COUP DE POUCE (option `pouce`) : plus on est loin derrière le meneur, plus la voiture va vite (plafond et reprise),
  // jusqu'à +POUCE_MAX à un demi-tour d'écart. Calculé sur la progression du tick précédent ; le meneur n'a rien.
  const POUCE_MAX = 0.16;
  let pouceOn = true;
  function coupsDePouce() {
    let top = -Infinity;
    for (const q of players) if (q.playing && q.alive && !q.fin && q.rs > top) top = q.rs;
    const k = K();
    for (const q of players) q.pouce = pouceOn && q.playing && q.alive && !q.fin && top > 0 ? 1 + Math.min(POUCE_MAX, Math.max(0, top - q.rs) / k * POUCE_MAX * 2) : 1;   // plein effet à un demi-tour
  }
  function poidsObjets(p) {                              // r : 0 = en tête … 1 = dernier (rattrapage)
    const n = Math.max(1, players.filter(q => q.playing && q.alive).length), r = n > 1 ? (p.pos - 1) / (n - 1) : 0.5;
    const der = p.pos > 1;                               // les objets qui visent ceux de devant ne sortent pas pour le premier
    return [30 - 10 * r, 4 + 30 * r, 6 + 26 * (1 - r), 22, 6 + 20 * (1 - r), der ? 4 + 26 * r * r : 0,
      der ? 2 + 18 * r * r : 0, 10, 4 + 12 * (1 - r), 4 + 12 * (1 - r), der ? 2 + 16 * r : 0, 7, der ? 2 + 12 * r : 0, 7];
  }
  function tirerObjet(p) {
    const w = poidsObjets(p); let s = 0; for (const v of w) s += v;
    let x = Math.random() * s; for (let i = 0; i < w.length; i++) { x -= w[i]; if (x <= 0) return i; }
    return 0;
  }
  function ramasser(p) {
    if (!objetsOn() || p.item >= 0 || p.fin) return;
    if (surp === 'bonus' && tick - p.itemT > 2.5 * TICK_HZ) { p.item = tirerObjet(p); p.iu = p.item === 1 ? 3 : 1; p.itemT = tick; return; }   // pluie de bonus : un objet neuf 2,5 s après le précédent, sans boîte
    for (let k = 0; k < C.boxes.length; k++) {
      if (boxT[k] > tick) continue;
      const b = C.boxes[k];
      if ((p.x - b[0]) * (p.x - b[0]) + (p.y - b[1]) * (p.y - b[1]) > (BOX_R + CAR_R) * (BOX_R + CAR_R)) continue;
      boxT[k] = tick + BOX_T;
      p.item = tirerObjet(p); p.iu = p.item === 1 ? 3 : 1; p.itemT = tick;
      fx.push({ type: 'boite', seat: p.seat, it: p.item, x: r1(b[0]), y: r1(b[1]) });
      return;
    }
  }
  const protege = q => q.shT > tick;
  function poserFlaque(p, k, devant) {                   // huile / glace : derrière la voiture, ou lancée 130 u devant (inversé)
    const c = Math.cos(p.a), s = Math.sin(p.a), d = devant ? 130 : -CAR_L * 0.9;
    flaques.push({ id: nextId++, k, x: p.x + c * d, y: p.y + s * d, t: tick + FLAQ[k].t, o: p.seat, ot: tick + TICK_HZ });
    if (flaques.length > 14) flaques.shift();
  }
  const adversaire = (p, q) => q !== p && q.playing && q.alive && !q.fin && (nteams >= nParts || q.team !== p.team);
  function cibleToupie(p, inv) {                         // le premier adversaire au classement ; inversé : celui juste derrière
    const ps = players.filter(q => adversaire(p, q)).sort((a, b) => a.pos - b.pos);
    if (inv) return ps.find(q => q.pos > p.pos) || null;
    return ps[0] || null;
  }
  function cibleGrappin(p) {                             // la voiture la plus proche devant, dans l'axe, et devant AU CLASSEMENT (pas un autre tronçon)
    const c = Math.cos(p.a), s = Math.sin(p.a); let best = null, bd = GRAPPIN.portee;
    for (const q of players) {
      if (q === p || !q.playing || !q.alive || q.fall || q.fin || !(q.rs > p.rs && q.rs - p.rs < 4)) continue;
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
      if (d < bd && d > CAR_L && (dx * c + dy * s) / d > GRAPPIN.cone) { bd = d; best = q; }
    }
    return best;
  }
  function remorque(p) {                                 // grappin : tiré vers la cible tant que le câble tient ; arrivé : aspiration
    if (p.grapT <= tick || p.grap < 0) return;
    const q = players[p.grap];
    if (!q || !q.playing || !q.alive || q.fall || q.fin || p.fall) { p.grapT = 0; p.grap = -1; return; }
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
    if (d < CAR_L * 1.6) { p.grapT = 0; p.grap = -1; p.aspB = tick + ASP_T; p.aspCd = tick + ASP_T + ASP_CD; p.aspC = 0; fx.push({ type: 'aspi', seat: p.seat, x: r1(p.x), y: r1(p.y) }); return; }
    if (d > GRAPPIN.portee * 1.4) { p.grapT = 0; p.grap = -1; return; }
    p.vx += dx / d * GRAPPIN.tire; p.vy += dy / d * GRAPPIN.tire; p.hitT = tick;   // tiré par un câble : couper un bout de virage n'est pas un raccourci
    const v = Math.hypot(p.vx, p.vy), vm = VMAX * GRAPPIN.vmax; if (v > vm) { p.vx *= vm / v; p.vy *= vm / v; }
  }
  function utiliser(p, inv) {                            // inv : lancer inversé (Ctrl / Maj, bouton ↩)
    if (p.item < 0 || p.fall || p.fin || gameState !== 'play') return;
    const it = p.item, c = Math.cos(p.a), s = Math.sin(p.a);
    if (it === 0 || it === 1) { p.tbT = tick + TURBO_T; const vf = p.vx * c + p.vy * s; if (vf < VMAX) { p.vx += c * (VMAX - vf) * 0.5; p.vy += s * (VMAX - vf) * 0.5; } }
    else if (it === 2 || it === 9) poserFlaque(p, it === 2 ? 0 : 2, !!inv);
    else if (it === 3) { const v = inv ? -BALL_V * 0.8 : BALL_V, sd = inv ? -1 : 1; boules.push({ x: p.x + c * (CAR_L * 0.7) * sd, y: p.y + s * (CAR_L * 0.7) * sd, vx: c * v + p.vx * 0.3, vy: s * v + p.vy * 0.3, t: tick + BALL_T, o: p.seat, ot: tick + 9, reb: 3 }); }
    else if (it === 4) p.shT = tick + SHIELD_T;
    else if (it === 5) {                                 // escargot : le meneur est le plus ralenti, la voiture juste devant à peine
      for (const q of players) if (q.playing && q.alive && !q.fin && q.pos < p.pos && !protege(q)) {
        const u = p.pos > 2 ? (q.pos - 1) / (p.pos - 2) : 0, v = SLOW_V1 + (SLOW_V2 - SLOW_V1) * u, t = tick + Math.round(SLOW_T1 + (SLOW_T2 - SLOW_T1) * u);
        if (q.slowT <= tick || v < q.slowV) q.slowV = v;
        if (t > q.slowT) q.slowT = t;
      }
    }
    else if (it === 6) { const q = cibleToupie(p, inv); if (!q) fx.push({ type: 'rate', seat: p.seat, it }); else toupies.push({ x: p.x + c * CAR_L * 0.7, y: p.y + s * CAR_L * 0.7, a: inv ? p.a + Math.PI : p.a, cb: q.seat, t: tick + TOUPIE.t, o: p.seat }); }
    else if (it === 7) { const v = inv ? -BOMBE.vInv : BOMBE.v; bombes.push({ x: p.x, y: p.y, vx: c * v + p.vx * 0.5, vy: s * v + p.vy * 0.5, t0: tick, o: p.seat }); }
    else if (it === 8) { const d = inv ? 0.9 : -0.9; petards.push({ x: p.x + c * CAR_L * d, y: p.y + s * CAR_L * d, vx: inv ? c * PETARD.vInv + p.vx * 0.5 : 0, vy: inv ? s * PETARD.vInv + p.vy * 0.5 : 0, t: tick + PETARD.meche, o: p.seat }); }
    else if (it === 10) { const q = cibleGrappin(p); if (!q) fx.push({ type: 'rate', seat: p.seat, it }); else { p.grap = q.seat; p.grapT = tick + GRAPPIN.t; } }   // personne à portée : lancé dans le vide (03/11 : le garder bloquait la case objet)
    else if (it === 11) p.phT = tick + FANTOME_T;
    else if (it === 12) { for (const q of players) if (q.playing && q.alive && !q.fin && q.pos < p.pos && !protege(q)) q.encT = tick + ENCRE_T; }
    else if (it === 13) p.juT = tick + RESSORT_T;
    fx.push({ type: 'objet', seat: p.seat, it, inv: inv ? 1 : 0, x: r1(p.x), y: r1(p.y) });
    if (--p.iu <= 0) p.item = -1;
  }
  function majObjets() {                                 // flaques (glisse), boules de papier (vol, rebonds, impact)
    for (let i = flaques.length - 1; i >= 0; i--) if (flaques[i].t <= tick) flaques.splice(i, 1);
    for (const f of flaques) for (const q of players) {
      const F = FLAQ[f.k || 0];
      if (!q.playing || !q.alive || q.fall || q.fin || q.ghost || intouchable(q)) continue;
      if ((q.x - f.x) * (q.x - f.x) + (q.y - f.y) * (q.y - f.y) > F.r * F.r) { if (q.oilIn === f.id) q.oilIn = 0; continue; }
      if (q.oilIn === f.id || (q.seat === f.o && tick < f.ot)) continue;
      q.oilIn = f.id;
      if (protege(q)) { fx.push({ type: 'pare', seat: q.seat }); continue; }
      q.slip = Math.max(q.slip, F.slip); if (F.spin) q.w += (Math.random() < 0.5 ? -1 : 1) * F.spin;
      if (f.o !== q.seat && players[f.o] && players[f.o].team !== q.team) { q.bumpBy = f.o; q.bumpT = tick; }
      fx.push({ type: 'glisse', seat: q.seat, by: f.o, k: f.k || 0, x: r1(q.x), y: r1(q.y) });
    }
    for (let i = boules.length - 1; i >= 0; i--) {
      const b = boules[i];
      b.x += b.vx; b.y += b.vy;
      let fini = b.t <= tick || (C.edge === 'chute' && !surTable(C, b.x, b.y)) || dansTrou(C, b.x, b.y);
      if (!fini) {                                       // rebond sur murs et objets (miroir de la vitesse)
        const ids = C.near(b.x, b.y);
        for (let k = 0; k < ids.length && !fini; k++) {
          const id = ids[k]; let nx = 0, ny = 0, pen = -1;
          if (id >= 10000) { const r = C.rocks[id - 10000], dx = b.x - r[0], dy = b.y - r[1], d = Math.hypot(dx, dy); if (d < r[2] + BALL_R && d > 1e-6) { nx = dx / d; ny = dy / d; pen = r[2] + BALL_R - d; } }
          else { const w = C.walls[id], ex = w[2] - w[0], ey = w[3] - w[1], l2 = ex * ex + ey * ey || 1, u = clamp(((b.x - w[0]) * ex + (b.y - w[1]) * ey) / l2, 0, 1), dx = b.x - (w[0] + ex * u), dy = b.y - (w[1] + ey * u), d = Math.hypot(dx, dy); if (d < w[4] + BALL_R && d > 1e-6) { nx = dx / d; ny = dy / d; pen = w[4] + BALL_R - d; } }
          if (pen > 0) { b.x += nx * pen; b.y += ny * pen; const vn = b.vx * nx + b.vy * ny; if (vn < 0) { b.vx -= 2 * vn * nx; b.vy -= 2 * vn * ny; if (--b.reb < 0) fini = true; } }
        }
      }
      if (!fini) for (const q of players) {
        if (!q.playing || !q.alive || q.fall || q.fin || q.ghost || intouchable(q) || (q.seat === b.o && tick < b.ot)) continue;
        if ((q.x - b.x) * (q.x - b.x) + (q.y - b.y) * (q.y - b.y) > (CAR_R + BALL_R + 4) * (CAR_R + BALL_R + 4)) continue;
        fini = true;
        if (protege(q)) { fx.push({ type: 'pare', seat: q.seat }); break; }
        q.vx *= 0.35; q.vy *= 0.35; q.slip = Math.max(q.slip, 26); q.w = (Math.random() < 0.5 ? -1 : 1) * 0.3; q.hitT = tick;
        if (b.o !== q.seat && players[b.o] && players[b.o].team !== q.team) { q.bumpBy = b.o; q.bumpT = tick; }
        fx.push({ type: 'paf', seat: q.seat, by: b.o, x: r1(q.x), y: r1(q.y) });
        break;
      }
      if (fini) boules.splice(i, 1);
    }
    for (let i = toupies.length - 1; i >= 0; i--) {     // toupie chercheuse : vole vers sa cible (au-dessus des murs), la fait tourner
      const u = toupies[i], q = players[u.cb];
      let fini = u.t <= tick || !q || !q.playing || !q.alive || q.fin;
      if (!fini) {
        const d = Math.hypot(q.x - u.x, q.y - u.y), vire = d < 220 ? TOUPIE.vireP : TOUPIE.vire;
        u.a += clamp(wrapA(Math.atan2(q.y - u.y, q.x - u.x) - u.a), -vire, vire);
        u.x += Math.cos(u.a) * TOUPIE.v; u.y += Math.sin(u.a) * TOUPIE.v;
        if (!q.fall && !q.ghost && !intouchable(q) && Math.hypot(q.x - u.x, q.y - u.y) < CAR_R + TOUPIE.r) {
          fini = true;
          if (protege(q)) fx.push({ type: 'pare', seat: q.seat });
          else {
            q.vx *= 0.3; q.vy *= 0.3; q.slip = Math.max(q.slip, 30); q.w = (Math.random() < 0.5 ? -1 : 1) * 0.35; q.hitT = tick;
            if (players[u.o] && players[u.o].team !== q.team) { q.bumpBy = u.o; q.bumpT = tick; }
            fx.push({ type: 'paf', seat: q.seat, by: u.o, k: 'toupie', x: r1(q.x), y: r1(q.y) });
          }
        }
      }
      if (fini) toupies.splice(i, 1);
    }
    for (let i = bombes.length - 1; i >= 0; i--) {      // bombe à eau : vole en cloche, éclate en flaque là où elle retombe
      const b = bombes[i];
      b.x += b.vx; b.y += b.vy; b.vx *= 0.97; b.vy *= 0.97;
      if (C.edge !== 'chute') { b.x = clamp(b.x, C.table.x0 + 20, C.table.x1 - 20); b.y = clamp(b.y, C.table.y0 + 20, C.table.y1 - 20); }
      if (tick - b.t0 < BOMBE.air) continue;
      bombes.splice(i, 1);
      if (surTable(C, b.x, b.y)) { flaques.push({ id: nextId++, k: 1, x: b.x, y: b.y, t: tick + FLAQ[1].t, o: b.o, ot: tick }); if (flaques.length > 14) flaques.shift(); }
      fx.push({ type: 'plouf', seat: b.o, x: r1(b.x), y: r1(b.y) });
    }
    for (let i = petards.length - 1; i >= 0; i--) {     // pétard : glisse (lancé devant), puis explose et repousse les voitures proches
      const e = petards[i];
      e.x += e.vx; e.y += e.vy; e.vx *= PETARD.frein; e.vy *= PETARD.frein;
      if (e.t > tick) continue;
      petards.splice(i, 1);
      fx.push({ type: 'boum', seat: e.o, x: r1(e.x), y: r1(e.y) });
      for (const q of players) {
        if (!q.playing || !q.alive || q.fall || q.fin || q.ghost || intouchable(q)) continue;
        const dx = q.x - e.x, dy = q.y - e.y, d = Math.hypot(dx, dy);
        if (d > PETARD.r || d < 1e-6) continue;
        const k = (1 - d / PETARD.r) * PETARD.force * (protege(q) ? 0.3 : 1);
        q.vx += dx / d * k; q.vy += dy / d * k; q.slip = Math.max(q.slip, 10); q.w += (Math.random() < 0.5 ? -1 : 1) * 0.06; q.hitT = tick;
        if (e.o !== q.seat && players[e.o] && players[e.o].team !== q.team) { q.bumpBy = e.o; q.bumpT = tick; }
      }
    }
  }
  function botObjet(p) {                                 // les bots s'en servent aussi (mieux en Difficile)
    if (p.item < 0 || p.fin) return;
    const D = MMDIFF[botDiff] || MMDIFF[1], held = tick - p.itemT, it = p.item, c = Math.cos(p.a), s = Math.sin(p.a);
    if (held < (botDiff === 0 ? 50 : botDiff === 1 ? 25 : 10)) return;
    let go = false;
    if (it === 5) go = true;                             // escargot : tout de suite
    else if (it === 0 || it === 1) go = C.rayon[(p.si + 12) % C.n] > 400 && p.dTrack < C.W && p.slip <= 0;   // turbo en ligne droite
    else if (it === 4) go = boules.some(b => b.o !== p.seat && Math.hypot(b.x - p.x, b.y - p.y) < 160) || toupies.some(u => u.cb === p.seat && Math.hypot(u.x - p.x, u.y - p.y) < 260) || held > 150;
    else if (it === 2) go = players.some(q => q !== p && q.playing && q.alive && !q.fin && Math.hypot(q.x - p.x, q.y - p.y) < 140 && ((q.x - p.x) * c + (q.y - p.y) * s) < -20) || held > 240;
    else if (it === 3) go = players.some(q => { if (q === p || !q.playing || !q.alive || q.fin || q.team === p.team) return false; const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy); return d < 420 && d > 30 && (dx * c + dy * s) / d > (botDiff === 2 ? 0.96 : 0.9); }) || held > 300;
    const derriere = d => players.some(q => adversaire(p, q) && Math.hypot(q.x - p.x, q.y - p.y) < d && ((q.x - p.x) * c + (q.y - p.y) * s) < -20);
    const devant = (dmax, cone) => players.some(q => { if (!adversaire(p, q)) return false; const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy); return d < dmax && d > 30 && (dx * c + dy * s) / d > cone; });
    let inv = false;
    if (it === 3 && !go && derriere(160) && !devant(420, 0.9)) { go = true; inv = true; }   // boule en arrière sur celui qui colle
    else if (it === 6 || it === 12) go = p.pos > 1;                                         // toupie, encre : dès qu'il y a quelqu'un devant
    else if (it === 7) go = devant(520, 0.8) || held > 300;
    else if (it === 8 || it === 9) go = derriere(150) || held > 240;
    else if (it === 10) go = (!!cibleGrappin(p) && C.rayon[(p.si + 10) % C.n] > 300) || held > 300;   // trop longtemps sans cible : dans le vide, pour ramasser autre chose
    else if (it === 11) go = boules.some(b => b.o !== p.seat && Math.hypot(b.x - p.x, b.y - p.y) < 160) || toupies.some(u => u.cb === p.seat && Math.hypot(u.x - p.x, u.y - p.y) < 260) || held > 200;
    else if (it === 13) go = flaques.some(f => { const dx = f.x - p.x, dy = f.y - p.y, d = Math.hypot(dx, dy); return f.o !== p.seat && d < 170 && (dx * c + dy * s) / d > 0.8; }) || held > 240;
    if (go && (D.err === 0 || Math.random() > D.err * 40)) utiliser(p, inv);
  }
  function eliminer(p) {
    p.alive = false; p.elimTick = tick; p.fall = 0;
    fx.push({ type: 'out', seat: p.seat, x: r1(p.x), y: r1(p.y) });
  }
  function fenetre() {                                   // Élimination : la fenêtre suit le meneur et rétrécit ; dehors = éliminé
    const L = leader >= 0 ? players[leader] : null;
    const u = tick / (ELIM_SHRINK_S * TICK_HZ);
    cam.hw = (u <= 1 ? ELIM_HW0 - (ELIM_HW0 - ELIM_HW1) * u : ELIM_HW1 - (ELIM_HW1 - ELIM_HW2) * Math.min(1, u - 1)) * (surp === 'petit' ? 1.3 : surp === 'geant' ? 0.8 : 1);
    if (L && L.alive && !L.fall) { const tx = L.x + L.vx * 9, ty = L.y + L.vy * 9; cam.x += (tx - cam.x) * 0.14; cam.y += (ty - cam.y) * 0.14; }
    for (const p of players) {
      if (!p.alive || !p.playing || p.seat === leader) { p.outT = 0; continue; }
      const out = Math.abs(p.x - cam.x) > cam.hw + 10 || Math.abs(p.y - cam.y) > cam.hw + 10;
      if (out) { if (++p.outT >= ELIM_OUT) eliminer(p); } else p.outT = 0;
    }
  }

  function aspiration(racers) {                          // une voiture juste devant, dans l'axe et dans le même sens : la jauge monte
    for (const p of racers) {
      if (p.fall || p.fin || p.ghost > 0) { p.aspC = 0; continue; }
      if (p.aspB > tick || p.aspCd > tick) continue;
      const c = Math.cos(p.a), s = Math.sin(p.a), vf = p.vx * c + p.vy * s;
      let dans = false;
      if (vf > VMAX * ASPI.vmin) for (const q of racers) {
        if (q === p || q.fall || q.fin || q.ghost > 0) continue;
        const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
        if (d < CAR_L || d > ASPI.distance || (dx * c + dy * s) / d < ASPI.cone || Math.cos(q.a - p.a) < ASPI.cone) continue;
        dans = true; break;
      }
      if (dans) {
        if (++p.aspC >= ASP_CHARGE) { p.aspC = 0; p.aspB = tick + ASP_T; p.aspCd = tick + ASP_T + ASP_CD; fx.push({ type: 'aspi', seat: p.seat, x: r1(p.x), y: r1(p.y) }); }
      } else if (p.aspC > 0) p.aspC = Math.max(0, p.aspC - 2);
    }
  }

  function update() {
    fx = pend; pend = [];
    if (gameState === 'countdown') {
      tick++;
      if (tick >= countdownUntil) { gameState = 'play'; tick = 0; fx.push({ type: 'go' }); }
      return;
    }
    if (gameState !== 'play') return;
    tick++;
    for (let k = 0; k < C.mobs.length; k++) mobile(C.mobs[k], tick / TICK_HZ, MOBP[k]);   // le temps de course décide de leur place : le client les recalcule
    const racers = players.filter(p => p.alive && p.playing);
    coupsDePouce();
    aspiration(racers);
    for (const p of racers) {
      if (p.fall) continue;
      if (p.fin) botControl(p, true);                   // arrivé : pilote automatique au ralenti, en fantôme
      else if (p.bot) { botControl(p, false); if (objetsOn()) botObjet(p); }
      else { humanControl(p); if (p.useReq) { const inv = p.useReq === 2; p.useReq = false; utiliser(p, inv); } }   // l'objet demandé par message : utilisé DANS le tick (fx d'un message = perdus, le tick repart de `pend`)
    }
    for (const p of racers) {
      if (p.fall) { p.vx *= 0.9; p.vy *= 0.9; p.x += p.vx; p.y += p.vy; if (--p.fall <= 0) reapparaitre(p); continue; }
      if (p.ghost > 0) p.ghost--;
      if (p.boostCd > tick + BOOST_CD) p.boostCd = 0;
      p.si = proche(C, p.x, p.y, p.si, 8);
      p.dTrack = Math.hypot(p.x - C.sx[p.si], p.y - C.sy[p.si]);
      p.surf = intouchable(p) ? 0 : surfaceDe(p);      // fantôme / en l'air : ni lait, ni sucre, ni zone
      remorque(p);
      if (p.trHold && triche(p) && !p.fin) p.tbT = Math.max(p.tbT, tick + 2);   // triche : turbo tant qu'Espace est tenu
      drive(p);
      const dd = Math.hypot(p.x - p.px, p.y - p.py);       // trajet depuis la dernière porte (et la part loin hors piste)
      p.gLen += dd; if (p.dTrack > C.W + CUT_MARGE) p.gOff += dd;
    }
    for (let i = 0; i < racers.length; i++) {
      const p = racers[i]; if (p.fall || p.ghost || p.fin || intouchable(p)) continue;
      for (let j = i + 1; j < racers.length; j++) { const q = racers[j]; if (!q.fall && !q.ghost && !q.fin && !intouchable(q)) choc(p, q); }
    }
    for (const p of racers) {
      if (p.fall) continue;
      murs(p);
      if (p.fin) { if (!surTable(C, p.x, p.y) || dansTrou(C, p.x, p.y)) reapparaitre(p); }   // pilote automatique égaré : replacé sur la piste
      else {
        if (p.juT > tick) { /* en l'air : on ne tombe qu'à l'atterrissage */ }
        else if (C.edge === 'chute' && !surTable(C, p.x, p.y)) tomber(p, false);
        else if (C.holes.length && dansTrou(C, p.x, p.y)) tomber(p, true);
        else if (!surTable(C, p.x, p.y)) { p.x = clamp(p.x, C.table.x0 + CAR_R, C.table.x1 - CAR_R); p.y = clamp(p.y, C.table.y0 + CAR_R, C.table.y1 - CAR_R); }   // filet : jamais à travers une bande
      }
      if (!p.fall) {
        portes(p);
        if (!p.fall) porteSautee(p);
        if (!p.fall) ramasser(p);
        const ta = Math.atan2(C.ty[p.si], C.tx[p.si]), sp = Math.hypot(p.vx, p.vy);
        p.wrong = !p.fin && sp > 1.5 && Math.cos(p.a - ta) < -0.35 && (p.vx * C.tx[p.si] + p.vy * C.ty[p.si]) < -1;
      }
    }
    if (objetsOn()) majObjets();
    majPositions();
    if (formule === 'elim') fenetre();
    // fin de manche
    if (aliveTeams().size <= 1 && nParts >= 2) { endRound(); return; }
    if (formule === 'course') {
      const enCourse = players.filter(p => p.playing && p.alive && !p.fin).length;
      if (enCourse === 0 || (finDeadline && tick >= finDeadline)) { endRound(); return; }
    }
    if (tick >= timeCap()) { endRound(); return; }
  }

  function snapshot() {
    const live = gameState === 'play' || gameState === 'paused';
    return {
      gs: gameState, count: gameState === 'countdown' ? Math.max(0, Math.ceil((countdownUntil - tick) / TICK_HZ)) : 0,
      round, winner, fx, connected: connectedCount(), botCount, bots: botCount, maxBots: maxBots(), botDiff, nteams,
      mode: gameState === 'lobby' && !validModes(Math.max(1, partCount())).includes(mode) ? 'ffa' : mode,
      circuit, inv: inverse, choix: circChoix, sens: sensChoix, laps, formule, K: C.gates.length,
      nx: editable() ? prochain() : '',                    // prochain circuit s'il est déjà connu : les clients le préchargent (sinon chargé au décompte)
      rt: live || gameState === 'over' ? r2((gameState === 'over' ? endTick : tick) / TICK_HZ) : 0,   // chrono de course (s) — surtout pas « t » : le hub l'utilise pour le type du message
      lead: leader, finT: formule === 'course' && finDeadline && live ? Math.max(0, Math.ceil((finDeadline - tick) / TICK_HZ)) : null,
      cam: cam && gameState !== 'lobby' ? [r1(cam.x), r1(cam.y), Math.round(cam.hw)] : null,
      rec: lastBest ? [lastBest.seat, r2(lastBest.t / TICK_HZ)] : null,
      bx: objetsOn() ? (boxT.length === C.boxes.length ? boxT.map(t => (t > tick && gameState !== 'lobby' ? '0' : '1')).join('') : '1'.repeat(C.boxes.length)) : '',
      fl: flaques.map(f => [r1(f.x), r1(f.y), f.k || 0]), pj: boules.map(b => [r1(b.x), r1(b.y)]),   // flaques [x, y, type 0 huile | 1 eau | 2 glace]
      tp: toupies.map(u => [r1(u.x), r1(u.y)]), bm: bombes.map(b => [r1(b.x), r1(b.y), r1((tick - b.t0) / BOMBE.air)]), pt: petards.map(e => [r1(e.x), r1(e.y), r1(Math.max(0, (e.t - tick) / PETARD.meche))]), opt: { bonus: bonusOn ? 1 : 0, pouce: pouceOn ? 1 : 0 },
      match: match.etat(players),
      // Grand Prix : n courses, k déjà courues, circuits de la série, f = terminé, ws = sièges vainqueurs (null = course simple)
      gp: gpChoix ? { n: gpSeq.length || gpTotal(), k: gpFait, seq: gpSeq, f: gpSeq.length && gpFait >= gpSeq.length ? 1 : 0, ws: gpGagnants } : null,
      stats: gameState === 'over' ? { durationSec: Math.round(endTick / TICK_HZ), nParts, circuit, laps, formule, match: match.gagne } : null,
      players: players.map(p => ({
        seat: p.seat, name: p.name, team: p.team, connected: !!p.member, playing: p.playing, alive: p.alive, bot: !!p.bot,
        x: r1(p.x), y: r1(p.y), a: r2(p.a), sp: Math.round(Math.hypot(p.vx, p.vy)), dr: Math.min(9, Math.round(p.drift)), st: Math.round(p.steer * 2) / 2,   // arrondis grossiers : moins de deltas (moteur, traces, roues)
        th: p.thr > 0.1 ? 1 : p.thr < -0.1 ? -1 : 0,
        su: p.surf, fa: p.fall ? r2(1 - p.fall / FALL_T) : 0, fh: p.fallHole, gh: p.ghost > 0, ww: !!p.wrong,
        lap: Math.max(1, Math.min(laps, p.lap || 1)), pos: p.pos, fin: p.fin, ft: p.fin ? r2(p.ftick / TICK_HZ) : 0,
        bl: p.best ? r2(p.best / TICK_HZ) : 0, ll: p.last ? r2(p.last / TICK_HZ) : 0, pg: p.pg,
        bumps: p.bumps, kos: p.kos, falls: p.falls, cuts: p.cuts, pen: p.penT > tick, it: p.item, iu: p.iu, tb: p.tbT > tick || p.flT > tick, sh: p.shT > tick, sl: p.slowT > tick, score: p.score, place: p.place, elimTick: p.elimTick,
        ph: p.phT > tick, en: p.encT > tick, ju: p.juT > tick ? r1(1 - (p.juT - tick) / RESSORT_T) : 0, gr: p.grapT > tick ? p.grap : -1,   // fantôme, encre, saut (0..1), grappin (cible)
        gpp: p.gpPts, gpd: p.gpDer, ap: p.aspB > tick ? 4 : Math.min(3, Math.floor(p.aspC / ASP_CHARGE * 4)),
      })),
    };
  }

  /* ---- contrat plateforme ---- */
  function repriseSiegeBot(p) {
    p.playing = false; p.alive = false; p.place = 0; p.kos = 0; p.falls = 0; p.bumps = 0; p.fin = 0; p.best = 0;
    p.gpPts = 0; p.gpDer = 0; p.gpWins = 0;
    if ('score' in p) p.score = 0;
  }
  function onJoin(member) {
    const cur = seatOf(member); if (cur >= 0) return { role: 'player', seat: cur, hello: { t: 'welcome', seat: cur } };
    let seat = -1;
    const rid = seatByMid[member.id];
    if (rid != null && players[rid] && !players[rid].member && !players[rid].bot) seat = rid;
    if (seat < 0) { const free = players.find(p => !p.member && !p.bot && (editable() || !p.playing)) || (editable() ? players.find(p => !p.member) : null); if (free) seat = free.seat; }
    if (seat < 0) return { role: 'spectator', hello: { t: 'welcome', seat: -1 } };
    const p = players[seat];
    if (p.bot) repriseSiegeBot(p);
    else if (rid !== seat) { p.gpPts = 0; p.gpDer = 0; p.gpWins = 0; }   // siège laissé par un autre : ses points de Grand Prix ne passent pas au nouveau venu
    p.member = member; p.bot = false; p.mid = member.id; p.name = member.name || '';
    seatByMid[member.id] = seat;
    return { role: 'player', seat, hello: { t: 'welcome', seat } };
  }
  function onLeave(member) {
    const seat = seatOf(member); if (seat < 0) return;
    const p = players[seat]; p.member = null; p.inp = { up: false, down: false, left: false, right: false }; p.ana = null; p.thr = 0; p.steer = 0;
    if (gameState === 'play' || gameState === 'countdown' || gameState === 'paused') {
      if (p.alive) { p.rs = progress(p); p.alive = false; p.elimTick = tick; pend.push({ type: 'quit', seat: p.seat }); }   // sort de la course (classé à sa progression)
      if (connectedCount() === 0) fullReset();
      else if (gameState === 'play' && aliveTeams().size <= 1 && nParts >= 2) endRound();
    } else if (connectedCount() === 0) fullReset();
  }
  function onRename(member) { const s = seatOf(member); if (s >= 0) players[s].name = member.name || ''; }
  function cycle(list, v) { const i = list.indexOf(v); return list[(i + 1) % list.length]; }
  function onMessage(member, m) {
    if (!m || typeof m !== 'object') return;
    const seat = seatOf(member);
    const p = seat >= 0 ? players[seat] : null;
    if (m.t === 'input' && p) {                          // état TENU des 4 touches ; {mx,my} analogique (joystick) = cap absolu
      if (finite(m.mx) && finite(m.my)) {
        let x = clamp(m.mx, -1, 1), y = clamp(m.my, -1, 1); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
        if (l < 0.12) { p.ana = null; p.inp = { up: false, down: false, left: false, right: false }; } else p.ana = { x, y };   // stick relâché : tout lâché
      }
      else { p.ana = null; p.inp = { up: !!m.up, down: !!m.down, left: !!m.left, right: !!m.right }; }
    }
    else if (m.t === 'tr' && p) p.trHold = !!m.on;          // triche : Espace tenu / relâché (sans effet hors mode triche)
    else if (m.t === 'objet' && p) { if (p.playing && p.alive && !p.bot && p.item >= 0) p.useReq = m.inv ? 2 : 1; }   // inv : lancer inversé
    else if (m.t === 'bonus') { if (editable()) bonusOn = !bonusOn; }
    else if (m.t === 'pouce') { if (editable()) pouceOn = !pouceOn; }
    else if (m.t === 'klaxon' && p) { if (p.playing && clk - p.honkT >= 20 && (gameState === 'play' || gameState === 'countdown')) { p.honkT = clk; pend.push({ type: 'honk', seat: p.seat }); } }
    else if (m.t === 'start') startGame();
    else if (m.t === 'pause') { if (gameState === 'play') gameState = 'paused'; else if (gameState === 'paused') gameState = 'play'; }
    else if (m.t === 'abort') backToLobby();
    else if (m.t === 'mode') { if (editable()) { const v = validModes(partCount()); mode = v[(v.indexOf(mode) + 1) % v.length] || 'ffa'; } }
    else if (m.t === 'bots') { if (editable()) { const mx = maxBots(); botCount = mx <= 0 ? 0 : (botCount + 1) % (mx + 1); } }
    else if (m.t === 'botdiff') { if (editable()) botDiff = (botDiff + 1) % 3; }
    else if (m.t === 'circuit') {                      // cycle des circuits, puis « 🎲 Hasard » (un circuit tiré à chaque manche)
      if (editable()) {
        const ids = CIRCUITS.map(c => c.id).concat(['hasard']);
        circChoix = typeof m.id === 'string' && ids.includes(m.id) ? m.id : cycle(ids, circChoix);
        gpAnnuler(); sac = []; remplirSac();             // la série du Grand Prix est tirée à nouveau avec ce choix
        if (circChoix !== 'hasard') setCircuit(circChoix, sensChoix === 'hasard' ? inverse : sensChoix === 'inverse');
      }
    }
    else if (m.t === 'sens') { if (editable()) { sensChoix = cycle(SENS, sensChoix); if (sensChoix !== 'hasard') setCircuit(circuit, sensChoix === 'inverse'); } }
    else if (m.t === 'laps') { if (editable()) laps = cycle(LAPS, laps); }
    else if (m.t === 'formule') { if (editable()) formule = cycle(FORMULES, formule); }
    else if (m.t === 'match') { if (editable()) { match.changer(players); if (match.cible > 1) { gpChoix = 0; gpAnnuler(); } } }
    else if (m.t === 'gp') { if (editable()) { gpChoix = cycle(GP_COURSES, gpChoix); gpAnnuler(); if (gpChoix) match.regler(1, players); } }
    else if (m.t === 'lbreset') reset(GID);
  }
  function tick_() { clk++; for (const p of players) if (p.member) p.name = p.member.name || p.name || ''; update(); return snapshot(); }

  fullReset();
  // Joueur absent (le hub décide, cf. surveillerAbsents) : un bot tient son siège jusqu'à son retour, touches relâchées dans les
  // deux sens. p.bot vrai avec un p.member : ni classement ni points de tournoi pour cette manche, s'il ne revient pas.
  function onAbsent(seat, v) {
    const p = Number.isInteger(seat) ? players[seat] : null; if (!p || !p.member || !p.playing || !p.alive) return false;
    p.bot = !!v; p.inp = { up: false, down: false, left: false, right: false }; p.ana = null; p.thr = 0; p.steer = 0; p.trHold = false;
    return true;
  }
  function onKick(seat) {                              // le game master (clé admin) exclut un BOT : sortie comme un départ, un bot de moins ensuite
    const p = Number.isInteger(seat) ? players[seat] : null; if (!p || !p.bot || p.member) return;   // p.member : joueur absent remplacé, pas un vrai bot
    if (botCount > 0) botCount--;
    if (!p.playing || !(gameState === 'play' || gameState === 'countdown' || gameState === 'paused')) return;
    if (p.alive) { p.rs = progress(p); p.alive = false; p.elimTick = tick; pend.push({ type: 'quit', seat: p.seat }); }
    if (gameState === 'play' && aliveTeams().size <= 1 && nParts >= 2) endRound();
  }

  return { onJoin, onLeave, onRename, onMessage, onKick, onAbsent, tick: tick_, isIdle: editable };
}

export default { meta: { id: GID, name: 'Micro Machines', min: 1, max: 10, tickHz: TICK_HZ, desc: 'Course de voitures-jouets vue de dessus sur des tables et des circuits miniatures — bousculades, chutes, élimination' }, create: createMicro };
