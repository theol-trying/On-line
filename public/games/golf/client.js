// Module client MINI-GOLF : tout le monde putte en même temps. Visée « lance-pierre » (on tire en arrière, on relâche), clavier ou joystick ;
// coup roulé ou coup lobé (↑ / ↓, ou le bouton), objets 🎁 (E), farces une fois sorti du trou (1 et 2, puis un clic sur le terrain).
// La ligne de visée est calculée avec la MÊME physique que le serveur (physique.js) : elle dit vrai jusqu'au 2e rebond (le vent, lui, se devine).
// Décors et objets animés : decor.js · trous : parcours.js · bruitages : sons.js · caméra des grands trous : camera.js · heure et météo : meteo.js
// public et bêtes : vie.js · balle fantôme et records : fantome.js · plus beau coup rejoué : beaucoup.js. Même ossature que la Patate chaude.
import { AR, BR, HR, MAXC, nomScore, REGLES, OBJETS, COURSE, ELIM, BATAILLE, MEILLEURE, O_SUPER, O_COLLE, O_FANTOME, O_GEANTE, O_ANNULE, O_AIMANT, O_VISEE, M_VENT, M_BROUILLE, M_RETRECI, M_SAVON, RAYON_PLOT, RAYON_RAFALE } from './shared.js';
import { TROUS, PARCOURS, cleTrou } from './parcours.js';
import { construire, mobiles, pas, frapper, balleNeuve, trouEn, F_ARENE } from './physique.js';
import { THEMES, peindreTrou, vieSol, dessinerMobiles, dessinerChampi, drapeau, cadre, rond, coupe, eauVive, peindreIle, dessinerIle, dessinerBouton, dessinerPorte, dessinerCanon, dessinerPlot, dessinerBoite } from './decor.js';
import { creerCamera } from './camera.js';
import { creerMeteo, ambianceDe } from './meteo.js';
import { creerVie, creerFete } from './vie.js';
import { creerFantomeGolf, recordsDuTrou } from './fantome.js';
import { creerBeauCoup } from './beaucoup.js';
import { SONS, SALLE, NIVEAU } from './sons.js';
import { createMusic } from '../../music.js';
import { creerSfx } from '../../sfx.js';
import { seatPattern, SEAT_GLYPH } from '../../patterns.js';
import { initGameMsg, msgPerso, msgGlobal } from '../../gamemsg.js';
import { arenaSize } from '../../layout.js';
import { lumiere, creerLumieres } from '../../lumiere.js';
import { creerJournal, blocFin } from '../../finpartie.js';
import { drawPodium, podiumEntries } from '../../podium.js';
import { createCallouts, readable } from '../../exploits.js';
import { createEcranFin } from '../../ecran-fin.js';
import { createRalenti } from '../../ralenti.js';
import { creerNoir } from '../../surprise.js';                    // règle surprise « Dans le noir »
import { crepuscule, creerDuel } from '../../crepuscule.js';
import { boutonMatch, texteMatch, balleDeMatch, titreFin, pastillesTexte } from '../../match.js';

// musique : bossa de club-house — basse souple, accords à contretemps, petite mélodie de vibraphone ; plus serrée quand le temps presse
const MUSIC_THEME = { bpm: 104, bpmBoost: 26, vol: 0.5, root: 98, len: 32,
  stingers: { kill: { notes: [7, 12, 16], wave: 'triangle', oct: 1, gain: 0.035, dur: 0.22, rate: 0.07 }, win: { base: 392, notes: [[0, 7], [4, 12], [7, 12, 16], [12, 19, 24]], wave: 'triangle', gain: 0.028, dur: 0.4, rate: 0.15 },
    count: { notes: [0], oct: 2, wave: 'sine', dur: 0.14, gain: 0.036, duck: false }, go: { notes: [[0, 7, 12]], oct: 2, wave: 'sine', dur: 0.5, gain: 0.04, duck: false }, alert: { notes: [12, 7, 12], oct: 1, wave: 'triangle', rate: 0.09, dur: 0.16, gain: 0.03 } },
  layers: [
    { seq: [0, null, null, 7, null, null, 12, null, 0, null, null, 7, null, null, 12, null, 5, null, null, 12, null, null, 17, null, 7, null, null, 14, null, null, 11, null], wave: 'triangle', gain: 0.032, dur: 1.2 },
    { seq: [null, null, 28, null, null, 31, null, null, 35, null, null, 31, null, 28, null, null, null, null, 29, null, null, 33, null, null, 31, null, null, 29, null, 26, null, null], wave: 'sine', gain: 0.016, dur: 1.6 },
    { drums: 'K..HS..HK.KHS..HK..HS..HK.KHS.HH', gain: 0.5, min: 1 },
    { seq: [null, 16, null, null, 16, null, null, 19, null, 16, null, null, 16, null, 19, null], oct: 1, wave: 'triangle', gain: 0.01, dur: 0.6, min: 1 },
    { seq: [0, 4, 7, 11, 12, 11, 7, 4], oct: 2, wave: 'triangle', gain: 0.01, dur: 0.5, min: 2 },
  ] };
const PAL = { normal: ['#4a9ee0', '#e06240', '#2aaf7a', '#cc9010', '#9b6cf0', '#e268b0', '#25c9c0', '#9ec93a', '#d06ef0', '#f2f0e6'], cb: ['#0072B2', '#E69F00', '#009E73', '#F0E442', '#CC79A7', '#56B4E9', '#D55E00', '#F5F5F5', '#7B68EE', '#9A9A9A'] };
const TEAMPAL = { normal: ['#4a9ee0', '#e06240', '#2aaf7a', '#cc9010', '#9b6cf0'], cb: ['#0072B2', '#E69F00', '#009E73', '#F0E442', '#CC79A7'] };
const LETTRE = ['A', 'B', 'C', 'D', 'E'], MAX_SEATS = 10, TEAM_TOTALS = [4, 6, 8, 9, 10], TICK_MS = 1000 / 30, RETARD = 90;   // RETARD : on affiche ~90 ms en arrière pour interpoler entre deux états
const MODE_NAME = { ffa: 'Chacun pour soi', '2v2': '2 v 2', '2v2v2': '2 v 2 v 2', '3v3': '3 v 3', '4v4': '4 v 4', '2v2v2v2': '2 v 2 v 2 v 2', '3v3v3': '3 v 3 v 3', '5v5': '5 v 5', '2v2v2v2v2': '2 v 2 v 2 v 2 v 2' };
const DIFF_NAMES = ['Facile', 'Normale', 'Difficile'], DISP = "'Chewy', 'Fredoka', Impact, sans-serif";
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ecart = e => (e === 0 ? 'par' : e > 0 ? '+' + e : '−' + (-e));
const sec1 = v => String(v).replace('.', ',') + ' s', coups = n => n + ' coup' + (n > 1 ? 's' : '');
const nomParcours = k => (k > 0 && k <= PARCOURS.length ? PARCOURS[k - 1].i + ' ' + PARCOURS[k - 1].nom : k > PARCOURS.length ? '🌍 Grand mélange' : '🎲 Au hasard');

export default (function () {
  let A, send, root, cv, ctx, togglePanel = () => {}, closePanels = () => {}, destroyed = false, rafId = 0, resizeH = null, actx = null;
  let CC = PAL.normal, TEAMCC = TEAMPAL.normal, snap = null, mySeat = -1, prevGs = 'lobby', teamMode = false, endShown = false, endPod = false, inGamePrev = false, prevRound = -1, lastCount = -1, homeChoice = false, overT0 = 0;
  let board = [], buf = [], H = null, iTrou = -1, th = 0, decorCv = null, decorKey = '', introT0 = -1e9, prevTi = -1;
  const CAM = creerCamera(), METEO = creerMeteo(), VIE = creerVie(), FETE = creerFete(), FANT = creerFantomeGolf(), BC = creerBeauCoup(), NOIR = creerNoir(), RL = createRalenti({ keepMs: 2600, windowMs: 1400, slow: 0.4 }), DUEL = creerDuel(), TROUVES = {};
  let ile = null, mini = null, lob = false, farceK = -1, souris = null, toutVoir = false, suivi = -1, suiviAt = 0, procheAt = -1e9, prevPh = 0, bcFait = false, enBC = false, rl = null, porteK = 0, recCle = '', rec = null;   // rl : { ti, seat, x, y } du dernier putt rejoué au ralenti
  const tombees = [], plotAt = {}, boiteAt = {};
  const parts = [], ondes = [], LUM = creerLumieres(20), CALL = createCallouts(), J = creerJournal({ pas: 900 }); let jRound = -1;
  const roule = Array.from({ length: MAX_SEATS }, () => ({ x: 0, y: 0, a: 0, d: 0 })), champiAt = [], chute = Array.from({ length: MAX_SEATS }, () => -1e9), trainee = Array.from({ length: MAX_SEATS }, () => []);
  // visée : { a, p, src: 'souris' | 'clavier' | 'stick', x0, y0 } ; ang = dernier angle choisi au clavier
  let vise = null, ang = -Math.PI / 2, charge = 0, touches = { g: false, d: false }, tirAt = -1e9, tracePts = [], traceKey = '', podSrc = null, podList = [], patCache = {};
  const NOMUSIC = { start() {}, stop() {}, setIntensity() {}, sting() {}, dispose() {} }; let music = NOMUSIC;
  const TOUCH = typeof matchMedia === 'function' ? matchMedia('(pointer: coarse)').matches : 'ontouchstart' in window;
  let hud, cards, startBtn, pauseBtn, modeBtn, botsBtn, diffBtn, pcBtn, nBtn, regleBtn, chocBtn, objBtn, fantBtn, actEl, lobEl, objEl, obstEl, rafEl, vueEl, pauseFloat, lbBtn, lbPanel, lbBody, endEl, matchBtn = null, matchChip = null;
  const EF = createEcranFin({ aChange: () => { if (destroyed || !cv) return; applyPlaying(snap && snap.gs); resizeCanvas(); } });
  function applyPlaying(gs) { const g = EF.enJeu(gs); if (g !== inGamePrev) { inGamePrev = g; document.body.classList.toggle('playing', g); resizeCanvas(); } }
  const $ = id => root.querySelector('#' + id);
  const colSeat = s => { if (s < 0 || !snap) return '#fff'; const p = snap.players[s]; return teamMode && p ? TEAMCC[p.team % TEAMCC.length] : CC[s % CC.length]; };
  const nameOf = s => { const p = snap && snap.players[s]; return p ? (p.name || ('P' + (s + 1))) : '?'; };
  const winTeam = m => (m && typeof m.winner === 'number' && m.winner >= 0) ? m.winner : -1;
  const relanceLabel = (m, def) => m && m.match ? (m.match.f ? 'Nouveau match' : 'Manche suivante') : def;
  const RG = () => (snap ? snap.rg | 0 : 0), enArene = () => !!(H && H.arene), rejeu = now => RL.active(now) || BC.actif(now);
  const parDe = i => (TROUS[i] ? TROUS[i].par : 3);
  const moi = () => (snap && mySeat >= 0 ? snap.players[mySeat] : null);
  const peutTirer = () => { const p = moi(); return !!(p && p.playing && p.alive && !p.bot && p.st === 0 && snap.gs === 'play' && !snap.ph && performance.now() - tirAt > 350); };
  const peutFarce = k => { const p = moi(); return !!(p && p.playing && !p.bot && (!p.alive ? p.out : p.st === 2) && p.fa && p.fa[k] > 0 && snap.gs === 'play' && !snap.ph); };
  function applyColors() { CC = PAL[A.palette] || PAL.normal; TEAMCC = TEAMPAL[A.palette] || TEAMPAL.normal; decorKey = ''; podSrc = null; patCache = {}; if (A.reduceFx) { LUM.vider(); parts.length = 0; CAM.annuler(); RL.skip(); BC.passer(); } }
  function resizeCanvas() { const dpr = window.devicePixelRatio || 1, size = arenaSize({ max: 760 }); cv.style.width = size + 'px'; cv.style.height = size + 'px'; cv.width = Math.round(size * dpr); cv.height = Math.round(size * dpr); layoutEnd(); }
  const trouPret = i => TROUVES[i] || (TROUVES[i] = construire(TROUS[i]));
  function poserTrou(i) {
    if (i === iTrou || !TROUS[i]) return; iTrou = i; H = trouPret(i); H.ouv = 0; H.plots = []; th = TROUS[i].th; document.body.setAttribute('data-mgth', THEMES[th].id); champiAt.length = 0; traceKey = ''; for (const t of trainee) t.length = 0; parts.length = 0; ondes.length = 0; tombees.length = 0;
    CAM.terrain(H); CAM.poser(H.def.d[0], H.def.d[1], 1); VIE.preparer(H, th); toutVoir = false; suivi = -1; porteK = 0; for (const k in plotAt) delete plotAt[k]; for (const k in boiteAt) delete boiteAt[k];
    ang = H.h ? Math.atan2(H.h[1] - H.def.d[1], H.h[0] - H.def.d[0]) : -Math.PI / 2;
  }
  function choisirTrou(m) {                                // trou courant (au lobby : un trou de démonstration du parcours choisi, ou son arène)
    let i = m.trous && m.trous.length ? m.trous[Math.min(m.ti | 0, m.trous.length - 1)] : 0;
    if (m.gs === 'lobby') { const pc = m.opt ? m.opt.pc | 0 : 0, t = pc > 0 && pc <= PARCOURS.length ? pc - 1 : 0; i = m.rg === BATAILLE ? TROUS.length - PARCOURS.length + t : t * 6 + 2; }
    poserTrou(i);
  }
  function ensureDecor() {
    const k = iTrou + '|' + cv.width + '|' + (A.contrast ? 1 : 0); if (k === decorKey) return; decorKey = k; const q = Math.min(cv.width / AR, Math.sqrt(8e6 / (H.W * H.L)));   // jamais plus de 8 millions de points (mémoire d'un téléphone)
    decorCv = peindreTrou(H, th, q, { contrast: A.contrast }); ile = H.arene ? peindreIle(H, th, q) : null; mini = null;
    if (CAM.grand()) { mini = document.createElement('canvas'); const e = Math.min(1, 420 / Math.max(H.W, H.L)); mini.width = Math.round(H.W * e); mini.height = Math.round(H.L * e); const g = mini.getContext('2d'); g.fillStyle = THEMES[th].eau[1]; g.fillRect(0, 0, mini.width, mini.height); g.drawImage(decorCv, 0, 0, mini.width, mini.height); }
  }

  /* ───────────── HUD, classement, écran de fin ───────────── */
  const camps = () => { const v = {}; let n = 0; if (snap) snap.players.forEach(p => { if (p.playing && p.alive && !v['t' + p.team]) { v['t' + p.team] = 1; n++; } }); return n; };
  const parJoue = p => { let s = 0; for (let i = 0; i < p.cs.length; i++) s += parDe(snap.trous[i]); return s; };
  function matchTeamName(t) { if (teamMode) return 'Équipe ' + (LETTRE[t] || (t + 1)); const p = snap && snap.players.find(q => q.playing && q.team === t); return p ? (p.name || ('P' + (p.seat + 1))) : ''; }
  const nbEnJeu = () => snap.players.filter(p => p.playing).length;
  const malusDe = p => [[M_VENT, 4], [M_BROUILLE, 5], [M_RETRECI, 6], [M_SAVON, 7]].filter(q => p.ma & q[0]).map(q => OBJETS[q[1]]);
  function refreshHUD() {
    if (!snap) return; const rg = RG();
    if (matchChip) { const tx = texteMatch(snap.match); if (matchChip._t !== tx) { matchChip._t = tx; matchChip.textContent = tx ? '🏆 ' + tx : ''; } matchChip.style.display = tx ? '' : 'none'; }
    snap.players.forEach((p, i) => {
      const c = cards[i], vu = p.connected || p.playing; c.classList.toggle('hidden', !vu); if (!vu) return;
      const col = colSeat(i); c.style.color = col; c.classList.toggle('dead', p.playing && !p.alive); c.classList.toggle('me', i === mySeat);
      const b = t => `<span class="badge" style="background:${col}28;color:${col}">${t}</span>`, tags = (teamMode ? b('ÉQ.' + (LETTRE[p.team] || '?')) : '') + (p.bot ? b('BOT') : i === mySeat ? b('VOUS') : '') + (p.playing && p.alive ? (p.arm >= 0 && OBJETS[p.arm] ? `<span title="armé : ${OBJETS[p.arm].nom}">✨${OBJETS[p.arm].i}</span>` : '') + (p.ob >= 0 && OBJETS[p.ob] ? `<span title="en réserve : ${OBJETS[p.ob].nom}" style="opacity:.75">${OBJETS[p.ob].i}</span>` : '') + malusDe(p).map(o => `<span title="subit : ${o.nom}">${o.i}</span>`).join('') : '');
      const h = `${(window.__AV && window.__AV(p.name)) || ''}<span class="sg" style="opacity:.8">${SEAT_GLYPH[i % SEAT_GLYPH.length]}</span> ${esc(p.name || ('P' + (i + 1)))} ${snap.match ? `<span class="sc" title="manches gagnées" style="letter-spacing:1px">${pastillesTexte(p.score, snap.match.n)}</span> ` : ''}${tags}`;
      if (c._pn !== h) { c._pn = h; c.querySelector('.pn').innerHTML = h; }
      let t = 'prêt';
      if (p.playing) {
        const tot = p.tot + (p.st === 2 ? 0 : p.c), e = p.tot - parJoue(p), n = p.cs.length, fini = p.st === 2 && n > 0;
        if (p.out) t = '💀 éliminé au trou ' + n; else if (!p.alive) t = '✖ parti';
        else if (rg === BATAILLE) t = (fini ? (p.cs[n - 1] >= nbEnJeu() - 1 ? '👑 au sec' : '💦 à l\'eau') : '● au sec') + ' · ' + p.pts + ' pt' + (p.pts > 1 ? 's' : '') + (p.ko ? ' · 💥' + p.ko : '');
        else t = (fini ? '⛳ ' : p.st === 3 ? '💦 ' : p.st === 4 ? '⏳ ' : p.st === 1 ? '◌ ' : '● ') + (fini ? (p.cs[n - 1] === p.c ? 'en ' : 'raté : ') + p.cs[n - 1] : coups(p.c)) + ' · ' + (rg === COURSE ? p.pts + (p.pts > 1 ? ' pts' : ' pt') : 'total ' + tot + (n ? ' (' + ecart(e) + ')' : ''));
      }
      const lv = c.querySelector('.lv'); lv.style.color = col; if (c._lv !== t) { c._lv = t; lv.textContent = t; }
    });
  }
  function renderLB() {
    if (!lbBody) return; const L = board.filter(e => e.games > 0);
    lbBody.innerHTML = (L.length ? L.slice().sort((a, b) => (b.wins || 0) - (a.wins || 0) || (b.hio || 0) - (a.hio || 0) || (a.trous ? a.coups / a.trous : 99) - (b.trous ? b.coups / b.trous : 99)).map(e =>
      `<div class="lbrow"><span class="lbn">${esc(e.name)}</span><span title="parties">🎮${e.games || 0}</span><span title="victoires">🏆${e.wins || 0}</span><span title="trous en un">🕳️${e.hio || 0}</span><span title="birdies et mieux">🐦${e.birdies || 0}</span>${e.kills ? `<span title="adversaires poussés à l'eau">💥${e.kills}</span>` : ''}${e.trous ? `<span title="coups par trou en moyenne">⛳${(e.coups / e.trous).toFixed(1)}</span>` : ''}</div>`).join('') : '<div class="lbnote">Aucune partie enregistrée.</div>') + tableRecords();
  }
  function tableRecords() {                                // records de chaque trou, décor par décor
    let h = '', n = 0; PARCOURS.forEach((P, t) => { let l = ''; TROUS.forEach((T, i) => { if (T.th !== t || T.arene) return; const r = recordsDuTrou(board, cleTrou(i)); if (!r.c && !r.s) return; n++; l += `<div class="lbrow"><span class="lbn">${esc(T.n)} <small style="opacity:.7">par ${T.par}</small></span>${r.c ? `<span title="le moins de coups">⛳${r.c} ${esc(r.cn)}</span>` : ''}${r.s ? `<span title="le plus rapide">⏱${sec1(r.s)} ${esc(r.sn)}</span>` : ''}</div>`; }); if (l) h += `<h4 style="margin:10px 0 4px">${P.i} ${P.nom}</h4>` + l; });
    return '<h4 style="margin:14px 0 2px">🏅 Records des trous</h4>' + (n ? h : '<div class="lbnote">Aucun record pour l\'instant : choisis un pseudo et termine un trou sans objet, même en solo.</div>');
  }
  const podFrac = () => (cv && cv.clientWidth < 460 ? 0.46 : 0.42);
  function layoutEnd() { if (!endEl) return; if (!endPod) { if (endEl.style.cssText) endEl.style.cssText = ''; return; } const ph = Math.round((cv.clientHeight || 340) * podFrac()); endEl.style.cssText = 'justify-content:flex-start;overflow-y:auto;padding:' + (ph + 4) + 'px 12px 10px;background:linear-gradient(to bottom,rgba(8,20,14,0) ' + ph + 'px,rgba(8,20,14,.9) ' + (ph + 6) + 'px)'; }
  function podEntries(m) {
    if (podSrc !== m) { podSrc = m; podList = m ? podiumEntries(m.players, colSeat) : []; if (m && m.match && m.match.f && podList.length) { podList.sort((a, b) => (b.score | 0) - (a.score | 0) || a.place - b.place || a.seat - b.seat); podList.forEach((e, i) => { e.place = i > 0 && (e.score | 0) === (podList[i - 1].score | 0) ? podList[i - 1].place : i + 1; }); } }
    return podList;
  }
  function showEndscreen(m) {
    if (m.gs !== 'over' || !m.stats) { endPod = false; layoutEnd(); endEl.classList.add('hidden'); return; }
    podSrc = null; endPod = podEntries(m).length > 0; layoutEnd(); endEl.classList.remove('hidden');
    const L = m.players.filter(p => p.playing && p.place > 0).slice().sort((a, b) => a.place - b.place), ch = winTeam(m) >= 0 ? L.find(p => p.team === m.winner) : null, brut = ch ? (teamMode ? 'Équipe ' + LETTRE[m.winner] : ch.name || ('P' + (ch.seat + 1))) : '';
    const sc = [], vu = {}; L.forEach(p => { if (!vu['t' + p.team]) { vu['t' + p.team] = 1; sc.push(p.score | 0); } });
    const T = titreFin(m.match, brut, sc), rg = m.rg | 0, course = rg === COURSE, bat = rg === BATAILLE, solo = m.stats.solo;
    const titre = T.titre ? esc(T.titre) + (brut ? ' — ' + esc(brut) : '') : solo && L[0] ? 'Parcours terminé en ' + L[0].tot + ' coups (' + ecart(L[0].tot - m.stats.par) + ')' : ch ? esc(brut) + (bat ? ' règne sur l\'îlot !' : rg === ELIM ? ' survit au parcours !' : ' remporte le parcours !') : bat ? 'Égalité : tout le monde à l\'eau' : 'Égalité parfaite sur le green';
    const med = ['🥇', '🥈', '🥉']; let hio = 0; L.forEach(p => { hio += p.hio | 0; });
    const rows = L.map(p => `<div class="erow ${ch && p.team === ch.team ? 'win' : ''}"><span class="eplace">${med[p.place - 1] || ('#' + p.place)}</span><span class="ename" style="color:${colSeat(p.seat)}">${esc(p.name || ('P' + (p.seat + 1)))}${teamMode ? ` <small>Éq.${LETTRE[p.team]}</small>` : ''}</span>` +
      `<span class="estat" title="${bat ? 'points par arène' : 'coups par trou'}">${p.cs.join(' · ')}</span>${course ? `<span class="estat" title="points">⭐ ${p.pts}</span>` : ''}${bat && p.ko ? `<span class="estat" title="adversaires poussés à l'eau">💥 ${p.ko}</span>` : ''}<span class="eres">${p.out ? '💀 trou ' + p.cs.length : !p.alive ? 'parti' : bat ? p.pts + (p.pts > 1 ? ' pts' : ' pt') : p.tot + ' coups (' + ecart(p.tot - parJoue(p)) + ')'}</span></div>`).join('');
    const o = endPod ? '<div style="width:100%;flex:1 1 auto;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;align-items:center">' : '', f = endPod ? '</div>' : '';
    endEl.innerHTML = o + `<div class="etitle" style="color:${ch ? colSeat(ch.seat) : '#fff8e2'}">${titre}</div>${T.titre ? `<div class="emeta">${esc(T.sous)}</div>` : ''}<div class="emeta">${bat ? '🌊 ' + m.trous.length + ' arènes' : REGLES[rg].i + ' ' + REGLES[rg].nom + ' · ' + m.trous.slice(0, Math.max.apply(null, L.map(p => p.cs.length).concat(1))).length + ' trous · par ' + m.stats.par} · ⏱ ${m.stats.durationSec}s${hio ? ' · 🕳️ ' + hio + ' trou' + (hio > 1 ? 's' : '') + ' en un' : ''}</div><div class="elist">${rows}</div>${jRound === m.round ? blocFin(J, { titre: bat ? 'Points au fil des arènes' : 'Coups joués au fil du parcours', couleur: s => colSeat(s), nom: s => nameOf(s) }) : ''}<div class="ehint">${TOUCH ? 'Touche pour rejouer' : 'Espace / clic pour rejouer'}</div>` + f;
    EF.boutons(endEl, { relancer: () => { unlockAudio(); send({ t: 'start' }); }, libelle: relanceLabel(m, 'Relancer'), accueil: () => { homeChoice = true; endEl.classList.add('hidden'); } });
  }

  /* ───────────── état réseau ───────────── */
  function onMessage(m) { if (m && m.t === 'welcome') mySeat = m.seat; }
  function onLb(d) { board = (d && d.board) || []; renderLB(); }
  function resetRound() { buf = []; parts.length = 0; ondes.length = 0; LUM.vider(); vise = null; charge = 0; for (const t of trainee) t.length = 0; chute.fill(-1e9); prevTi = -1; prevPh = 0; RL.clear(); BC.vider(); bcFait = false; enBC = false; rl = null; tombees.length = 0; lob = false; farceK = -1; }
  const dernierTrou = m => m.gs === 'play' && (m.ti + 1 >= m.trous.length || (m.rg === ELIM && camps() <= 2));
  // fin de manche : ralenti du dernier putt → plus beau coup de la manche → podium. Espace ou un clic passe au suivant.
  function avancerFin(now) {
    if (!snap || snap.gs !== 'over' || endShown || rejeu(now)) return;
    if (!bcFait) { bcFait = true; const b = BC.meilleur; if (!A.reduceFx && b && TROUS[b.i] && !(rl && rl.ti === b.ti && rl.seat === b.seat) && BC.lancer(now)) { enBC = true; poserTrou(b.i); parts.length = 0; ondes.length = 0; return; } }
    if (enBC) { enBC = false; choisirTrou(snap); } showEndscreen(snap); endShown = true; overT0 = now; if (J.actif()) { J.fin(); sound('win'); music.sting('win'); }
  }
  const passer = now => { if (RL.active(now)) { RL.skip(); return true; } if (BC.actif(now)) { BC.passer(); avancerFin(now); return true; } return false; };
  function onState(m) {
    snap = m; const now = performance.now(); teamMode = m.gs === 'lobby' ? !!(m.mode && m.mode !== 'ffa') : (m.nteams > 0 && m.nteams < m.players.filter(p => p.playing).length);
    EF.suivre(m.gs); if (m.gs !== 'over') homeChoice = false; applyPlaying(m.gs); document.body.classList.toggle('paused', m.gs === 'paused'); if (m.gs === 'play' || m.gs === 'countdown') closePanels();
    if (m.round !== prevRound) { prevRound = m.round; resetRound(); } else if (m.gs === 'lobby' && prevGs !== 'lobby') resetRound();
    if (!enBC) choisirTrou(m); if (!enBC && H) { H.ouv = m.ouv | 0; H.plots = m.pl || []; for (const q of H.plots) { const k = q[0] + ',' + q[1]; if (!plotAt[k]) plotAt[k] = now; } }
    if (m.gs !== 'lobby' && m.gs !== 'over' && prevTi !== m.ti) { prevTi = m.ti; introT0 = now; buf = []; vise = null; charge = 0; lob = false; farceK = -1; if (!A.reduceFx) { const h = H.h ? trouEn(H, 0).slice() : [H.W / 2, H.L / 2], p = moi(), d = enArene() && p && p.playing ? [p.x, p.y] : H.def.d; CAM.survol(h, d, now + 250, CAM.grand() ? 3000 : 1700); } }
    buf.push({ t: now, s: m }); if (buf.length > 12) buf.shift();
    if (m.gs === 'play' && (prevGs === 'countdown' || !J.actif() || jRound !== m.round)) { J.debut(now); jRound = m.round; }
    const der = dernierTrou(m); if (der && !A.reduceFx) RL.push(m, now); let fin = null; (m.fx || []).forEach(f => { try { playFx(f, now); if (m.gs === 'play') BC.evenement(f, m); if (f.type === 'trou' || f.type === 'ko') fin = f; } catch (e) { console.error('[fx]', e); } }); if (m.gs === 'play') BC.suivre(m);
    if (m.ph === 2 && prevPh !== 2 && der && fin && !A.reduceFx && nbEnJeu() > 1 && RL.start(now)) rl = { ti: m.ti, seat: fin.seat, x: fin.x, y: fin.y }; prevPh = m.ph;     // dernier putt de la manche : revu au ralenti
    if (FANT.suivre(m, mySeat, m.gs === 'lobby' || m.gs === 'over' || m.rg === MEILLEURE || m.rg === BATAILLE ? '' : cleTrou(m.trous[m.ti])) === 'record') msgPerso('👻', 'Ta meilleure partie sur ce trou : ton fantôme la rejouera');
    if (J.actif() && (m.gs === 'play' || (m.gs === 'over' && prevGs !== 'over'))) { const v = {}; m.players.forEach(p => { if (p.playing && p.alive) v[p.seat] = m.rg === BATAILLE ? p.pts : p.tot + (p.st === 2 ? 0 : p.c); }); J.echantillon(now, v, m.gs === 'over'); }
    if (m.gs === 'countdown' && prevGs !== 'countdown') { const bm = balleDeMatch(m.match, matchTeamName); if (bm) { CALL.push('BALLE DE MATCH', '#ffd24a', now); msgGlobal('🏆', bm, { color: '#ffd24a' }); } }
    if (m.gs === 'countdown' && m.count > 0 && m.count !== lastCount) { music.sting('count'); sound('count'); }
    if (prevGs === 'countdown' && m.gs === 'play') { music.sting('go'); sound('go'); }
    lastCount = m.count; prevGs = m.gs; if (vise && !peutTirer()) { vise = null; charge = 0; }
    music.setIntensity(m.gs === 'play' || m.gs === 'countdown' ? (m.gs === 'play' && !m.ph && (m.tl <= 15 || enArene() && m.ht > 750) ? 2 : 1) : 0, m.gs);
    refreshHUD();
    if (m.gs === 'over') avancerFin(now); else { endShown = false; if (endPod) { endPod = false; layoutEnd(); } endEl.classList.add('hidden'); }
    if (matchBtn) matchBtn.maj(m.match, m.gs);
    const idle = m.gs === 'lobby' || m.gs === 'over', total = (m.connected || 0) + (m.botCount || 0), o = m.opt || {};
    startBtn.disabled = !(mySeat >= 0 && idle && m.connected >= 1); EF.relancable(total >= 1, ''); startBtn.textContent = m.gs === 'over' ? '↻ ' + relanceLabel(m, 'Rejouer') : '▶ Démarrer';
    pauseBtn.disabled = !(m.gs === 'play' || m.gs === 'paused'); pauseBtn.textContent = m.gs === 'paused' ? '▶ Reprendre' : '⏸ Pause'; pauseFloat.textContent = m.gs === 'paused' ? '▶' : '⏸';
    const B = (el, txt, on, gris) => { if (!el) return; el.disabled = gris; if (el._t !== txt) { el._t = txt; el.textContent = txt; } el.classList.toggle('on', !!on); };
    B(botsBtn, '🤖 Bots : ' + (m.botCount || 0), m.botCount > 0, !idle); B(diffBtn, '🎯 IA : ' + (DIFF_NAMES[m.botDiff] || 'Normale'), false, !idle); B(modeBtn, '⚔ ' + (MODE_NAME[m.mode] || 'FFA'), teamMode, !(idle && TEAM_TOTALS.indexOf(total) >= 0));
    const rg = o.rg | 0, R0 = REGLES[rg] || REGLES[0];
    B(pcBtn, rg === BATAILLE ? '🌍 Toutes les arènes' : nomParcours(o.pc | 0), (o.pc | 0) > 0 && rg !== BATAILLE, !idle || rg === BATAILLE); B(nBtn, rg === ELIM ? '⛳ Jusqu\'au dernier' : '⛳ ' + (o.n || 3) + (rg === BATAILLE ? ' arènes' : ' trous'), false, !idle || rg === ELIM); B(regleBtn, R0.i + ' Règle : ' + R0.nom, rg > 0, !idle); B(chocBtn, '💥 Chocs : ' + (o.chocs || rg === BATAILLE ? 'oui' : 'non'), o.chocs, !idle || rg === BATAILLE); B(objBtn, '🎁 Objets : ' + (o.obj ? 'oui' : 'non'), o.obj, !idle); if (regleBtn) regleBtn.title = R0.t; majFantome(); majActions();
  }

  const majFantome = () => { if (fantBtn) { const t = '👻 Fantôme : ' + (FANT.actif ? 'oui' : 'non'); if (fantBtn._t !== t) { fantBtn._t = t; fantBtn.textContent = t; } fantBtn.classList.toggle('on', FANT.actif); } };
  // commandes posées en bas du terrain : putt / lob, objet, farces, vue d'ensemble
  function majActions() {
    if (!actEl) return; const p = moi(), jeu = !!(snap && snap.gs === 'play' && p && p.playing && !p.bot && !snap.ph && !RL.active(performance.now())), joue = jeu && p.alive && p.st !== 2, obj = !!(snap && snap.opt && snap.opt.obj);
    const M = (el, vu, txt, on, gris) => { el.classList.toggle('hidden', !vu); if (!vu) return; if (el._t !== txt) { el._t = txt; el.innerHTML = txt; } el.classList.toggle('on', !!on); el.classList.toggle('vide', !!gris); };
    if (farceK >= 0 && !peutFarce(farceK)) farceK = -1; const o = p && p.ob >= 0 ? OBJETS[p.ob] : null, a = p && p.arm >= 0 ? OBJETS[p.arm] : null, T = k => (TOUCH ? '' : '<kbd>' + k + '</kbd>');
    M(lobEl, joue, lob ? '🪁 Lob' + T('↓') : '⛳ Putt' + T('↑'), lob); M(objEl, joue && obj, o ? o.i + ' ' + o.nom + T('E') : a ? '✨ ' + a.i + ' armé' : '🎁', !!o, !o); M(obstEl, jeu && (p.st === 2 || !p.alive) && p.fa && p.fa[0] > 0, '🚧 Obstacle' + T('1'), farceK === 0); M(rafEl, jeu && (p.st === 2 || !p.alive) && p.fa && p.fa[1] > 0, '🌬️ Rafale' + T('2'), farceK === 1); M(vueEl, jeu && CAM.grand(), (toutVoir ? '🔎' : '🗺️') + T('V'), toutVoir);
    actEl.classList.toggle('discret', !!vise || !!glisse); actEl.classList.toggle('hidden', !(joue || (jeu && (p.fa && (p.fa[0] || p.fa[1]) || CAM.grand()))));
  }
  const poserLob = v => { lob = v; traceKey = ''; majActions(); }, choisirFarce = k => { farceK = farceK === k || !peutFarce(k) ? -1 : k; if (farceK >= 0) msgPerso(k ? '🌬️' : '🚧', (TOUCH ? 'Touche' : 'Clique sur') + ' le terrain : ' + (k ? 'la rafale repousse les balles autour' : 'un obstacle y restera 15 s')); majActions(); };
  const objet = () => { const p = moi(); if (p && p.alive && p.ob >= 0 && snap.gs === 'play' && !snap.ph) send({ t: 'objet' }); };

  /* ───────────── sons et effets ───────────── */
  function unlockAudio() { if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (actx && actx.state === 'suspended') actx.resume(); }
  const S = creerSfx(() => actx, () => A, { salle: SALLE, niveau: NIVEAU });
  let pan = 0; function psound(k, x, arg) { pan = Math.max(-1, Math.min(1, ((x - CAM.x0) / CAM.cote - 0.5) * 1.6)); sound(k, arg); pan = 0; }
  function sound(k, arg) { if (!Object.prototype.hasOwnProperty.call(SONS, k)) return; try { S.avec(pan, 1, () => SONS[k](S, arg)); } catch (e) {} }
  function eclats(x, y, n, cols, v, vie, r) { if (A.reduceFx) return; for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = v * (0.35 + Math.random() * 0.65); parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - v * 0.25, t0: performance.now(), vie: vie * (0.6 + Math.random() * 0.4), c: cols[(Math.random() * cols.length) | 0], r: r * (0.6 + Math.random() * 0.7) }); } while (parts.length > 240) parts.shift(); }
  function onde(x, y, r0, r1, c, ms) { if (!A.reduceFx) ondes.push({ x, y, r0, r1, c, t0: performance.now(), ms }); }
  const CONF = ['#ff5d5d', '#ffd447', '#5ad1ff', '#8be04e', '#d57bff', '#ffffff'];
  function playFx(f, now) {
    const c = colSeat(f.seat), mien = f.seat === mySeat;
    if (f.type === 'tir') { psound(f.l ? 'lob' : 'tir', f.x, f.p); if (f.o === O_SUPER) { psound('turbo', f.x); eclats(f.x, f.y, 14, ['#ffb02e', '#ff6a3c', '#fff2b0'], 3.4, 420, 3); } onde(f.x, f.y, 6, 22 + 22 * f.p, 'rgba(255,255,255,.8)', 260); if (mien) vise = null; }
    else if (f.type === 'mur') { psound('mur', f.x, f.v / 20); if (f.v > 6) eclats(f.x, f.y, 5, [THEMES[th].murC, THEMES[th].mur], 1.6 + f.v * 0.06, 320, 2.2); }
    else if (f.type === 'mob') { psound('mob', f.x); onde(f.x, f.y, 6, 30, 'rgba(255,240,200,.8)', 280); }
    else if (f.type === 'pose') { psound('pose', f.x, f.v / 9); onde(f.x, f.y, 4, 20 + f.v * 1.6, 'rgba(255,255,255,.6)', 300); if (f.v > 3) eclats(f.x, f.y, 5, [THEMES[th].g1, '#fff'], 1.8, 320, 2); }
    else if (f.type === 'plot') { psound('plot', f.x); eclats(f.x, f.y, 12, ['#ff7a1e', '#fff', '#23262f'], 3.2, 460, 3); if (f.by === mySeat && !mien) msgPerso('🚧', nameOf(f.seat) + ' s\'est pris ton obstacle !'); }
    else if (f.type === 'canon') { if (f.k === 1) psound('canonIn', f.x); else { psound('canon', f.x); onde(f.x, f.y, 14, 70, 'rgba(255,240,200,.9)', 420); eclats(f.x, f.y, 18, ['#f4f0e6', '#cfcabd', '#ffb02e'], 3.6, 620, 5); if (!A.reduceFx) LUM.ajouter(f.x, f.y, 120, '#ffd08a', 320, 0.9); } }
    else if (f.type === 'porte') { psound('porte', f.x); onde(f.x, f.y, 10, 44, 'rgba(120,255,150,.9)', 420); if (mien) msgPerso('🚪', 'La porte s\'ouvre… pas pour longtemps !'); }
    else if (f.type === 'champi') { psound('champi', f.x); champiAt[f.i] = now; onde(f.x, f.y, 10, 46, 'rgba(255,120,100,.8)', 320); }
    else if (f.type === 'choc') { psound('choc', f.x, f.v / 16); eclats(f.x, f.y, 6, ['#fff', '#ffe28a'], 2.4, 260, 2); }
    else if (f.type === 'turbo') { psound('turbo', f.x); LUM.ajouter(f.x, f.y, 60, '#ffb02e', 420, 0.8); }
    else if (f.type === 'tuyau') { psound('tuyau', f.x); onde(f.x, f.y, 26, 6, 'rgba(255,255,255,.9)', 260); onde(f.x2, f.y2, 6, 34, 'rgba(255,255,255,.9)', 420); buf = buf.slice(-1); }
    else if (f.type === 'boite') { psound('boite', f.x); boiteAt[f.x + ',' + f.y] = now; eclats(f.x, f.y, 16, ['#b05cf0', '#ffd23f', '#fff'], 3, 560, 3); const o = OBJETS[f.o]; if (mien && o) msgPerso(o.i, o.nom + ' : ' + o.d + (TOUCH ? '' : ' — E pour l\'utiliser')); }
    else if (f.type === 'arme') { psound('arme', f.x); onde(f.x, f.y, 26, 8, c, 380); if (mien) traceKey = ''; }
    else if (f.type === 'malus') { const o = OBJETS[f.o], v = f.s || []; sound('malus'); if (v.indexOf(mySeat) >= 0) msgPerso(o.i, nameOf(f.seat) + ' : ' + ({ vent: 'le vent va dévier ton prochain coup', brouille: 'ta ligne de visée a disparu', retreci: 'ton trou a rétréci', savon: 'ta balle va glisser très loin' }[o.id] || o.d), { bad: true }); else if (mien) msgPerso(o.i, o.nom + ' : ' + v.length + ' adversaire' + (v.length > 1 ? 's' : '') + ' gêné' + (v.length > 1 ? 's' : '')); snap.players.forEach(p => { if (v.indexOf(p.seat) >= 0) onde(p.x, p.y, 8, 34, 'rgba(255,120,160,.9)', 520); }); }
    else if (f.type === 'refus') { if (mien) { sound('refus'); msgPerso('🚫', f.o < 0 ? (farceK === 1 ? 'Aucune balle à repousser par ici' : 'Pas de place ici') : f.o === O_ANNULE ? 'Aucun coup à annuler' : OBJETS[f.o].k === 'bonus' ? 'Un objet est déjà armé' : 'Personne à gêner', { bad: true }); } }
    else if (f.type === 'annule') { psound('annule', f.x2); onde(f.x, f.y, 26, 4, 'rgba(180,220,255,.9)', 420); onde(f.x2, f.y2, 4, 30, 'rgba(180,220,255,.9)', 480); buf = buf.slice(-1); if (mien) CALL.push('COUP ANNULÉ', '#bfe0ff', now); }
    else if (f.type === 'farce') { psound(f.k ? 'rafale' : 'obstacle', f.x); if (f.k) { onde(f.x, f.y, 10, RAYON_RAFALE, 'rgba(230,245,255,.9)', 480); eclats(f.x, f.y, 22, ['#ffffff', '#d5ecff'], 6, 420, 2.4); } else onde(f.x, f.y, 4, 30, 'rgba(255,160,70,.9)', 320); if (!mien) { const p = moi(); if (p && p.st < 2 && p.playing && p.alive && Math.hypot(p.x - f.x, p.y - f.y) < RAYON_RAFALE) msgPerso(f.k ? '🌬️' : '🚧', nameOf(f.seat) + (f.k ? ' souffle sur ta balle !' : ' te barre la route !'), { bad: true }); } else farceK = -1; }
    else if (f.type === 'ko') { psound('plouf', f.x, TROUS[iTrou].th === 3 ? 1 : 0); chute[f.seat] = now; tombees.push({ s: f.seat, x: f.x, y: f.y, t0: now }); onde(f.x, f.y, 6, 60, 'rgba(230,250,255,.95)', 700); eclats(f.x, f.y, 24, ['#dff8ff', '#8fdcf2', '#fff'], 4.4, 640, 3.4); VIE.joie(now, 1); const t = f.by >= 0 ? nameOf(f.by) + ' pousse ' + nameOf(f.seat) + ' à l\'eau' : nameOf(f.seat) + ' tombe à l\'eau'; msgGlobal('🌊', t, { color: c }); if (f.by === mySeat) CALL.push('À L\'EAU !', '#8dff9a', now); if (J.actif() && f.by >= 0) J.moment(now, f.by, 'pousse ' + nameOf(f.seat) + ' à l\'eau', 4); }
    else if (f.type === 'sec') { sound('sec'); const L = f.s || []; if (L.length) { const t = L.map(nameOf).join(', '); msgGlobal('👑', t + (L.length > 1 ? ' restent' : ' reste') + ' au sec : +' + f.pts, { color: '#ffd24a' }); if (L.indexOf(mySeat) >= 0) CALL.push('DERNIER AU SEC !', '#ffd24a', now); } VIE.joie(now, 2); }
    else if (f.type === 'meilleure') { buf = buf.slice(-1); const p = moi(); if (p && p.team === f.team) { psound('meilleure', f.x); onde(f.x, f.y, 34, 10, c, 520); msgPerso('🤝', f.seat < 0 ? 'Aucune balle jouable : l\'équipe recommence' : f.seat === mySeat ? 'Ta balle est la mieux placée !' : 'On repart de la balle de ' + nameOf(f.seat)); } }
    else if (f.type === 'elim') { sound('elim'); const L = f.s || []; msgGlobal('💀', L.map(nameOf).join(', ') + (L.length > 1 ? ' sont éliminés' : ' est éliminé'), { bad: true }); if (L.indexOf(mySeat) >= 0) CALL.push('ÉLIMINÉ !', '#ff7a6a', now); }
    else if (f.type === 'record') { sound('record'); const t = f.k === 'coups' ? coups(f.v) : sec1(f.v); msgGlobal('🏅', nameOf(f.seat) + ' : record du trou en ' + t, { color: '#ffd24a' }); if (mien) CALL.push('RECORD DU TROU !', '#ffd24a', now); if (J.actif()) J.moment(now, f.seat, 'record du « ' + TROUS[iTrou].n + ' » en ' + t, 9); }
    else if (f.type === 'plouf') {
      const noir = f.k === 'vide'; VIE.oh(now); psound('plouf', f.x, noir ? 1 : 0); chute[f.seat] = now; if (noir) { onde(f.x, f.y, 40, 4, 'rgba(255,170,90,.9)', 520); eclats(f.x, f.y, 10, ['#ffb060', '#b070ff'], 1.6, 480, 2.4); } else { onde(f.x, f.y, 6, 34, 'rgba(230,250,255,.95)', 460); onde(f.x, f.y, 2, 54, 'rgba(230,250,255,.6)', 760); eclats(f.x, f.y, 16, ['#dff8ff', '#8fdcf2', '#fff'], 3.4, 520, 3); }
      if (mien) msgPerso(noir ? '🕳️' : '💦', f.g ? 'Poussée à l\'eau : replacée sans pénalité' : (noir ? 'Avalée ! +1 coup' : 'À l\'eau ! +1 coup'), { bad: !f.g });
    } else if (f.type === 'trou') {
      const e = f.c - f.par, un = f.c === 1; psound('trou', f.x, un ? 3 : e < 0 ? 2 : e === 0 ? 1 : 0); onde(f.x, f.y, 8, 60, c, 600); if (e < 0 || un) eclats(f.x, f.y, un ? 60 : 26, CONF, un ? 6 : 4, 1100, 3.6); if (!A.reduceFx) { LUM.ajouter(f.x, f.y, un ? 170 : 90, '#ffe08a', 700, 0.8); tombees.push({ s: f.seat, x: f.x, y: f.y, t0: now }); if (un) FETE.lancer(th, f.x, f.y, now); } VIE.joie(now, un ? 3 : e < 0 ? 2 : 1); if (mien) procheAt = now;
      if (mien || (RG() === MEILLEURE && moi() && snap.players[f.seat].team === moi().team)) CALL.push(nomScore(f.c, f.par), un ? '#ffd24a' : e < 0 ? '#8dff9a' : e === 0 ? '#ffffff' : '#ffb59a', now); else if (un || e <= -2) CALL.push(nameOf(f.seat) + ' : ' + nomScore(f.c, f.par), '#ffd24a', now);
      if (un) { music.sting('kill'); }
      if (J.actif()) { if (un) J.moment(now, f.seat, 'trou en un au « ' + TROUS[iTrou].n + ' »', 10); else if (e < 0) J.moment(now, f.seat, nomScore(f.c, f.par).replace(' !', '').toLowerCase() + ' au « ' + TROUS[iTrou].n + ' »', 5 - e); else if (f.r === 1) J.moment(now, f.seat, 'premier dans le trou au « ' + TROUS[iTrou].n + ' »', 2); }
    } else if (f.type === 'rate') { if (mien) { sound('rate'); msgPerso('⏱', 'Trou non terminé : compté ' + f.c + ' coups', { bad: true }); } }
    else if (f.type === 'delai') { sound('delai'); music.sting('alert'); const p = moi(); if (p && p.playing && p.st !== 2) msgGlobal('⏳', 'Plus que ' + f.s + ' s pour finir le trou !', { bad: true }); }
    else if (f.type === 'suite') sound('suite'); else if (f.type === 'part') eclats(f.x, f.y, 14, [c, '#fff'], 2.6, 500, 2.6);
  }

  /* ───────────── vue interpolée ───────────── */
  function vue(now) {                                      // positions et temps du trou, ~90 ms en arrière
    const t = now - RETARD, n = buf.length; if (!n) return null; let a = buf[0], b = buf[n - 1];
    for (let i = n - 1; i > 0; i--) if (buf[i - 1].t <= t) { a = buf[i - 1]; b = buf[i]; break; }
    return entreDeux(a.s, b.s, b.t > a.t ? Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t))) : 1);
  }
  function entreDeux(A0, B0, u) {
    const P = [];
    for (let i = 0; i < MAX_SEATS; i++) { const p = A0.players[i], q = B0.players[i]; if (!q) { P.push(null); continue; } const loin = Math.abs(p.x - q.x) + Math.abs(p.y - q.y) > 130 || q.st === 0 && p.st >= 3; P.push(loin ? (u < 0.5 ? p : q) : { x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u, z: (p.z || 0) + ((q.z || 0) - (p.z || 0)) * u, st: u < 0.5 ? p.st : q.st, can: q.can }); }
    return { P, ht: A0.ti === B0.ti ? A0.ht + (B0.ht - A0.ht) * u : B0.ht };
  }

  /* ───────────── balles ───────────── */
  function motif(s) { return patCache[s] === undefined ? (patCache[s] = seatPattern(ctx, s, { size: 7, res: 3, ink: 'rgba(10,14,30,.6)' })) : patCache[s]; }
  // z : hauteur (l'ombre reste au sol et s'écarte, la balle grossit) ; o.fixe : balle d'affichage, sans roulement
  function balle(s, x, y, r, o, z) {
    const R = roule[s], col = colSeat(s); o = o || {}; if (!o.fixe) { const dx = x - R.x, dy = y - R.y, d = Math.hypot(dx, dy); if (d < 60) { R.d += d; if (d > 0.05) R.a = Math.atan2(dy, dx); } R.x = x; R.y = y; }
    z = z || 0; ctx.fillStyle = 'rgba(0,0,0,' + (0.34 - Math.min(0.18, z / 400)).toFixed(2) + ')'; ctx.save(); ctx.translate(x + r * 0.34 + z * 0.35, y + r * 0.5 + z * 0.3); if (z) { y -= z * 0.75; r *= 1 + Math.min(0.5, z / 130); } ctx.scale(1, 0.86); rond(ctx, 0, 0, r * 1.02); ctx.restore(); ctx.fill();
    ctx.fillStyle = '#fff'; rond(ctx, x, y, r * 1.12); ctx.fill(); ctx.save(); rond(ctx, x, y, r * 0.96); ctx.clip(); ctx.fillStyle = col; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.translate(x, y); ctx.rotate(o.fixe ? 0 : R.a); const q = o.fixe ? 0 : (R.d % (r * 4)) - r * 2;                       // la bande blanche défile avec le roulement
    ctx.fillStyle = 'rgba(255,255,255,.86)'; for (const k of [-r * 4, 0, r * 4]) ctx.fillRect(q + k - r * 0.26, -r, r * 0.52, r * 2); { const m = motif(s); if (m) { ctx.fillStyle = m; ctx.fillRect(-r, -r, r * 2, r * 2); } } ctx.restore();
    const G = ctx.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.1, x, y, r * 1.1); G.addColorStop(0, 'rgba(255,255,255,.75)'); G.addColorStop(0.35, 'rgba(255,255,255,.08)'); G.addColorStop(1, 'rgba(0,0,20,.34)'); ctx.fillStyle = G; rond(ctx, x, y, r); ctx.fill();
    ctx.strokeStyle = A.contrast ? '#000' : 'rgba(10,14,20,.6)'; ctx.lineWidth = A.contrast ? 2.4 : 1.3; rond(ctx, x, y, r * 1.12); ctx.stroke();
  }
  // trajectoire prédite : même physique que le serveur, effets compris (sauf le vent), jusqu'à 2 rebonds ou ~420 unités — jusqu'à l'arrêt avec la longue-vue
  let traceFin = null;                                     // où le lob retombe
  function tracer(x, y, ht) {
    const me = moi(), arm = me ? me.arm : -1, ma = me ? me.ma | 0 : 0, bouge = H.m.length || H.hm || H.k.length || H.o || H.arene, k = [Math.round(vise.a * 400), Math.round(vise.p * 100), Math.round(x), Math.round(y), bouge ? Math.floor(ht / 2) : 0, lob, arm, ma, H.plots.length].join('|'); if (k === traceKey) return tracePts; traceKey = k; tracePts = []; traceFin = null;
    const b = balleNeuve(x, y), loin = arm === O_VISEE; if (snap.surp === 'geant') b.gea = true; if (arm === O_SUPER) b.sup = true; else if (arm === O_COLLE) b.col = true; else if (arm === O_FANTOME) b.fan = true; else if (arm === O_GEANTE) b.gea = true; else if (arm === O_AIMANT) b.aim = true; if (ma & M_RETRECI) b.hr = 0.55; if (ma & M_SAVON) b.sav = true;
    frapper(b, vise.a, vise.p, lob, H.arene ? F_ARENE : 1); let L = 0, reb = 0, t = Math.round(ht); const max = loin ? 360 : lob ? 70 : 90, lim = loin ? 1e9 : lob ? 900 : 420;
    while (L < lim && (loin || reb < 2) && !b.repos && !b.dedans && !b.perdue && tracePts.length < max) { const ev = {}, ox = b.x, oy = b.y; pas(H, b, H.m.length ? mobiles(H, t) : [], ev, t); t++; L += Math.hypot(b.x - ox, b.y - oy); if (ev.mur || ev.mob || ev.champi || ev.plot) reb++; tracePts.push([b.x, b.y, b.z || 0]); if (lob && ev.pose && !traceFin) { traceFin = [b.x, b.y, Math.hypot(b.x - x, b.y - y)]; if (!loin) break; } if (ev.tuyau || ev.canon) { if (!loin) break; } }
    if (lob && !traceFin && (b.perdue || b.dedans)) traceFin = [b.x, b.y, Math.hypot(b.x - x, b.y - y)]; return tracePts;
  }
  function dessinerVisee(x, y, ht, now) {
    const me = moi(), flou = !!(me && me.ma & M_BROUILLE), pts = flou ? [] : tracer(x, y, ht), p = vise.p, col = lob ? '#8fe0ff' : p > 0.82 ? '#ff5a4a' : p > 0.5 ? '#ffb02e' : '#ffffff', port = me && me.arm === O_VISEE ? 1e4 : lob ? 1200 : 430; ctx.save(); ctx.lineCap = 'round';
    if (pts.length) {
      let L = 0, px = x, py = y, pz = 0, prochain = 16; for (let i = 0; i < pts.length; i++) { const q = pts[i], d = Math.hypot(q[0] - px, q[1] - py); if (d > 130) { px = q[0]; py = q[1]; pz = q[2]; continue; } while (L + d >= prochain) { const t = (prochain - L) / (d || 1), a = Math.max(0.16, 1 - prochain / port), u = px + (q[0] - px) * t, v = py + (q[1] - py) * t, h = pz + (q[2] - pz) * t; ctx.globalAlpha = a * (h > 1 ? 0.6 : 1); ctx.fillStyle = 'rgba(0,0,0,.5)'; rond(ctx, u + 1 + h * 0.35, v + 2 + h * 0.3, h > 1 ? 3 : 4.4); ctx.fill(); ctx.globalAlpha = a; ctx.fillStyle = col; rond(ctx, u, v - h * 0.75, Math.max(2.2, 4 - prochain / 260) + h / 45); ctx.fill(); prochain += 17; } L += d; px = q[0]; py = q[1]; pz = q[2]; }
      ctx.globalAlpha = 1; if (traceFin) { const r = 9 + traceFin[2] * 0.07; ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 5; rond(ctx, traceFin[0], traceFin[1] + 1, r); ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = 2.6; ctx.setLineDash([7, 6]); rond(ctx, traceFin[0], traceFin[1], r); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = 'rgba(143,224,255,.18)'; rond(ctx, traceFin[0], traceFin[1], r); ctx.fill(); }
    }
    const L = 30 + 95 * p, tr = flou && !A.reduceFx ? 0.25 * Math.sin(now / 130) : 0, c = Math.cos(vise.a + tr), s = Math.sin(vise.a + tr), bx = x - c * 17, by = y - s * 17;                    // élastique tiré derrière la balle
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(bx + 2, by + 4); ctx.lineTo(bx - c * L + 2, by - s * L + 4); ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - c * L, by - s * L); ctx.stroke();
    ctx.fillStyle = '#3a4250'; ctx.save(); ctx.translate(bx - c * L, by - s * L); ctx.rotate(vise.a + tr); if (lob) { ctx.fillStyle = '#d5dbe6'; ctx.beginPath(); ctx.moveTo(-7, -13); ctx.lineTo(9, -10); ctx.lineTo(9, 12); ctx.lineTo(-3, 14); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#6c7686'; ctx.lineWidth = 1.6; for (const q of [-5, 0, 5]) { ctx.beginPath(); ctx.moveTo(1, q); ctx.lineTo(8, q); ctx.stroke(); } } else { cadre(ctx, -6, -15, 12, 30, 4); ctx.fill(); ctx.fillStyle = '#d5dbe6'; cadre(ctx, 0, -15, 6, 30, 3); ctx.fill(); } ctx.restore();   // tête du putter, ou du fer à lober
    const f = readable(17, cv, AR, 12) / CAM.z; ctx.font = '800 ' + f.toFixed(1) + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = f * 0.28; ctx.strokeStyle = 'rgba(10,20,16,.85)'; const tx = Math.max(CAM.x0 + 30, Math.min(CAM.x0 + CAM.cote - 30, x)), ty = y + (s > -0.2 ? -34 - f * 0.4 : 40 + f * 0.4), t = flou ? '😵 ?' : Math.round(p * 100) + ' %'; ctx.strokeText(t, tx, ty); ctx.fillStyle = col; ctx.fillText(t, tx, ty); ctx.restore();
  }
  // signes sur une balle : objet armé, malus à subir, effets du coup en cours
  function auras(p, x, y, r, now) {
    const a = p.arm, t = A.reduceFx ? 0 : now, tr = p.st === 1; if (a === O_COLLE) { ctx.strokeStyle = 'rgba(255,190,40,.9)'; ctx.lineWidth = 4; ctx.setLineDash([5, 5]); rond(ctx, x, y, r + 5); ctx.stroke(); ctx.setLineDash([]); }
    else if (a === O_AIMANT) { ctx.strokeStyle = '#ff5a5a'; ctx.lineWidth = 2.4; for (let k = 0; k < 2; k++) { const u = (t / 700 + k / 2) % 1; ctx.globalAlpha = 0.8 * (1 - u); rond(ctx, x, y, r + 4 + 20 * u); ctx.stroke(); } ctx.globalAlpha = 1; }
    else if (a === O_SUPER) { ctx.strokeStyle = tr ? '#ff7a2e' : '#ffb02e'; ctx.lineWidth = 3; for (let k = 0; k < 3; k++) { const q = t / 260 + k * 2.094; ctx.beginPath(); ctx.arc(x, y, r + 6, q, q + 1.1); ctx.stroke(); } }
    else if (a === O_FANTOME) { ctx.strokeStyle = 'rgba(220,230,255,.9)'; ctx.lineWidth = 2; ctx.setLineDash([3, 6]); rond(ctx, x, y, r + 6 + 2 * Math.sin(t / 200)); ctx.stroke(); ctx.setLineDash([]); }
    else if (a === O_VISEE || a === O_GEANTE) { ctx.strokeStyle = a === O_VISEE ? '#bfe8ff' : '#d0a0ff'; ctx.lineWidth = 2.6; rond(ctx, x, y, r + 6); ctx.stroke(); }
    if (p.ma & M_SAVON) { ctx.fillStyle = 'rgba(235,250,255,.85)'; for (let k = 0; k < 5; k++) { const q = k * 1.257 + t / 900; rond(ctx, x + Math.cos(q) * (r + 6), y + Math.sin(q) * (r + 6), 3.4); ctx.fill(); } }
    if (p.ma & M_VENT && (p.seat === mySeat || tr)) {        // le vent : grande flèche, et des filets d'air qui passent
      ctx.save(); ctx.translate(x, y); ctx.rotate(p.ve || 0); ctx.strokeStyle = 'rgba(232,246,255,.9)'; ctx.lineCap = 'round'; ctx.lineWidth = 3; for (let k = 0; k < 4; k++) { const u = (t / 900 + k * 0.25) % 1, yy = (k - 1.5) * 17, xx = -70 + 130 * u; ctx.globalAlpha = Math.sin(u * Math.PI) * 0.85; ctx.beginPath(); ctx.moveTo(xx - 16, yy); ctx.quadraticCurveTo(xx, yy - 5, xx + 16, yy); ctx.stroke(); } ctx.globalAlpha = 1; ctx.fillStyle = '#e8f6ff'; ctx.strokeStyle = 'rgba(10,30,50,.75)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(64, 0); ctx.lineTo(44, -11); ctx.lineTo(44, -4); ctx.lineTo(24, -4); ctx.lineTo(24, 4); ctx.lineTo(44, 4); ctx.lineTo(44, 11); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    }
  }

  /* ───────────── panneaux ───────────── */
  function texte(t, x, y, f, c, police, al, bord) { ctx.font = police === DISP ? f.toFixed(1) + 'px ' + DISP : '700 ' + f.toFixed(1) + 'px system-ui, sans-serif'; ctx.textAlign = al || 'left'; ctx.textBaseline = 'middle'; if (bord) { ctx.lineJoin = 'round'; ctx.lineWidth = f * 0.2; ctx.strokeStyle = bord; ctx.strokeText(t, x, y); } ctx.fillStyle = c; ctx.fillText(t, x, y); }
  function plaque(x, y, w, h, r) { ctx.fillStyle = 'rgba(0,0,0,.28)'; cadre(ctx, x + 3, y + 5, w, h, r); ctx.fill(); ctx.fillStyle = 'rgba(12,28,22,.9)'; cadre(ctx, x, y, w, h, r); ctx.fill(); ctx.strokeStyle = THEMES[th].accent; ctx.lineWidth = 2.5; cadre(ctx, x, y, w, h, r); ctx.stroke(); }
  function bandeau(now) {                                  // numéro du trou, par, coups, temps : en haut du plateau ; dessous, l'objet armé et les malus à subir
    const T = TROUS[iTrou], me = moi(), rg = RG(), f = readable(19, cv, AR, 11), h = f * 1.75, sec = snap.players.filter(p => p.playing && p.alive && p.st !== 2).length, g = T.arene ? 'Arène ' + (snap.ti + 1) + '/' + snap.trous.length + ' · ' + sec + ' au sec' : (rg === ELIM ? '💀 ' : '') + 'Trou ' + (snap.ti + 1) + (rg === ELIM ? '' : '/' + snap.trous.length) + ' · PAR ' + T.par; ctx.font = '700 ' + f.toFixed(1) + 'px system-ui, sans-serif';
    const wg = ctx.measureText(g).width + f * 1.4; plaque(8, 8, wg, h, 9); texte(g, 8 + f * 0.7, 8 + h / 2 + 1, f, THEMES[th].texte);
    const urgent = snap.tl <= 10 && !snap.ph, d = (me && me.playing && me.alive && !T.arene ? 'Coup ' + Math.min(MAXC, me.c + (me.st === 2 ? 0 : 1)) + '/' + MAXC + ' · ' : '') + '⏱ ' + (snap.ph ? '–' : snap.tl), wd = ctx.measureText(d).width + f * 1.4; plaque(AR - 8 - wd, 8, wd, h, 9); texte(d, AR - 8 - wd + f * 0.7, 8 + h / 2 + 1, f, urgent && (A.reduceFx || Math.sin(now / 90) > -0.3) ? '#ff7a5a' : THEMES[th].texte);
    if (me && me.playing && me.alive && me.st !== 2) { let y = 14 + h; const L = malusDe(me).map(o => [o.i + ' ' + o.nom, '#ff9a8a']); if (me.arm >= 0 && OBJETS[me.arm]) L.unshift([OBJETS[me.arm].i + ' ' + OBJETS[me.arm].nom, '#9dffb0']); for (const q of L) { ctx.font = '700 ' + (f * 0.88).toFixed(1) + 'px system-ui, sans-serif'; const w = ctx.measureText(q[0]).width + f * 1.2; ctx.fillStyle = 'rgba(12,28,22,.82)'; cadre(ctx, 8, y, w, f * 1.5, 8); ctx.fill(); texte(q[0], 8 + f * 0.6, y + f * 0.77, f * 0.88, q[1]); y += f * 1.65; } }
    if (mini && !toutVoir) carteMini(AR - 8, 14 + h);
  }
  function carteMini(xd, y0) {                             // grand trou : le plan, toutes les balles, le cadre visible
    const l = Math.max(AR * 0.2, readable(150, cv, AR, 92)), e = l / Math.max(H.W, H.L), w = H.W * e, h = H.L * e, x0 = xd - w; ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x0 - 1, y0 + 2, w + 4, h + 3); ctx.drawImage(mini, x0, y0, w, h); ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2; ctx.strokeRect(x0, y0, w, h);
    ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, w, h); ctx.clip(); ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.6; ctx.strokeRect(x0 + CAM.x0 * e, y0 + CAM.y0 * e, CAM.cote * e, CAM.cote * e); const q = trouEn(H, snap.ht); if (q) { ctx.fillStyle = THEMES[th].drapeau; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; const a = x0 + q[0] * e, b = y0 + q[1] * e; ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(a, b - 13); ctx.lineTo(a + 9, b - 9.5); ctx.lineTo(a, b - 6); ctx.fill(); ctx.stroke(); }
    for (const p of snap.players) { if (!p.playing || !p.alive || p.st === 2) continue; const m = p.seat === mySeat; ctx.fillStyle = m ? '#fff' : 'rgba(0,0,0,.7)'; rond(ctx, x0 + p.x * e, y0 + p.y * e, m ? 6 : 4.6); ctx.fill(); ctx.fillStyle = colSeat(p.seat); rond(ctx, x0 + p.x * e, y0 + p.y * e, m ? 4.4 : 3.6); ctx.fill(); } ctx.restore();
  }
  function records() { const k = iTrou + '|' + board.length; if (recCle !== k || !rec || rec.b !== board) { recCle = k; const r = recordsDuTrou(board, cleTrou(iTrou)); rec = { b: board, t: [r.c ? coups(r.c) + ' (' + r.cn + ')' : '', r.s ? sec1(r.s) + ' (' + r.sn + ')' : ''].filter(Boolean).join(' · ') }; } return rec.t; }
  function intro(now) {                                    // « Le moulin · PAR 3 », record à battre et temps qu'il fait, à l'arrivée sur un trou
    const compte = snap.gs === 'countdown', t = (now - introT0) / 2800; if (!compte && t >= 1) return; const k = compte ? 1 : t < 0.1 ? t / 0.1 : t > 0.8 ? (1 - t) / 0.2 : 1, T = TROUS[iTrou], f = readable(44, cv, AR, 23), f2 = readable(19, cv, AR, 11.5), y = AR * (compte ? 0.25 : 0.22), am = ambiance();
    const L = [[T.arene ? 'Pousse les autres à l\'eau : le dernier au sec gagne' : 'PAR ' + T.par + (T.grand ? ' · grand trou' : '') + (RG() === ELIM ? ' · le dernier est éliminé' : ''), THEMES[th].texte]], r = T.arene ? '' : records(); if (r) L.push(['🏅 ' + r, '#ffd24a']); if (am && am.m) L.push([am.i + ' ' + am.nom, 'rgba(255,255,255,.75)']);
    ctx.save(); ctx.globalAlpha = Math.max(0, k); ctx.font = f.toFixed(1) + 'px ' + DISP; let w = Math.max(ctx.measureText(T.n).width, f2 * 15); ctx.font = '700 ' + f2.toFixed(1) + 'px system-ui, sans-serif'; for (const q of L) w = Math.max(w, ctx.measureText(q[0]).width); w = Math.min(AR - 24, w + 56); const h = f * 1.25 + f2 * (1.75 + 1.35 * L.length); if (!A.reduceFx && !compte) ctx.translate((1 - k) * (t < 0.5 ? -60 : 60), 0);
    plaque(AR / 2 - w / 2, y - h / 2, w, h, 16); texte(PARCOURS[T.th].i + ' ' + PARCOURS[T.th].nom + ' · ' + (T.arene ? 'arène ' : 'trou ') + (snap.ti + 1) + (RG() === ELIM ? '' : '/' + snap.trous.length), AR / 2, y - h / 2 + f2 * 1.1, f2, THEMES[th].accent, null, 'center'); texte(T.n, AR / 2, y - h / 2 + f2 * 1.8 + f * 0.56, f, '#fff', DISP, 'center'); L.forEach((q, i) => texte(q[0], AR / 2, y - h / 2 + f2 * (2.35 + 1.35 * i) + f * 1.15, f2, q[1], null, 'center')); ctx.restore();
  }
  function carteScores() {                                 // entre deux trous : la carte de score de tout le monde (les éliminés en bas)
    const rg = RG(), pts = rg === COURSE || rg === BATAILLE, L = snap.players.filter(p => p.playing).slice().sort((a, b) => (b.alive - a.alive) || (b.elimTick - a.elimTick) * (a.alive ? 0 : 1) || (pts ? b.pts - a.pts : 0) || a.tot - b.tot || a.seat - b.seat), n = snap.trous.length, f = Math.min(readable(18, cv, AR, 11), 27), lh = f * 1.75, W = AR - 60, h = lh * (L.length + 2.7), x0 = 30, y0 = Math.max(54, (AR - h) / 2), xt = x0 + W - f * 5.2, cN = Math.min(f * 2.3, (xt - x0 - f * 9) / n);
    ctx.fillStyle = 'rgba(6,16,12,.5)'; ctx.fillRect(0, 0, AR, AR); plaque(x0, y0, W, h, 16); texte(rg === ELIM ? 'ENCORE EN LICE' : rg === BATAILLE ? 'POINTS' : 'CARTE DE SCORE', x0 + 20, y0 + lh * 0.8, f * 1.3, THEMES[th].accent, DISP); texte(snap.ct ? 'Suite dans ' + snap.ct + ' s' : '', x0 + W - 20, y0 + lh * 0.8, f, THEMES[th].texte, null, 'right');
    let y = y0 + lh * 1.75; const xc = i => xt - (n - i - 0.5) * cN - f * 0.4; for (let i = 0; i < n; i++) texte(i + 1 + '', xc(i), y, f * 0.85, 'rgba(255,255,255,.65)', null, 'center'); texte(pts ? 'pts' : 'total', x0 + W - 20, y, f * 0.85, 'rgba(255,255,255,.65)', null, 'right');
    L.forEach((p, r) => { y += lh; if (p.seat === mySeat) { ctx.fillStyle = 'rgba(255,255,255,.13)'; cadre(ctx, x0 + 8, y - lh / 2 + 1, W - 16, lh - 2, 7); ctx.fill(); } ctx.globalAlpha = p.alive ? 1 : 0.55; balle(p.seat, x0 + 30, y, f * 0.52, { fixe: 1 }); ctx.save(); ctx.beginPath(); ctx.rect(x0 + 30 + f, y - lh / 2, xc(0) - cN * 0.55 - x0 - 30 - f, lh); ctx.clip(); texte(nameOf(p.seat), x0 + 34 + f, y + 1, f, colSeat(p.seat)); ctx.restore();
      p.cs.forEach((c, i) => { const e = rg === BATAILLE ? 0 : c - parDe(snap.trous[i]); if (e !== 0) { ctx.strokeStyle = e < 0 ? '#8dff9a' : 'rgba(255,150,120,.8)'; ctx.lineWidth = 2; if (e < 0) rond(ctx, xc(i), y, f * 0.78); else { ctx.beginPath(); ctx.rect(xc(i) - f * 0.7, y - f * 0.7, f * 1.4, f * 1.4); } ctx.stroke(); } texte(String(c), xc(i), y + 1, f, '#fff', null, 'center'); });
      texte(p.out ? '💀' : !p.alive ? 'parti' : pts ? p.pts + '' : p.tot + ' (' + ecart(p.tot - parJoue(p)) + ')', x0 + W - 20, y + 1, f, r === 0 ? '#ffd24a' : '#fff', null, 'right'); ctx.globalAlpha = 1; });
  }
  function drawPodiumScene(now) {
    const L = podEntries(snap); if (!L.length) return; const k = A.reduceFx ? 1 : Math.max(0, Math.min(1, (now - overT0) / 350)); ctx.fillStyle = 'rgba(8,22,14,' + ((A.contrast ? 0.92 : 0.76) * k).toFixed(2) + ')'; ctx.fillRect(0, 0, AR, AR); const ph = AR * podFrac();
    drawPodium(ctx, { x: AR * 0.03, y: AR * 0.015, w: AR * 0.94, h: ph - AR * 0.03 }, now, { entries: L, A, W: AR, t0: overT0, nul: winTeam(snap) < 0, theme: { step: '#4f8f3c', edge: '#fff', text: '#fff8e2', glow: '#ffd24a' },
      drawPiece(c, e, x, y, size) { const r = size * 0.3; ctx.fillStyle = '#e9c48a'; ctx.beginPath(); ctx.moveTo(x - r * 0.55, y + r * 0.6); ctx.lineTo(x + r * 0.55, y + r * 0.6); ctx.lineTo(x, y + r * 1.7); ctx.closePath(); ctx.fill(); balle(e.seat, x, y, r, { fixe: 1 }); } });
  }

  /* ───────────── rendu d'une image ───────────── */
  let derniere = 0;
  const ambiance = () => (snap && snap.gs !== 'lobby' && !A.reduceFx && !A.contrast ? ambianceDe(snap.round, th) : null);
  function qui(PL, V, now) {                               // balle suivie sur un grand trou : la mienne, sinon une qui joue encore (on y reste au moins 2,5 s)
    const me = mySeat >= 0 ? PL[mySeat] : null; if (me && me.playing && me.alive && me.st !== 2) return mySeat; const ok = s => s >= 0 && PL[s] && PL[s].playing && PL[s].alive && PL[s].st !== 2; if (ok(suivi) && (PL[suivi].st === 1 || now - suiviAt < 2500)) return suivi;
    let b = -1; for (const p of PL) if (ok(p.seat) && (b < 0 || (p.st === 1 && PL[b].st !== 1))) b = p.seat; if (b >= 0 && b !== suivi) { suivi = b; suiviAt = now; } return b >= 0 ? suivi : -1;
  }
  function cadrer(now, dt, PL, V, ht) {                    // où regarde la caméra
    const g = CAM.grand(), h = H.h ? trouEn(H, ht) : null; if (!V || (snap && snap.gs === 'lobby')) { CAM.suivre(H.W / 2, H.L / 2, CAM.toutVoir(), 1e4, now); return; }
    const s = qui(PL, V, now), v = s >= 0 ? V.P[s] : null, me = moi(); let x = g ? (v ? v.x : h ? h[0] : H.W / 2) : H.W / 2, y = g ? (v ? v.y : h ? h[1] : H.L / 2) : H.L / 2, z = 1;
    if (toutVoir) z = CAM.toutVoir(); else if (vise && me && g) { const d = 120 + 180 * vise.p; x += Math.cos(vise.a) * d; y += Math.sin(vise.a) * d; }
    if (!A.reduceFx && !toutVoir && h) { const m = mySeat >= 0 ? PL[mySeat] : null; if (m && m.playing && m.alive && m.st === 1 && V.P[mySeat] && !(V.P[mySeat].z > 6) && Math.hypot(V.P[mySeat].x - h[0], V.P[mySeat].y - h[1]) < 125) procheAt = now; if (now - procheAt < 750) { z = 1.38; x = h[0]; y = h[1]; } }
    CAM.suivre(x, y, z, A.reduceFx ? 1e4 : dt, now);
  }
  function monde(now, dt, V, PL, ht, libre) {              // le terrain et tout ce qui vit dessus ; libre : partie en direct (visée, noms, fantôme)
    const flat = A.reduceFx, tv = flat ? 0 : now, sc = cv.width / AR * CAM.z, x0 = CAM.x0, y0 = CAM.y0, v0 = CAM.cote, am = ambiance(), t = Math.max(0, ht), h = H.h ? trouEn(H, t).slice() : null, me = libre ? moi() : null, M = H.m.length ? mobiles(H, t) : [], L = [], B = [];
    ctx.setTransform(sc, 0, 0, sc, -x0 * sc, -y0 * sc); ctx.globalAlpha = 1; ctx.fillStyle = THEMES[th].fond; ctx.fillRect(x0, y0, v0, v0); eauVive(ctx, H, th, tv, x0, y0, v0, flat || A.contrast); ctx.drawImage(decorCv, 0, 0, H.W, H.L); if (ile) dessinerIle(ctx, H, ile, th, t, tv, flat);
    vieSol(ctx, H, th, tv, flat, t); if (H.o) dessinerBouton(ctx, H, t < H.ouv, tv);
    if (h) { const petit = me && me.ma & M_RETRECI && me.st < 2; if (H.hm) coupe(ctx, h[0], h[1], petit ? 0.55 : 1); else if (petit) { ctx.fillStyle = THEMES[th].g1; rond(ctx, h[0], h[1], HR + 5); ctx.fill(); coupe(ctx, h[0], h[1], 0.55); } }
    if (!flat) LUM.dessiner(ctx, now);
    if (V) for (const p of PL) { const v = V.P[p.seat]; if (p.playing && p.alive && p.st !== 2 && v && !v.can) L.push(p); } L.sort((a, b) => (a.seat === mySeat) - (b.seat === mySeat) || (a.z || 0) - (b.z || 0)); for (const p of L) { const v = V.P[p.seat], R0 = roule[p.seat]; B.push({ x: v.x, y: v.y, c: colSeat(p.seat), v: p.st === 1 ? Math.min(30, Math.hypot(v.x - R0.x, v.y - R0.y) * 16 / Math.max(4, dt)) : 0 }); }
    if (!A.contrast) VIE.sol(ctx, tv, flat ? 0 : dt, B, flat);
    if (libre && snap.bx) snap.bx.forEach((q, i) => { if (!q[2]) return; if (q[0] < x0 - 30 || q[0] > x0 + v0 + 30 || q[1] < y0 - 30 || q[1] > y0 + v0 + 30) return; dessinerBoite(ctx, q[0], q[1], tv, i); });
    for (const q of H.plots) dessinerPlot(ctx, q[0], q[1], q[2], flat ? 1 : Math.min(1, (now - (plotAt[q[0] + ',' + q[1]] || 0)) / 180));
    for (let i = 0; i < H.p.length; i++) dessinerChampi(ctx, th, H.p[i], champiAt[i] && !flat ? Math.max(0, 1 - (now - champiAt[i]) / 260) : 0);
    dessinerMobiles(ctx, H, th, t, M); if (H.o) { const k = t < H.ouv ? 1 : 0; porteK = flat ? k : porteK + (k - porteK) * (1 - Math.exp(-dt / 90)); dessinerPorte(ctx, H, th, porteK); } H.k.forEach((c, i) => dessinerCanon(ctx, c, th, t, !!V && PL.some(p => p.playing && p.st === 1 && V.P[p.seat] && V.P[p.seat].can === i + 1)));
    if (am) METEO.teinte(ctx, H, am, x0, y0, v0, now, B, flat); if (!flat && snap && snap.gs !== 'lobby') { const duel = RG() === ELIM ? DUEL.t(snap, now, () => { CALL.push('DUEL FINAL', '#ffb04a', now); }) * 0.6 : 0, der = snap.trous.length > 1 && snap.ti + 1 === snap.trous.length && RG() !== ELIM ? 0.42 * Math.min(1, Math.max(0, now - introT0) / 5000) : 0, k = Math.max(duel, der) * (am && am.m ? 0.6 : 1); if (k > 0.02 && libre) crepuscule(ctx, Math.floor(x0), Math.floor(y0), Math.ceil(v0) + 1, Math.ceil(v0) + 1, k); }   // dernier trou ou duel final : le jour baisse
    if (libre && snap.gs === 'play' && !snap.ph && me && me.playing && me.alive && me.st !== 2) { const q = FANT.position(t); if (q) { ctx.globalAlpha = 0.42; balle(mySeat, q.x, q.y, BR, { fixe: 1 }); ctx.globalAlpha = 0.8; ctx.strokeStyle = '#eaf2ff'; ctx.lineWidth = 1.6; ctx.setLineDash([4, 4]); rond(ctx, q.x, q.y, BR + 5); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; } }
    let depart = 0; const nus = [];
    for (const p of L) {
      const v = V.P[p.seat], T = trainee[p.seat]; let x = v.x, y = v.y, r = (p.arm === O_GEANTE && p.st === 1) || (snap && snap.surp === 'geant') ? BR * 1.8 : BR; if (p.st === 3) { const k = (now - chute[p.seat]) / 420; if (k >= 1) continue; r *= Math.max(0.05, 1 - k); }
      const mien = p.seat === mySeat, z = v.z || 0; let al = 1; if (p.f && !mien) { al = 0.55; const a = depart++ * 2.4; x += Math.cos(a) * 9; y += Math.sin(a) * 9; } else if (p.st === 4) al = 0.75; if (p.arm === O_FANTOME && p.st === 1) al = 0.6;       // pas encore jouées : balles groupées sur le tapis, translucides
      if (!flat && p.st === 1) { T.push([x, y - z * 0.75]); if (T.length > 13) T.shift(); const feu = p.arm === O_SUPER; ctx.save(); ctx.lineCap = 'round'; for (let i = 1; i < T.length; i++) { if (Math.abs(T[i][0] - T[i - 1][0]) + Math.abs(T[i][1] - T[i - 1][1]) > 90) continue; ctx.strokeStyle = feu ? (i & 1 ? '#ff7a2e' : '#ffd23f') : colSeat(p.seat); ctx.globalAlpha = i / T.length * (feu ? 0.8 : 0.45); ctx.lineWidth = r * 1.5 * i / T.length; ctx.beginPath(); ctx.moveTo(T[i - 1][0], T[i - 1][1]); ctx.lineTo(T[i][0], T[i][1]); ctx.stroke(); } ctx.restore(); } else if (T.length) T.length = 0;
      if (mien && libre && p.st === 0 && peutTirer()) { const k = flat ? 0.5 : 0.5 + 0.5 * Math.sin(now / 240); ctx.strokeStyle = 'rgba(255,255,255,' + (0.55 + 0.4 * k).toFixed(2) + ')'; ctx.lineWidth = 3; rond(ctx, x, y, BR + 7 + 4 * k); ctx.stroke(); if (!flat) lumiere(ctx, x, y, 42, '#ffffff', 0.16); }
      ctx.globalAlpha = al; balle(p.seat, x, y, r, null, z); ctx.globalAlpha = 1; if (p.arm >= 0 || p.ma) auras(p, x, y - z * 0.75, r, now); if (p.st !== 3 && !(p.f && !mien)) nus.push([p.seat, x, y - z * 0.75 - r]);
    }
    for (let i = tombees.length - 1; i >= 0; i--) { const q = tombees[i], k = (now - q.t0) / 260; if (k >= 1) { tombees.splice(i, 1); continue; } balle(q.s, q.x, q.y + 3 * k, BR * (1 - 0.85 * k), { fixe: 1 }); }
    if (h) { const pres = L.some(p => { const v = V.P[p.seat]; return Math.hypot(v.x - h[0], v.y - h[1] + 34) < 62; }); drapeau(ctx, H, th, tv, pres ? 0.35 : 1, undefined, t); }
    if (!A.contrast && !flat) VIE.air(ctx, tv, dt, B);
    if (libre) { const fs = readable(14, cv, AR, 10) / CAM.z; for (const q of nus) { const m = q[0] === mySeat; texte(m ? '▼' : nameOf(q[0]).slice(0, 9), q[1], q[2] - (m ? 12 : 8) - fs * 0.5, fs, m ? '#fff' : colSeat(q[0]), null, 'center', 'rgba(8,16,12,.8)'); } }
    if (libre && snap.surp === 'noir') { const v = V && mySeat >= 0 ? V.P[mySeat] : null, L = me && me.playing && me.alive && v ? [[v.x, v.y, 175]] : []; if (h && L.length) L.push([h[0], h[1], 74]); NOIR(ctx, x0 - 10, y0 - 10, v0 + 20, v0 + 20, snap, false, now, L, flat); }
    if (libre && farceK >= 0 && souris && peutFarce(farceK)) { const R0 = farceK ? RAYON_RAFALE : RAYON_PLOT + 4; ctx.strokeStyle = farceK ? '#dff2ff' : '#ff9a4a'; ctx.lineWidth = 3; ctx.setLineDash([9, 8]); rond(ctx, souris[0], souris[1], R0); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 0.18; ctx.fillStyle = farceK ? '#dff2ff' : '#ff9a4a'; rond(ctx, souris[0], souris[1], R0); ctx.fill(); ctx.globalAlpha = farceK ? 1 : 0.7; if (!farceK) dessinerPlot(ctx, souris[0], souris[1], RAYON_PLOT, 1); ctx.globalAlpha = 1; }
    if (libre && vise && me && peutTirer()) dessinerVisee(me.x, me.y, snap.ht, now);
    FETE.image(now, { semer: eclats, onde, eclair: (x, y, r, c, ms) => { if (!flat) LUM.ajouter(x, y, r, c, ms, 0.7); } }); if (!flat) FETE.dessus(ctx, now);
    for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i], k = (now - q.t0) / q.vie; if (k >= 1) { parts.splice(i, 1); continue; } const d = dt / 16.7; q.x += q.vx * d; q.y += q.vy * d; q.vy += 0.09 * d; q.vx *= 0.985; ctx.globalAlpha = 1 - k * k; ctx.fillStyle = q.c; ctx.fillRect(q.x - q.r, q.y - q.r, q.r * 2, q.r * 2 * (0.5 + 0.5 * Math.abs(Math.cos(now / 90 + i)))); } ctx.globalAlpha = 1;
    for (let i = ondes.length - 1; i >= 0; i--) { const q = ondes[i], k = (now - q.t0) / q.ms; if (k >= 1) { ondes.splice(i, 1); continue; } ctx.globalAlpha = 1 - k; ctx.strokeStyle = q.c; ctx.lineWidth = 4 * (1 - k) + 1; rond(ctx, q.x, q.y, Math.max(1, q.r0 + (q.r1 - q.r0) * k)); ctx.stroke(); } ctx.globalAlpha = 1;
    const s1 = cv.width / AR; ctx.setTransform(s1, 0, 0, s1, 0, 0); if (am && !flat) METEO.devant(ctx, am, now, true);
  }
  function beauCoup(now) {                                 // le plus beau coup de la manche, revu de près
    const q = BC.image(now); if (!q || !snap) return false; const c = q.coup, p0 = snap.players[c.seat]; if (!p0) return false; const p = Object.assign({}, p0, { st: q.u < 1 ? 1 : 2, alive: true, playing: true, f: 0, arm: -1, ma: 0, z: q.z }), P = []; P[c.seat] = { x: q.x, y: q.y, z: q.z, st: p.st, can: 0 };
    if (q.u >= 1 && !c.fini) { c.fini = true; psound('trou', q.x, c.c === 1 ? 3 : 2); eclats(q.x, q.y, 40, CONF, 5, 1100, 3.4); onde(q.x, q.y, 8, 70, colSeat(c.seat), 700); VIE.joie(now, 3); if (c.c === 1) FETE.lancer(th, q.x, q.y, now); }
    H.ouv = 1e9; H.plots = []; CAM.suivre(q.x, q.y, CAM.grand() ? 1.15 : 1.5, 28, now); monde(now, 16, { P, ht: q.ht }, [p], q.ht, false);
    const f = readable(30, cv, AR, 17), f2 = readable(19, cv, AR, 11), b = f * 1.9; ctx.fillStyle = 'rgba(6,4,14,.88)'; ctx.fillRect(0, 0, AR, b); ctx.fillRect(0, AR - b, AR, b); texte('🎬 LE PLUS BEAU COUP', AR / 2, b / 2, f, '#ffd24a', DISP, 'center'); texte(nameOf(c.seat) + ' · ' + nomScore(c.c, c.par).replace(' !', '').toLowerCase() + ' au « ' + TROUS[c.i].n + ' »' + (c.reb > 1 ? ' · ' + c.reb + ' rebonds' : ''), AR / 2, AR - b * 0.66, f2, '#fff', null, 'center'); texte(TOUCH ? 'Touche : passer' : 'Espace / clic : passer', AR / 2, AR - b * 0.24, f2 * 0.8, 'rgba(255,255,255,.7)', null, 'center'); return true;
  }
  function draw() {
    if (destroyed) return; const now = performance.now(), dt = Math.min(60, now - (derniere || now)); derniere = now; if (!H) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#1c3a20'; ctx.fillRect(0, 0, cv.width, cv.height); return; }
    if (snap && snap.gs === 'over') avancerFin(now); ensureDecor(); if (enBC && beauCoup(now)) return;
    const R0 = RL.frame(now); if (R0) { const V = entreDeux(R0.a, R0.b, R0.u), ho = H.ouv; H.ouv = R0.b.ouv | 0; H.plots = R0.b.pl || []; if (rl) CAM.suivre(rl.x, rl.y, 1.7, dt, now); monde(now, dt * RL.slow, V, R0.b.players, V.ht, false); H.ouv = ho; RL.drawOverlay(ctx, AR, AR, now, A); return; }
    const lobby = !snap || snap.gs === 'lobby', V = snap ? vue(now) : null, ht = lobby ? (A.reduceFx ? 0 : now / TICK_MS) : V ? V.ht : 0, me = moi(); if (vise && vise.src === 'clavier' || (touches.g || touches.d)) majClavier(dt);
    if (lobby) { cadrer(now, dt, [], null, ht); monde(now, dt, null, [], ht, false); } else { cadrer(now, dt, snap.players, V, ht); monde(now, dt, V, snap.players, ht, true); }
    if (!snap) return; const c = AR / 2;
    if (snap.gs === 'play' || snap.gs === 'paused') { bandeau(now); if (snap.ph === 1) carteScores(); else if (!snap.ph) intro(now);
      const bas = AR - 14 - (actEl && !actEl.classList.contains('hidden') ? (actEl.offsetHeight + 8) * AR / (cv.clientHeight || AR) : 0), f = readable(17, cv, AR, 11); let aide = '';
      if (snap.gs === 'play' && !snap.ph && me && me.playing) { if (farceK >= 0) aide = (TOUCH ? 'Touche' : 'Clique sur') + ' le terrain pour placer ' + (farceK ? 'la rafale' : 'l\'obstacle'); else if (me.alive && me.st === 0 && me.c === 0 && !vise && now - introT0 > 2900) aide = TOUCH ? 'Tire ton doigt en arrière puis relâche' : 'Clique, tire en arrière, relâche — ou ← → puis Espace maintenu'; else if (me.alive && me.st === 4) aide = 'Tes équipiers jouent encore : l\'équipe repartira de la meilleure balle'; else if (peutFarce(0) || peutFarce(1)) aide = 'À toi de jouer les farceurs !'; else if (CAM.grand() && qui(snap.players, V, now) !== mySeat && suivi >= 0) aide = '👁 ' + nameOf(suivi); }
      if (aide) texte(aide, c, bas - f * 0.5, f, '#fff', null, 'center', 'rgba(8,20,14,.85)'); }
    if (snap.gs === 'countdown') { ctx.fillStyle = 'rgba(8,24,16,.2)'; ctx.fillRect(0, 0, AR, AR); intro(now); const n = snap.count || 0; texte(n > 0 ? String(n) : 'GO !', c, AR * 0.6, readable(150, cv, AR, 70) * (A.reduceFx ? 1 : 1 + 0.06 * Math.sin(now / 110)), '#fff', DISP, 'center', 'rgba(8,24,16,.85)'); }
    if (snap.gs === 'lobby' || snap.gs === 'paused') {
      ctx.fillStyle = 'rgba(6,22,14,.52)'; ctx.fillRect(0, 0, AR, AR); const f1 = readable(21, cv, AR, 11), F = readable(92, cv, AR, 38);
      if (snap.gs === 'paused') { texte('PAUSE', c, c - 10, F, '#fff', DISP, 'center', 'rgba(8,24,16,.85)'); texte(TOUCH ? 'Touche ▶ pour reprendre' : 'P / Échap pour reprendre', c, c + F * 0.7, f1, '#fff', null, 'center'); }
      else { const nb = snap.botCount || 0, n = snap.connected || 0, o = snap.opt || {}, r = REGLES[o.rg | 0] || REGLES[0]; texte('MINI-GOLF', c, c - 70, F, '#fff8e2', DISP, 'center', '#1c5a2a'); balle(Math.max(0, mySeat), c, c - 70 - F * 0.95 - (A.reduceFx ? 0 : Math.abs(Math.sin(now / 380)) * 26), 25, { fixe: 1 });
        texte(n + ' joueur' + (n > 1 ? 's' : '') + (nb ? ' + ' + nb + ' bot' + (nb > 1 ? 's' : '') : '') + (teamMode ? ' · ' + (MODE_NAME[snap.mode] || '') : ''), c, c + 22, f1, '#fff', null, 'center'); texte(r.id === 'bataille' ? '🌍 ' + (o.n || 3) + ' arènes' : nomParcours(o.pc | 0) + (r.id === 'elim' ? '' : ' · ' + (o.n || 3) + ' trous') + (o.obj ? ' · 🎁 objets' : ''), c, c + 22 + f1 * 1.7, f1, THEMES[th].accent, null, 'center'); texte(r.i + ' ' + r.nom.charAt(0).toUpperCase() + r.nom.slice(1) + ' : ' + r.t, c, c + 22 + f1 * 3.2, f1 * 0.95, '#fff8e2', null, 'center'); texte((TOUCH ? '▶ Touche l\'écran' : '▶ Espace / clic') + (n + nb < 2 ? ' pour t\'entraîner seul' : ' pour jouer'), c, c + 22 + f1 * 5.1, f1, '#fff', null, 'center'); }
    }
    if (snap.gs === 'over' && endShown && !homeChoice) drawPodiumScene(now); CALL.draw(ctx, AR, AR, now, A);
  }
  function drawLoop() { if (destroyed) return; try { draw(); } catch (e) { console.error('[render]', e); } rafId = requestAnimationFrame(drawLoop); }

  /* ───────────── entrées ───────────── */
  const isPlay = () => snap && (snap.gs === 'play' || snap.gs === 'paused');
  function tirer(a, p) { vise = null; charge = 0; if (!peutTirer() || !(p > 0.02)) return; ang = a; tirAt = performance.now(); CAM.annuler(); const m = { t: 'tir', a: Math.round(a * 1e4) / 1e4, p: Math.round(Math.min(1, p) * 1e3) / 1e3 }; if (lob) m.l = 1; send(m); if (lob) poserLob(false); }
  let glisse = null;                                       // geste en cours : { id, x, y }
  const PLEIN = () => Math.max(110, Math.min(230, (cv.clientWidth || 500) * 0.34));   // course du doigt pour un coup à fond (px)
  const demiTour = () => (snap && snap.surp === 'inverse' ? Math.PI : 0);   // règle surprise : la balle part à l'opposé (la ligne, elle, montre le vrai coup)
  const visee = (dx, dy) => { actEl.classList.add('discret'); const d = Math.hypot(dx, dy), p = Math.min(1, Math.max(0, d - 8) / PLEIN()); vise = p > 0.02 ? { a: Math.atan2(-dy, -dx) + demiTour(), p, src: 'souris' } : null; };
  const auMonde = e => { const r = cv.getBoundingClientRect(); return CAM.monde(e.clientX - r.left, e.clientY - r.top, r.width || 1); };
  const onDown = e => { unlockAudio(); if (rejeu(performance.now())) return; if (e.button > 0) farceK = -1; else if (farceK >= 0) { e.preventDefault(); if (peutFarce(farceK)) { const q = auMonde(e); send({ t: 'farce', k: farceK, x: Math.round(q[0]), y: Math.round(q[1]) }); } else farceK = -1; return; } if (e.button > 0) { glisse = null; vise = null; return; } if (!peutTirer()) return; e.preventDefault(); CAM.annuler(); glisse = { id: e.pointerId, x: e.clientX, y: e.clientY }; };
  const onMove = e => { if (farceK >= 0) souris = auMonde(e); if (!glisse || e.pointerId !== glisse.id) return; if (!peutTirer()) { glisse = null; vise = null; return; } visee(e.clientX - glisse.x, e.clientY - glisse.y); };
  const onUp = e => { if (!glisse || e.pointerId !== glisse.id) return; glisse = null; const v = vise; vise = null; actEl.classList.remove('discret'); if (v && e.type === 'pointerup') tirer(v.a, v.p); };
  function charger(on) { if (on) { if (!peutTirer() || glisse) return; charge = performance.now(); CAM.annuler(); vise = { a: ang, p: 0.03, src: 'clavier' }; } else if (vise && vise.src === 'clavier') { const v = vise; if (charge) tirer(v.a, v.p); else vise = null; } }
  function majClavier(dt) {                                // ← → tournent la visée (de plus en plus vite), Espace maintenu fait monter puis redescendre la force
    const s = (touches.d ? 1 : 0) - (touches.g ? 1 : 0); if (s) { touches.v = Math.min(1, (touches.v || 0) + dt / 700); ang += s * dt * (0.0006 + 0.0028 * touches.v); } else touches.v = 0;
    if (!peutTirer()) return; if (charge) { const t = ((performance.now() - charge) / 1150) % 2; vise = { a: ang, p: Math.max(0.03, t < 1 ? t : 2 - t), src: 'clavier' }; } else if (s) vise = { a: ang, p: 0.3, src: 'clavier' };
  }
  const tourner = (k, v) => { touches[k] = v; if (v && !charge && !peutTirer()) return; };
  const CLE = { ArrowLeft: 'g', KeyA: 'g', KeyQ: 'g', ArrowRight: 'd', KeyD: 'd' };
  const onKeyDown = e => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].indexOf(e.key) >= 0) e.preventDefault(); unlockAudio(); if (e.repeat) return;
    if (e.key === ' ' && passer(performance.now())) return; if (e.key === 'Escape' && farceK >= 0) { farceK = -1; majActions(); return; }
    if (isPlay()) { if (e.key === 'ArrowUp' || e.code === 'KeyW') { poserLob(true); return; } if (e.key === 'ArrowDown' || e.code === 'KeyS') { poserLob(false); return; } if (e.code === 'KeyE') { objet(); return; } if (e.code === 'Digit1' || e.code === 'Numpad1') { choisirFarce(0); return; } if (e.code === 'Digit2' || e.code === 'Numpad2') { choisirFarce(1); return; } if (e.code === 'KeyV' && CAM.grand()) { toutVoir = !toutVoir; CAM.annuler(); majActions(); return; } }
    if (e.key === ' ') { if (snap && (snap.gs === 'lobby' || snap.gs === 'over')) send({ t: 'start' }); else charger(true); return; }
    if (e.key === 'Escape' && vise) { glisse = null; vise = null; charge = 0; return; }                                     // Échap annule d'abord la visée
    if ((e.key === 'p' || e.key === 'P' || e.key === 'Escape') && isPlay()) { send({ t: 'pause' }); return; }
    if (Object.prototype.hasOwnProperty.call(CLE, e.code)) tourner(CLE[e.code], true);
  };
  const onKeyUp = e => { if (e.key === ' ') { charger(false); return; } if (Object.prototype.hasOwnProperty.call(CLE, e.code)) tourner(CLE[e.code], false); };
  const onBlur = () => { touches.g = touches.d = false; charge = 0; glisse = null; vise = null; farceK = -1; };
  function joyAna(dx, dy, fin, annule) {                            // stick tiré en arrière = visée ; relâché = coup (annulé si la page passe en arrière-plan)
    if (fin) { const v = vise; vise = null; if (v && v.src === 'stick' && !annule) tirer(v.a, v.p); return; }
    const d = Math.hypot(dx, dy); if (d < 0.05 || !peutTirer()) { if (vise && vise.src === 'stick' && d >= 0.05) vise = null; else if (vise && vise.src === 'stick' && d < 0.05) vise = null; return; } unlockAudio(); CAM.annuler(); vise = { a: Math.atan2(-dy, -dx), p: Math.min(1, Math.max(0.03, (d - 0.25) / 0.75)), src: 'stick' };
  }
  let cable = false;
  function init(c0) {
    const un = !cable; cable = true; destroyed = false; A = c0.a11y; send = c0.send; root = c0.root; if (c0.togglePanel) togglePanel = c0.togglePanel; if (c0.closePanels) closePanels = c0.closePanels;
    cv = $('mgc'); ctx = cv.getContext('2d'); hud = $('mgHud'); endEl = $('mgEnd'); decorKey = ''; patCache = {}; iTrou = -1; H = null; for (const k in TROUVES) delete TROUVES[k]; const wrap = cv.parentElement; initGameMsg(wrap && wrap.classList.contains('canvas-wrap') ? wrap : null);
    hud.innerHTML = ''; cards = Array.from({ length: MAX_SEATS }, (_, i) => { const el = document.createElement('div'); el.className = 'pc hidden'; el.innerHTML = `<div class="dot"></div><div class="inf"><div class="pn">P${i + 1}</div><div class="lv"></div></div>`; hud.appendChild(el); return el; });
    matchChip = document.createElement('div'); matchChip.className = 'mchip'; matchChip.style.cssText = 'grid-column:1/-1;display:none;text-align:center;font-weight:800;font-size:12px;color:#ffd24a;-webkit-user-select:none;user-select:none'; hud.insertBefore(matchChip, hud.firstChild);
    startBtn = $('mgStart'); pauseBtn = $('mgPause'); modeBtn = $('mgMode'); botsBtn = $('mgBots'); diffBtn = $('mgDiff'); pcBtn = $('mgParcours'); nBtn = $('mgTrous'); regleBtn = $('mgRegle'); chocBtn = $('mgChocs'); objBtn = $('mgObjets'); fantBtn = $('mgFantome'); actEl = $('mgActions'); lobEl = $('mgLob'); objEl = $('mgObjet'); obstEl = $('mgObst'); rafEl = $('mgRafale'); vueEl = $('mgVue'); pauseFloat = $('mgPauseFloat'); lbBtn = $('mgLbBtn'); lbPanel = $('mgLbPanel'); lbBody = $('mgLbBody');
    matchBtn = boutonMatch(root.querySelector('.bar'), send); startBtn.onclick = () => { unlockAudio(); send({ t: 'start' }); }; pauseBtn.onclick = pauseFloat.onclick = () => send({ t: 'pause' });
    const env = (el, t) => { if (el) el.onclick = () => send({ t }); }; env(modeBtn, 'mode'); env(botsBtn, 'bots'); env(diffBtn, 'botdiff'); env(pcBtn, 'circuit'); env(nBtn, 'laps'); env(regleBtn, 'formule'); env(chocBtn, 'bonus'); env(objBtn, 'item'); fantBtn.onclick = () => { FANT.basculer(); majFantome(); }; majFantome();
    lbBtn.onclick = () => { togglePanel(lbPanel); renderLB(); }; $('mgHelp').onclick = () => togglePanel($('mgHelpPanel'));
    if (un) {
      cv.addEventListener('pointerdown', onDown); cv.addEventListener('contextmenu', e => { if (isPlay()) e.preventDefault(); });
      const agir = (el, fn) => { el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); unlockAudio(); fn(); }); el.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); }); };
      agir(lobEl, () => poserLob(!lob)); agir(objEl, objet); agir(obstEl, () => choisirFarce(0)); agir(rafEl, () => choisirFarce(1)); agir(vueEl, () => { toutVoir = !toutVoir; CAM.annuler(); majActions(); });
      cv.addEventListener('click', () => { unlockAudio(); if (passer(performance.now())) return; if (snap && (snap.gs === 'lobby' || snap.gs === 'over')) send({ t: 'start' }); }); endEl.addEventListener('click', () => { unlockAudio(); send({ t: 'start' }); });
      const tenir = (id, fn) => { const el = $(id); if (!el) return; el.addEventListener('pointerdown', e => { e.preventDefault(); unlockAudio(); fn(true); }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(n => el.addEventListener(n, e => { e.preventDefault(); fn(false); })); }; tenir('mgLeft', v => tourner('g', v)); tenir('mgRight', v => tourner('d', v)); tenir('mgShoot', charger);
    }
    applyColors(); resizeH = resizeCanvas; addEventListener('resize', resizeH); resizeCanvas(); addEventListener('keydown', onKeyDown); addEventListener('keyup', onKeyUp); addEventListener('blur', onBlur); addEventListener('pointermove', onMove); addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);
    music.dispose(); music = createMusic(() => actx, () => A, MUSIC_THEME); music.start(); endPod = false; layoutEnd(); rafId = requestAnimationFrame(drawLoop);
  }
  function onA11y() { applyColors(); }
  function teardown() {
    destroyed = true; EF.accueil(); homeChoice = false; music.dispose(); music = NOMUSIC; cancelAnimationFrame(rafId); J.fin(); LUM.vider(); onBlur(); document.body.removeAttribute('data-mgth');
    removeEventListener('resize', resizeH); removeEventListener('keydown', onKeyDown); removeEventListener('keyup', onKeyUp); removeEventListener('blur', onBlur); removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp);
    if (actx) { const c0 = actx; actx = null; try { const pr = c0.close(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {} } resetRound(); snap = null; decorCv = ile = mini = null; decorKey = ''; actEl.classList.add('hidden');
  }
  return { init, onState, onMessage, onLb, onA11y, teardown, joyAna };
})();
