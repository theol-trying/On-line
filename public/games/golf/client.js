// Module client MINI-GOLF : tout le monde putte en même temps. Visée « lance-pierre » (on tire en arrière, on relâche), clavier ou joystick.
// La ligne de visée est calculée avec la MÊME physique que le serveur (physique.js) : elle dit vrai jusqu'au 2e rebond.
// Décors et objets animés : decor.js · trous : parcours.js · bruitages : sons.js. Même ossature que la Patate chaude (HUD, fin, match).
import { AR, BR, MAXC, nomScore } from './shared.js';
import { TROUS, PARCOURS } from './parcours.js';
import { construire, mobiles, pas, frapper } from './physique.js';
import { THEMES, peindreTrou, vieSol, dessinerMobiles, dessinerChampi, drapeau, cadre, rond } from './decor.js';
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
const nomParcours = k => (k > 0 && k <= PARCOURS.length ? PARCOURS[k - 1].i + ' ' + PARCOURS[k - 1].nom : k > PARCOURS.length ? '🌍 Grand mélange' : '🎲 Au hasard');

export default (function () {
  let A, send, root, cv, ctx, togglePanel = () => {}, closePanels = () => {}, destroyed = false, rafId = 0, resizeH = null, actx = null;
  let CC = PAL.normal, TEAMCC = TEAMPAL.normal, snap = null, mySeat = -1, prevGs = 'lobby', teamMode = false, endShown = false, endPod = false, inGamePrev = false, prevRound = -1, lastCount = -1, homeChoice = false, overT0 = 0;
  let board = [], buf = [], H = null, iTrou = -1, th = 0, decorCv = null, decorKey = '', introT0 = -1e9, prevTi = -1;
  const parts = [], ondes = [], LUM = creerLumieres(20), CALL = createCallouts(), J = creerJournal({ pas: 900 }); let jRound = -1;
  const roule = Array.from({ length: MAX_SEATS }, () => ({ x: 0, y: 0, a: 0, d: 0 })), champiAt = [], chute = Array.from({ length: MAX_SEATS }, () => -1e9), trainee = Array.from({ length: MAX_SEATS }, () => []);
  // visée : { a, p, src: 'souris' | 'clavier' | 'stick', x0, y0 } ; ang = dernier angle choisi au clavier
  let vise = null, ang = -Math.PI / 2, charge = 0, touches = { g: false, d: false }, tirAt = -1e9, tracePts = [], traceKey = '', podSrc = null, podList = [], patCache = {};
  const NOMUSIC = { start() {}, stop() {}, setIntensity() {}, sting() {}, dispose() {} }; let music = NOMUSIC;
  const TOUCH = typeof matchMedia === 'function' ? matchMedia('(pointer: coarse)').matches : 'ontouchstart' in window;
  let hud, cards, startBtn, pauseBtn, modeBtn, botsBtn, diffBtn, pcBtn, nBtn, regleBtn, chocBtn, pauseFloat, lbBtn, lbPanel, lbBody, endEl, matchBtn = null, matchChip = null;
  const EF = createEcranFin({ aChange: () => { if (destroyed || !cv) return; applyPlaying(snap && snap.gs); resizeCanvas(); } });
  function applyPlaying(gs) { const g = EF.enJeu(gs); if (g !== inGamePrev) { inGamePrev = g; document.body.classList.toggle('playing', g); resizeCanvas(); } }
  const $ = id => root.querySelector('#' + id);
  const colSeat = s => { if (s < 0 || !snap) return '#fff'; const p = snap.players[s]; return teamMode && p ? TEAMCC[p.team % TEAMCC.length] : CC[s % CC.length]; };
  const nameOf = s => { const p = snap && snap.players[s]; return p ? (p.name || ('P' + (s + 1))) : '?'; };
  const winTeam = m => (m && typeof m.winner === 'number' && m.winner >= 0) ? m.winner : -1;
  const relanceLabel = (m, def) => m && m.match ? (m.match.f ? 'Nouveau match' : 'Manche suivante') : def;
  const parDe = i => (TROUS[i] ? TROUS[i].par : 3);
  const moi = () => (snap && mySeat >= 0 ? snap.players[mySeat] : null);
  const peutTirer = () => { const p = moi(); return !!(p && p.playing && p.alive && !p.bot && p.st === 0 && snap.gs === 'play' && !snap.ph && performance.now() - tirAt > 350); };
  function applyColors() { CC = PAL[A.palette] || PAL.normal; TEAMCC = TEAMPAL[A.palette] || TEAMPAL.normal; decorKey = ''; podSrc = null; patCache = {}; if (A.reduceFx) { LUM.vider(); parts.length = 0; } }
  function resizeCanvas() { const dpr = window.devicePixelRatio || 1, size = arenaSize({ max: 760 }); cv.style.width = size + 'px'; cv.style.height = size + 'px'; cv.width = Math.round(size * dpr); cv.height = Math.round(size * dpr); layoutEnd(); }
  function choisirTrou(m) {                                // trou courant (au lobby : un trou de démonstration du parcours choisi)
    let i = m.trous && m.trous.length ? m.trous[Math.min(m.ti | 0, m.trous.length - 1)] : 0;
    if (m.gs === 'lobby') { const pc = m.opt ? m.opt.pc | 0 : 0; i = pc > 0 && pc <= PARCOURS.length ? (pc - 1) * 5 + 2 : 2; }
    if (i === iTrou || !TROUS[i]) return; iTrou = i; H = construire(TROUS[i]); th = TROUS[i].th; document.body.setAttribute('data-mgth', THEMES[th].id); champiAt.length = 0; traceKey = ''; for (const t of trainee) t.length = 0; parts.length = 0; ondes.length = 0;
    ang = Math.atan2(H.h[1] - H.def.d[1], H.h[0] - H.def.d[0]);
  }
  function ensureDecor() { const k = iTrou + '|' + cv.width + '|' + (A.contrast ? 1 : 0); if (k !== decorKey) { decorKey = k; decorCv = peindreTrou(H, th, cv.width, { contrast: A.contrast }); } }

  /* ───────────── HUD, classement, écran de fin ───────────── */
  const parJoue = p => { let s = 0; for (let i = 0; i < p.cs.length; i++) s += parDe(snap.trous[i]); return s; };
  function matchTeamName(t) { if (teamMode) return 'Équipe ' + (LETTRE[t] || (t + 1)); const p = snap && snap.players.find(q => q.playing && q.team === t); return p ? (p.name || ('P' + (p.seat + 1))) : ''; }
  function refreshHUD() {
    if (!snap) return; const course = snap.opt && snap.opt.course;
    if (matchChip) { const tx = texteMatch(snap.match); if (matchChip._t !== tx) { matchChip._t = tx; matchChip.textContent = tx ? '🏆 ' + tx : ''; } matchChip.style.display = tx ? '' : 'none'; }
    snap.players.forEach((p, i) => {
      const c = cards[i], vu = p.connected || p.playing; c.classList.toggle('hidden', !vu); if (!vu) return;
      const col = colSeat(i); c.style.color = col; c.classList.toggle('dead', p.playing && !p.alive); c.classList.toggle('me', i === mySeat);
      const b = t => `<span class="badge" style="background:${col}28;color:${col}">${t}</span>`, tags = (teamMode ? b('ÉQ.' + (LETTRE[p.team] || '?')) : '') + (p.bot ? b('BOT') : i === mySeat ? b('VOUS') : '');
      const h = `${(window.__AV && window.__AV(p.name)) || ''}<span class="sg" style="opacity:.8">${SEAT_GLYPH[i % SEAT_GLYPH.length]}</span> ${esc(p.name || ('P' + (i + 1)))} ${snap.match ? `<span class="sc" title="manches gagnées" style="letter-spacing:1px">${pastillesTexte(p.score, snap.match.n)}</span> ` : ''}${tags}`;
      if (c._pn !== h) { c._pn = h; c.querySelector('.pn').innerHTML = h; }
      let t = 'prêt';
      if (p.playing) { const tot = p.tot + (p.st === 2 ? 0 : p.c), e = p.tot - parJoue(p); t = !p.alive ? '✖ parti' : (p.st === 2 && p.cs.length ? '⛳ ' : p.st === 3 ? '💦 ' : p.st === 1 ? '◌ ' : '● ') + (p.st === 2 && p.cs.length ? (p.cs[p.cs.length - 1] === p.c ? 'en ' : 'raté : ') + p.cs[p.cs.length - 1] : p.c + ' coup' + (p.c > 1 ? 's' : '')) + ' · ' + (course ? p.pts + ' pts' : 'total ' + tot + (p.cs.length ? ' (' + ecart(e) + ')' : '')); }
      const lv = c.querySelector('.lv'); lv.style.color = col; if (c._lv !== t) { c._lv = t; lv.textContent = t; }
    });
  }
  function renderLB() {
    if (!lbBody) return; if (!board.length) { lbBody.innerHTML = '<div class="lbnote">Aucune partie enregistrée.</div>'; return; }
    lbBody.innerHTML = board.slice().sort((a, b) => (b.wins || 0) - (a.wins || 0) || (b.hio || 0) - (a.hio || 0) || (a.trous ? a.coups / a.trous : 99) - (b.trous ? b.coups / b.trous : 99)).map(e =>
      `<div class="lbrow"><span class="lbn">${esc(e.name)}</span><span title="parties">🎮${e.games || 0}</span><span title="victoires">🏆${e.wins || 0}</span><span title="trous en un">🕳️${e.hio || 0}</span><span title="birdies et mieux">🐦${e.birdies || 0}</span>${e.trous ? `<span title="coups par trou en moyenne">⛳${(e.coups / e.trous).toFixed(1)}</span>` : ''}</div>`).join('');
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
    const T = titreFin(m.match, brut, sc), course = m.opt && m.opt.course, solo = m.stats.solo;
    const titre = T.titre ? esc(T.titre) + (brut ? ' — ' + esc(brut) : '') : solo && L[0] ? 'Parcours terminé en ' + L[0].tot + ' coups (' + ecart(L[0].tot - m.stats.par) + ')' : ch ? esc(brut) + ' remporte le parcours !' : 'Égalité parfaite sur le green';
    const med = ['🥇', '🥈', '🥉']; let hio = 0; L.forEach(p => { hio += p.hio | 0; });
    const rows = L.map(p => `<div class="erow ${ch && p.team === ch.team ? 'win' : ''}"><span class="eplace">${med[p.place - 1] || ('#' + p.place)}</span><span class="ename" style="color:${colSeat(p.seat)}">${esc(p.name || ('P' + (p.seat + 1)))}${teamMode ? ` <small>Éq.${LETTRE[p.team]}</small>` : ''}</span>` +
      `<span class="estat" title="coups par trou">${p.cs.join(' · ')}</span>${course ? `<span class="estat" title="points">⭐ ${p.pts}</span>` : ''}<span class="eres">${p.alive ? p.tot + ' coups (' + ecart(p.tot - m.stats.par) + ')' : 'parti'}</span></div>`).join('');
    const o = endPod ? '<div style="width:100%;flex:1 1 auto;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;align-items:center">' : '', f = endPod ? '</div>' : '';
    endEl.innerHTML = o + `<div class="etitle" style="color:${ch ? colSeat(ch.seat) : '#fff8e2'}">${titre}</div>${T.titre ? `<div class="emeta">${esc(T.sous)}</div>` : ''}<div class="emeta">⛳ ${m.trous.length} trous · par ${m.stats.par} · ⏱ ${m.stats.durationSec}s${hio ? ' · 🕳️ ' + hio + ' trou' + (hio > 1 ? 's' : '') + ' en un' : ''}</div><div class="elist">${rows}</div>${jRound === m.round ? blocFin(J, { titre: 'Coups joués au fil du parcours', couleur: s => colSeat(s), nom: s => nameOf(s) }) : ''}<div class="ehint">${TOUCH ? 'Touche pour rejouer' : 'Espace / clic pour rejouer'}</div>` + f;
    EF.boutons(endEl, { relancer: () => { unlockAudio(); send({ t: 'start' }); }, libelle: relanceLabel(m, 'Relancer'), accueil: () => { homeChoice = true; endEl.classList.add('hidden'); } });
  }

  /* ───────────── état réseau ───────────── */
  function onMessage(m) { if (m && m.t === 'welcome') mySeat = m.seat; }
  function onLb(d) { board = (d && d.board) || []; renderLB(); }
  function resetRound() { buf = []; parts.length = 0; ondes.length = 0; LUM.vider(); vise = null; charge = 0; for (const t of trainee) t.length = 0; chute.fill(-1e9); prevTi = -1; }
  function onState(m) {
    snap = m; const now = performance.now(); teamMode = m.gs === 'lobby' ? !!(m.mode && m.mode !== 'ffa') : (m.nteams > 0 && m.nteams < m.players.filter(p => p.playing).length);
    EF.suivre(m.gs); if (m.gs !== 'over') homeChoice = false; applyPlaying(m.gs); document.body.classList.toggle('paused', m.gs === 'paused'); if (m.gs === 'play' || m.gs === 'countdown') closePanels();
    if (m.round !== prevRound) { prevRound = m.round; resetRound(); } else if (m.gs === 'lobby' && prevGs !== 'lobby') resetRound();
    choisirTrou(m);
    if (m.gs !== 'lobby' && m.gs !== 'over' && prevTi !== m.ti) { prevTi = m.ti; introT0 = now; buf = []; vise = null; charge = 0; }
    buf.push({ t: now, s: m }); if (buf.length > 12) buf.shift();
    if (m.gs === 'play' && (prevGs === 'countdown' || !J.actif() || jRound !== m.round)) { J.debut(now); jRound = m.round; }
    (m.fx || []).forEach(f => { try { playFx(f, now); } catch (e) { console.error('[fx]', e); } });
    if (J.actif() && (m.gs === 'play' || (m.gs === 'over' && prevGs !== 'over'))) { const v = {}; m.players.forEach(p => { if (p.playing && p.alive) v[p.seat] = p.tot + (p.st === 2 ? 0 : p.c); }); J.echantillon(now, v, m.gs === 'over'); }
    if (prevGs !== 'over' && m.gs === 'over') { J.fin(); sound('win'); music.sting('win'); }
    if (m.gs === 'countdown' && prevGs !== 'countdown') { const bm = balleDeMatch(m.match, matchTeamName); if (bm) { CALL.push('BALLE DE MATCH', '#ffd24a', now); msgGlobal('🏆', bm, { color: '#ffd24a' }); } }
    if (m.gs === 'countdown' && m.count > 0 && m.count !== lastCount) { music.sting('count'); sound('count'); }
    if (prevGs === 'countdown' && m.gs === 'play') { music.sting('go'); sound('go'); }
    lastCount = m.count; prevGs = m.gs; if (vise && !peutTirer()) { vise = null; charge = 0; }
    music.setIntensity(m.gs === 'play' || m.gs === 'countdown' ? (m.gs === 'play' && !m.ph && m.tl <= 15 ? 2 : 1) : 0, m.gs);
    refreshHUD();
    if (m.gs === 'over') { if (!endShown) { showEndscreen(m); endShown = true; overT0 = now; } } else { endShown = false; if (endPod) { endPod = false; layoutEnd(); } endEl.classList.add('hidden'); }
    if (matchBtn) matchBtn.maj(m.match, m.gs);
    const idle = m.gs === 'lobby' || m.gs === 'over', total = (m.connected || 0) + (m.botCount || 0), o = m.opt || {};
    startBtn.disabled = !(mySeat >= 0 && idle && m.connected >= 1); EF.relancable(total >= 1, ''); startBtn.textContent = m.gs === 'over' ? '↻ ' + relanceLabel(m, 'Rejouer') : '▶ Démarrer';
    pauseBtn.disabled = !(m.gs === 'play' || m.gs === 'paused'); pauseBtn.textContent = m.gs === 'paused' ? '▶ Reprendre' : '⏸ Pause'; pauseFloat.textContent = m.gs === 'paused' ? '▶' : '⏸';
    const B = (el, txt, on, gris) => { if (!el) return; el.disabled = gris; if (el._t !== txt) { el._t = txt; el.textContent = txt; } el.classList.toggle('on', !!on); };
    B(botsBtn, '🤖 Bots : ' + (m.botCount || 0), m.botCount > 0, !idle); B(diffBtn, '🎯 IA : ' + (DIFF_NAMES[m.botDiff] || 'Normale'), false, !idle); B(modeBtn, '⚔ ' + (MODE_NAME[m.mode] || 'FFA'), teamMode, !(idle && TEAM_TOTALS.indexOf(total) >= 0));
    B(pcBtn, nomParcours(o.pc | 0), (o.pc | 0) > 0, !idle); B(nBtn, '⛳ ' + (o.n || 3) + ' trous', false, !idle); B(regleBtn, o.course ? '🏁 Règle : course' : '🔢 Règle : coups', o.course, !idle); B(chocBtn, '💥 Chocs : ' + (o.chocs ? 'oui' : 'non'), o.chocs, !idle);
  }

  /* ───────────── sons et effets ───────────── */
  function unlockAudio() { if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (actx && actx.state === 'suspended') actx.resume(); }
  const S = creerSfx(() => actx, () => A, { salle: SALLE, niveau: NIVEAU });
  let pan = 0; function psound(k, x, arg) { pan = Math.max(-1, Math.min(1, (x / AR - 0.5) * 1.6)); sound(k, arg); pan = 0; }
  function sound(k, arg) { if (!Object.prototype.hasOwnProperty.call(SONS, k)) return; try { S.avec(pan, 1, () => SONS[k](S, arg)); } catch (e) {} }
  function eclats(x, y, n, cols, v, vie, r) { if (A.reduceFx) return; for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = v * (0.35 + Math.random() * 0.65); parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - v * 0.25, t0: performance.now(), vie: vie * (0.6 + Math.random() * 0.4), c: cols[(Math.random() * cols.length) | 0], r: r * (0.6 + Math.random() * 0.7) }); } while (parts.length > 240) parts.shift(); }
  function onde(x, y, r0, r1, c, ms) { if (!A.reduceFx) ondes.push({ x, y, r0, r1, c, t0: performance.now(), ms }); }
  const CONF = ['#ff5d5d', '#ffd447', '#5ad1ff', '#8be04e', '#d57bff', '#ffffff'];
  function playFx(f, now) {
    const c = colSeat(f.seat), mien = f.seat === mySeat;
    if (f.type === 'tir') { psound('tir', f.x, f.p); onde(f.x, f.y, 6, 22 + 22 * f.p, 'rgba(255,255,255,.8)', 260); if (mien) vise = null; }
    else if (f.type === 'mur') { psound('mur', f.x, f.v / 20); if (f.v > 6) eclats(f.x, f.y, 5, [THEMES[th].murC, THEMES[th].mur], 1.6 + f.v * 0.06, 320, 2.2); }
    else if (f.type === 'mob') { psound('mob', f.x); onde(f.x, f.y, 6, 30, 'rgba(255,240,200,.8)', 280); }
    else if (f.type === 'champi') { psound('champi', f.x); champiAt[f.i] = now; onde(f.x, f.y, 10, 46, 'rgba(255,120,100,.8)', 320); }
    else if (f.type === 'choc') { psound('choc', f.x, f.v / 16); eclats(f.x, f.y, 6, ['#fff', '#ffe28a'], 2.4, 260, 2); }
    else if (f.type === 'turbo') { psound('turbo', f.x); LUM.ajouter(f.x, f.y, 60, '#ffb02e', 420, 0.8); }
    else if (f.type === 'tuyau') { psound('tuyau', f.x); onde(f.x, f.y, 26, 6, 'rgba(255,255,255,.9)', 260); onde(f.x2, f.y2, 6, 34, 'rgba(255,255,255,.9)', 420); buf = buf.slice(-1); }
    else if (f.type === 'plouf') {
      const noir = f.k === 'vide'; psound('plouf', f.x, noir ? 1 : 0); chute[f.seat] = now; if (noir) { onde(f.x, f.y, 40, 4, 'rgba(255,170,90,.9)', 520); eclats(f.x, f.y, 10, ['#ffb060', '#b070ff'], 1.6, 480, 2.4); } else { onde(f.x, f.y, 6, 34, 'rgba(230,250,255,.95)', 460); onde(f.x, f.y, 2, 54, 'rgba(230,250,255,.6)', 760); eclats(f.x, f.y, 16, ['#dff8ff', '#8fdcf2', '#fff'], 3.4, 520, 3); }
      if (mien) msgPerso(noir ? '🕳️' : '💦', f.g ? 'Poussée à l\'eau : replacée sans pénalité' : (noir ? 'Avalée ! +1 coup' : 'À l\'eau ! +1 coup'), { bad: !f.g });
    } else if (f.type === 'trou') {
      const e = f.c - f.par, un = f.c === 1; psound('trou', f.x, un ? 3 : e < 0 ? 2 : e === 0 ? 1 : 0); onde(f.x, f.y, 8, 60, c, 600); if (e < 0 || un) eclats(f.x, f.y, un ? 60 : 26, CONF, un ? 6 : 4, 1100, 3.6); if (!A.reduceFx) LUM.ajouter(f.x, f.y, un ? 170 : 90, '#ffe08a', 700, 0.8);
      if (mien) CALL.push(nomScore(f.c, f.par), un ? '#ffd24a' : e < 0 ? '#8dff9a' : e === 0 ? '#ffffff' : '#ffb59a', now); else if (un || e <= -2) CALL.push(nameOf(f.seat) + ' : ' + nomScore(f.c, f.par), '#ffd24a', now);
      if (un) { music.sting('kill'); msgGlobal('🕳️', nameOf(f.seat) + ' : TROU EN UN !', { color: '#ffd24a' }); }
      if (J.actif()) { if (un) J.moment(now, f.seat, 'trou en un au « ' + TROUS[iTrou].n + ' »', 10); else if (e < 0) J.moment(now, f.seat, nomScore(f.c, f.par).replace(' !', '').toLowerCase() + ' au « ' + TROUS[iTrou].n + ' »', 5 - e); else if (f.r === 1) J.moment(now, f.seat, 'premier dans le trou au « ' + TROUS[iTrou].n + ' »', 2); }
    } else if (f.type === 'rate') { if (mien) { sound('rate'); msgPerso('⏱', 'Trou non terminé : compté ' + f.c + ' coups', { bad: true }); } }
    else if (f.type === 'delai') { sound('delai'); music.sting('alert'); const p = moi(); if (p && p.playing && p.st !== 2) msgGlobal('⏳', 'Plus que ' + f.s + ' s pour finir le trou !', { bad: true }); }
    else if (f.type === 'suite') sound('suite'); else if (f.type === 'part') eclats(f.x, f.y, 14, [c, '#fff'], 2.6, 500, 2.6);
  }

  /* ───────────── vue interpolée ───────────── */
  function vue(now) {                                      // positions et temps du trou, ~90 ms en arrière
    const t = now - RETARD, n = buf.length; if (!n) return null; let a = buf[0], b = buf[n - 1];
    for (let i = n - 1; i > 0; i--) if (buf[i - 1].t <= t) { a = buf[i - 1]; b = buf[i]; break; }
    const u = b.t > a.t ? Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t))) : 1, A0 = a.s, B0 = b.s, P = [];
    for (let i = 0; i < MAX_SEATS; i++) { const p = A0.players[i], q = B0.players[i]; if (!q) { P.push(null); continue; } const loin = Math.abs(p.x - q.x) + Math.abs(p.y - q.y) > 130 || q.st === 0 && p.st === 3; P.push(loin ? (u < 0.5 ? p : q) : { x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u, st: u < 0.5 ? p.st : q.st }); }
    return { P, ht: A0.ti === B0.ti ? A0.ht + (B0.ht - A0.ht) * u : B0.ht };
  }

  /* ───────────── balles ───────────── */
  function motif(s) { return patCache[s] === undefined ? (patCache[s] = seatPattern(ctx, s, { size: 7, res: 3, ink: 'rgba(10,14,30,.6)' })) : patCache[s]; }
  function balle(s, x, y, r, o) {
    const R = roule[s], col = colSeat(s); o = o || {}; if (!o.fixe) { const dx = x - R.x, dy = y - R.y, d = Math.hypot(dx, dy); if (d < 60) { R.d += d; if (d > 0.05) R.a = Math.atan2(dy, dx); } R.x = x; R.y = y; }
    ctx.fillStyle = 'rgba(0,0,0,.32)'; ctx.save(); ctx.translate(x + r * 0.34, y + r * 0.5); ctx.scale(1, 0.86); rond(ctx, 0, 0, r * 1.02); ctx.restore(); ctx.fill();
    ctx.fillStyle = '#fff'; rond(ctx, x, y, r * 1.12); ctx.fill(); ctx.save(); rond(ctx, x, y, r * 0.96); ctx.clip(); ctx.fillStyle = col; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.translate(x, y); ctx.rotate(o.fixe ? 0 : R.a); const q = o.fixe ? 0 : (R.d % (r * 4)) - r * 2;                       // la bande blanche défile avec le roulement
    ctx.fillStyle = 'rgba(255,255,255,.86)'; for (const k of [-r * 4, 0, r * 4]) ctx.fillRect(q + k - r * 0.26, -r, r * 0.52, r * 2); { const m = motif(s); if (m) { ctx.fillStyle = m; ctx.fillRect(-r, -r, r * 2, r * 2); } } ctx.restore();
    const G = ctx.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.1, x, y, r * 1.1); G.addColorStop(0, 'rgba(255,255,255,.75)'); G.addColorStop(0.35, 'rgba(255,255,255,.08)'); G.addColorStop(1, 'rgba(0,0,20,.34)'); ctx.fillStyle = G; rond(ctx, x, y, r); ctx.fill();
    ctx.strokeStyle = A.contrast ? '#000' : 'rgba(10,14,20,.6)'; ctx.lineWidth = A.contrast ? 2.4 : 1.3; rond(ctx, x, y, r * 1.12); ctx.stroke();
  }
  function tracer(x, y, ht) {                              // trajectoire prédite : même physique que le serveur, jusqu'à 2 rebonds ou ~420 unités
    const k = [Math.round(vise.a * 400), Math.round(vise.p * 100), Math.round(x), Math.round(y), H.m.length ? Math.floor(ht / 2) : 0].join('|'); if (k === traceKey) return tracePts; traceKey = k; tracePts = [];
    const b = { x, y, vx: 0, vy: 0, repos: false }; frapper(b, vise.a, vise.p); let L = 0, reb = 0, t = Math.round(ht);
    while (L < 420 && reb < 2 && !b.repos && !b.dedans && !b.perdue && tracePts.length < 90) { const ev = {}, ox = b.x, oy = b.y; pas(H, b, H.m.length ? mobiles(H, t++) : [], ev); L += Math.hypot(b.x - ox, b.y - oy); if (ev.mur || ev.mob || ev.champi) reb++; if (ev.tuyau) break; tracePts.push([b.x, b.y]); }
    return tracePts;
  }
  function dessinerVisee(x, y, ht, now) {
    const pts = tracer(x, y, ht), p = vise.p, col = p > 0.82 ? '#ff5a4a' : p > 0.5 ? '#ffb02e' : '#ffffff'; ctx.save(); ctx.lineCap = 'round';
    if (pts.length) { let L = 0, px = x, py = y, prochain = 16; for (let i = 0; i < pts.length; i++) { const q = pts[i], d = Math.hypot(q[0] - px, q[1] - py); while (L + d >= prochain) { const t = (prochain - L) / (d || 1), a = Math.max(0.12, 1 - prochain / 430); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(0,0,0,.5)'; rond(ctx, px + (q[0] - px) * t + 1, py + (q[1] - py) * t + 2, 4.4); ctx.fill(); ctx.fillStyle = col; rond(ctx, px + (q[0] - px) * t, py + (q[1] - py) * t, 4 - prochain / 260); ctx.fill(); prochain += 17; } L += d; px = q[0]; py = q[1]; } ctx.globalAlpha = 1; }
    const L = 30 + 95 * p, c = Math.cos(vise.a), s = Math.sin(vise.a), bx = x - c * 17, by = y - s * 17;                    // élastique tiré derrière la balle
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(bx + 2, by + 4); ctx.lineTo(bx - c * L + 2, by - s * L + 4); ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - c * L, by - s * L); ctx.stroke();
    ctx.fillStyle = '#3a4250'; ctx.save(); ctx.translate(bx - c * L, by - s * L); ctx.rotate(vise.a); cadre(ctx, -6, -15, 12, 30, 4); ctx.fill(); ctx.fillStyle = '#d5dbe6'; cadre(ctx, 0, -15, 6, 30, 3); ctx.fill(); ctx.restore();   // tête du putter
    const f = readable(17, cv, AR, 12); ctx.font = '800 ' + f.toFixed(1) + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = f * 0.28; ctx.strokeStyle = 'rgba(10,20,16,.85)'; const tx = Math.max(30, Math.min(AR - 30, x)), ty = y + (s > -0.2 ? -34 - f * 0.4 : 40 + f * 0.4), t = Math.round(p * 100) + ' %'; ctx.strokeText(t, tx, ty); ctx.fillStyle = col; ctx.fillText(t, tx, ty); ctx.restore();
  }

  /* ───────────── panneaux ───────────── */
  function texte(t, x, y, f, c, police, al, bord) { ctx.font = police === DISP ? f.toFixed(1) + 'px ' + DISP : '700 ' + f.toFixed(1) + 'px system-ui, sans-serif'; ctx.textAlign = al || 'left'; ctx.textBaseline = 'middle'; if (bord) { ctx.lineJoin = 'round'; ctx.lineWidth = f * 0.2; ctx.strokeStyle = bord; ctx.strokeText(t, x, y); } ctx.fillStyle = c; ctx.fillText(t, x, y); }
  function plaque(x, y, w, h, r) { ctx.fillStyle = 'rgba(0,0,0,.28)'; cadre(ctx, x + 3, y + 5, w, h, r); ctx.fill(); ctx.fillStyle = 'rgba(12,28,22,.9)'; cadre(ctx, x, y, w, h, r); ctx.fill(); ctx.strokeStyle = THEMES[th].accent; ctx.lineWidth = 2.5; cadre(ctx, x, y, w, h, r); ctx.stroke(); }
  function bandeau(now) {                                  // numéro du trou, par, coups, temps : en haut du plateau
    const T = TROUS[iTrou], me = moi(), f = readable(19, cv, AR, 11), h = f * 1.75, g = 'Trou ' + (snap.ti + 1) + '/' + snap.trous.length + ' · PAR ' + T.par; ctx.font = '700 ' + f.toFixed(1) + 'px system-ui, sans-serif';
    const wg = ctx.measureText(g).width + f * 1.4; plaque(8, 8, wg, h, 9); texte(g, 8 + f * 0.7, 8 + h / 2 + 1, f, THEMES[th].texte);
    const urgent = snap.tl <= 10 && !snap.ph, d = (me && me.playing ? 'Coup ' + Math.min(MAXC, me.c + (me.st === 2 ? 0 : 1)) + '/' + MAXC + ' · ' : '') + '⏱ ' + (snap.ph ? '–' : snap.tl), wd = ctx.measureText(d).width + f * 1.4; plaque(AR - 8 - wd, 8, wd, h, 9); texte(d, AR - 8 - wd + f * 0.7, 8 + h / 2 + 1, f, urgent && (A.reduceFx || Math.sin(now / 90) > -0.3) ? '#ff7a5a' : THEMES[th].texte);
  }
  function intro(now) {                                    // « Trou 2 — Le moulin · PAR 3 » à l'arrivée sur un trou
    const compte = snap.gs === 'countdown', t = (now - introT0) / 2600; if (!compte && t >= 1) return; const k = compte ? 1 : t < 0.1 ? t / 0.1 : t > 0.8 ? (1 - t) / 0.2 : 1, T = TROUS[iTrou], f = readable(46, cv, AR, 24), f2 = readable(20, cv, AR, 12), y = compte ? AR * 0.27 : AR * 0.36;
    ctx.save(); ctx.globalAlpha = Math.max(0, k); ctx.font = f.toFixed(1) + 'px ' + DISP; const w = Math.min(AR - 40, Math.max(ctx.measureText(T.n).width, f2 * 15) + 70), h = f * 1.25 + f2 * 2.9; if (!A.reduceFx && !compte) ctx.translate((1 - k) * (t < 0.5 ? -60 : 60), 0);
    plaque(AR / 2 - w / 2, y - h / 2, w, h, 16); texte(PARCOURS[T.th].i + ' ' + PARCOURS[T.th].nom + ' · trou ' + (snap.ti + 1) + '/' + snap.trous.length, AR / 2, y - h / 2 + f2 * 1.15, f2, THEMES[th].accent, null, 'center'); texte(T.n, AR / 2, y + f2 * 0.05, f, '#fff', DISP, 'center'); texte('PAR ' + T.par, AR / 2, y + h / 2 - f2 * 1.05, f2, THEMES[th].texte, null, 'center'); ctx.restore();
  }
  function carteScores() {                                 // entre deux trous : la carte de score de tout le monde
    const L = snap.players.filter(p => p.playing).slice().sort((a, b) => (b.alive - a.alive) || (snap.opt.course ? b.pts - a.pts : 0) || a.tot - b.tot || a.seat - b.seat), n = snap.trous.length, f = Math.min(readable(18, cv, AR, 11), 27), lh = f * 1.75, petit = n > 6 && f > 22, W = AR - 60, h = lh * (L.length + 2.7), x0 = 30, y0 = Math.max(54, (AR - h) / 2), xt = x0 + W - f * 5.2, cN = Math.min(f * 2.3, (xt - x0 - f * 9) / n);
    ctx.fillStyle = 'rgba(6,16,12,.5)'; ctx.fillRect(0, 0, AR, AR); plaque(x0, y0, W, h, 16); texte('CARTE DE SCORE', x0 + 20, y0 + lh * 0.8, f * 1.3, THEMES[th].accent, DISP); texte(snap.ct ? 'Suite dans ' + snap.ct + ' s' : '', x0 + W - 20, y0 + lh * 0.8, f, THEMES[th].texte, null, 'right');
    let y = y0 + lh * 1.75; const xc = i => xt - (n - i - 0.5) * cN - f * 0.4; for (let i = 0; i < n; i++) texte(petit ? String(i + 1) : i + 1 + '', xc(i), y, f * 0.85, 'rgba(255,255,255,.65)', null, 'center'); texte(snap.opt.course ? 'pts' : 'total', x0 + W - 20, y, f * 0.85, 'rgba(255,255,255,.65)', null, 'right');
    L.forEach((p, r) => { y += lh; if (p.seat === mySeat) { ctx.fillStyle = 'rgba(255,255,255,.13)'; cadre(ctx, x0 + 8, y - lh / 2 + 1, W - 16, lh - 2, 7); ctx.fill(); } balle(p.seat, x0 + 30, y, f * 0.52, { fixe: 1 }); ctx.save(); ctx.beginPath(); ctx.rect(x0 + 30 + f, y - lh / 2, xc(0) - cN * 0.55 - x0 - 30 - f, lh); ctx.clip(); texte(nameOf(p.seat), x0 + 34 + f, y + 1, f, colSeat(p.seat)); ctx.restore();
      p.cs.forEach((c, i) => { const e = c - parDe(snap.trous[i]); if (e !== 0) { ctx.strokeStyle = e < 0 ? '#8dff9a' : 'rgba(255,150,120,.8)'; ctx.lineWidth = 2; if (e < 0) rond(ctx, xc(i), y, f * 0.78); else { ctx.beginPath(); ctx.rect(xc(i) - f * 0.7, y - f * 0.7, f * 1.4, f * 1.4); } ctx.stroke(); } texte(String(c), xc(i), y + 1, f, '#fff', null, 'center'); });
      texte(p.alive ? (snap.opt.course ? p.pts + '' : p.tot + ' (' + ecart(p.tot - parJoue(p)) + ')') : 'parti', x0 + W - 20, y + 1, f, r === 0 ? '#ffd24a' : '#fff', null, 'right'); });
  }
  function drawPodiumScene(now) {
    const L = podEntries(snap); if (!L.length) return; const k = A.reduceFx ? 1 : Math.max(0, Math.min(1, (now - overT0) / 350)); ctx.fillStyle = 'rgba(8,22,14,' + ((A.contrast ? 0.92 : 0.76) * k).toFixed(2) + ')'; ctx.fillRect(0, 0, AR, AR); const ph = AR * podFrac();
    drawPodium(ctx, { x: AR * 0.03, y: AR * 0.015, w: AR * 0.94, h: ph - AR * 0.03 }, now, { entries: L, A, W: AR, t0: overT0, nul: winTeam(snap) < 0, theme: { step: '#4f8f3c', edge: '#fff', text: '#fff8e2', glow: '#ffd24a' },
      drawPiece(c, e, x, y, size) { const r = size * 0.3; ctx.fillStyle = '#e9c48a'; ctx.beginPath(); ctx.moveTo(x - r * 0.55, y + r * 0.6); ctx.lineTo(x + r * 0.55, y + r * 0.6); ctx.lineTo(x, y + r * 1.7); ctx.closePath(); ctx.fill(); balle(e.seat, x, y, r, { fixe: 1 }); } });
  }

  /* ───────────── rendu d'une image ───────────── */
  let derniere = 0;
  function draw() {
    if (destroyed) return; const now = performance.now(), dt = Math.min(60, now - (derniere || now)); derniere = now; if (!H) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#1c3a20'; ctx.fillRect(0, 0, cv.width, cv.height); return; }
    const sc = cv.width / AR; ctx.setTransform(sc, 0, 0, sc, 0, 0); ctx.globalAlpha = 1; ensureDecor(); ctx.drawImage(decorCv, 0, 0, AR, AR);
    const lobby = !snap || snap.gs === 'lobby', V = snap ? vue(now) : null, tv = A.reduceFx ? 0 : now, ht = lobby ? (A.reduceFx ? 0 : now / TICK_MS) : V ? V.ht : 0; vieSol(ctx, H, th, tv, A.reduceFx);
    if (!A.reduceFx) LUM.dessiner(ctx, now);
    for (let i = 0; i < H.p.length; i++) dessinerChampi(ctx, th, H.p[i], champiAt[i] && !A.reduceFx ? Math.max(0, 1 - (now - champiAt[i]) / 260) : 0);
    const me = moi(); if (vise && vise.src === 'clavier' || (touches.g || touches.d)) majClavier(dt);
    if (V && !lobby) {
      const L = []; let depart = 0; snap.players.forEach(p => { if (p.playing && p.alive && p.st !== 2 && V.P[p.seat]) L.push(p); });
      L.sort((a, b) => (a.seat === mySeat) - (b.seat === mySeat));
      for (const p of L) {
        const v = V.P[p.seat], T = trainee[p.seat]; let x = v.x, y = v.y, r = BR; if (p.st === 3) { const k = (now - chute[p.seat]) / 420; if (k >= 1) continue; r *= Math.max(0.05, 1 - k); }
        if (p.f && p.seat !== mySeat) { ctx.globalAlpha = 0.55; const a = depart++ * 2.4; x += Math.cos(a) * 9; y += Math.sin(a) * 9; }       // pas encore jouées : balles groupées sur le tapis, translucides
        if (!A.reduceFx && p.st === 1) { T.push([x, y]); if (T.length > 13) T.shift(); ctx.save(); ctx.strokeStyle = colSeat(p.seat); ctx.lineCap = 'round'; for (let i = 1; i < T.length; i++) { if (Math.abs(T[i][0] - T[i - 1][0]) + Math.abs(T[i][1] - T[i - 1][1]) > 90) continue; ctx.globalAlpha = i / T.length * 0.45; ctx.lineWidth = BR * 1.5 * i / T.length; ctx.beginPath(); ctx.moveTo(T[i - 1][0], T[i - 1][1]); ctx.lineTo(T[i][0], T[i][1]); ctx.stroke(); } ctx.restore(); } else if (T.length) T.length = 0;
        if (p.seat === mySeat && p.st === 0 && peutTirer()) { const k = A.reduceFx ? 0.5 : 0.5 + 0.5 * Math.sin(now / 240); ctx.strokeStyle = 'rgba(255,255,255,' + (0.55 + 0.4 * k).toFixed(2) + ')'; ctx.lineWidth = 3; rond(ctx, x, y, BR + 7 + 4 * k); ctx.stroke(); if (!A.reduceFx) lumiere(ctx, x, y, 42, '#ffffff', 0.16); }
        balle(p.seat, x, y, r); ctx.globalAlpha = 1;
      }
      dessinerMobiles(ctx, H, th, ht, H.m.length ? mobiles(H, ht) : []);
      const pres = L.some(p => { const v = V.P[p.seat]; return Math.hypot(v.x - H.h[0], v.y - H.h[1] + 34) < 62; }); drapeau(ctx, H, th, tv, pres ? 0.35 : 1);
      { const fs = readable(14, cv, AR, 10); for (const p of L) { if (p.st === 3 || (p.f && p.seat !== mySeat)) continue; const v = V.P[p.seat], me2 = p.seat === mySeat; texte(me2 ? '▼' : nameOf(p.seat).slice(0, 9), v.x, v.y - BR - (me2 ? 12 : 8) - fs * 0.5, fs, me2 ? '#fff' : colSeat(p.seat), null, 'center', 'rgba(8,16,12,.8)'); } }
      if (vise && me && peutTirer()) dessinerVisee(me.x, me.y, snap.ht, now);
    } else { dessinerMobiles(ctx, H, th, ht, H.m.length ? mobiles(H, ht) : []); drapeau(ctx, H, th, tv, 1); }
    for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i], k = (now - q.t0) / q.vie; if (k >= 1) { parts.splice(i, 1); continue; } const d = dt / 16.7; q.x += q.vx * d; q.y += q.vy * d; q.vy += 0.09 * d; q.vx *= 0.985; ctx.globalAlpha = 1 - k * k; ctx.fillStyle = q.c; ctx.fillRect(q.x - q.r, q.y - q.r, q.r * 2, q.r * 2 * (0.5 + 0.5 * Math.abs(Math.cos(now / 90 + i)))); } ctx.globalAlpha = 1;
    for (let i = ondes.length - 1; i >= 0; i--) { const q = ondes[i], k = (now - q.t0) / q.ms; if (k >= 1) { ondes.splice(i, 1); continue; } ctx.globalAlpha = 1 - k; ctx.strokeStyle = q.c; ctx.lineWidth = 4 * (1 - k) + 1; rond(ctx, q.x, q.y, Math.max(1, q.r0 + (q.r1 - q.r0) * k)); ctx.stroke(); } ctx.globalAlpha = 1;
    if (!snap) return; const c = AR / 2;
    if (snap.gs === 'play' || snap.gs === 'paused') { bandeau(now); if (snap.ph === 1) carteScores(); else if (!snap.ph) intro(now);
      if (me && me.playing && me.alive && me.st === 0 && me.c === 0 && !vise && snap.gs === 'play' && !snap.ph && now - introT0 > 2700) { const f = readable(17, cv, AR, 11); texte(TOUCH ? 'Tire ton doigt en arrière puis relâche' : 'Clique, tire en arrière, relâche — ou ← → puis Espace maintenu', c, AR - 22 - f * 0.4, f, '#fff', null, 'center', 'rgba(8,20,14,.85)'); } }
    if (snap.gs === 'countdown') { ctx.fillStyle = 'rgba(8,24,16,.3)'; ctx.fillRect(0, 0, AR, AR); intro(now); const n = snap.count || 0; texte(n > 0 ? String(n) : 'GO !', c, AR * 0.58, readable(150, cv, AR, 70) * (A.reduceFx ? 1 : 1 + 0.06 * Math.sin(now / 110)), '#fff', DISP, 'center', 'rgba(8,24,16,.85)'); }
    if (snap.gs === 'lobby' || snap.gs === 'paused') {
      ctx.fillStyle = 'rgba(6,22,14,.52)'; ctx.fillRect(0, 0, AR, AR); const f1 = readable(21, cv, AR, 11), F = readable(92, cv, AR, 38);
      if (snap.gs === 'paused') { texte('PAUSE', c, c - 10, F, '#fff', DISP, 'center', 'rgba(8,24,16,.85)'); texte(TOUCH ? 'Touche ▶ pour reprendre' : 'P / Échap pour reprendre', c, c + F * 0.7, f1, '#fff', null, 'center'); }
      else { const nb = snap.botCount || 0, n = snap.connected || 0, o = snap.opt || {}; texte('MINI-GOLF', c, c - 70, F, '#fff8e2', DISP, 'center', '#1c5a2a'); balle(Math.max(0, mySeat), c, c - 70 - F * 0.95 - (A.reduceFx ? 0 : Math.abs(Math.sin(now / 380)) * 26), 25, { fixe: 1 });
        texte(n + ' joueur' + (n > 1 ? 's' : '') + (nb ? ' + ' + nb + ' bot' + (nb > 1 ? 's' : '') : '') + (teamMode ? ' · ' + (MODE_NAME[snap.mode] || '') : ''), c, c + 22, f1, '#fff', null, 'center'); texte(nomParcours(o.pc | 0) + ' · ' + (o.n || 3) + ' trous · ' + (o.course ? 'règle course' : 'règle coups'), c, c + 22 + f1 * 1.7, f1, THEMES[th].accent, null, 'center'); texte((TOUCH ? '▶ Touche l\'écran' : '▶ Espace / clic') + (n + nb < 2 ? ' pour t\'entraîner seul' : ' pour jouer'), c, c + 22 + f1 * 3.6, f1, '#fff', null, 'center'); }
    }
    if (snap.gs === 'over' && endShown && !homeChoice) drawPodiumScene(now); CALL.draw(ctx, AR, AR, now, A);
  }
  function drawLoop() { if (destroyed) return; try { draw(); } catch (e) { console.error('[render]', e); } rafId = requestAnimationFrame(drawLoop); }

  /* ───────────── entrées ───────────── */
  const isPlay = () => snap && (snap.gs === 'play' || snap.gs === 'paused');
  function tirer(a, p) { vise = null; charge = 0; if (!peutTirer() || !(p > 0.02)) return; ang = a; tirAt = performance.now(); send({ t: 'tir', a: Math.round(a * 1e4) / 1e4, p: Math.round(Math.min(1, p) * 1e3) / 1e3 }); }
  let glisse = null;                                       // geste en cours : { id, x, y }
  const PLEIN = () => Math.max(110, Math.min(230, (cv.clientWidth || 500) * 0.34));   // course du doigt pour un coup à fond (px)
  const visee = (dx, dy) => { const d = Math.hypot(dx, dy), p = Math.min(1, Math.max(0, d - 8) / PLEIN()); vise = p > 0.02 ? { a: Math.atan2(-dy, -dx), p, src: 'souris' } : null; };
  const onDown = e => { unlockAudio(); if (e.button > 0) { glisse = null; vise = null; return; } if (!peutTirer()) return; e.preventDefault(); glisse = { id: e.pointerId, x: e.clientX, y: e.clientY }; };
  const onMove = e => { if (!glisse || e.pointerId !== glisse.id) return; if (!peutTirer()) { glisse = null; vise = null; return; } visee(e.clientX - glisse.x, e.clientY - glisse.y); };
  const onUp = e => { if (!glisse || e.pointerId !== glisse.id) return; glisse = null; const v = vise; vise = null; if (v && e.type === 'pointerup') tirer(v.a, v.p); };
  function charger(on) { if (on) { if (!peutTirer() || glisse) return; charge = performance.now(); vise = { a: ang, p: 0.03, src: 'clavier' }; } else if (vise && vise.src === 'clavier') { const v = vise; if (charge) tirer(v.a, v.p); else vise = null; } }
  function majClavier(dt) {                                // ← → tournent la visée (de plus en plus vite), Espace maintenu fait monter puis redescendre la force
    const s = (touches.d ? 1 : 0) - (touches.g ? 1 : 0); if (s) { touches.v = Math.min(1, (touches.v || 0) + dt / 700); ang += s * dt * (0.0006 + 0.0028 * touches.v); } else touches.v = 0;
    if (!peutTirer()) return; if (charge) { const t = ((performance.now() - charge) / 1150) % 2; vise = { a: ang, p: Math.max(0.03, t < 1 ? t : 2 - t), src: 'clavier' }; } else if (s) vise = { a: ang, p: 0.3, src: 'clavier' };
  }
  const tourner = (k, v) => { touches[k] = v; if (v && !charge && !peutTirer()) return; };
  const CLE = { ArrowLeft: 'g', KeyA: 'g', KeyQ: 'g', ArrowRight: 'd', KeyD: 'd' };
  const onKeyDown = e => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].indexOf(e.key) >= 0) e.preventDefault(); unlockAudio(); if (e.repeat) return;
    if (e.key === ' ') { if (snap && (snap.gs === 'lobby' || snap.gs === 'over')) send({ t: 'start' }); else charger(true); return; }
    if (e.key === 'Escape' && vise) { glisse = null; vise = null; charge = 0; return; }                                     // Échap annule d'abord la visée
    if ((e.key === 'p' || e.key === 'P' || e.key === 'Escape') && isPlay()) { send({ t: 'pause' }); return; }
    if (Object.prototype.hasOwnProperty.call(CLE, e.code)) tourner(CLE[e.code], true);
  };
  const onKeyUp = e => { if (e.key === ' ') { charger(false); return; } if (Object.prototype.hasOwnProperty.call(CLE, e.code)) tourner(CLE[e.code], false); };
  const onBlur = () => { touches.g = touches.d = false; charge = 0; glisse = null; vise = null; };
  function joyAna(dx, dy, fin, annule) {                            // stick tiré en arrière = visée ; relâché = coup (annulé si la page passe en arrière-plan)
    if (fin) { const v = vise; vise = null; if (v && v.src === 'stick' && !annule) tirer(v.a, v.p); return; }
    const d = Math.hypot(dx, dy); if (d < 0.05 || !peutTirer()) { if (vise && vise.src === 'stick' && d >= 0.05) vise = null; else if (vise && vise.src === 'stick' && d < 0.05) vise = null; return; } unlockAudio(); vise = { a: Math.atan2(-dy, -dx), p: Math.min(1, Math.max(0.03, (d - 0.25) / 0.75)), src: 'stick' };
  }
  let cable = false;
  function init(c0) {
    const un = !cable; cable = true; destroyed = false; A = c0.a11y; send = c0.send; root = c0.root; if (c0.togglePanel) togglePanel = c0.togglePanel; if (c0.closePanels) closePanels = c0.closePanels;
    cv = $('mgc'); ctx = cv.getContext('2d'); hud = $('mgHud'); endEl = $('mgEnd'); decorKey = ''; patCache = {}; iTrou = -1; H = null; const wrap = cv.parentElement; initGameMsg(wrap && wrap.classList.contains('canvas-wrap') ? wrap : null);
    hud.innerHTML = ''; cards = Array.from({ length: MAX_SEATS }, (_, i) => { const el = document.createElement('div'); el.className = 'pc hidden'; el.innerHTML = `<div class="dot"></div><div class="inf"><div class="pn">P${i + 1}</div><div class="lv"></div></div>`; hud.appendChild(el); return el; });
    matchChip = document.createElement('div'); matchChip.className = 'mchip'; matchChip.style.cssText = 'grid-column:1/-1;display:none;text-align:center;font-weight:800;font-size:12px;color:#ffd24a;-webkit-user-select:none;user-select:none'; hud.insertBefore(matchChip, hud.firstChild);
    startBtn = $('mgStart'); pauseBtn = $('mgPause'); modeBtn = $('mgMode'); botsBtn = $('mgBots'); diffBtn = $('mgDiff'); pcBtn = $('mgParcours'); nBtn = $('mgTrous'); regleBtn = $('mgRegle'); chocBtn = $('mgChocs'); pauseFloat = $('mgPauseFloat'); lbBtn = $('mgLbBtn'); lbPanel = $('mgLbPanel'); lbBody = $('mgLbBody');
    matchBtn = boutonMatch(root.querySelector('.bar'), send); startBtn.onclick = () => { unlockAudio(); send({ t: 'start' }); }; pauseBtn.onclick = pauseFloat.onclick = () => send({ t: 'pause' });
    const env = (el, t) => { if (el) el.onclick = () => send({ t }); }; env(modeBtn, 'mode'); env(botsBtn, 'bots'); env(diffBtn, 'botdiff'); env(pcBtn, 'circuit'); env(nBtn, 'laps'); env(regleBtn, 'formule'); env(chocBtn, 'bonus');
    lbBtn.onclick = () => { togglePanel(lbPanel); renderLB(); }; $('mgHelp').onclick = () => togglePanel($('mgHelpPanel'));
    if (un) {
      cv.addEventListener('pointerdown', onDown); cv.addEventListener('contextmenu', e => { if (isPlay()) e.preventDefault(); });
      cv.addEventListener('click', () => { unlockAudio(); if (snap && (snap.gs === 'lobby' || snap.gs === 'over')) send({ t: 'start' }); }); endEl.addEventListener('click', () => { unlockAudio(); send({ t: 'start' }); });
      const tenir = (id, fn) => { const el = $(id); if (!el) return; el.addEventListener('pointerdown', e => { e.preventDefault(); unlockAudio(); fn(true); }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(n => el.addEventListener(n, e => { e.preventDefault(); fn(false); })); }; tenir('mgLeft', v => tourner('g', v)); tenir('mgRight', v => tourner('d', v)); tenir('mgShoot', charger);
    }
    applyColors(); resizeH = resizeCanvas; addEventListener('resize', resizeH); resizeCanvas(); addEventListener('keydown', onKeyDown); addEventListener('keyup', onKeyUp); addEventListener('blur', onBlur); addEventListener('pointermove', onMove); addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);
    music.dispose(); music = createMusic(() => actx, () => A, MUSIC_THEME); music.start(); endPod = false; layoutEnd(); rafId = requestAnimationFrame(drawLoop);
  }
  function onA11y() { applyColors(); }
  function teardown() {
    destroyed = true; EF.accueil(); homeChoice = false; music.dispose(); music = NOMUSIC; cancelAnimationFrame(rafId); J.fin(); LUM.vider(); onBlur(); document.body.removeAttribute('data-mgth');
    removeEventListener('resize', resizeH); removeEventListener('keydown', onKeyDown); removeEventListener('keyup', onKeyUp); removeEventListener('blur', onBlur); removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp);
    if (actx) { const c0 = actx; actx = null; try { const pr = c0.close(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {} } resetRound(); snap = null; decorCv = null; decorKey = '';
  }
  return { init, onState, onMessage, onLb, onA11y, teardown, joyAna };
})();
