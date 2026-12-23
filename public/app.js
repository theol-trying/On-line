// SHELL client de la plateforme : réseau (WS + token), pseudo, menu de jeux, accessibilité partagée,
// gestion des panneaux modaux, et délégation du rendu/inputs au module du jeu actif (games/<id>/client.js).
import { initJoystick, joystickPour } from './joystick.js';   // manette tactile des 5 jeux (téléphone)
import { creerVitrine } from './vitrine.js';                  // accueil : les 6 jeux en cartes animées
import { ficheHtml, niveaux, nouveaux } from './fiche.js';                         // fiche joueur : statistiques, badges, records de tour
import { quitterFin } from './ecran-fin.js';
import { creerAnnonce } from './surprise.js';                 // règle surprise de la manche : annonce, pastille
import { REGLES } from './regles.js';
import { silence } from './piste.js';                         // musique en fichiers : coupure si le jeu suivant ne se charge pas                  // ✕ pendant la fin plein écran = « ⌂ Accueil » (même module que les jeux)

let ws = null;
// Jeton PROPRE À L'ONGLET (sessionStorage : survit au F5, pas partagé avec un autre onglet). En localStorage, deux
// onglets partageaient le même jeton, donc le même joueur, tous deux hôtes, et laissaient un siège fantôme en partant.
// Un onglet DUPLIQUÉ recopie le jeton : le hub fait alors reprendre le joueur par le nouvel onglet (message « remplace »).
const lireJeton = () => { try { return sessionStorage.getItem('pong-lan-token') || ''; } catch (e) { return ''; } };
const garderJeton = t => { try { sessionStorage.setItem('pong-lan-token', t); } catch (e) {} };
// Aides sûres pour TOUT accès à localStorage : un stockage bloqué (navigation privée, quota, politique
// d'entreprise) ne doit plus jamais faire planter le chargement de la page (page blanche).
const lireLS = (k, def) => { try { return localStorage.getItem(k); } catch (e) { return def === undefined ? null : def; } };
const ecrireLS = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
const lireJSON = (s, def) => { try { const v = JSON.parse(s); return (v && typeof v === 'object') ? v : def; } catch (e) { return def; } };
// Numéro d'appareil : tiré au hasard une fois, gardé d'un onglet à l'autre (le jeton ci-dessus, lui, est propre à l'onglet).
// Il ne dit rien du joueur ; il sert au hub à faire tenir un bannissement dans un nouvel onglet.
const monAppareil = (() => {
  let v = lireLS('pong-lan-appareil', '') || '';
  if (/^[0-9a-f]{32}$/.test(v)) return v;
  try { v = Array.from(crypto.getRandomValues(new Uint8Array(16)), x => ('0' + x.toString(16)).slice(-2)).join(''); } catch (e) { return ''; }
  ecrireLS('pong-lan-appareil', v);
  return v;
})();
let you = { id: null, name: '', token: lireJeton() };
let myName = (lireLS('pong-lan-name', '') || '').slice(0, 12);
let gamesMeta = [], activeId = null;
let mod = null, modId = null, modReady = false, loadingId = null;
const pend = {};                 // g -> { msgs:[], lb, state } : messages tamponnés tant que le module n'est pas prêt
const pfor = g => pend[g] || (pend[g] = { msgs: [], lb: null, state: null });

/* ---------- DOM shell ---------- */
const msgTxt = document.getElementById('msg-txt'), statusDot = document.getElementById('status-dot');
const nameInput = document.getElementById('nameInput');
const gamemenu = document.getElementById('gamemenu');
const scrim = document.getElementById('scrim');
const settingsPanel = document.getElementById('settings');
const setBtn = document.getElementById('setBtn'), setFloat = document.getElementById('setFloat');
const setTheme = document.getElementById('setTheme'), setMusic = document.getElementById('setMusic');
const setPalette = document.getElementById('setPalette'), setContrast = document.getElementById('setContrast'), setFx = document.getElementById('setFx');
const setSfx = document.getElementById('setSfx'), setFull = document.getElementById('setFull');
const setMvol = document.getElementById('setMvol');
const setPad = document.getElementById('setPad');

/* ---------- accessibilité (partagée, persistée) ---------- */
const a11y = Object.assign({ palette: 'normal', contrast: false, reduceFx: false, theme: 'neon', music: true, sfx: 1, mvol: 0.7, pad: 'joy' },
  lireJSON(lireLS('pong-lan-a11y') || lireLS('pong-a11y') || '{}', {}));
// Musiques en fichiers (27/10/2026) : la musique repasse à « activée » UNE fois pour tout le monde, même pour
// qui l'avait coupée du temps de la musique générée ; 🎵 la recoupe ensuite durablement (musV reste à 2).
if (a11y.musV !== 2) { a11y.music = true; a11y.musV = 2; ecrireLS('pong-lan-a11y', JSON.stringify(a11y)); }
function applyA11y() {
  document.body.classList.toggle('flat', a11y.reduceFx);
  document.body.classList.remove('theme-neon', 'theme-crt', 'theme-light');
  document.body.classList.add('theme-' + (a11y.theme || 'neon'));
  setTheme.value = a11y.theme; setMusic.checked = a11y.music;
  setPalette.value = a11y.palette; setContrast.checked = a11y.contrast; setFx.checked = a11y.reduceFx;
  if (setSfx) setSfx.value = Math.round((a11y.sfx == null ? 1 : a11y.sfx) * 100);
  if (setMvol) setMvol.value = Math.round((a11y.mvol == null ? 0.7 : a11y.mvol) * 100);
  document.body.classList.toggle('pad-croix', a11y.pad === 'croix');   // téléphone : joystick (défaut) ou croix d'origine
  if (setPad) setPad.value = a11y.pad === 'croix' ? 'croix' : 'joy';
  ecrireLS('pong-lan-a11y', JSON.stringify(a11y));
  if (mod && mod.onA11y) mod.onA11y();
}
// Sauvegarde différée (~300 ms) pour les curseurs de volume : ils déclenchent oninput à haute fréquence
// pendant le glisser, et appeler applyA11y() à chaque fois videait les caches graphiques du jeu actif
// (mod.onA11y) en boucle. a11y est lu en direct par music.js et les jeux (le volume change donc déjà
// sans repasser par applyA11y) ; on se contente ici de persister le réglage une fois le geste terminé.
let volSaveT = 0;
function saveA11yDiffere() { clearTimeout(volSaveT); volSaveT = setTimeout(() => ecrireLS('pong-lan-a11y', JSON.stringify(a11y)), 300); }
setPalette.onchange = () => { a11y.palette = setPalette.value; applyA11y(); };
setContrast.onchange = () => { a11y.contrast = setContrast.checked; applyA11y(); };
setFx.onchange = () => { a11y.reduceFx = setFx.checked; applyA11y(); };
setTheme.onchange = () => { a11y.theme = setTheme.value; applyA11y(); };
setMusic.onchange = () => { a11y.music = setMusic.checked; applyA11y(); };
if (setSfx) setSfx.oninput = () => { a11y.sfx = (parseInt(setSfx.value, 10) || 0) / 100; saveA11yDiffere(); };
if (setMvol) setMvol.oninput = () => { a11y.mvol = (parseInt(setMvol.value, 10) || 0) / 100; saveA11yDiffere(); };
if (setPad) setPad.onchange = () => { a11y.pad = setPad.value; applyA11y(); };
initJoystick();
if (setFull) setFull.onclick = () => { if (document.fullscreenElement) document.exitFullscreen && document.exitFullscreen(); else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); };
/* vibration tactile (mobile) sur les boutons de contrôle .touch */
document.addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('.touch')) { try { navigator.vibrate && navigator.vibrate(8); } catch {} } }, { passive: true });
/* iOS, appui long sur une flèche : Safari ouvre la loupe et sélectionne le glyphe, ce qui capture le
   toucher et fige les commandes. Le CSS (-webkit-touch-callout / -webkit-user-select) suffit sur les
   versions récentes ; ce garde-fou couvre les plus anciennes, qui les appliquent mal.
   Volontairement limité aux `.touch` : ces boutons répondent à pointerdown/pointerup et JAMAIS à click,
   donc annuler le comportement par défaut ne supprime aucun clic utile. L'étendre aux autres boutons
   casserait leur `onclick` sur mobile. */
document.addEventListener('touchstart', e => {
  if (e.target && e.target.closest && e.target.closest('.touch')) { try { e.preventDefault(); } catch {} }
}, { passive: false });
/* Safari iOS n'a les Pointer Events que depuis la version 13. En dessous, les pavés tactiles — qui
   n'écoutent QUE pointerdown/pointerup — sont totalement muets. On traduit alors les événements
   tactiles en événements pointeur synthétiques, sans toucher au code des 5 jeux.
   Le bloc entier est ignoré dès que PointerEvent existe : aucun effet possible sur un appareil récent
   (sinon chaque appui compterait double). */
if (typeof window.PointerEvent === 'undefined') {
  const relais = (type, e) => {
    const el = e.target && e.target.closest && e.target.closest('.touch');
    if (!el) return;
    e.preventDefault();
    const ev = document.createEvent('Event');
    ev.initEvent(type, true, true);
    el.dispatchEvent(ev);
  };
  document.addEventListener('touchstart', e => relais('pointerdown', e), { passive: false });
  document.addEventListener('touchend', e => relais('pointerup', e), { passive: false });
  document.addEventListener('touchcancel', e => relais('pointercancel', e), { passive: false });
}

/* ---------- mode « plateau plein écran » (body.playing.dock) ----------
   Sur un écran 16:9 le plateau est limité par la HAUTEUR : toute la largeur en trop ne servait
   à rien (fond animé). On la convertit en deux colonnes — chat à gauche, joueurs à droite — mais
   UNIQUEMENT quand elles ne rognent pas le plateau. D'où ce calcul plutôt qu'une media query
   fixe : sur un 4:3 (1024×768) la largeur manque, on garde alors l'empilement vertical.
   `--sidew` = largeur réellement disponible, plafonnée : au-delà, ce serait du vide en plus. */
const MARGE = 14;
const SIDE_JEU = { pong: 200 };          // Pong encadre son plateau des flèches ▲▼ : cette largeur-là n'est pas négociable
let sideJeu = 0;
function layoutArena() {
  setTimeout(caleTour, 0);                                         // la colonne a pu changer de largeur : le classement du tournoi aussi de hauteur
  const W = window.innerWidth, H = window.innerHeight;
  const hUtile = H - MARGE * 2;                                  // hauteur offerte au plateau : tout l'écran (le bandeau n'occupe que les colonnes)
  // Les colonnes ne prennent QUE le surplus : le plateau garde sa hauteur utile, et les
  // commandes latérales du jeu actif sont déduites avant le partage (sinon on les lui volait).
  let side = Math.floor((W - hUtile - sideJeu - MARGE * 4) / 2);
  if (side > 320) side = 320;
  const dock = W >= 1000 && H >= 520 && side >= 168;
  document.body.classList.toggle('dock', dock);
  if (dock) document.documentElement.style.setProperty('--sidew', side + 'px');
}
function majTaille() {                                           // fait recalculer la taille du plateau aux jeux
  try { window.dispatchEvent(new Event('resize')); }
  catch (e) { const ev = document.createEvent('Event'); ev.initEvent('resize', true, false); window.dispatchEvent(ev); }
}
// Enregistré AVANT le module de jeu (importé plus tard) : la classe et --sidew sont donc à jour
// quand le jeu mesure la colonne centrale.
window.addEventListener('resize', layoutArena);
layoutArena();

/* ---------- panneaux modaux (partagés shell + jeu) ---------- */
function closePanels() { document.querySelectorAll('.settings').forEach(p => p.classList.add('hidden')); scrim.classList.add('hidden'); }
function togglePanel(p) { const show = p.classList.contains('hidden'); closePanels(); if (show) { p.classList.remove('hidden'); scrim.classList.remove('hidden'); } }
// Les 5 jeux appellent closePanels() à CHAQUE instantané de partie (60×/s) pour dégager l'écran.
// Le chat doit y échapper, sinon il se referme sous les doigts et devient inutilisable en jeu ; le panneau
// 👑 Game master aussi (expulser / bannir un joueur EN PARTIE, sans pause — demande du 17/12).
// C'est cette fonction-là qui est passée aux modules de jeu, pas closePanels.
let gmPanelEl = null;
function closeGamePanels() {
  if (!gmPanelEl) gmPanelEl = document.getElementById('gmPanel');
  document.querySelectorAll('.settings').forEach(p => { if (p !== chatPanel && p !== gmPanelEl) p.classList.add('hidden'); });
  const ouvert = p => p && !p.classList.contains('hidden');
  if (!ouvert(chatPanel) && !ouvert(gmPanelEl)) scrim.classList.add('hidden');
}
scrim.onclick = closePanels;
document.querySelectorAll('.sclose').forEach(b => b.onclick = closePanels);
setBtn.onclick = () => togglePanel(settingsPanel);
setFloat.onclick = () => togglePanel(settingsPanel);

/* ---------- quitter / abandonner la partie en cours (visible seulement en jeu) ---------- */
// Pendant la fin de manche plein écran, `abort` ne fait plus rien côté serveur (la manche est finie) : le ✕ y vaut « ⌂ Accueil »
// pour ce joueur seulement, les autres restent sur l'écran de fin.
const quitFloat = document.getElementById('quitFloat');
if (quitFloat) quitFloat.onclick = () => { closePanels(); if (quitterFin()) return; gameSend({ t: 'abort' }); };

/* ---------- émotes (flottant, broadcast à tous) ---------- */
const EMOTES = ['👍', '😂', '😮', '😡', '🎉', '🔥', '😎', '🤝', '💀', '🫡'];
const emoteFloat = document.getElementById('emoteFloat');
const emoteBar = document.getElementById('emoteBar');
const emoteToasts = document.getElementById('emoteToasts');
if (emoteBar) emoteBar.innerHTML = EMOTES.map(e => `<button class="emo" data-e="${e}">${e}</button>`).join('');
if (emoteFloat) emoteFloat.onclick = () => { if (emoteBar) emoteBar.classList.toggle('hidden'); };
if (emoteBar) emoteBar.querySelectorAll('.emo').forEach(b => b.onclick = () => { send({ t: 'emote', e: b.dataset.e }); emoteBar.classList.add('hidden'); });
// Barre d'émotes : se referme au tap/clic à côté et sur Échap (elle n'a pas de voile modal, contrairement aux panneaux .settings).
if (emoteBar) document.addEventListener('pointerdown', e => {
  if (emoteBar.classList.contains('hidden')) return;
  if (e.target && e.target.closest && (e.target.closest('#emoteBar') || e.target.closest('#emoteFloat'))) return;
  emoteBar.classList.add('hidden');
});
if (emoteBar) document.addEventListener('keydown', e => { if (e.key === 'Escape' && !emoteBar.classList.contains('hidden')) emoteBar.classList.add('hidden'); });
function showEmote(name, e) {
  if (!emoteToasts) return;
  const el = document.createElement('div'); el.className = 'etoast';
  el.innerHTML = `<span class="en"></span> <span class="ee"></span>`;
  el.querySelector('.en').textContent = (name || 'Joueur'); el.querySelector('.ee').textContent = e;
  emoteToasts.appendChild(el);
  while (emoteToasts.children.length > 6) emoteToasts.removeChild(emoteToasts.firstChild);
  setTimeout(() => el.remove(), 2600);
}

/* ---------- classement global cross-jeux ---------- */
const boards = {};            // gid -> [entrées de classement]
const globalBtn = document.getElementById('globalBtn');
const globalPanel = document.getElementById('globalPanel');
const globalBody = document.getElementById('globalBody');
if (globalBtn) globalBtn.onclick = () => { togglePanel(globalPanel); renderGlobal(); };
function renderGlobal() {
  if (!globalBody) return;
  const agg = Object.create(null);                 // indexé par pseudo : aucune clé héritée
  for (const gid in boards) if (gid !== 'pronos' && gid !== 'succes') for (const e of (boards[gid] || [])) {
    const a = agg[e.name] || (agg[e.name] = { name: e.name, games: 0, wins: 0, kills: 0, jeux: 0 });
    a.games += e.games || 0; a.wins += e.wins || 0; a.kills += e.kills || 0; a.jeux++;
  }
  const list = Object.values(agg).sort((x, y) => y.wins - x.wins || y.kills - x.kills || y.games - x.games);
  if (!list.length) { globalBody.innerHTML = '<div class="lbnote">Aucune partie enregistrée pour l\'instant.</div>'; return; }
  const medal = ['🥇', '🥈', '🥉'];
  globalBody.innerHTML = list.map((e, i) => `<div class="lbrow"><span class="lbn" data-n="${esc(e.name)}">${medal[i] || ('#' + (i + 1))} ${avatarHtml(e.name)}${esc(e.name)}</span><span title="parties">🎮${e.games}</span><span title="victoires">🏆${e.wins}</span><span title="éliminations">⚡${e.kills}</span><span title="jeux différents joués">🎲${e.jeux}</span></div>`).join('');
}
const esc = s => ('' + s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

/* ---------- admin : réinitialisation des classements (réservé au détenteur de la clé) ---------- */
let adminKey = '';                       // clé admin = marqueur « game master » (présentée au hub à la connexion)
(function initAdmin() {
  const urlKey = new URLSearchParams(location.search).get('admin');
  if (urlKey) { ecrireLS('pong-lan-admin', urlKey); try { history.replaceState(null, '', location.pathname); } catch {} } // mémorise la clé puis nettoie l'URL
  adminKey = lireLS('pong-lan-admin', '') || '';
  const adminBox = document.getElementById('adminBox'), adminResetBtn = document.getElementById('adminResetBtn');
  if (adminKey && adminBox) adminBox.style.display = '';
  // mode triche : choix mémorisé, présenté au hub juste après la clé (onopen) ; le hub confirme par {t:'triche'}
  const tricheBox = document.getElementById('setTriche');
  if (tricheBox) {
    tricheBox.checked = lireLS('pong-lan-triche', '') === '1';
    tricheBox.onchange = () => { ecrireLS('pong-lan-triche', tricheBox.checked ? '1' : '0'); send({ t: 'triche', on: tricheBox.checked }); };
  }
  const gmPanel = document.getElementById('gmPanel'), gmBtn = document.getElementById('gmBtn'), gmFloat = document.getElementById('gmFloat');
  if (adminKey) { document.body.classList.add('gmcle'); if (gmBtn) gmBtn.style.display = ''; }
  if (gmBtn && gmPanel) gmBtn.onclick = () => { togglePanel(gmPanel); renderKick(); };
  if (gmFloat && gmPanel) gmFloat.onclick = () => { togglePanel(gmPanel); renderKick(); };
  // deux listes identiques : le panneau 👑 (accueil, pause, bouton en partie) et celle de la colonne du chat en partie
  const clicKick = e => {
    const b = e.target.closest ? e.target.closest('button[data-k]') : null; if (!b) return;
    const nom = b.getAttribute('data-n') || '', ban = +b.getAttribute('data-ban') || 0;
    if (b.getAttribute('data-k') === 'j') { if (confirm(ban ? 'Bannir ' + nom + (ban >= 3600 ? ' 1 heure' : ' ' + ban / 60 + ' min') + ' ?' : 'Expulser ' + nom + ' ? (il pourra revenir en se reconnectant)')) send({ t: 'kick', id: b.getAttribute('data-id'), ban }); }
    else send({ t: 'kickbot', seat: +b.getAttribute('data-seat') });
  };
  const kickList = document.getElementById('kickList'), kickDock = document.getElementById('kickDock');
  if (kickList) kickList.onclick = clicKick;
  if (kickDock) kickDock.onclick = clicKick;
  if (kickList || kickDock) setInterval(renderKick, 1000);   // rafraîchies seulement quand elles sont affichées (renderKick vérifie)
  if (adminResetBtn) adminResetBtn.onclick = () => {
    if (!adminKey || !confirm('Réinitialiser TOUS les classements (chaque jeu + classement global) ? Action irréversible.')) return;
    send({ t: 'adminreset', key: adminKey });
    for (const k in boards) boards[k] = []; renderGlobal();   // vide aussi localement tout de suite
    note('🗑 Classements réinitialisés');
  };
})();

// Listes « 👢 Exclure » (clé admin seulement) : humains de la salle (sauf soi) et bots de la manche en cours.
// #kickList : panneau 👑 Game master ; #kickDock : sous le chat, en partie (boutons plus serrés, retour à la ligne).
function renderKick() {
  if (!adminKey) return;
  for (const id of ['kickList', 'kickDock']) {
    const el = document.getElementById(id);
    if (!el || !el.offsetParent) continue;
    const html = kickHtml(id === 'kickDock');
    if (el._h !== html) { el._h = html; el.innerHTML = html; }
  }
}
function kickHtml(serre) {
  const st = stateCache[activeId], bots = st && Array.isArray(st.players) ? st.players.filter(p => p && p.bot && !p.connected && p.playing && p.alive !== false) : [];   // connected : absent remplacé, il est dans la liste des joueurs
  const humains = roomPlayers.filter(p => p.id !== you.id);
  const bouton = (attrs, txt, rouge) => '<button class="ghostbtn" style="margin:' + (serre ? '3px 5px 0 0' : '0 0 0 6px') + ';width:auto;padding:4px ' + (serre ? '6px' : '8px') + ';font-size:12px' + (rouge ? ';background:rgba(224,80,74,.18);border-color:rgba(224,80,74,.5);color:#ffd9d6' : '') + '" ' + attrs + '>' + txt + '</button>';
  const rows = humains.map(p => { const a = 'data-k="j" data-id="' + esc(p.id) + '" data-n="' + esc(p.name || 'ce joueur') + '"';
      return '<div class="srow" style="flex-wrap:wrap"><span>' + esc(p.name || 'Sans pseudo') + (p.role === 'spectator' ? ' 👁' : '') + '</span><span>' + bouton(a + ' data-ban="0"', '👢 Expulser') +
        bouton(a + ' data-ban="60"', '⛔ 1 min', 1) + bouton(a + ' data-ban="600"', '⛔ 10 min', 1) + bouton(a + ' data-ban="3600"', '⛔ 1 h', 1) + '</span></div>'; })
    .concat(bots.map(p => '<div class="srow"><span>' + esc(p.name || ('Bot ' + (p.seat + 1))) + '</span>' + bouton('data-k="b" data-seat="' + (p.seat | 0) + '"', '🤖 Retirer') + '</div>'));
  return rows.length ? rows.join('') : '<div class="note">Personne à exclure.</div>';
}

/* ---------- ping ---------- */
const pingTxt = document.getElementById('pingTxt');
let pingTimer = null;
function startPing() { if (pingTimer) clearInterval(pingTimer); pingTimer = setInterval(() => { send({ t: 'png', ts: Math.round(performance.now()), a: aBouge() ? 1 : undefined }); geste = false; }, 3000); }

/* ---------- joueur absent (22/12) ----------
   Le hub ne voit que les CHANGEMENTS de touche : un joueur qui tient une direction, ou qui réfléchit la main sur la souris, lui
   paraîtrait absent. La page joint donc « un geste depuis le dernier ping » (touche, souris, doigt ; touche ou doigt encore posé
   compris). Prévenu (etat 1) ou remplacé (etat 2), le premier geste part tout de suite. */
let geste = true, etatAbsent = 0, absentFin = 0, absentT = 0;
const tenues = new Set(); let doigts = 0;
const aBouge = () => geste || tenues.size > 0 || doigts > 0;
const absentBox = document.getElementById('absentBox');
function unGeste() { geste = true; if (etatAbsent && performance.now() - absentT > 400) { absentT = performance.now(); send({ t: 'la' }); } }
document.addEventListener('keydown', e => { tenues.add(e.code || e.key); unGeste(); }, true);
document.addEventListener('keyup', e => { tenues.delete(e.code || e.key); unGeste(); }, true);
window.addEventListener('blur', () => tenues.clear());
['pointerdown', 'pointermove', 'wheel'].forEach(t => document.addEventListener(t, unGeste, { passive: true, capture: true }));
['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(t => document.addEventListener(t, e => { doigts = e.touches ? e.touches.length : 0; unGeste(); }, { passive: true, capture: true }));
function renderAbsent() {
  if (!absentBox) return;
  const st = stateCache[activeId], moi = st && st.players && monSiege >= 0 ? st.players[monSiege] : null;
  const s = Math.ceil((absentFin - performance.now()) / 1000), voir = document.body.classList.contains('playing') && !!moi && moi.playing && moi.alive && (etatAbsent === 2 || (etatAbsent === 1 && absentFin));   // éliminé entre-temps : plus rien à remplacer
  absentBox.classList.toggle('hidden', !voir);
  if (voir) absentBox.textContent = etatAbsent === 2 ? '🤖 Un bot joue à ta place : appuie sur une touche pour reprendre' : '💤 Toujours là ? Un bot prend ta place dans ' + Math.max(1, s) + ' s';
}
setInterval(renderAbsent, 500);
// Carte du joueur dans la liste : l'ordre des cartes suit les sièges dans les 10 jeux. Attribut plutôt que classe : les jeux réécrivent leurs classes.
function marquerAbsents() {
  const racine = document.querySelector('.game-root:not(.hidden)'); if (!racine) return;
  const cartes = racine.querySelectorAll('.pc');
  const parSiege = {}; for (const p of roomPlayers) if (p.s >= 0 && p.abs) parSiege[p.s] = p.abs;
  for (let i = 0; i < cartes.length; i++) { const v = parSiege[i]; if (v) cartes[i].setAttribute('data-abs', v === 2 ? '🤖' : '💤'); else cartes[i].removeAttribute('data-abs'); }
}

/* ---------- pronostics des éliminés (22/12, règles : games/pronos.js) ---------- */
const pronoBox = document.getElementById('pronoBox');
let pronosListe = [], monProno = -1;
function renderPronos() {
  if (!pronoBox) return;
  const st = stateCache[activeId], ps = (st && st.players) || [], b = document.body.classList;
  const moi = monSiege >= 0 ? ps[monSiege] : null, vifs = ps.filter(p => p && p.playing && p.alive);
  const dehors = !(moi && moi.playing && (moi.alive || moi.rvn)), equipes = new Set(vifs.map(p => p.team)).size;
  const voir = !!st && st.gs === 'play' && b.contains('playing') && !b.contains('fin') && dehors && (monProno >= 0 || equipes >= 2);
  if (voir) {
    const nom = p => (p && p.name) || 'P' + ((p ? p.seat : 0) + 1), autres = pronosListe.filter(x => x.s !== monProno || x.n !== (myName || 'Joueur'));
    const html = '<h4>🔮 ' + (monProno >= 0 ? 'Ton pronostic' : 'Qui va gagner ?') + (monProno < 0 ? '<small>+' + (equipes - 1) + ' pt' + (equipes > 2 ? 's' : '') + '</small>' : '') + '</h4>' +
      (monProno >= 0 ? '<div class="pchoix">' + esc(nom(ps[monProno])) + (ps[monProno] && !ps[monProno].alive ? ' <s>éliminé</s>' : '') + '</div>'
        : '<div class="pgrille">' + vifs.map(p => '<button data-s="' + (p.seat | 0) + '">' + esc(nom(p)) + '</button>').join('') + '</div>') +
      (autres.length ? '<p>' + autres.slice(0, 5).map(x => esc(x.n) + ' → ' + esc(nom(ps[x.s]))).join(' · ') + '</p>' : '');
    if (pronoBox._h !== html) { pronoBox._h = html; pronoBox.innerHTML = html; }
  }
  pronoBox.classList.toggle('hidden', !voir);
  document.documentElement.style.setProperty('--hProno', voir && b.contains('dock') ? pronoBox.offsetHeight + 8 + 'px' : '0px');   // plein écran : la liste des joueurs s'arrête au-dessus
}
if (pronoBox) pronoBox.onclick = e => {
  const x = e.target.closest ? e.target.closest('button[data-s]') : null; if (!x || monProno >= 0) return;
  monProno = +x.getAttribute('data-s'); send({ t: 'prono', seat: monProno }); renderPronos();
};
setInterval(renderPronos, 400);
function recevoirPronos(m) {
  if (m.l) { pronosListe = m.l; if (!m.l.length) monProno = -1; }
  if (m.res) {
    const bons = m.res.filter(r => r.ok);
    if (bons.length) note('🔮 ' + bons.slice(0, 3).map(r => r.n + ' (+' + r.pts + ')').join(', ') + (bons.length > 1 ? ' avaient' : ' avait') + ' deviné');
    else note('🔮 Personne n\'avait deviné le vainqueur');
  }
}

/* ---------- système « Prêt » (gate de démarrage, transverse aux 6 jeux) ---------- */
let roomPlayers = [], roomHost = null;
const readyBar = document.getElementById('readyBar');
const readyList = document.getElementById('readyList');
const readyCount = document.getElementById('readyCount');
const readyBtn = document.getElementById('readyBtn');
const forceBtn = document.getElementById('forceBtn');
const reseatBtn = document.getElementById('reseatBtn');
const myEntry = () => roomPlayers.find(p => p.id === you.id);
function renderReady() {
  if (!readyBar) return;
  const gs = lastGs[activeId] || 'lobby';
  const idle = (gs === 'lobby' || gs === 'over') && !(tourState && tourState.on);      // en tournoi, le départ est automatique
  const players = roomPlayers.filter(p => p.role === 'player');
  const me = myEntry();
  const isSpec = me && me.role === 'spectator';
  if (!idle || !me || (!isSpec && players.length < 2)) { readyBar.classList.add('hidden'); return; }   // seul : pas de barre « Prêt » (le hub ne gate pas non plus) ; toujours visible pour un spectateur (bouton siège)
  readyBar.classList.remove('hidden');
  const nready = players.filter(p => p.ready).length;   // un absent ne bloque pas le départ (hub)
  readyList.innerHTML = players.map(p => `<span class="rdy ${p.ready ? 'on' : ''}" data-n="${esc(p.name || '')}">${p.ready ? '✅' : '⚪'} ${avatarHtml(p.name)}${esc(p.name || 'Joueur')}${p.abs ? ' 💤' : ''}${p.id === roomHost ? ' 👑' : ''}</span>`).join('');
  if (readyCount) readyCount.textContent = `Prêts : ${nready}/${players.length}`;
  const meReady = !!me.ready;
  readyBtn.style.display = me.role === 'player' ? '' : 'none';
  readyBtn.textContent = meReady ? '✅ Prêt' : '☐ Pas prêt';
  readyBtn.classList.toggle('on', meReady);
  forceBtn.style.display = (you.id === roomHost) ? '' : 'none';
  if (reseatBtn) reseatBtn.style.display = isSpec ? '' : 'none';   // spectateur : peut tenter de prendre un siège libéré
}
if (readyBtn) readyBtn.onclick = () => { const me = myEntry(); send({ t: 'ready', v: !(me && me.ready) }); };
if (forceBtn) forceBtn.onclick = () => send({ t: 'forcestart' });
if (reseatBtn) reseatBtn.onclick = () => send({ t: 'reseat' });
function note(txt) { if (!emoteToasts) return; const el = document.createElement('div'); el.className = 'etoast'; el.textContent = txt; emoteToasts.appendChild(el); while (emoteToasts.children.length > 6) emoteToasts.removeChild(emoteToasts.firstChild); setTimeout(() => el.remove(), 2600); }

/* ---------- tournoi (orchestré par le hub : une manche de chaque jeu, points cumulés) ---------- */
let tourState = null;
const tourBtn = document.getElementById('tourBtn');
const tourBar = document.getElementById('tourBar');
// Classement COMPLET du tournoi (17/12 : il s'arrêtait aux 4 premiers). Rangs à la compétition : ex æquo = même rang et même
// médaille (1, 2, 2, 4…). Chaque entrée est un bloc insécable : la barre passe à la ligne entre deux joueurs, jamais au milieu.
function renderTour() {
  if (!tourBar) return;
  if (!tourState || !tourState.on) { tourBar.classList.add('hidden'); caleTour(); return; }
  tourBar.classList.remove('hidden');
  const gname = (gamesMeta.find(g => g.id === tourState.game) || {}).name || tourState.game;
  const med = ['🥇', '🥈', '🥉'], sc = tourState.scores || [];
  let rang = 0;
  const lignes = sc.map((e, i) => { if (i === 0 || e.pts !== sc[i - 1].pts) rang = i + 1; return '<span class="trk">' + (rang <= 3 ? med[rang - 1] : rang + '.') + ' ' + esc(e.name) + ' <b>' + e.pts + '</b></span>'; }).join('');
  const apres = tourState.suite && gamesMeta.find(g => g.id === tourState.suite);
  tourBar.innerHTML = `<span class="trtete"><b>🏆 Manche ${Math.min(tourState.idx + 1, tourState.total)}/${tourState.total}</b> — ${esc(gname)}<span id="tourDans"></span>${apres ? `<span class="trsuite"> · ensuite ${esc(apres.name)}</span>` : ''}</span>${lignes}`;
  majTourDans(); caleTour();
}
// Départ automatique de la manche : le hub donne les secondes restantes, la page les égrène
let tourFin = 0;
function majTourDans() {
  const el = document.getElementById('tourDans'); if (!el) return;
  const s = Math.ceil((tourFin - performance.now()) / 1000), gs = lastGs[activeId];
  el.textContent = tourFin && s > 0 && gs !== 'play' && gs !== 'countdown' ? ' · départ dans ' + s + ' s' : '';
}
setInterval(majTourDans, 250);
// Plein écran (body.playing.dock) : le classement coiffe la colonne de droite et la liste des joueurs démarre juste sous lui
// (--bandR, d'après sa hauteur réelle, qui dépend du nombre de joueurs et de la largeur de la colonne). Lit #tourBar par son
// id : layoutArena() l'appelle avant que la constante tourBar ne soit définie.
function caleTour() {
  const tb = document.getElementById('tourBar'), de = document.documentElement, c = document.body.classList;
  if (!tb || tb.classList.contains('hidden') || !c.contains('dock') || !c.contains('playing')) { de.style.removeProperty('--bandR'); return; }
  de.style.setProperty('--bandR', Math.max(64, Math.ceil(tb.getBoundingClientRect().bottom + 8)) + 'px');
}
if (window.MutationObserver) new MutationObserver(caleTour).observe(document.body, { attributes: true, attributeFilter: ['class'] });   // entrée / sortie de partie, passage en plein écran
function showPodium(scores) {
  const panel = document.getElementById('tourPanel'), body = document.getElementById('tourBody');
  if (!panel || !body) return;
  const med = ['🥇', '🥈', '🥉'];
  body.innerHTML = (scores && scores.length)
    ? `<div class="champ">👑 ${esc(scores[0].name)} remporte le tournoi !</div>` +
      scores.map((e, i) => `<div class="lbrow"><span class="lbn" data-n="${esc(e.name)}">${med[i] || '#' + (i + 1)} ${esc(e.name)}</span><span>${e.pts} pts</span></div>`).join('')
    : '<div class="lbnote">Aucun point marqué.</div>';
  closePanels(); panel.classList.remove('hidden'); scrim.classList.remove('hidden');
  fireConfetti();
}
if (tourBtn) tourBtn.onclick = () => {
  if (you.id !== roomHost) { note('👑 Seul l\'hôte (1ᵉʳ joueur) peut gérer le tournoi'); return; }
  if (tourState && tourState.on) { if (confirm('Annuler le tournoi en cours ?')) send({ t: 'tour' }); return; }
  togglePanel(tourCfg); renderTourCfg();
};
/* Tournoi sur mesure (22/12) : jeux cochés + nombre de manches, retenus d'une fois sur l'autre */
const tourCfg = document.getElementById('tourCfg'), tcJeux = document.getElementById('tcJeux'), tcN = document.getElementById('tcN'), tcNote = document.getElementById('tcNote');
const tcMem = lireJSON(lireLS('pong-lan-tournoi') || '{}', {});
let tcSans = Array.isArray(tcMem.sans) ? tcMem.sans.filter(x => typeof x === 'string') : [], tcNb = tcMem.n > 0 ? Math.min(20, tcMem.n | 0) : 0;   // sans : jeux décochés (un jeu ajouté au site est donc coché) · 0 = chaque jeu une fois
const tcChoix = () => gamesMeta.map(g => g.id).filter(id => tcSans.indexOf(id) < 0);
function renderTourCfg() {
  if (!tcJeux) return;
  const choix = tcChoix(), n = tcNb || choix.length;
  tcJeux.innerHTML = gamesMeta.map(g => '<button data-j="' + esc(g.id) + '" class="tcj' + (choix.indexOf(g.id) >= 0 ? ' on' : '') + '" aria-pressed="' + (choix.indexOf(g.id) >= 0) + '">' + (choix.indexOf(g.id) >= 0 ? '✓ ' : '') + esc(g.name) + '</button>').join('');
  tcN.textContent = choix.length ? n : '–';
  tcNote.textContent = !choix.length ? 'Choisis au moins un jeu.' : n === choix.length ? 'Chaque jeu choisi est joué une fois, dans un ordre tiré au hasard.' : n < choix.length ? n + ' jeu' + (n > 1 ? 'x' : '') + ' tiré' + (n > 1 ? 's' : '') + ' au hasard parmi les ' + choix.length + ' choisis.' : 'Certains jeux reviendront plusieurs fois.';
  document.getElementById('tcGo').disabled = !choix.length;
  ecrireLS('pong-lan-tournoi', JSON.stringify({ sans: tcSans, n: tcNb }));
}
if (tourCfg) tourCfg.addEventListener('click', e => {
  const b = e.target.closest ? e.target.closest('button') : null; if (!b) return;
  const j = b.getAttribute('data-j'), n = tcNb || tcChoix().length;
  if (j) tcSans = tcSans.indexOf(j) >= 0 ? tcSans.filter(x => x !== j) : tcSans.concat(j);
  else if (b.id === 'tcTous') tcSans = tcSans.length ? [] : gamesMeta.map(g => g.id);
  else if (b.id === 'tcMoins') tcNb = Math.max(1, n - 1);
  else if (b.id === 'tcPlus') tcNb = Math.min(20, n + 1);
  else if (b.id === 'tcGo') { const jeux = tcChoix(); if (jeux.length) { send({ t: 'tour', jeux, n: tcNb || jeux.length }); closePanels(); } return; }
  else return;
  if (tcNb === tcChoix().length) tcNb = 0;
  renderTourCfg();
});

/* ---------- règles surprises (23/12) : annonce dans le plateau + réglage du game master (retenu dans son navigateur) ---------- */
const ANNONCE = creerAnnonce(() => a11y.reduceFx || (window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches));
const surpBtn = document.getElementById('surpBtn'), surpPanel = document.getElementById('surpPanel');
const SP_F = [['2', 'À chaque manche'], ['1', 'Une fois sur trois'], ['0', 'Jamais']];
let regles = { f: 2, sans: [] }, reglesAt = 0;
function recevoirRegles(r) {
  if (!r) return; regles = { f: r.f | 0, sans: Array.isArray(r.sans) ? r.sans : [] };
  const moi = !!you.id && you.id === roomHost, m = moi && r.d ? lireJSON(lireLS('pong-lan-regles') || '{}', {}) : null;   // réglage d'origine : je remets le mien
  if (m && typeof m.f === 'number' && performance.now() - reglesAt > 5000) { reglesAt = performance.now(); send({ t: 'regles', f: m.f, sans: Array.isArray(m.sans) ? m.sans : [] }); }
  renderRegles();
}
function renderRegles() {
  if (!surpPanel) return;
  const moi = !!you.id && you.id === roomHost, off = moi ? '' : ' disabled';
  surpBtn.classList.toggle('on', regles.f > 0); surpBtn.textContent = regles.f ? '🃏 Surprises' : '🃏 Surprises OFF';
  document.getElementById('spFreq').innerHTML = SP_F.map(q => '<button data-f="' + q[0] + '" class="tcj' + (regles.f === +q[0] ? ' on' : '') + '" aria-pressed="' + (regles.f === +q[0]) + '"' + off + '>' + q[1] + '</button>').join('');
  document.getElementById('spListe').innerHTML = REGLES.map(r => { const ok = regles.sans.indexOf(r.id) < 0; return '<button data-r="' + r.id + '" class="spr' + (ok && regles.f ? ' on' : '') + '" aria-pressed="' + ok + '"' + off + '><span>' + r.i + '</span><b>' + r.nom + '</b><small>' + r.d + '</small></button>'; }).join('');
  document.getElementById('spNote').textContent = moi ? 'Touche une règle pour l\'écarter ou la remettre. Ton choix est retenu pour la prochaine fois.' : '👑 Seul le game master peut changer ce réglage.';
}
if (surpBtn && surpPanel) {
  surpBtn.onclick = () => { togglePanel(surpPanel); renderRegles(); };
  surpPanel.addEventListener('click', e => {
    const b = e.target.closest ? e.target.closest('button') : null; if (!b || you.id !== roomHost) return;
    const f = b.getAttribute('data-f'), r = b.getAttribute('data-r');
    if (f) regles.f = +f; else if (r) regles.sans = regles.sans.indexOf(r) >= 0 ? regles.sans.filter(x => x !== r) : regles.sans.concat(r); else return;
    ecrireLS('pong-lan-regles', JSON.stringify(regles)); send({ t: 'regles', f: regles.f, sans: regles.sans }); renderRegles();
  });
}

/* ---------- mini-chat de salon (texte court, diffusé à tous, historique côté hub) ---------- */
const chatFloat = document.getElementById('chatFloat'), chatPanel = document.getElementById('chatPanel');
const chatLogEl = document.getElementById('chatLog'), chatInput = document.getElementById('chatInput');
const chatSend = document.getElementById('chatSend'), chatDot = document.getElementById('chatDot');
function chatToast(name, txt) {                 // bulle visible même en partie — construite sans innerHTML
  if (!emoteToasts) return;
  const el = document.createElement('div'); el.className = 'etoast';
  const b = document.createElement('span'); b.className = 'en'; b.textContent = name;
  const s = document.createElement('span'); s.className = 'ec'; s.textContent = ' ' + txt;
  el.appendChild(b); el.appendChild(s); emoteToasts.appendChild(el);
  while (emoteToasts.children.length > 6) emoteToasts.removeChild(emoteToasts.firstChild);
  setTimeout(() => el.remove(), 2600);
}
function pushChat(rec, silent) {
  if (!chatLogEl || !rec || typeof rec.m !== 'string') return;
  const el = document.createElement('div');
  el.className = 'cmsg' + (rec.id === you.id ? ' mine' : '');
  const b = document.createElement('b'); b.textContent = rec.name || 'Joueur';
  const s = document.createElement('span'); s.textContent = rec.m;
  el.appendChild(b); el.appendChild(s); chatLogEl.appendChild(el);
  while (chatLogEl.children.length > 40) chatLogEl.removeChild(chatLogEl.firstChild);
  chatLogEl.scrollTop = chatLogEl.scrollHeight;
  if (!silent && rec.id !== you.id) {
    // Chat docké en colonne : le message est déjà sous les yeux — ni bulle ni pastille « non lu ».
    if (chatOuvert()) { if (chatDot) chatDot.classList.add('hidden'); }
    else {
      // Téléphone, joueur encore en vie : pas de bulle sur le plateau. La pastille « non lu »
      // l'attend sur le bouton 💬, qui réapparaît dès l'élimination.
      if (!enJeuTelephone()) chatToast(rec.name || 'Joueur', rec.m);
      if (chatDot) chatDot.classList.remove('hidden');
    }
  }
}
function sendChat() {
  if (!chatInput) return;
  const v = chatInput.value.trim().slice(0, 140);
  if (!v) return;
  send({ t: 'chat', m: v }); chatInput.value = '';
  // En partie, le champ garde le focus et avale les flèches (stopPropagation) : on rend la main au jeu.
  if (document.body.classList.contains('playing')) chatInput.blur();
}
/* Chat docké (colonne de gauche en plein écran) : il n'est plus une fenêtre modale qu'on ouvre et
   ferme, mais une colonne qu'on replie. Deux états distincts, d'où ces deux aides. */
const chatDocke = () => document.body.classList.contains('dock') && document.body.classList.contains('playing');
const chatOuvert = () => chatDocke()
  ? !document.body.classList.contains('nochat')
  : !!(chatPanel && !chatPanel.classList.contains('hidden'));
function replierChat(off) {
  document.body.classList.toggle('nochat', off);
  ecrireLS('pong-lan-nochat', off ? '1' : '');
  if (!off && chatDot) chatDot.classList.add('hidden');
  majTaille();                                    // le plateau récupère (ou rend) la colonne
}
if (lireLS('pong-lan-nochat')) document.body.classList.add('nochat');

/* Téléphone en partie : tant qu'on joue, ni chat ni liste des joueurs (style.css). Une fois
   ÉLIMINÉ — ou spectateur — les deux redeviennent accessibles à la demande. L'élimination est lue
   sur les cartes que chaque jeu tient déjà à jour (`.pc.me`, `.pc.dead`) : aucun des 5 jeux n'est
   modifié, et la nuance de Bomberman est respectée (en mode revanche, un mort qui joue depuis le bord
   n'est PAS marqué éliminé : il garde sa manette). */
const estTelephone = () => window.innerWidth <= 600;              // même seuil que le bloc mobile de style.css
const enJeuTelephone = () => estTelephone() && document.body.classList.contains('playing') && !document.body.classList.contains('out');
const hudFloat = document.getElementById('hudFloat');
let monSiege = -1;                                               // siège dans le jeu actif, lu dans son message d'accueil ('welcome')
function majHorsJeu() {
  const b = document.body;
  if (!b.classList.contains('playing')) { b.classList.remove('out'); b.classList.remove('hudon'); return; }
  const racine = document.querySelector('.game-root:not(.hidden)');
  const moi = racine && racine.querySelector('.pc.me');
  // Arrivé EN COURS de manche : il a un siège (donc une carte .pc.me) mais ne joue pas encore cette manche —
  // ni éliminé ni en jeu, il se retrouvait sans chat jusqu'à la fin. On lit donc aussi l'état de la partie.
  const st = stateCache[activeId], pj = st && st.players && monSiege >= 0 ? st.players[monSiege] : null;
  const pasDansLaManche = !pj || pj.playing === false;
  const out = b.classList.contains('fin') || !moi || moi.classList.contains('dead') || pasDansLaManche;   // fin de manche plein écran : chat de nouveau là
  if (out === b.classList.contains('out')) return;
  b.classList.toggle('out', out);
  // De retour en jeu (nouvelle manche, résurrection en revanche) : on libère l'écran sur-le-champ.
  if (!out && estTelephone()) { b.classList.remove('hudon'); if (chatPanel) chatPanel.classList.add('hidden'); }
}
if (hudFloat) hudFloat.onclick = () => {
  const on = !document.body.classList.contains('hudon');
  document.body.classList.toggle('hudon', on);
  if (on && chatPanel && !chatDocke()) chatPanel.classList.add('hidden');   // les deux s'ouvrent au même endroit
};
// Le chat s'ouvre SANS voile modal : en pleine partie, il ne doit ni masquer le plateau
// ni intercepter les clics. C'est la seule fenêtre du site dans ce cas.
if (chatFloat) chatFloat.onclick = () => {
  if (!chatPanel) return;
  if (chatDocke()) { replierChat(!document.body.classList.contains('nochat')); return; }
  document.body.classList.remove('hudon');        // liste des joueurs et chat s'ouvrent au même endroit sur téléphone
  const ouvrir = chatPanel.classList.contains('hidden');
  closePanels();                                  // referme le reste (et le voile), puis…
  if (ouvrir) {
    chatPanel.classList.remove('hidden');
    if (chatDot) chatDot.classList.add('hidden');
    if (chatLogEl) chatLogEl.scrollTop = chatLogEl.scrollHeight;
    if (chatInput) setTimeout(() => chatInput.focus(), 40);
  }
};
if (chatSend) chatSend.onclick = sendChat;
// La croix du panneau : en colonne elle replie la colonne — `closePanels()` n'y ferait rien de visible.
const chatClose = chatPanel && chatPanel.querySelector('.sclose');
if (chatClose) chatClose.onclick = () => { if (chatDocke()) replierChat(true); else closePanels(); };
// stopPropagation : sans ça, Espace/flèches tapés dans le champ atteindraient les raccourcis du jeu (lancer, se déplacer…)
if (chatInput) chatInput.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); sendChat(); } };

/* ---------- défi du jour (carte commune 24 h sur Tanks/Bomberman + classement quotidien) ---------- */
let dailyOn = false, dailyBoard = [], dailyDate = '';
const dailyBtn = document.getElementById('dailyBtn'), dailyPanel = document.getElementById('dailyPanel');
const dailyBody = document.getElementById('dailyBody'), dailyDayEl = document.getElementById('dailyDay'), dailyToggle = document.getElementById('dailyToggle');
function renderDaily() {
  if (dailyBtn) { dailyBtn.classList.toggle('on', dailyOn); dailyBtn.textContent = dailyOn ? '🎲 Défi ON' : '🎲 Défi'; }
  if (dailyToggle) {
    dailyToggle.style.display = (you.id && you.id === roomHost) ? '' : 'none';   // réglage de plateforme : game master seulement
    dailyToggle.textContent = dailyOn ? '🎲 Désactiver le défi du jour' : '🎲 Activer le défi du jour';
  }
  if (dailyDayEl) dailyDayEl.textContent = dailyDate ? '· ' + dailyDate : '';
  if (!dailyBody) return;
  if (!dailyBoard.length) { dailyBody.innerHTML = '<div class="lbnote">Aucune manche jouée aujourd\'hui — à toi de commencer !</div>'; return; }
  const medal = ['🥇', '🥈', '🥉'];
  dailyBody.innerHTML = dailyBoard.map((e, i) => `<div class="dayrow"><span class="dn" data-n="${esc(e.name)}">${medal[i] || ('#' + (i + 1))} ${avatarHtml(e.name)}${esc(e.name)}</span><span title="manches">🎮${e.games | 0}</span><span title="victoires">🏆${e.wins | 0}</span><span title="éliminations">⚡${e.kills | 0}</span><span class="dp" title="points du jour">${e.pts | 0} pts</span></div>`).join('');
}
if (dailyBtn) dailyBtn.onclick = () => { togglePanel(dailyPanel); send({ t: 'dayreq' }); renderDaily(); };
if (dailyToggle) dailyToggle.onclick = () => send({ t: 'daytoggle' });

/* ---------- avatars de profil (emoji ou image, liés au pseudo) ---------- */
const AV_EMOJIS = ['🦊', '🐸', '🤖', '🐙', '🦄', '🐼', '🐝', '🦁', '🐧', '🐢', '🦖', '👻', '🐳', '🦉', '🐯', '🍄', '⚡', '🌟', '💀', '🎃'];
const AV_IMG_RE = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/;
const avatars = {};                       // pseudo -> emoji | data URL
let myAvatar = lireLS('pong-lan-avatar', '') || '';
const avBtn = document.getElementById('avBtn'), avPanel = document.getElementById('avPanel');
const avPrev = document.getElementById('avPrev'), avGrid = document.getElementById('avGrid');
const avFile = document.getElementById('avFile'), avClear = document.getElementById('avClear');

/* ---------- fiche joueur (22/12) : bouton 👤, ou clic sur un nom (classements, défi du jour, liste « Prêt ») ---------- */
const fichePanel = document.getElementById('fichePanel'), ficheBody = document.getElementById('ficheBody'), ficheRetour = document.getElementById('ficheRetour');
let ficheAvant = null, ficheNom = '';
function ouvrirFiche(nom) {
  if (!fichePanel || !nom) return;
  const ouvert = [...document.querySelectorAll('.settings:not(.hidden)')].find(p => p !== fichePanel && p !== chatPanel) || null;
  if (ouvert || fichePanel.classList.contains('hidden')) ficheAvant = ouvert;                       // d'un classement à la fiche : « ← » y ramène
  ficheNom = nom; closePanels();
  ficheBody.innerHTML = ficheHtml(nom, boards, gamesMeta, { esc, avatar: avatarHtml }); ficheBody.scrollTop = 0;
  ficheRetour.style.display = ficheAvant ? '' : 'none';
  fichePanel.classList.remove('hidden'); scrim.classList.remove('hidden');
}
if (ficheRetour) ficheRetour.onclick = () => { const p = ficheAvant; ficheAvant = null; closePanels(); if (p) { p.classList.remove('hidden'); scrim.classList.remove('hidden'); } };
const ficheBtn = document.getElementById('ficheBtn');
if (ficheBtn) ficheBtn.onclick = () => { if (myName) ouvrirFiche(myName); else { note('👤 Choisis d\'abord un pseudo : ta fiche est rangée dessous'); if (nameInput) nameInput.focus(); } };
document.addEventListener('click', e => {
  const el = e.target.closest ? e.target.closest('.lbn, .dn, .rdy[data-n]') : null; if (!el) return;
  const nom = el.getAttribute('data-n') || el.textContent.trim();                                    // les classements des jeux n'écrivent que le pseudo dans .lbn
  if (nom && Object.keys(boards).some(g => (boards[g] || []).some(x => x.name === nom))) ouvrirFiche(nom);
});

/* ---------- succès débloqués (23/12) : comparés d'une fin de manche à l'autre, annoncés une fois la carte de fin affichée ---------- */
const succesBox = document.getElementById('succesBox');
const succesRef = Object.create(null); let succesT = 0, finVueAt = -1e9, succesFile = [], succesEnCours = false;
function verifSucces() {                                    // appelée 0,9 s après le dernier classement reçu (il en arrive plusieurs à la fois)
  const frais = performance.now() - finVueAt < 45000;       // hors fin de manche (connexion, relecture de la sauvegarde) : on note sans rien annoncer
  const noms = roomPlayers.map(p => p.name).filter((n, i, t) => n && t.indexOf(n) === i);
  if (myName && noms.indexOf(myName) < 0) noms.push(myName);
  let autres = 0;
  noms.forEach(nom => {
    const avant = succesRef[nom], n = niveaux(nom, boards, gamesMeta); succesRef[nom] = n;
    if (!avant || !frais) return;
    const l = nouveaux(avant, n); if (!l.length || l.length > 8) return;
    if (nom === myName) { succesFile = succesFile.concat(l); montrerSucces(performance.now()); }
    else if (autres++ < 3) quandCarte(performance.now(), () => note('🏅 ' + nom + ' : ' + l.slice(0, 2).map(b => b.e + ' ' + b.n).join(', ') + (l.length > 2 ? '…' : '')));
  });
}
function quandCarte(t0, fn) {                              // pas pendant le ralenti ni la plus belle action : on attend la carte de fin (15 s au plus)
  if (document.body.classList.contains('fin') && !document.querySelector('.endscreen:not(.hidden) .efBtns') && performance.now() - t0 < 15000) setTimeout(() => quandCarte(t0, fn), 300); else fn();
}
function montrerSucces(t0) {
  if (succesEnCours || !succesFile.length || !succesBox) return;
  succesEnCours = true;
  quandCarte(t0, () => {
    const b = succesFile.shift(), reste = succesFile.length;
    succesBox.className = b.m; succesBox.innerHTML = '<span class="sbe">' + b.e + '</span><div><small>' + (b.secret ? '🤫 Succès secret débloqué' : 'Succès débloqué · ' + b.m) + (reste ? ' <em>+' + reste + '</em>' : '') + '</small><b>' + esc(b.n) + '</b><span>' + esc(b.d) + '</span></div>';
    void succesBox.offsetWidth; succesBox.classList.add('vu');
    setTimeout(() => { succesBox.classList.remove('vu'); setTimeout(() => { succesEnCours = false; montrerSucces(performance.now()); }, 350); }, succesFile.length > 2 ? 2200 : 3800);
  });
}
if (succesBox) succesBox.onclick = () => { if (myName) ouvrirFiche(myName); };

function avatarHtml(name, cls) {          // HTML sûr : l'image n'est acceptée qu'en base64 strict
  const a = name && avatars[name];
  if (!a) return '';
  if (a.slice(0, 11) === 'data:image/') return AV_IMG_RE.test(a) ? `<img class="${cls || 'av'}" src="${a}" alt="">` : '';
  return `<span class="${cls || 'av'} av-e">${esc(a)}</span>`;
}
window.__AV = n => avatarHtml(n);         // utilisé par les cartes HUD des 5 jeux
function avBig(a) { return a ? (a.slice(0, 11) === 'data:image/' ? (AV_IMG_RE.test(a) ? `<img src="${a}" alt="">` : '🙂') : esc(a)) : '🙂'; }
function renderAvatarUI() {
  if (avBtn) avBtn.innerHTML = avBig(myAvatar);
  if (avPrev) avPrev.innerHTML = avBig(myAvatar);
}
function setMyAvatar(a) {
  myAvatar = a || '';
  ecrireLS('pong-lan-avatar', myAvatar);
  if (myName) { if (myAvatar) avatars[myName] = myAvatar; else delete avatars[myName]; }
  send({ t: 'avatar', a: myAvatar });
  renderAvatarUI(); renderReady();
}
function avFromFile(file) {               // réduction 64×64 recadrée au centre → data URL légère
  const fr = new FileReader();
  fr.onload = () => {
    const img = new Image();
    img.onload = () => {
      const S = 64, cv = document.createElement('canvas'); cv.width = cv.height = S;
      const cx = cv.getContext('2d'), s = Math.min(img.width, img.height);
      cx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, S, S);
      let out = cv.toDataURL('image/webp', 0.75);
      if (out.slice(0, 15) !== 'data:image/webp') out = cv.toDataURL('image/jpeg', 0.75);   // vieux Safari
      if (out.length > 14000) out = cv.toDataURL('image/jpeg', 0.5);
      if (out.length > 19000) { note('Image trop lourde, essaie une photo plus simple'); return; }
      setMyAvatar(out);
      note('Avatar mis à jour');
    };
    img.onerror = () => note('Image illisible');
    img.src = fr.result;
  };
  fr.onerror = () => note('Lecture du fichier impossible');
  fr.readAsDataURL(file);
}
if (avGrid) avGrid.innerHTML = AV_EMOJIS.map(e => `<button data-a="${e}">${e}</button>`).join('');
if (avGrid) avGrid.querySelectorAll('button').forEach(b => b.onclick = () => setMyAvatar(b.dataset.a));
if (avBtn) avBtn.onclick = () => { renderAvatarUI(); togglePanel(avPanel); };
if (avFile) avFile.onchange = () => { const f = avFile.files && avFile.files[0]; if (f) avFromFile(f); avFile.value = ''; };
if (avClear) avClear.onclick = () => setMyAvatar('');

/* ---------- pseudo ---------- */
nameInput.value = myName;
nameInput.onchange = () => { myName = nameInput.value.trim().slice(0, 12); ecrireLS('pong-lan-name', myName); send({ t: 'name', name: myName }); };
nameInput.onkeydown = e => e.stopPropagation();   // saisie du pseudo : Espace/flèches ne doivent pas déclencher les raccourcis du jeu

/* ---------- menu de jeux ---------- */
// Vitrine de 6 cartes animées (public/vitrine.js) : créée au premier appel, puis seul l'état .on change
// à chaque message 'room' — les cartes ne sont reconstruites que si la liste des jeux change.
let vitrine = null;
function renderMenu() {
  if (!vitrine) vitrine = creerVitrine(gamemenu, { choisir: id => send({ t: 'pick', id }), sous: id => GAME_SUB[id] });
  vitrine.rendre(gamesMeta, activeId);
}

/* ---------- identité visuelle de la page selon le jeu actif ---------- */
const GAME_SUB = { pong: 'Duel de raquettes · quatre bornes', tron: 'Motos de lumière · quatre secteurs', tank: 'Combat blindé · quatre terrains', snake: 'Serpents gourmands · quatre saisons', bomb: 'Labyrinthe explosif · trois décors', sumo: 'Dohyō · pousse-les hors du cercle', foot: 'Stade de nuit · une cage chacun', patate: 'Refile-la avant le boum · trois lieux', micro: 'Petites voitures · douze circuits', golf: 'Trente-six trous · six mondes' };
const GAME_TITLE = { pong: 'PONG', tron: 'TRON', tank: 'TANKS', snake: 'SNAKE', bomb: 'BOMBERMAN', sumo: 'SUMO', foot: 'FOOT', patate: 'PATATE CHAUDE', micro: 'MICRO MACHINES', golf: 'MINI-GOLF' };
function setGameSkin(id) {
  const b = document.body;
  ['pong', 'tron', 'tank', 'bomb', 'snake', 'sumo', 'foot', 'patate', 'micro', 'golf'].forEach(g => b.classList.toggle('game-' + g, g === id));
  const sub = document.getElementById('sub'); if (sub && GAME_SUB[id]) sub.textContent = GAME_SUB[id];
  const lg = document.querySelector('.logo'); if (lg && GAME_TITLE[id]) lg.textContent = GAME_TITLE[id];   // l'en-tête porte le titre du jeu actif
}

/* ---------- chargement dynamique du module de jeu actif ---------- */
async function loadModule(id) {
  sideJeu = SIDE_JEU[id] || 0; layoutArena();     // largeur des colonnes : elle dépend du jeu affiché
  if (modId === id || loadingId === id) return;
  loadingId = id; setGameSkin(id);
  xfadeShow(GAME_TITLE[id] || '', false);          // fondu plein écran + balayage aux couleurs du nouveau jeu
  if (mod && mod.teardown) { try { mod.teardown(); } catch {} }
  // la fin de manche reste en plein écran (ecran-fin.js) : un changement de jeu depuis l'écran de fin ne doit pas
  // laisser le jeu suivant en mise en page « en jeu » (chaque client ne bascule body.playing que sur un CHANGEMENT d'état)
  document.body.classList.remove('playing'); document.body.classList.remove('fin');
  mod = null; modId = null; modReady = false;
  document.querySelectorAll('.game-root').forEach(r => r.classList.add('hidden'));
  const rootEl = document.getElementById(id + '-root');
  if (rootEl) rootEl.classList.remove('hidden');
  try {
    const m = await import(`./games/${id}/client.js`);
    if (loadingId !== id) return;                 // un chargement plus récent a pris le relais
    mod = m.default;
    mod.init({ root: rootEl || document.body, send: gameSend, a11y, togglePanel, closePanels: closeGamePanels });
    joystickPour(id, mod.joy, mod.joyAna);                    // table de boutons du jeu (Pong fournit sa propre projection)
    modId = id; modReady = true; loadingId = null;
    if (mod.onA11y) mod.onA11y();
    const p = pend[id];                           // vider le tampon de ce jeu
    if (p) { p.msgs.forEach(x => mod.onMessage && mod.onMessage(x)); if (p.lb && mod.onLb) mod.onLb(p.lb); if (p.state && mod.onState) mod.onState(p.state); delete pend[id]; }
    xfadeHide();                                  // révèle le nouveau jeu
  } catch (e) { loadingId = null; xfadeHide(); silence(); msgTxt.textContent = 'Jeu « ' + id + ' » indisponible'; }   // silence : le morceau du jeu quitté ne boucle pas sous l'erreur
}

/* ---------- transitions thématiques (changement de jeu ET changement de manche) ---------- */
const xfadeEl = document.getElementById('xfade');
let sweepT = 0;
// La classe `on` pilote l'animation du balayage : hors transition elle reste en pause (perf mobile).
function xfadeShow(label, quick) {
  if (!xfadeEl) return;
  clearTimeout(sweepT);
  xfadeEl.textContent = label || '';
  if (quick) xfadeEl.classList.add('quick'); else xfadeEl.classList.remove('quick');
  xfadeEl.classList.add('on');
  xfadeEl.style.opacity = '1';
}
function xfadeHide() {
  if (!xfadeEl) return;
  xfadeEl.style.opacity = '0';
  clearTimeout(sweepT);
  sweepT = setTimeout(() => { xfadeEl.classList.remove('on'); xfadeEl.classList.remove('quick'); xfadeEl.textContent = ''; }, 320);
}
// Balayage court par-dessus le plateau (nouvelle manche) : le fond reste transparent, seule la bande passe.
function themedSweep(label) {
  if (!xfadeEl || a11y.reduceFx) return;
  xfadeShow(label, true);
  sweepT = setTimeout(xfadeHide, 340);
}

/* ---------- célébrations de victoire : une identité par jeu (overlay global, zéro dépendance) ---------- */
const confettiCv = document.getElementById('confetti');
let confettiRaf = 0;
const lastGs = {};                 // g -> dernier gameState vu (pour ne déclencher qu'une fois)
const stateCache = {};             // g -> dernier état COMPLET reconstitué (le hub n'envoie que les clés modifiées)
// mode = trajectoire (chute / envol / explosion) · shape = forme dessinée · cols = palette du jeu
const CELEB = {
  pong:  { n: 150, mode: 'fall',  shape: 'rect',   glow: 1, cols: ['#ff5db4', '#5db4ff', '#ffffff', '#ffd36e'] },              // néon arcade
  tron:  { n: 170, mode: 'fall',  shape: 'streak', glow: 1, cols: ['#1fe0ff', '#ff9b2f', '#ffffff', '#7ce8ff'] },              // pluie de pixels néon
  tank:  { n: 130, mode: 'burst', shape: 'spark',  glow: 0, cols: ['#e0a92e', '#fff1c4', '#d6b878', '#ff8a3d'] },              // feu d'artifice dans le désert
  snake: { n: 96,  mode: 'rise',  shape: 'petal',  glow: 0, cols: ['#8fe06a', '#e268b0', '#ffd36e', '#ffffff'] },              // envolée de papillons et de pétales
  bomb:  { n: 150, mode: 'fall',  shape: 'dot',    glow: 0, cols: ['#ff5a4e', '#ffd24a', '#4ad6ff', '#7bff7b', '#ff9be0'] },   // gros confettis cartoon
  sumo:  { n: 110, mode: 'fall',  shape: 'petal',  glow: 0, cols: ['#f7b8c8', '#ffd9e2', '#ffffff', '#e0452f'] },              // pétales de sakura sur le dohyō
  foot:  { n: 160, mode: 'burst', shape: 'rect',   glow: 0, cols: ['#ffffff', '#ffc24a', '#2fbf5a', '#e8413a'] },              // serpentins et papiers de tribune
  patate: { n: 130, mode: 'burst', shape: 'dot',  glow: 0, cols: ['#e8b04a', '#d8483a', '#ffffff', '#f6dc9a'] },              // éclats de purée et confettis de pique-nique
  micro: { n: 150, mode: 'fall',  shape: 'rect',  glow: 0, cols: ['#111111', '#ffffff', '#ffd23a', '#e8322a', '#2f7ff0'] },   // drapeau à damier et couleurs de jouets
  golf:  { n: 140, mode: 'fall',  shape: 'dot',   glow: 0, cols: ['#ffffff', '#8be04e', '#ffcf3f', '#ff5d5d', '#5ad1ff'] },   // petites balles de toutes les couleurs
};
function fireConfetti(gid) {
  if (!confettiCv || a11y.reduceFx) return;                       // respecte « réduire les effets »
  const cfg = CELEB[gid || activeId] || CELEB.pong;
  const dpr = window.devicePixelRatio || 1, W = innerWidth, H = innerHeight;
  confettiCv.width = Math.round(W * dpr); confettiCv.height = Math.round(H * dpr);
  confettiCv.style.width = W + 'px'; confettiCv.style.height = H + 'px'; confettiCv.style.display = 'block';
  const cx = confettiCv.getContext('2d');
  const parts = [], N = Math.round(cfg.n * (W < 520 ? 0.6 : 1));  // mobile : moins de particules
  for (let i = 0; i < N; i++) {
    const c = cfg.cols[(Math.random() * cfg.cols.length) | 0], ph = Math.random() * 6.28;
    if (cfg.mode === 'burst') {                                   // gerbe depuis le centre
      const a = Math.random() * 6.2832, sp = 2 + Math.random() * 7;
      parts.push({ x: W / 2, y: H * 0.42, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.5, g: 0.11, r: 2 + Math.random() * 3, rot: a, vr: 0, c, life: 1, ph });
    } else if (cfg.mode === 'rise') {                             // envol depuis le bas
      parts.push({ x: W * Math.random(), y: H + 20 + Math.random() * H * 0.5, vx: (Math.random() * 2 - 1) * 0.5, vy: -(0.8 + Math.random() * 1.6), g: 0, r: 3 + Math.random() * 4, rot: ph, vr: (Math.random() * 2 - 1) * 0.06, c, life: 1, ph });
    } else {                                                      // chute classique
      parts.push({ x: W * (0.1 + Math.random() * 0.8), y: -20 - Math.random() * H * 0.45, vx: (Math.random() * 2 - 1) * 3, vy: 2 + Math.random() * 4, g: 0.08, r: 3 + Math.random() * 4, rot: ph, vr: (Math.random() * 2 - 1) * 0.3, c, life: 1, ph });
    }
  }
  const t0 = performance.now();
  cancelAnimationFrame(confettiRaf);
  const step = () => {
    const age = performance.now() - t0;
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H);
    cx.shadowBlur = 0;
    if (cfg.glow) { cx.shadowColor = 'rgba(255,255,255,.55)'; cx.shadowBlur = 8; }
    let alive = 0;
    for (const p of parts) {
      p.vy += p.g; p.vx *= 0.995;
      if (cfg.mode === 'rise') p.x += Math.sin(age / 520 + p.ph) * 0.9;        // dérive sinusoïdale : vol de papillon
      p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      if (age > (cfg.mode === 'rise' ? 1600 : 2200)) p.life -= 0.035;
      if (p.life <= 0 || p.y > H + 40 || p.y < -H * 0.6) continue;
      alive++;
      cx.save(); cx.globalAlpha = Math.max(0, p.life); cx.translate(p.x, p.y); cx.rotate(p.rot); cx.fillStyle = p.c;
      if (cfg.shape === 'dot') { cx.beginPath(); cx.arc(0, 0, p.r, 0, 6.2832); cx.fill(); }
      else if (cfg.shape === 'streak') cx.fillRect(-p.r * 0.28, -p.r * 2.2, p.r * 0.56, p.r * 4.4);
      else if (cfg.shape === 'spark') { cx.fillRect(-p.r * 0.35, -p.r * 1.6, p.r * 0.7, p.r * 3.2); cx.globalAlpha = Math.max(0, p.life) * 0.45; cx.beginPath(); cx.arc(0, 0, p.r * 1.5, 0, 6.2832); cx.fill(); }
      else if (cfg.shape === 'petal') { cx.scale(1.4, 0.7); cx.beginPath(); cx.arc(0, 0, p.r, 0, 6.2832); cx.fill(); }   // scale plutôt que ellipse() : compatible vieux Safari
      else cx.fillRect(-p.r, -p.r * 0.5, p.r * 2, p.r);
      cx.restore();
    }
    if (alive > 0 && age < 4500) confettiRaf = requestAnimationFrame(step);
    else { cx.shadowBlur = 0; cx.clearRect(0, 0, W, H); confettiCv.style.display = 'none'; }
  };
  confettiRaf = requestAnimationFrame(step);
}

/* ---------- réseau ---------- */
function send(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); }
function gameSend(m) { send({ t: 'g', m }); }     // messages destinés au jeu actif
function setStatus(txt, cls) { msgTxt.innerHTML = txt; statusDot.className = cls || ''; }

/* Onglet CACHÉ hors partie : on coupe la connexion au bout d'une minute et on la rouvre au retour.
   Le plan gratuit de Render est limité à 5 Go/mois (réponses WebSocket comprises, services éteints au-delà) :
   un onglet oublié ne doit plus rien consommer. En partie, on ne coupe jamais — un joueur qui bascule d'appli
   une seconde garde sa place ; on revérifie simplement une minute plus tard. Le game master est rendu à la
   reconnexion (clé admin, cf. hub.js · hostId). */
let enVeille = false, veilleT = 0;
const VEILLE_MS = 60000;
function armerVeille() {
  clearTimeout(veilleT);
  veilleT = setTimeout(() => {
    if (!document.hidden) return;
    if (document.body.classList.contains('playing') && !document.body.classList.contains('fin')) { armerVeille(); return; }   // fin plein écran = hors partie (sinon l'absent bloquait la relance des autres)
    enVeille = true;
    if (ws) { try { ws.close(); } catch (e) {} }
  }, VEILLE_MS);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { armerVeille(); return; }
  clearTimeout(veilleT);
  if (enVeille) { enVeille = false; connect(); }
});

/* Coupure visible EN PARTIE (22/12). Le statut de l'en-tête est masqué pendant une manche : un joueur expulsé, banni ou qui
   perdait le réseau voyait un plateau figé, sans explication ni moyen de revenir. Voile plein écran avec un message et,
   quand le retour dépend de lui, un bouton. Jamais de focus automatique sur ce bouton : Espace est souvent tenu (tir, turbo). */
const coupureBox = document.getElementById('coupureBox'), coupureTitre = document.getElementById('coupureTitre');
const coupureTxt = document.getElementById('coupureTxt'), coupureBtn = document.getElementById('coupureBtn');
function montrerCoupure(titre, txt, bouton) {
  if (!coupureBox) return;
  coupureTitre.textContent = titre; coupureTxt.textContent = txt;
  coupureBtn.style.display = bouton ? '' : 'none'; coupureBtn.textContent = bouton || '';
  coupureBox.classList.remove('hidden');
}
function cacherCoupure() { if (coupureBox) coupureBox.classList.add('hidden'); }
if (coupureBtn) coupureBtn.onclick = () => { coupure = ''; coupureBtn.style.display = 'none'; coupureTxt.textContent = 'Connexion…'; connect(); };
// Coupure durable (expulsé, banni, repris ailleurs) : on ferme le jeu en cours — plateau figé et bruit de moteur compris. La
// reconnexion le recharge (message « hello »).
function fermerJeu() {
  if (mod && mod.teardown) { try { mod.teardown(); } catch (e) {} }
  mod = null; modId = null; modReady = false; loadingId = null;
  document.body.classList.remove('playing'); document.body.classList.remove('fin'); document.body.classList.remove('paused');
  document.querySelectorAll('.game-root').forEach(r => r.classList.add('hidden'));
  silence();
}

let coupure = '', exclusMin = 0;                                            // raison d'une fermeture annoncée par le hub ('remplace' | 'plein' | 'exclu')
let reconnT = 0;
function connect() {
  clearTimeout(reconnT);
  setStatus('Connexion…', '');
  const wsProto = location.protocol === 'https:' ? 'wss:' : 'ws:';   // wss en ligne (HTTPS Render), ws en LAN local
  // v=2 : ce client sait lire les suites de tableaux (3e élément de `pd`, plus bas) ; d : numéro d'appareil
  const q = ['v=2'].concat(monAppareil ? ['d=' + monAppareil] : [], you.token ? ['t=' + encodeURIComponent(you.token)] : []);
  // Chaque gestionnaire ne sert que SA connexion. Au retour de veille, l'ancienne peut se fermer bien après l'ouverture de la
  // nouvelle : son « remplacé » marquait alors la page comme reprise ailleurs, et la coupure suivante n'était jamais rétablie.
  const moi = ws = new WebSocket(wsProto + '//' + location.host + '/?' + q.join('&'));
  ws.onopen = () => { if (ws !== moi) { try { moi.close(); } catch (e) {} return; } if (adminKey) { send({ t: 'auth', key: adminKey }); if (lireLS('pong-lan-triche', '') === '1') send({ t: 'triche', on: true }); } if (myName) send({ t: 'name', name: myName }); if (myAvatar) send({ t: 'avatar', a: myAvatar }); startPing(); };
  ws.onmessage = e => {
    if (ws !== moi) return;
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.t === 'hello') {
      you = { id: m.you.id, name: m.you.name, token: m.you.token };
      if (m.you.token) garderJeton(m.you.token);
      cacherCoupure();
      gamesMeta = m.games || []; activeId = m.active;
      statusDot.className = 'ok'; renderMenu(); loadModule(activeId);
    } else if (m.t === 'room') {
      activeId = m.active; renderMenu(); loadModule(activeId);
      const ps = m.players || [];
      roomPlayers = ps; roomHost = m.host || null; marquerAbsents();
      document.body.classList.toggle('not-gm', !!you.id && !!roomHost && roomHost !== you.id);   // grise les réglages réservés au game master
      dailyOn = !!m.daily; renderDaily(); recevoirRegles(m.regles);
      const me = ps.find(p => p.id === you.id);
      const human = ps.filter(p => p.role !== 'spectator').length;
      const specs = ps.filter(p => p.role === 'spectator').length;
      const jeSuisGm = !!you.id && roomHost === you.id;
      setStatus(`${me && me.role === 'spectator' ? 'Spectateur · ' : ''}${human} connecté${human > 1 ? 's' : ''}${specs ? ' · 👁 ' + specs : ''}${jeSuisGm ? ' · 👑 game master' : ''}`, 'ok');
      renderReady();
    } else if (m.t === 'g') {
      if (m.m && m.m.t === 'welcome' && typeof m.m.seat === 'number') monSiege = m.m.seat;   // siège dans le jeu actif (-1 = spectateur)
      const g = m.g || activeId;
      if (modReady && modId === g) { if (mod.onMessage) mod.onMessage(m.m); } else pfor(g).msgs.push(m.m);
    } else if (m.t === 'lb') {
      boards[m.g] = m.board || [];                  // mémorise pour le classement global cross-jeux
      clearTimeout(succesT); succesT = setTimeout(verifSucces, 900);
      if (modReady && modId === m.g) { if (mod.onLb) mod.onLb({ board: m.board || [], history: m.history || [] }); } else pfor(m.g).lb = { board: m.board || [], history: m.history || [] };
    } else if (m.t === 'absent') {
      etatAbsent = m.etat | 0; absentFin = etatAbsent === 1 && m.dans ? performance.now() + m.dans * 1000 : 0; renderAbsent();
    } else if (m.t === 'pronos') {
      recevoirPronos(m);
    } else if (m.t === 'emote') {
      showEmote(m.name, m.e);
    } else if (m.t === 'png') {
      const rtt = Math.max(0, Math.round(performance.now() - m.ts)); if (pingTxt) pingTxt.textContent = ' · ⚡ ' + rtt + ' ms';
      window.__rtt = rtt;                             // lu par la prédiction locale de Pong (délai avant recalage)
    } else if (m.t === 'tour') {
      if (m.done) { tourState = null; renderTour(); showPodium(m.scores); }
      else if (m.on) { const was = tourState && tourState.on; tourState = m; tourFin = m.dans ? performance.now() + m.dans * 1000 : 0; renderTour(); renderReady(); if (!was) note('🏆 Tournoi lancé — que le meilleur gagne !'); }
      else { if (tourState) note('🏆 Tournoi annulé'); tourState = null; renderTour(); }
    } else if (m.t === 'denied') {
      if (!window.__lastDN || performance.now() - window.__lastDN > 1500) { window.__lastDN = performance.now(); note(m.why === 'spec' ? '👁 Réservé aux joueurs — tu es spectateur' : m.why === 'gm' ? '👑 Seul le game master peut arrêter la partie' : m.why === 'pause1' ? '⏸ Une seule pause par manche' : m.why === 'reprise' ? '⏸ Seul celui qui a mis la pause (ou le game master) peut reprendre' : '👑 Réservé au game master'); }
    } else if (m.t === 'gm') {
      // Réponse du hub à la clé admin. Avant, un échec ne disait rien : on croyait à un bug du site.
      if (m.ok) note('👑 Game master activé');
      else if (m.why === 'nokey') note('👑 Clé refusée : ADMIN_KEY n\'est pas configurée sur le serveur');
      else note('👑 Clé admin invalide');
    } else if (m.t === 'triche') {
      window.__TRICHE = !!m.on;                                       // lu par les jeux (Micro, Sumo, Pong : Espace tenu)
      const tb = document.getElementById('setTriche'); if (tb) tb.checked = !!m.on;
      note(m.on ? '🎭 Mode triche activé' : '🎭 Mode triche désactivé');
    } else if (m.t === 'note') {
      if (typeof m.m === 'string') note(m.m.slice(0, 160));          // message d'information émis par le hub
    } else if (m.t === 'daily') {
      dailyBoard = m.board || []; dailyDate = m.day || ''; renderDaily();
    } else if (m.t === 'chat') {
      pushChat(m);
    } else if (m.t === 'chatlog') {
      if (chatLogEl) chatLogEl.innerHTML = '';                       // (re)connexion : on repart de l'historique du hub, sans doublon
      (m.log || []).forEach(r => pushChat(r, true));
    } else if (m.t === 'av') {
      if (m.name) {
        if (m.a) avatars[m.name] = m.a; else delete avatars[m.name];
        renderReady();
        if (globalPanel && !globalPanel.classList.contains('hidden')) renderGlobal();
      }
    } else if (m.t === 'notready') {
      // « Rejouer » compte comme « Prêt » : on dit QUI la salle attend (pseudos assainis par le hub, affichés en texte)
      const w = Array.isArray(m.wait) ? m.wait.filter(x => typeof x === 'string').slice(0, 6).map(x => x.slice(0, 12)) : [];
      if (!window.__lastNR || performance.now() - window.__lastNR > 1500) { window.__lastNR = performance.now(); note(w.length ? '⏳ On attend ' + w.join(', ') : '⏳ En attente que tous les joueurs soient prêts'); } // anti-spam (Espace en auto-répétition)
    } else if (m.t === 'remplace') {
      coupure = 'remplace';                                  // ce joueur a été repris par un autre onglet : ne pas se reconnecter (sinon ping-pong)
    } else if (m.t === 'plein') {
      coupure = 'plein';
    } else if (m.t === 'exclu') {
      coupure = 'exclu'; exclusMin = +m.min || 0;            // expulsé (0) ou banni (min) par le game master : pas de reconnexion automatique
    } else if (m.t === 'reprise') {
      const ov = document.getElementById('repriseOverlay');  // reprise après une pause : 3, 2, 1
      if (ov) { const n = m.n | 0; ov.textContent = n > 0 ? String(n) : ''; ov.classList.toggle('on', n > 0); }
    } else if (m.t === 'state') {
      // Le hub omet les clés inchangées depuis la diffusion précédente : on les reprend de l'état
      // précédent de CE jeu. Nouvel objet à chaque fois — les instantanés déjà empilés dans le
      // tampon d'interpolation des jeux ne doivent jamais être modifiés après coup.
      // `g` ne voyage que dans les instantanés complets ; un delta appartient au jeu actif (annoncé par `room`).
      const g = m.g || activeId; const part = { ...m }; delete part.t; delete part.g;
      const prevS = stateCache[g];
      const s = prevS ? Object.assign({}, prevS, part) : part;
      s.fx = part.fx || [];                                   // fx absent = aucun effet (le reprendre de l'état précédent le rejouerait)
      // `pd` = delta par joueur : [index, {champs modifiés}]. On reconstruit un tableau players COMPLET,
      // en créant de NOUVEAUX objets pour les joueurs modifiés — les instantanés déjà empilés dans les
      // tampons d'interpolation des jeux gardent ainsi leurs valeurs d'origine.
      if (part.pd && prevS && Array.isArray(prevS.players)) {
        const arr = prevS.players.slice();
        for (const d of part.pd) {
          const i = d[0]; if (!(i >= 0 && i < arr.length)) continue;
          const av = arr[i], o = Object.assign({}, av, d[1]);
          // suites : { champ: [longueur gardée, éléments ajoutés] } — la traînée de Tron ne voyage plus en entier à chaque pas
          if (d[2]) for (const f in d[2]) o[f] = (av[f] || []).slice(0, d[2][f][0]).concat(d[2][f][1]);
          arr[i] = o;
        }
        s.players = arr;
      }
      delete s.pd;                                            // les modules de jeu ne voient jamais le delta
      stateCache[g] = s;
      const prevGs = lastGs[g];
      if (s.gs === 'over' && typeof s.winner === 'number' && s.winner >= 0 && lastGs[g] !== 'over') fireConfetti(g);  // 🎉 victoire (pas une égalité), célébration à l'identité du jeu
      if (s.gs === 'over' && prevGs !== 'over') finVueAt = performance.now();
      lastGs[g] = s.gs;
      if (g === activeId && prevGs !== s.gs) {
        marquerAbsents(); majTourDans();
        renderReady();                                       // gs du jeu actif changé : montre/cache la barre « Prêt »
        if (s.gs === 'countdown') themedSweep(GAME_TITLE[g] || '');   // nouvelle manche : balayage aux couleurs du jeu
      }
      if (modId !== g) loadModule(g);
      if (modReady && modId === g) { if (mod.onState) mod.onState(s); } else pfor(g).state = s;
      if (g === activeId) ANNONCE.maj(s, g);                  // règle surprise : annonce au décompte, pastille en jeu
      majHorsJeu();                                           // après onState : le jeu vient de mettre ses cartes à jour
    }
  };
  ws.onclose = () => {
    if (ws !== moi) return;
    if (coupure === 'remplace') {                            // repris par un autre onglet : on n'y revient que sur demande
      setStatus('Ouvert dans un autre onglet', 'off'); fermerJeu();
      montrerCoupure('Ouvert dans un autre onglet', 'Tu joues maintenant dans l\'autre onglet.', 'Reprendre ici');
      return;
    }
    if (coupure === 'plein') {
      coupure = ''; setStatus('Salle pleine — nouvel essai dans 30 s', 'off'); reconnT = setTimeout(connect, 30000);
      if (document.body.classList.contains('playing')) montrerCoupure('Salle pleine', 'Nouvel essai automatique dans 30 secondes.', '');
      return;
    }
    if (coupure === 'exclu') {                               // exclu : on ne revient que sur demande, une fois l'exclusion finie
      const duree = exclusMin >= 60 ? '1 heure' : exclusMin + ' minute' + (exclusMin > 1 ? 's' : '');
      setStatus(exclusMin ? 'Banni par le game master' : 'Expulsé par le game master', 'off'); fermerJeu();
      if (exclusMin) montrerCoupure('⛔ Banni par le game master', 'Tu pourras revenir dans ' + duree + '.', 'Réessayer');
      else montrerCoupure('👢 Expulsé par le game master', 'Tu peux revenir tout de suite.', 'Revenir');
      return;
    }
    if (enVeille) { setStatus('En veille — revenez sur l\'onglet pour reprendre', 'off'); return; }   // coupure voulue : pas de reconnexion
    setStatus('Déconnecté — reconnexion…', 'off'); reconnT = setTimeout(connect, 1000);
    if (document.body.classList.contains('playing')) montrerCoupure('Connexion perdue', 'Reconnexion automatique en cours…', '');
  };
}

applyA11y();
renderAvatarUI();
renderDaily();
connect();
