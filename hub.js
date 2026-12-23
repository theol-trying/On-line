// Hub multijeux : registre des jeux, identité/pseudo/token, UNE salle active, lobby, routage, boucle de tick.
// Une seule partie active à la fois (les joueurs choisissent le jeu dans le lobby quand la salle est libre).
import crypto from 'crypto';
import { attachWebSocket, wsFrame } from './ws.js';
import { lbMsg, dirtyGames, anyDirty, clearDirty, reset, getAvatar, setAvatar, dailyMsg, dailyChanged, resetDaily, board, save, markDirty } from './leaderboard.js';
import { creerSurprise, inverser } from './games/surprise.js';
import { bilan, compter, tournoi } from './games/succes.js';
import { creerPronos } from './games/pronos.js';
import pong from './games/pong/server.js';
import tron from './games/tron/server.js';
import tank from './games/tank/server.js';
import bomb from './games/bomb/server.js';
import snake from './games/snake/server.js';
import sumo from './games/sumo/server.js';
import foot from './games/foot/server.js';
import patate from './games/patate/server.js';
import golf from './games/golf/server.js';
import micro from './games/micro/server.js';

const GAMES = { [pong.meta.id]: pong, [tron.meta.id]: tron, [tank.meta.id]: tank, [bomb.meta.id]: bomb, [snake.meta.id]: snake, [sumo.meta.id]: sumo, [foot.meta.id]: foot, [patate.meta.id]: patate, [micro.meta.id]: micro, [golf.meta.id]: golf };   // registre : ajouter un jeu = l'importer et l'ajouter ici
const META = Object.values(GAMES).map(g => g.meta);
const DEFAULT_ID = pong.meta.id;

let activeId = DEFAULT_ID;
let game = null;                              // instance du jeu actif
let members = [];                             // membres connectés { id, name, conn, token, role }
const identities = new Map();                 // token -> { id, name, rang }  (reprise après coupure ; rang = ordre d'arrivée)
let idSeq = 1;
let loop = null, curHz = 0, wasIdle = true;
// Tournoi : { order:[ids], idx, lignes:[{id,nom,n,pts}], wait (ticks avant le jeu suivant), depart (ms : heure du départ automatique, 0 = aucun) }
let tour = null;
let dailyOn = false;                           // « Défi du jour » : cartes déterministes (Tanks/Bomberman) — réglage de plateforme, game master only
const chatLog = [];                            // 20 derniers messages du mini-chat (contexte pour un arrivant)
const CHAT_MAX = 20;
/* ---------- diffusion des instantanés : allègements réseau (transparents pour les jeux) ----------
   1. Une trame WebSocket encodée UNE fois pour tout le monde (cf. wsFrame).
   2. Les clés de l'instantané qui n'ont pas changé depuis la diffusion précédente sont OMISES ;
      le client fusionne sur son état précédent (une clé absente = inchangée). Rafraîchissement
      complet périodique et à chaque arrivée/changement de jeu : un client ne peut pas se désynchroniser.
   3. Pong (60 Hz) passe à 30 Hz de diffusion à partir de 7 participants — là où le débit devient
      gênant. En dessous, rien ne change : aucune latence ajoutée pour une partie normale. */
let frameNo = 0;
let pendingFx = [];                            // fx des ticks non diffusés (sinon impacts/explosions perdus : les jeux vident fx à chaque tick)
let prevSent = {};                             // clé -> dernière valeur diffusée (sérialisée)
let prevPlayers = null;                        // dernier tableau `players` diffusé (base du delta par joueur)
let fullNext = true;                           // force un instantané complet au prochain envoi
let prevGsSent = null, gsFullT = 0;            // gs du dernier envoi : un changement de phase part en complet (au plus un toutes les 2 s)
// Jamais comparés à l'envoi précédent : `t` (routage) et `fx` (ponctuel : le fusionner le rejouerait en boucle).
// `fx` n'est plus envoyé VIDE (98 % des messages de Pong portaient « "fx":[] ») : le client remet fx = [] quand
// il est absent. `g` ne part que dans les instantanés COMPLETS (le client prend sinon le jeu actif, annoncé par
// le message `room` qui précède toujours le premier état d'un nouveau jeu).
const ALWAYS = new Set(['t', 'g', 'fx']);
const TRACE = !!process.env.HUB_TRACE;         // HUB_TRACE=1 : journalise chaque diffusion (complète ou delta) — mis en const, process.env est lent
const RECONNECT_GRACE = 12000;                 // délai pour reprendre son siège après une coupure (F5) en pleine partie
const pendingLeaves = new Map();               // token -> { member, timer } : joueurs déconnectés dont le siège est gardé
const newToken = () => crypto.randomBytes(16).toString('hex');
const MEMBRES_MAX = 60;                        // dernier rempart mémoire : au-delà, « salle pleine ». Pas plus bas : UN script qui ouvre N sockets muettes remplirait la salle et la fermerait à tous (revue du 24/09)
const PAR_ADRESSE = 16;                        // par provenance : une soirée sur un même Wi-Fi (10 sièges au plus + quelques spectateurs) passe largement
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
// `identities` ne servait qu'à grossir : un jeton par visiteur, jamais relâché. Sur un serveur qui
// tourne des mois, c'est une fuite lente. On plafonne en supprimant les plus anciens (une Map itère
// dans l'ordre d'insertion), en épargnant les jetons encore utilisés ou en attente de reprise.
// Sans conséquence pour le joueur : le client renvoie son pseudo à chaque connexion.
const IDENT_MAX = 400;
function purgeIdentities() {
  if (identities.size <= IDENT_MAX) return;
  const vivants = new Set(members.map(m => m.token));
  for (const tok of identities.keys()) {
    if (identities.size <= IDENT_MAX) break;
    if (vivants.has(tok) || pendingLeaves.has(tok)) continue;
    identities.delete(tok);
  }
}

const room = {
  get members() { return members; },
  memberById: id => members.find(m => m.id === id),
  broadcast(obj) { const s = JSON.stringify(obj); for (const m of members) if (m.conn.readyState === 1) m.conn.send(s); },
  send(m, obj) { if (m && m.conn.readyState === 1) m.conn.send(JSON.stringify(obj)); },
  regle: '',                                   // règle surprise de la manche (public/regles.js), lue par les jeux dans startGame ; '' = aucune
};

// RÈGLE SURPRISE (23/12) : tirée ici juste avant chaque départ, quel que soit celui qui le demande. Si le jeu refuse de partir (pas assez
// de joueurs…), la règle de la manche précédente reste affichée et rien n'est compté.
const surprise = creerSurprise();
let vite = 1;                                  // pas de jeu par pas d'horloge : 2 pendant « vitesse double » (la diffusion garde sa cadence)
function lancer(ou, member) {
  const avant = room.regle, bots0 = dernierJeu === activeId && dernierSnap ? dernierSnap.botCount | 0 : 0;
  room.regle = surprise.tirer(activeId, members.filter(m => m.role === 'player').length + bots0, dailyOn && (activeId === 'tank' || activeId === 'bomb'), game && game.sansRegles ? game.sansRegles() : null);   // défi du jour : même carte pour tous, donc sans surprise
  garde(ou, () => game.onMessage(member, { t: 'start' }));
  if (game && !game.isIdle()) surprise.jouee(room.regle); else room.regle = avant;
}
function vitesse() { vite = gsCour === 'play' ? surprise.vitesse(room.regle, Date.now() - jeuDepuis) : 1; return vite; }

const VITE = process.env.SALLE_VITE ? 0.1 : 1;  // test/salle.mjs seulement (variable absente en production) : délais d'absence et de tournoi dix fois plus courts
const SYS = {};                                // pseudo-membre pour les messages SYSTÈME poussés aux jeux (jamais égal à un vrai membre -> seatOf renvoie -1)
function applyDaily() { if (game) game.onMessage(SYS, { t: 'daily', on: dailyOn }); }   // re-poussé à chaque création de jeu : le réglage survit aux changements de jeu
function ensureGame() { if (!game) { game = GAMES[activeId].create(room); applyDaily(); } }
// s : siège dans le jeu actif (la page marque la carte du joueur) · abs : 1 = absent, 2 = un bot joue à sa place
function roomMsg() { return { t: 'room', active: activeId, host: hostId(), daily: dailyOn, regles: surprise.reglage(), players: members.map(m => ({ id: m.id, name: m.name, role: m.role, ready: !!m.ready, s: m.siege, abs: m.absent || undefined })) }; }
// Game master = détenteur de la clé ADMIN_KEY s'il est connecté, sinon le joueur ARRIVÉ LE PREMIER (repli).
// Rang d'arrivée porté par l'identité (le jeton), pas par la position dans `members` : une reprise après F5
// remettait le membre en fin de liste, et l'hôte de repli perdait son rôle au profit du suivant.
const rangDe = m => (m.ident && m.ident.rang) || 0;
const parRang = () => members.slice().sort((a, b) => rangDe(a) - rangDe(b));   // ordre d'arrivée : sert aussi à l'ordre d'assise
function plusAncien(liste) { let b = null; for (const m of liste) if (!b || rangDe(m) < rangDe(b)) b = m; return b; }
function hostId() {
  const gm = members.find(m => m.gm);
  if (gm) return gm.id;
  const p = plusAncien(members.filter(m => m.role === 'player' && !m.absent)) || plusAncien(members.filter(m => m.role === 'player'));   // hôte parti de son clavier : la main passe
  return (p || plusAncien(members) || {}).id || null;
}
// Réglages de partie réservés au game master (messages routés vers les jeux via {t:'g',m}).
const GM_ONLY = new Set(['mode', 'preset', 'opt', 'bots', 'botdiff', 'arena', 'decor', 'wintarget', 'ff', 'gen', 'variant', 'rush', 'revenge', 'fade', 'lbreset', 'lives', 'terrain', 'item', 'fuse', 'bonus', 'match', 'circuit', 'laps', 'formule', 'sens', 'pouce', 'gp']);   // lives : nombre de vies du Foot · fuse/bonus : mèche et bonus de la Patate chaude · match : manches gagnantes du match (games/match.js) · circuit/laps/formule/sens/gp : Micro Machines
// …et parmi eux, ceux qui touchent à la mémoire DURABLE du site : réservés au détenteur de la clé admin, jamais à
// l'hôte de repli (le premier arrivant, quand l'admin est absent, pouvait effacer le classement de Pong).
const ADMIN_ONLY = new Set(['lbreset']);
// Joueurs BANNIS par le game master : clé → fin du bannissement (ms). Deux clés par joueur : son identité (l'onglet) et son
// appareil ('a:' + numéro du navigateur, cf. ws.js) — avec l'identité seule, ouvrir un nouvel onglet suffisait à revenir.
const exclus = new Map();
const finExclusion = (idIdent, appareil) => Math.max((idIdent && exclus.get(idIdent)) || 0, (appareil && exclus.get('a:' + appareil)) || 0);
const BANS = [0, 60, 600, 3600];                         // 0 = expulser (peut revenir tout de suite) ; sinon bannir 1 min / 10 min / 1 h
// PAUSE (06/11) : un joueur met en pause UNE fois par manche et ne reprend que SA pause ; le game master (clé) met en pause
// sans limite et reprend n'importe quelle pause. Filets : auteur parti (et pas de game master) ou pause de plus de 2 min →
// tout joueur peut reprendre. Reprise = décompte 3, 2, 1 diffusé ({ t: 'reprise', n }), puis le jeu repart.
const PAUSE_MAX_MS = 2 * 60 * 1000;
let gsCour = null, pauseDe = null, pauseT = 0, reprise = null;
const pausesFaites = new Set();                          // identités qui ont déjà mis en pause pendant la manche en cours
// Messages que seul le hub pousse aux jeux (pseudo-membre SYS) : refusés s'ils viennent d'un client
// (un spectateur pouvait activer en douce le défi du jour de Tanks/Bomberman).
const SYS_ONLY = new Set(['daily']);
// Commandes de partie réservées à ceux qui JOUENT : un spectateur ne lance pas, ne met pas en pause et n'abandonne pas pour les autres.
const PLAYER_ONLY = new Set(['start', 'pause', 'abort']);
// Avatar valide = court emoji SANS caractère HTML, ou data URL image en base64 strict.
// Indispensable : les clients l'injectent en innerHTML dans les cartes HUD (sinon injection possible).
const AV_OK = a => typeof a === 'string' && (
  (a.length <= 24 && !/[<>&"'`\\]/.test(a)) ||
  (a.length <= 20000 && /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/.test(a))
);
function sendAvatars(conn) {                       // à la connexion : avatars des membres déjà présents
  const seen = new Set();
  for (const m of members) {
    if (!m.name || !m.avatar || seen.has(m.name)) continue;
    seen.add(m.name);
    if (conn.readyState === 1) conn.send(JSON.stringify({ t: 'av', name: m.name, a: m.avatar }));
  }
}
function allReady() { const ps = members.filter(m => m.role === 'player' && !m.absent); return ps.length <= 1 || ps.every(m => m.ready); } // solo : pas de gate ; bots = non-membres → exclus → jamais bloquants ; un absent ne bloque plus personne
const pasPrets = () => members.filter(m => m.role === 'player' && !m.ready && !m.absent).map(m => m.name || 'Joueur');
// « Rejouer » vaut « Prêt » : garde de 2 s après la fin de manche, pour qu'un Espace encore tenu (tir de Tanks,
// bombe de Bomberman) ne marque personne prêt — ni ne relance la manche — avant qu'on ait vu l'écran de fin.
const GARDE_FIN = 2000;
let finT = 0;
// Départ automatique : le DERNIER joueur qui devient prêt (bouton ou Rejouer) lance la manche, à 2 joueurs au moins.
function departAuto(member) {
  if (!game || !game.isIdle() || (tour && tour.wait > 0)) return false;
  if (tour) return false;                                                   // en tournoi, c'est le compte à rebours qui lance
  if (members.filter(m => m.role === 'player').length < 2 || !allReady()) return false;
  asseoirSpectateurs();
  lancer('départ automatique', member);
  return true;
}
// Juste avant chaque départ (et après un changement de bots) : les spectateurs prennent les sièges libres, dans
// l'ordre d'arrivée (avant, il fallait trouver le bouton 🪑). Pas en fin de manche : le spectateur aurait repris,
// sur l'écran de fin, la ligne d'un joueur parti. onJoin revérifie les places et protège les sièges des bots.
function asseoirSpectateurs() {
  if (!game || !game.isIdle()) return;
  const specs = members.filter(m => m.role === 'spectator').sort((a, b) => rangDe(a) - rangDe(b));
  let ch = false;
  for (const m of specs) {
    // onJoin direct (pas joinGame) : un spectateur qui reste spectateur ne reçoit pas un « welcome » à chaque manche
    const r = garde('arrivée', () => game.onJoin(m));
    if (!game || !r || r.role === 'spectator') break;          // plus de siège libre : inutile d'essayer les suivants
    m.role = r.role; m.siege = r.seat; ch = true;
    if (r.hello) room.send(m, { t: 'g', g: activeId, m: r.hello });
  }
  if (ch) broadcastRoom();
}
/* Tournoi : une ligne PAR JOUEUR (identité), plus par pseudo (22/12). Avant, un joueur sans pseudo n'était jamais classé et deux
   joueurs au même pseudo cumulaient leurs points. Sans pseudo : « Joueur 1 », « Joueur 2 »… ; pseudo en double : « Zoé (2) ». */
function scoresTour() {
  const vus = new Map();
  return tour.lignes.map(l => {
    const m = members.find(x => x.ident.id === l.id);
    if (m) l.nom = m.name;                                                    // pseudo changé (ou enfin choisi) en cours de tournoi
    const nom = l.nom || 'Joueur ' + l.n, k = (vus.get(nom) || 0) + 1;
    vus.set(nom, k);
    return { name: k > 1 ? nom + ' (' + k + ')' : nom, pts: l.pts };
  }).sort((a, b) => b.pts - a.pts);
}
function compterManche(snap) {
  const assis = members.concat([...pendingLeaves.values()].map(x => x.member));   // un joueur en délai de grâce (F5) compte aussi
  const ps = (snap.players || []).filter(p => p.playing && p.place > 0 && !p.bot);
  for (const p of ps) {
    const m = assis.find(x => x.role === 'player' && x.siege === p.seat), nom = m ? m.name : (p.name || '');
    let l = m && tour.lignes.find(x => x.id === m.ident.id);
    // Revenu avec une identité neuve (onglet fermé puis rouvert) ou parti en cours de manche : il retrouve la ligne à son pseudo,
    // si personne d'autre ne l'occupe.
    if (!l && nom) l = tour.lignes.find(x => x.nom === nom && !assis.some(y => y.ident.id === x.id));
    if (!l) { l = { id: null, nom, n: tour.lignes.filter(x => !x.nom).length + 1, pts: 0 }; tour.lignes.push(l); }
    if (m) l.id = m.ident.id;
    l.nom = nom;
    l.pts += Math.max(1, ps.length - p.place + 1);
  }
}
// Tournoi SUR MESURE (22/12) : les jeux cochés, n manches au total (au-delà du nombre de jeux, on refait un tour). Mélangé, jamais
// deux fois le même jeu de suite s'il y en a plusieurs.
const TOUR_MAX = 20, TOUR_DEPART_MS = 8000 * VITE;
function ordreTour(jeux, n) {
  const o = [];
  while (o.length < n) {
    const l = jeux.slice();
    for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
    if (l.length > 1 && l[0] === o[o.length - 1]) l.push(l.shift());
    o.push(...l);
  }
  return o.slice(0, n);
}
// Départ AUTOMATIQUE : chaque manche part toute seule après 8 s dans le salon (le temps de voir le jeu ; toucher un réglage remet
// 8 s). Personne n'a à cliquer sur « Prêt » ; l'hôte peut lancer tout de suite avec « Démarrer ».
function armerDepart(ms) { if (tour) { tour.depart = Date.now() + (ms || TOUR_DEPART_MS); room.broadcast(tourMsg()); } }
function lancerManche() {
  tour.depart = 0;
  asseoirSpectateurs();
  lancer('départ du tournoi', SYS);
  if (!tour || !game || !game.isIdle()) return;
  if (!tour.seul) { tour.seul = true; room.broadcast({ t: 'note', m: '🏆 Il manque un adversaire : invite quelqu\'un ou ajoute un bot, la manche partira toute seule' }); }
  armerDepart(5000);
}
function tourMsg() {
  if (!tour) return { t: 'tour', on: false };
  return { t: 'tour', on: true, idx: tour.idx, total: tour.order.length, game: tour.order[Math.min(tour.idx, tour.order.length - 1)], suite: tour.order[tour.idx + 1] || null,
    dans: tour.depart ? Math.max(0, Math.ceil((tour.depart - Date.now()) / 1000)) : 0, scores: scoresTour() };
}
function broadcastRoom() { room.broadcast(roomMsg()); }
// Pas de temps FIXE. `setInterval(step, 1000/hz)` réarme le timer APRÈS le callback : la cadence
// réelle vaut 1000/(période + durée du tick), donc elle CHUTE quand la charge monte — mesuré à
// 51 Hz au lieu de 60 sur Pong à 10 joueurs, 27 au lieu de 30 sur Tanks. Le jeu tournait au ralenti,
// et d'autant plus qu'il y avait de monde (balle plus lente, décompte et power-ups rallongés d'autant).
// Ici le timer bat deux fois plus vite que le pas et un accumulateur rattrape : la cadence moyenne
// ne dépend plus de la charge.
let acc = 0, lastT = 0;
function tickLoop() {
  const now = Date.now();
  let dt = now - lastT; lastT = now;
  if (dt > 250) dt = 250;                       // reprise après une pause longue : pas de rattrapage explosif
  acc += dt;
  const hz0 = curHz;
  let n = 0, pas = 1000 / (curHz * vitesse());
  while (acc >= pas && n < 4 * vite && curHz === hz0) { acc -= pas; step(); n++; pas = 1000 / (curHz * vitesse()); }   // hz0 : step() peut changer de jeu (donc de cadence)
  if (acc > pas * 4) acc = 0;                   // retard irrattrapable : on repart proprement
}
function setLoop() {
  const hz = GAMES[activeId].meta.tickHz || 60;
  if (hz === curHz && loop) return;
  if (loop) clearInterval(loop);
  curHz = hz; acc = 0; lastT = Date.now();
  loop = setInterval(tickLoop, Math.max(1, Math.floor(500 / hz)));
}

function joinGame(member) {
  const r = game.onJoin(member) || { role: 'spectator' };
  member.role = r.role; member.siege = r.role === 'player' ? r.seat : -1;
  if (r.hello) room.send(member, { t: 'g', g: activeId, m: r.hello });
}

// BOTS GARDÉS d'un jeu à l'autre (22/12) : chaque jeu repart d'une partie neuve, donc sans bots. On retient ce que le game master
// a réglé (nombre, difficulté) et on le rejoue dans le jeu suivant, sans dépasser les places libres. Oublié quand la salle se vide.
let bots = { n: 0, diff: 1 }, botsTouches = false;
const NIVEAUX_PONG = ['easy', 'normal', 'hard', 'insane'];
function retenirBots(snap) {
  botsTouches = false;
  const d = activeId === 'pong' ? NIVEAUX_PONG.indexOf((snap.opts || {}).botDiff) : snap.botDiff;   // Pong range sa difficulté dans ses règles, en toutes lettres
  bots = { n: snap.botCount | 0, diff: d >= 0 ? Math.min(2, d) : bots.diff };
}
function reposerBots() {
  if (!game) return;
  const libres = GAMES[activeId].meta.max - members.filter(m => m.role === 'player').length;
  for (let i = Math.min(bots.n, libres); i > 0; i--) game.onMessage(SYS, { t: 'bots' });
  const pong = activeId === 'pong', tours = (bots.diff - 1 + (pong ? 4 : 3)) % (pong ? 4 : 3);      // les 10 jeux démarrent en « Normale » (1)
  for (let i = 0; i < tours; i++) game.onMessage(SYS, pong ? { t: 'opt', op: 'botdiff' } : { t: 'botdiff' });
}

/* JOUEUR ABSENT (22/12). Sans un geste pendant 20 s de jeu (touche, souris, doigt : la page le signale avec son ping), un joueur
   est prévenu et signalé aux autres ; 10 s plus tard un bot tient son siège. Au premier geste il reprend la main. Dans le salon,
   au bout d'une minute il ne bloque plus le départ des autres, et la main passe s'il était l'hôte. absent : 0 non · 1 signalé · 2 remplacé. */
const ABSENT_JEU = 20000 * VITE, ABSENT_RELAIS = 30000 * VITE, ABSENT_SALON = 60000 * VITE;
let jeuDepuis = 0, absentsT = 0;
const nomDe = m => m.name || 'Un joueur';
function present(member) {
  member.actif = Date.now();
  if (!member.absent) return;
  const relais = member.absent === 2; member.absent = 0;
  if (relais && game && game.onAbsent) garde('retour', () => game.onAbsent(member.siege, false));
  room.send(member, { t: 'absent', etat: 0 });
  broadcastRoom();
}
function surveillerAbsents(snap) {
  const now = Date.now();
  if (now - absentsT < 500) return;
  absentsT = now;
  let ch = false;
  for (const m of members) {
    if (m.role !== 'player') continue;
    const p = snap.players && snap.players[m.siege], joue = snap.gs === 'play' && p && p.playing && p.alive;
    if (joue) {
      const muet = now - Math.max(m.actif || 0, jeuDepuis);
      if (!m.absent && muet > ABSENT_JEU) {
        m.absent = 1; ch = true;
        room.send(m, { t: 'absent', etat: 1, dans: (ABSENT_RELAIS - ABSENT_JEU) / 1000 });
        for (const x of members) if (x !== m) room.send(x, { t: 'note', m: '💤 ' + nomDe(m) + ' ne joue plus' });
      } else if (m.absent === 1 && (muet > ABSENT_RELAIS || now - (m.actif || 0) > ABSENT_SALON)) {      // déjà absent au départ de la manche : relais immédiat
        if (game.onAbsent && garde('relais', () => game.onAbsent(m.siege, true))) {
          m.absent = 2; ch = true;
          room.send(m, { t: 'absent', etat: 2 });
          room.broadcast({ t: 'note', m: '🤖 Un bot joue à la place de ' + nomDe(m) });
        }
        if (!game) return;                                                  // le relais a levé une exception : partie relancée
      }
    } else if (snap.gs !== 'play' && snap.gs !== 'paused' && snap.gs !== 'countdown') {
      if (m.absent === 2) { m.absent = 1; ch = true; }                      // manche finie : le siège redevient le sien (startGame remet les bots à zéro)
      else if (!m.absent && now - (m.actif || 0) > ABSENT_SALON) { m.absent = 1; ch = true; room.send(m, { t: 'absent', etat: 1, dans: 0 }); }
    }
  }
  if (ch) { broadcastRoom(); const p = plusAncien(members.filter(x => x.role === 'player' && !x.absent && x.ready)); if (p) departAuto(p); }   // il ne manquait plus que l'absent
}

// Pronostics des éliminés (games/pronos.js). Les réussites vont dans un classement à part, « pronos », montré sur la fiche joueur.
const pronos = creerPronos();
let dernierSnap = null, dernierJeu = '';
function finPronos(snap) {
  const res = pronos.resultat(snap);
  if (!res.length) return;
  for (const r of res) {
    const m = members.find(x => x.ident.id === r.id), nom = m && m.name;
    if (!nom) continue;
    const b = board('pronos'), e = (own(b, nom) && b[nom]) || (b[nom] = { name: nom, paris: 0, bons: 0, pts: 0 });
    e.paris++; if (r.ok) e.bons++; e.pts += r.pts;
  }
  markDirty('pronos'); save();
  room.broadcast({ t: 'pronos', res: res.map(({ n, ok, pts }) => ({ n, ok, pts })) });
}

// Succès (games/succes.js) : un classement à part, « succes », que la fiche joueur lit avec les autres. Le mode triche ne débloque rien.
const entreeSucces = nom => { const b = board('succes'); return (own(b, nom) && b[nom]) || (b[nom] = { name: nom }); };
function finSucces(snap) {
  let ch = false;
  for (const m of members) {
    const q = m.role === 'player' && m.name && !m.triche ? bilan(snap, m.siege, activeId, room.regle, Date.now()) : null;
    if (q) { compter(entreeSucces(m.name), q); ch = true; }
  }
  if (ch) { markDirty('succes'); save(); }
}
function finTournoi() {                                    // au moins deux inscrits ; premiers ex æquo : tous vainqueurs
  const l = tour.lignes.filter(x => x.nom); if (tour.lignes.length < 2 || !l.length) return;
  const max = Math.max(...tour.lignes.map(x => x.pts)); for (const x of l) tournoi(entreeSucces(x.nom), x.pts === max);
  markDirty('succes'); save();
}

function pick(id) {
  // own() : GAMES['constructor'] renvoyait la fonction Object (clé héritée) → TypeError hors filet → processus mort
  if (typeof id !== 'string' || !own(GAMES, id) || id === activeId) return;
  if (game && !game.isIdle()) return;          // changement de jeu autorisé seulement hors partie
  if (game && game.dispose) garde('fermeture du jeu', () => game.dispose());
  activeId = id; game = null; room.regle = '';
  garde('changement de jeu', () => { ensureGame(); for (const m of parRang()) joinGame(m); reposerBots(); });   // tout le monde rejoint le nouveau jeu, par ordre d'arrivée
  // Les « Prêt » valaient pour l'ANCIEN jeu : avec le départ automatique, le nouveau serait parti avant d'être réglé.
  for (const m of members) m.ready = false;
  fullNext = true; pendingFx = []; prevPlayers = null;   // autre jeu = autres clés et autres sièges : on repart d'un instantané complet
  setLoop(); broadcastRoom();
}

// FILET DE SÉCURITÉ. Une exception dans le code d'un jeu (tick ou message) remontait jusqu'à la boucle
// et tuait le processus Node — donc le site entier, pour tout le monde. C'est la panne du 21/09
// (`CELL is not defined` dans Bomberman). On la journalise et on repart d'une partie NEUVE du même
// jeu : la manche en cours est perdue, pas le site. Journal et note limités à une fois par 5 s, au cas
// où un jeu planterait à chaque tick (il ne ferait alors que se relancer en boucle, sans tomber).
let incidentT = 0;
function incident(ou, e) {
  const now = Date.now();
  if (now - incidentT > 5000) {
    console.error('[hub] ' + activeId + ' · ' + ou + ' a levé une exception : partie relancée\n' + ((e && e.stack) || e));
    for (const m of members) room.send(m, { t: 'note', m: '⚠ Incident de jeu : la manche a été relancée' });
  }
  incidentT = now;
  try { if (game && game.dispose) game.dispose(); } catch (e2) {}
  game = null; room.regle = '';
  try { ensureGame(); for (const m of parRang()) joinGame(m); reposerBots(); }
  catch (e3) { console.error('[hub] relance impossible : ' + ((e3 && e3.stack) || e3)); game = null; }
  fullNext = true; pendingFx = []; prevPlayers = null;
  broadcastRoom();
}
// Tout appel au code d'un jeu HORS de tick/onMessage (arrivée, départ — y compris dans le minuteur de grâce —,
// renommage, départ forcé, défi du jour…) passe par ce filet : une exception relance la partie au lieu de tuer
// le processus. (Un joueur « constructor » qui quittait en pleine manche tuait le serveur 12 s plus tard.)
function garde(ou, fn) { try { return fn(); } catch (e) { incident(ou, e); return undefined; } }

function gererPause(member) {
  if (gsCour === 'play') {                                   // mettre en pause
    if (reprise) return;
    if (!member.gm && pausesFaites.has(member.ident.id)) { room.send(member, { t: 'denied', why: 'pause1' }); return; }
    if (!member.gm) pausesFaites.add(member.ident.id);
    pauseDe = member.id; pauseT = Date.now();
    garde('pause', () => game.onMessage(member, { t: 'pause' }));
    room.broadcast({ t: 'note', m: '⏸ Pause de ' + (member.name || 'un joueur') });
  } else if (gsCour === 'paused') {                          // reprendre : décompte 3, 2, 1, puis le jeu repart
    if (reprise) return;
    const auteurLa = members.some(x => x.id === pauseDe), gmLa = members.some(x => x.gm);
    if (!(member.gm || member.id === pauseDe || (!auteurLa && !gmLa) || Date.now() - pauseT > PAUSE_MAX_MS)) { room.send(member, { t: 'denied', why: 'reprise' }); return; }
    let n = 3;
    room.broadcast({ t: 'reprise', n });
    reprise = setInterval(() => {
      if (gsCour !== 'paused') { clearInterval(reprise); reprise = null; room.broadcast({ t: 'reprise', n: 0 }); return; }   // abandon, fin, changement de jeu
      if (--n > 0) { room.broadcast({ t: 'reprise', n }); return; }
      clearInterval(reprise); reprise = null; pauseDe = null;
      room.broadcast({ t: 'reprise', n: 0 });
      if (game) garde('reprise', () => game.onMessage(SYS, { t: 'pause' }));
    }, 1000);
  }
}

// Nombre d'éléments identiques au début de deux tableaux (éléments simples ou couples [x, y]).
function debutCommun(a, b) {
  const n = Math.min(a.length, b.length);
  let k = 0;
  for (; k < n; k++) {
    const u = a[k], v = b[k];
    if (u === v) continue;
    if (!Array.isArray(u) || !Array.isArray(v) || u.length !== v.length || u.some((x, i) => x !== v[i])) break;
  }
  return k;
}

function step() {
  if (members.length === 0) return;                 // personne connecté : rien à simuler/diffuser
  const gid0 = activeId;
  let snap;
  try { ensureGame(); snap = game.tick(); } catch (e) { incident('tick', e); return; }   // création comprise
  const idleNow = game.isIdle();
  if (wasIdle && !idleNow) { let ch = false; for (const m of members) if (m.ready) { m.ready = false; ch = true; } if (ch) broadcastRoom(); } // manche lancée : on réarme les « Prêt »
  if (wasIdle && !idleNow) { pausesFaites.clear(); if (pronos.vider()) room.broadcast({ t: 'pronos', l: [] }); }      // nouvelle manche : chacun retrouve sa pause et son pronostic
  if (snap) {
    if (snap.gs === 'play' && gsCour !== 'play') jeuDepuis = Date.now();          // début de manche ou reprise après une pause : l'absence se compte à partir de là
    if (botsTouches) retenirBots(snap);
    dernierSnap = snap; dernierJeu = activeId;
    surveillerAbsents(snap);
    if (!game) return;                                                            // relance de sécurité pendant la surveillance
  }
  gsCour = snap ? snap.gs : null;
  const finDeManche = !wasIdle && idleNow;
  if (finDeManche && snap && snap.gs === 'over') { finT = Date.now(); finPronos(snap); finSucces(snap); }   // garde de 2 s : vraie fin de manche seulement (pas un abandon)
  else if (finDeManche && tour) armerDepart();                          // manche de tournoi abandonnée : elle sera rejouée
  if (tour && finDeManche && snap && snap.gs === 'over') {                         // manche de tournoi terminée : points selon le classement (bots exclus)
    compterManche(snap);
    tour.idx++;
    if (tour.idx >= tour.order.length) {                                           // tournoi fini : podium chez tous, puis on libère
      room.broadcast({ t: 'tour', on: false, done: true, scores: scoresTour() }); finTournoi();
      tour = null;
    } else { tour.wait = Math.max(30, Math.round(curHz * 11 * VITE)); room.broadcast(tourMsg()); }   // ~11 s : ralenti final, plus belle action (~8 s à eux deux), puis la carte de fin
  }
  wasIdle = idleNow;
  if (tour && tour.wait > 0 && --tour.wait <= 0) { tour.wait = 0; pick(tour.order[tour.idx]); armerDepart(); }   // au jeu suivant !
  if (tour && tour.depart && Date.now() >= tour.depart && game && game.isIdle()) lancerManche();
  // Jeu changé PENDANT ce pas (transition de tournoi) : `snap` appartient à l'ANCIEN jeu. Il partait étiqueté
  // du nouveau (g = activeId) ; on le jette, le pas suivant envoie l'instantané complet du nouveau jeu.
  if (snap && activeId === gid0) {
    frameNo++;
    if (snap.fx && snap.fx.length) pendingFx.push.apply(pendingFx, snap.fx);   // conservés même si ce tick n'est pas diffusé
    // plein régime en jeu ; en lobby/pause/fin on diffuse ~4×/s (économie CPU/réseau)
    const live = snap.gs === 'play' || snap.gs === 'countdown';
    const parts = (snap.connected || 0) + (snap.botCount || 0);
    const halve = live && curHz >= 60 && parts >= 7;      // Pong à 7 participants et + : 30 Hz (les clients interpolent)
    // Vitesse double : un pas sur deux est diffusé, le débit et la cadence d'affichage ne changent pas. Sauf aux jeux à pas lent (Tron, Snake :
    // une case par pas) : sauter un pas ferait couper les virages.
    const lent = curHz <= 20, stride = live ? (halve ? 2 : 1) * (lent ? 1 : vite) : Math.max(1, Math.round(curHz / 4));
    if (frameNo % stride === 0) {
      const full = { t: 'state', g: activeId, ...snap, fx: pendingFx, shz: Math.round(curHz * vite / stride), surp: room.regle, sx: vite };
      pendingFx = [];
      // Filet d'instantané complet : ~10 s en jeu, 30 s hors jeu, et à chaque changement de phase (gs). Hors jeu
      // presque rien ne bouge : un onglet oublié dans le lobby recevait un état complet toutes les 2 s, 7,8 Mo/h
      // pour RIEN (mesuré le 23/09), sur un plan Render limité à 5 Go/mois. En jeu, le complet des 2 s pesait
      // 13 à 30 % du débit selon le jeu (mesuré le 24/09) alors que le protocole est ordonné et fiable : le filet
      // ne sert qu'en cas de défaut de reconstitution. Un arrivant reçoit toujours un complet immédiat (fullNext).
      const gsCh = snap.gs !== prevGsSent && Date.now() - gsFullT >= 2000;   // borné : pause/reprise ×20/s multipliait le débit par 5
      const wasFull = fullNext || gsCh || frameNo % (curHz * (live ? 10 : 30)) < stride;
      prevGsSent = snap.gs;
      if (wasFull) gsFullT = Date.now();
      if (wasFull) { prevSent = {}; fullNext = false; }
      if (TRACE) console.log('[trace] f=' + frameNo + ' stride=' + stride + ' full=' + wasFull + ' membres=' + members.length);
      const out = {};
      for (const k in full) {
        const v = full[k];
        if (v === undefined || k === 'players') continue;   // undefined : le jeu l'omet déjà (delta grid/geo) ; players : delta dédié ci-dessous
        if (k === 'fx') { if (v.length) out.fx = v; continue; }   // absent = aucun effet (le client remet fx = [])
        if (k === 'g') { if (wasFull) out.g = v; continue; }     // dans les complets seulement (cf. ALWAYS)
        if (ALWAYS.has(k)) { out[k] = v; continue; }
        const sv = JSON.stringify(v);
        if (prevSent[k] !== sv) { out[k] = v; prevSent[k] = sv; }
      }
      // `players` pèse ~79 % du paquet alors que presque tout y est statique (pseudo, siège, équipe, bot…).
      // On n'envoie donc que les joueurs — et les champs — réellement modifiés, sous forme [index, {champs}].
      // Les instantanés COMPLETS (arrivée, changement de jeu, filet des 2 s) portent le tableau entier :
      // le client a donc toujours une base saine sur laquelle appliquer les deltas suivants.
      const ps = full.players;
      if (Array.isArray(ps)) {
        if (wasFull || !prevPlayers || prevPlayers.length !== ps.length) out.players = ps;
        else {
          const pd = [], suites = members.every(m => m.conn.suites);   // un onglet resté ouvert sur l'ancienne version : tableaux entiers pour tous
          for (let i = 0; i < ps.length; i++) {
            const p = ps[i], old = prevPlayers[i], d = {};
            let any = false, sx = null;
            for (const f in p) {
              const a = p[f], b = old[f];
              if (a === b) continue;                                                                 // primitifs : comparaison directe
              if (a && typeof a === 'object' && JSON.stringify(a) === JSON.stringify(b)) continue;   // tableaux/objets (buffs…)
              any = true;
              // Tableau qui s'allonge par la FIN (traînée de Tron, 95 % de son débit) : seule la suite part, [longueur gardée, éléments].
              // Tron tombe ainsi de 46 à 7 Ko/s par joueur à 10, de 19 à 3 à 4 (mesuré le 22/12).
              if (suites && Array.isArray(a) && Array.isArray(b)) {
                const k = debutCommun(a, b);
                if (k >= 4 && k * 2 >= a.length) { (sx || (sx = {}))[f] = [k, a.slice(k)]; continue; }
              }
              d[f] = a;
            }
            if (any) pd.push(sx ? [i, d, sx] : [i, d]);
          }
          if (pd.length) out.pd = pd;
        }
        prevPlayers = ps;     // les jeux reconstruisent leurs objets joueur à chaque tick : garder la référence est sûr
      }
      // Hors jeu, un message qui n'apporte RIEN (ni clé changée, ni joueur modifié, ni effet) n'est pas envoyé.
      // (Pas de `return` : les classements et le défi du jour, diffusés juste après, doivent toujours partir.)
      const vide = !live && !wasFull && !out.pd && !(out.fx && out.fx.length) && Object.keys(out).every(k => ALWAYS.has(k));
      if (!vide) {
        const buf = wsFrame(JSON.stringify(out));          // encodée une seule fois pour tous les clients
        for (const m of members) if (m.conn.readyState === 1) m.conn.sendRaw(buf);
      }
    }
  }
  if (anyDirty()) { for (const gid of dirtyGames()) { const s = lbMsg(gid); for (const m of members) if (m.conn.readyState === 1) m.conn.send(s); } clearDirty(); }
  if (dailyChanged()) { const s = dailyMsg(); for (const m of members) if (m.conn.readyState === 1) m.conn.send(s); }   // classement du jour (drapeau séparé : ne doit pas passer par lbMsg)
}

// Débit par connexion (seau à jetons) : DEBIT messages/s en régime, rafales de SEAU_MAX.
// Un humain plafonne vers 15-20 messages/s (les commandes ne partent qu'aux CHANGEMENTS de touche,
// la répétition automatique du clavier est ignorée par les 5 jeux) : 40/s laisse une marge large.
// Au-delà, les messages sont IGNORÉS ; une inondation soutenue (REJETS_MAX rejets dans la fenêtre)
// coupe la connexion. Le serveur est unique : un client détraqué ne doit pas l'accaparer.
const DEBIT = 40, SEAU_MAX = 80, REJETS_MAX = 500, REJETS_FENETRE = 5000;
// Le seau borne le NOMBRE de messages, pas ce qu'ils déclenchent en sortie : un avatar (20 Ko) renvoyé en boucle
// était rediffusé à chaque membre (1,1 Mo/s par témoin, mesuré le 24/09 — le quota du mois en quelques minutes).
// Les messages qui déclenchent une diffusion sont donc DIFFÉRÉS : appliqués tout de suite si le précédent date de
// plus de `ms`, sinon une seule fois à l'échéance, avec la DERNIÈRE valeur reçue (rien n'est perdu, rien ne s'accumule).
function differer(member, cle, ms, fn) {
  const L = member.lim || (member.lim = {});
  const e = L[cle] || (L[cle] = { last: 0, timer: null, fn: null });
  e.fn = fn;
  if (e.timer) return;
  const go = () => { e.timer = null; e.last = Date.now(); const f = e.fn; e.fn = null; if (f && members.includes(member)) f(); };
  const reste = e.last + ms - Date.now();
  if (reste <= 0) go(); else e.timer = setTimeout(go, reste);
}
const EMOTES = new Set(['👍', '😂', '😮', '😡', '🎉', '🔥', '😎', '🤝', '💀', '🫡']);   // = EMOTES de public/app.js
function wire(member) {                          // (re)branche les handlers d'une socket sur un membre donné
  const conn = member.conn;
  let seau = SEAU_MAX, seauT = Date.now(), rejets = 0, rejetsT = seauT;
  conn.onMessage(raw => {
    const now = Date.now();
    // max(0, …) : si l'horloge système recule (resynchronisation), le seau ne doit pas plonger sous zéro
    // et bloquer plusieurs secondes les commandes d'un joueur honnête (relâchements compris).
    seau = Math.min(SEAU_MAX, seau + Math.max(0, now - seauT) * DEBIT / 1000); seauT = now;
    if (seau < 1) {
      if (now - rejetsT > REJETS_FENETRE) { rejets = 0; rejetsT = now; }
      if (++rejets > REJETS_MAX) { try { conn.socket.destroy(); } catch {} }
      return;
    }
    seau -= 1;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t !== 'png' || m.a) present(member);             // le ping automatique ne prouve rien, sauf s'il porte a:1 (un geste depuis le précédent)
    if (m.t === 'name') {
      let nm = (typeof m.name === 'string' ? m.name : '').replace(/[<>&"']/g, '').trim().slice(0, 12);   // assaini à la source : les clients l'injectent en innerHTML
      // Jamais une clé héritée d'Object (« constructor », « __proto__ », « toString »…) : les pseudos servent de clés
      // aux classements, au défi du jour et au tournoi. « __proto__ » y écrivait dans Object.prototype (pollution
      // qui survivait à toute relance), « constructor » faisait lever chaque fin de manche.
      while (nm && nm in Object.prototype) nm = nm.slice(0, 11) + '_';
      differer(member, 'name', 1000, () => {       // au plus un renommage par seconde ; identique = rien
        if (nm === member.name) return;
        member.ident.name = nm; member.name = nm;
        if (nm) {                                  // l'avatar suit le pseudo (= le profil)
          if (member.avatar) setAvatar(nm, member.avatar);
          else { const st = getAvatar(nm); if (st) member.avatar = st; }
          if (member.avatar) room.broadcast({ t: 'av', name: nm, a: member.avatar });
        }
        if (game && game.onRename) garde('renommage', () => game.onRename(member));
        broadcastRoom();
      });
    } else if (m.t === 'auth') {
      // Le client présente la clé admin : il devient game master (vérifié ici, donc non usurpable),
      // et hostId() le fait passer DEVANT le titulaire par défaut — il reprend la main en arrivant.
      // On répond toujours : l'échec était silencieux, donc indiscernable d'un bug (retour de test).
      const KEY = process.env.ADMIN_KEY;
      if (!KEY) { room.send(member, { t: 'gm', ok: false, why: 'nokey' }); return; }
      if (typeof m.key !== 'string' || m.key !== KEY) { room.send(member, { t: 'gm', ok: false, why: 'bad' }); return; }
      if (!member.gm) { member.gm = true; broadcastRoom(); }
      room.send(member, { t: 'gm', ok: true });
    } else if (m.t === 'pick') {
      if (tour) return;                              // pendant un tournoi, c'est lui qui choisit les jeux
      if (member.id !== hostId()) { room.send(member, { t: 'denied' }); return; }
      pick(m.id);
    } else if (m.t === 'tour') {
      if (member.id !== hostId()) return;            // réservé à l'hôte
      garde('création du jeu', ensureGame); if (!game) return;
      if (tour) { tour = null; room.broadcast({ t: 'tour', on: false }); }                  // annulation
      else if (game.isIdle()) {
        const tous = META.map(g => g.id), choix = Array.isArray(m.jeux) ? tous.filter(id => m.jeux.includes(id)) : [], jeux = choix.length ? choix : tous;
        tour = { order: ordreTour(jeux, Number.isInteger(m.n) ? Math.max(1, Math.min(TOUR_MAX, m.n)) : jeux.length), idx: 0, lignes: [], wait: 0, depart: 0 };
        pick(tour.order[0]);                               // no-op si c'est déjà le jeu actif
        armerDepart();
      }
    } else if (m.t === 'g') {
      if (!m.m || typeof m.m !== 'object') return;
      const t = m.m.t;
      garde('création du jeu', ensureGame); if (!game) return;
      if (SYS_ONLY.has(t)) return;                                                          // réservé au hub (pseudo-membre SYS)
      if (ADMIN_ONLY.has(t) && !member.gm) { room.send(member, { t: 'denied' }); return; } // mémoire durable : clé admin seulement
      if (GM_ONLY.has(t) && member.id !== hostId()) { room.send(member, { t: 'denied' }); return; } // réglages : game master seulement
      if (PLAYER_ONLY.has(t) && member.role === 'spectator') { room.send(member, { t: 'denied', why: 'spec' }); return; } // lancer/pause/abandon : joueurs seulement
      if (t === 'abort' && !member.gm && members.some(x => x.gm)) { room.send(member, { t: 'denied', why: 'gm' }); return; } // croix « arrêter la partie » : le game master (clé) seul, quand il est connecté (06/11)
      if (t === 'pause') { gererPause(member); return; }                                  // règles de pause et reprise en 3-2-1 (ci-dessous)
      if (t === 'start' && tour) { if (tour.wait <= 0 && member.id === hostId() && game.isIdle()) lancerManche(); return; }   // tournoi : l'hôte devance le compte à rebours, les autres le laissent courir
      if (tour && tour.depart && GM_ONLY.has(t)) armerDepart();                            // il règle la manche : on lui laisse le temps
      if (t === 'bots' || t === 'botdiff' || (t === 'opt' && m.m.op === 'botdiff')) botsTouches = true;
      if (t === 'start' && game.isIdle() && Date.now() - finT < GARDE_FIN) return;          // 2 s après une fin de manche : Espace encore tenu (tir, bombe), pas un « Rejouer »
      if (t === 'start' && game.isIdle() && !allReady()) {                                 // gate « Prêt » : démarrage seulement si tous les joueurs sont prêts
        // « Rejouer » (Espace / clic sur l'écran de fin) vaut « Prêt » : un geste au lieu de deux. Celui qui complète la salle lance la manche.
        if (member.role === 'player' && !member.ready) { member.ready = true; broadcastRoom(); }
        if (!allReady()) { room.send(member, { t: 'notready', wait: pasPrets() }); return; }
      }
      if (t === 'start' && game.isIdle()) { asseoirSpectateurs(); lancer('départ', member); return; }   // sièges libres : pris juste avant le départ
      if (room.regle === 'inverse' && gsCour !== 'lobby') m.m = inverser(activeId, m.m);
      try {
        // Panne SIMULÉE, pour le test de fumée seulement (variable absente en production) : vérifie le filet.
        if (process.env.SMOKE_FAULT && t === '__panne') throw new Error('panne simulée (test de fumée)');
        game.onMessage(member, m.m);
      } catch (e) { incident('message « ' + t + ' »', e); }
      if (t === 'bots') asseoirSpectateurs();                                               // un bot retiré libère un siège
    } else if (m.t === 'avatar') {
      const a = (m.a === null || m.a === undefined || m.a === '') ? '' : m.a;
      if (a !== '' && !AV_OK(a)) return;            // format refusé : on ignore silencieusement
      differer(member, 'av', 5000, () => {          // au plus un changement toutes les 5 s ; identique = ni diffusion ni écriture
        if (a === member.avatar) return;
        member.avatar = a;
        if (member.name) { setAvatar(member.name, a || null); room.broadcast({ t: 'av', name: member.name, a }); }
      });
    } else if (m.t === 'ready') {
      const v = !!m.v;
      differer(member, 'ready', 250, () => {        // au plus 4 bascules par seconde, chacune rediffusant la salle
        if (v === !!member.ready) return;
        member.ready = v; broadcastRoom();
        if (v) departAuto(member);                   // le dernier « Prêt » lance la manche
      });
    } else if (m.t === 'reseat') {
      if (member.role === 'spectator') { garde('création du jeu', ensureGame); if (game && game.isIdle()) { garde('arrivée', () => joinGame(member)); broadcastRoom(); } } // spectateur : tente de prendre un siège libéré (hors partie ; onJoin re-vérifie)
    } else if (m.t === 'forcestart') {
      if (tour) return;                              // en tournoi, le départ est automatique (« Démarrer » le devance)
      if (member.id === hostId()) { garde('création du jeu', ensureGame); if (game && game.isIdle()) { asseoirSpectateurs(); lancer('départ forcé', member); } } // l'hôte force le départ malgré des joueurs pas prêts
    } else if (m.t === 'kick') {
      // EXPULSER (ban 0 : coupé, peut revenir tout de suite) ou BANNIR (ban = 60 / 600 / 3600 s : reconnexions refusées
      // jusque-là) un joueur — clé admin seulement. Dans les deux cas il est prévenu et coupé SANS délai de grâce (son siège
      // part tout de suite, comme un abandon).
      if (!member.gm) { room.send(member, { t: 'denied' }); return; }
      const cible = members.find(x => x.id === m.id), ban = BANS.includes(m.ban) ? m.ban : 0;
      if (!cible || cible === member || cible.gm) return;
      for (const [k, v] of exclus) if (v < Date.now()) exclus.delete(k);
      // Même navigateur que le game master (il essaie dans deux onglets) : l'appareil n'est pas banni, sinon il se fermerait sa propre porte.
      const app = cible.conn.appareil && cible.conn.appareil !== member.conn.appareil ? cible.conn.appareil : '';
      if (ban) { const fin = Date.now() + ban * 1000; exclus.set(cible.ident.id, fin); if (app) exclus.set('a:' + app, fin); }
      for (const x of members.filter(x => x === cible || (ban && app && x.conn.appareil === app && !x.gm))) {   // banni : ses autres onglets aussi
        const conn = x.conn; x.exclu = true;
        room.send(x, { t: 'exclu', min: ban / 60 });
        setTimeout(() => { try { conn.socket.end(); } catch {} }, 200).unref();
      }
      room.broadcast({ t: 'note', m: ban ? '⛔ ' + (cible.name || 'Un joueur') + ' est banni ' + (ban >= 3600 ? '1 h' : ban / 60 + ' min') + ' par le game master' : '👢 ' + (cible.name || 'Un joueur') + ' a été expulsé par le game master' });
    } else if (m.t === 'kickbot') {
      if (!member.gm) { room.send(member, { t: 'denied' }); return; }
      garde('création du jeu', ensureGame);
      if (game && game.onKick && Number.isInteger(m.seat)) { garde('exclusion', () => game.onKick(m.seat)); botsTouches = true; }
    } else if (m.t === 'triche') {
      // MODE TRICHE (05/11) : réservé au détenteur de la clé admin (member.gm, jamais l'hôte de repli). Les jeux lisent
      // member.triche (Micro : turbo tant qu'Espace est tenu, Sumo : charges sans recharge, Tanks : tir sans délai ni limite,
      // Pong : bouclier tant qu'Espace est tenu, Bomberman : bombes sans limite, Patate : sprint sans fatigue).
      if (!member.gm) { room.send(member, { t: 'denied' }); return; }
      member.triche = !!m.on;
      room.send(member, { t: 'triche', on: member.triche });
    } else if (m.t === 'adminreset') {
      const KEY = process.env.ADMIN_KEY;            // réinitialisation de TOUS les classements (réservée au détenteur de la clé admin)
      if (KEY && typeof m.key === 'string' && m.key === KEY) { for (const meta of META) reset(meta.id); reset('pronos'); reset('succes'); resetDaily(); }  // reset marque dirty → step() rediffuse les classements vides à tous (le global et le défi du jour se recalculent)
    } else if (m.t === 'emote') {
      if (typeof m.e === 'string' && EMOTES.has(m.e) && Date.now() - (member.lastEmote || 0) > 700) { member.lastEmote = Date.now(); room.broadcast({ t: 'emote', id: member.id, name: member.name, e: m.e }); } // émote de la liste, diffusée à tous (anti-spam 700 ms)
    } else if (m.t === 'daytoggle') {
      // (nom distinct de la diffusion serveur {t:'daily'} : jamais le même type dans les deux sens)
      if (member.id !== hostId()) { room.send(member, { t: 'denied' }); return; }   // réglage de plateforme : game master seulement
      dailyOn = !dailyOn; garde('défi du jour', () => { ensureGame(); applyDaily(); }); broadcastRoom();
      room.broadcast({ t: 'note', m: dailyOn ? '🎲 Défi du jour activé — même carte pour tout le monde aujourd\'hui' : '🎲 Défi du jour désactivé' });
    } else if (m.t === 'regles') {
      if (member.id !== hostId()) { room.send(member, { t: 'denied' }); return; }   // règles surprises : fréquence et règles écartées, au game master
      differer(member, 'regles', 150, () => { surprise.regler(m); broadcastRoom(); });
    } else if (m.t === 'dayreq') {
      if (Date.now() - (member.dayreqT || 0) < 1000) return;                        // à l'ouverture du panneau : une fois par seconde suffit
      member.dayreqT = Date.now();
      if (member.conn.readyState === 1) member.conn.send(dailyMsg());               // rafraîchit le classement du jour
    } else if (m.t === 'chat') {
      // mini-chat de salon : assaini À LA SOURCE (les clients l'affichent en texte, mais on ne prend aucun risque)
      const txt = (typeof m.m === 'string' ? m.m : '').replace(/[<>&"'`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 140);
      if (!txt || Date.now() - (member.lastChat || 0) < 900) return;                // anti-spam 900 ms
      member.lastChat = Date.now();
      const rec = { t: 'chat', id: member.id, name: member.name || 'Joueur', m: txt };
      chatLog.push(rec); if (chatLog.length > CHAT_MAX) chatLog.shift();
      room.broadcast(rec);
    } else if (m.t === 'prono') {
      if (pronos.parier(member.ident.id, member.name, member.role === 'player' ? member.siege : -1, m.seat, gsCour === 'play' ? dernierSnap : null)) room.broadcast({ t: 'pronos', l: pronos.liste() });
    } else if (m.t === 'png') {
      // ts NUMÉRIQUE seulement : une chaîne de 60 Ko était renvoyée telle quelle (2,4 Mo/s d'écho sans coupure)
      if (member.conn.readyState === 1) member.conn.send(JSON.stringify({ t: 'png', ts: typeof m.ts === 'number' && isFinite(m.ts) ? m.ts : 0 })); // écho pour mesurer le ping
    }
  });
  member.conn.onClose(() => {
    members = members.filter(x => x !== member);
    if (members.length === 0) { tour = null; bots = { n: 0, diff: 1 }; }   // salle vide : le tournoi tombe, les bots sont oubliés
    if (game && member.role === 'player' && !game.isIdle() && !member.exclu) {
      // partie en cours : on garde le siège quelques secondes pour une reprise (F5) au lieu d'éliminer tout de suite
      const tok = member.token;
      const avant = pendingLeaves.get(tok);
      if (avant) {                                     // déjà une grâce sur ce jeton : on la SOLDE (avant, écrasée → siège fantôme « connecté »)
        clearTimeout(avant.timer);
        if (avant.member !== member && game) garde('départ', () => game.onLeave(avant.member));
      }
      const timer = setTimeout(() => { pendingLeaves.delete(tok); if (game) garde('départ', () => game.onLeave(member)); broadcastRoom(); }, RECONNECT_GRACE);
      pendingLeaves.set(tok, { member, timer });
    } else if (game) {
      garde('départ', () => game.onLeave(member));
      const p = plusAncien(members.filter(x => x.role === 'player'));
      if (p && p.ready) departAuto(p);               // le partant était le seul pas prêt : on ne fait pas attendre les autres
    }
    broadcastRoom();
  });
}

// Accueil commun aux trois façons d'arriver (nouveau, reprise après coupure, reprise d'une socket fantôme).
function accueillir(member, conn) {
  member.actif = Date.now();
  garde('création du jeu', ensureGame);
  conn.send(JSON.stringify({ t: 'hello', you: { id: member.id, name: member.name, token: member.token }, games: META, active: activeId }));
  if (game) garde('arrivée', () => joinGame(member));  // onJoin idempotent : une reprise retrouve son siège (welcome)
  sendAvatars(conn);
  for (const meta of META) conn.send(lbMsg(meta.id)); // tous les classements (sinon vides au changement de jeu sans recharger)
  conn.send(lbMsg('pronos')); conn.send(lbMsg('succes'));
  if (tour) conn.send(JSON.stringify(tourMsg()));     // tournoi en cours : resynchronise le bandeau
  conn.send(dailyMsg());                              // classement du jour
  if (chatLog.length) conn.send(JSON.stringify({ t: 'chatlog', log: chatLog }));   // contexte du mini-chat
  fullNext = true;                                    // l'arrivant n'a aucun état : prochain instantané COMPLET (sinon il reçoit un delta illisible)
  broadcastRoom();
  wire(member);
}

function onConnection(conn, token) {
  if (typeof token !== 'string' || !token || token.length > 64) token = null;
  // 0. Joueur exclu par le game master : refusé jusqu'à la fin de son exclusion (prévenu, pas de reconnexion en boucle).
  const idExclu = token && identities.get(token), finExclu = finExclusion(idExclu && idExclu.id, conn.appareil);
  if (finExclu > Date.now()) {
    conn.send(JSON.stringify({ t: 'exclu', min: Math.max(1, Math.ceil((finExclu - Date.now()) / 60000)) }));
    setTimeout(() => { try { conn.socket.end(); } catch {} }, 200).unref();
    return;
  }
  // 1. Reprise dans le délai de grâce : on réutilise le membre existant (même siège, état du jeu conservé).
  const pend = token && pendingLeaves.get(token);
  if (pend) {
    clearTimeout(pend.timer); pendingLeaves.delete(token);
    const member = pend.member; member.conn = conn; member.ready = false; members.push(member);
    accueillir(member, conn);
    return;
  }
  // 2. Jeton porté par un membre ENCORE CONNECTÉ : le même onglet revient après une perte de réseau alors que sa
  //    socket fantôme n'est pas encore tombée, ou l'onglet a été dupliqué. La nouvelle connexion REPREND le membre
  //    (même id, même siège) au lieu d'en créer un second ; l'ancienne est prévenue (« remplacé », le client ne se
  //    reconnecte pas) puis fermée, SANS déclencher le départ du membre.
  const vivant = token && members.find(m => m.token === token);
  if (vivant) {
    const old = vivant.conn;
    old._close = null; old._msg = null;
    try { old.send(JSON.stringify({ t: 'remplace' })); old.socket.end(); } catch {}
    setTimeout(() => { try { old.socket.destroy(); } catch {} }, 1000).unref();
    vivant.conn = conn;
    accueillir(vivant, conn);
    return;
  }
  // 3. Salle pleine — au total, ou pour CETTE provenance (un script qui ouvre N sockets muettes ne ferme plus la salle
  //    aux autres) : le client est prévenu et ne réessaie que plus tard (pas de reconnexion en boucle).
  const memeAdresse = conn.adresse ? members.filter(m => m.conn.adresse === conn.adresse).length : 0;
  if (members.length >= MEMBRES_MAX || memeAdresse >= PAR_ADRESSE) {
    conn.send(JSON.stringify({ t: 'plein', max: MEMBRES_MAX }));
    setTimeout(() => { try { conn.socket.end(); } catch {} }, 200).unref();
    return;
  }
  let ident = token && identities.get(token);
  let tok = token;
  if (!ident) { tok = newToken(); ident = { id: 'm' + idSeq, name: '', rang: idSeq }; idSeq++; identities.set(tok, ident); purgeIdentities(); }
  const member = { id: ident.id, name: ident.name, conn, token: tok, role: null, siege: -1, ident, ready: false, gm: false, actif: Date.now(), absent: 0, avatar: getAvatar(ident.name) || '' };
  members.push(member);
  accueillir(member, conn);
}

export function attach(server) { attachWebSocket(server, onConnection); setLoop(); }
export { META as GAME_META };
