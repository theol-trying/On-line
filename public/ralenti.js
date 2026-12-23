// RALENTI du moment décisif — brique visuelle PARTAGÉE (les 7 clients de jeu l'importent).
// Canvas pur, zéro dépendance, compatible iOS 15 : pas de ?. ?? Object.hasOwn, pas de roundRect/ctx.filter/
// createConicGradient/letterSpacing/OffscreenCanvas. Le client garde le tampon des derniers snapshots réseau ;
// à la fin de manche il rejoue les `windowMs` précédant la fin, à vitesse `slow`, avec des bandes « cinéma ».
//
// API
//   const RL = createRalenti({ keepMs: 3000, windowMs: 1400, slow: 0.4 });
//   RL.push(snap, now)     copie légère JSON du snapshot (sans `fx`), bornée à keepMs. Un changement de
//                          `snap.round` vide seul le tampon (nouvelle manche). Coût : un JSON.stringify.
//   RL.start(now)          lance le rejeu des windowMs précédant le dernier snapshot. Renvoie false (et ne
//                          fait rien) s'il y a moins de 0,5 s de tampon, si un rejeu est en cours ou déjà joué
//                          pour cette manche. Durée réelle ≈ windowMs / slow, plafonnée à 3,5 s.
//                          Le client NE l'appelle PAS sous A.reduceFx.
//   RL.active(now)         true tant que le rejeu tourne (faux après la fin ou après skip()).
//   RL.frame(now)          { a, b, u, ta, tb } : les deux snapshots qui encadrent l'instant rejoué + la fraction
//                          u ∈ [0,1] pour interpoler (ta/tb = leur horodatage d'arrivée).
//                          null hors rejeu. Les snapshots sont parsés à la demande puis gardés en cache :
//                          NE PAS les modifier.
//   RL.progress(now)       0..1 (avancement du rejeu), 1 hors rejeu.
//   RL.skip()              arrête TOUT (nouvelle manche, « réduire les effets » activé).
//   RL.passer()            passe la séquence en cours seulement (Espace / clic / tap) : le ralenti final laisse alors la place à
//                          la plus belle action. Renvoie true s'il reste quelque chose à voir.
//   RL.clear()             vide tout (à appeler au retour au lobby / nouvelle partie si pas de `round`).
//   RL.drawOverlay(ctx, W, H, now, A)   bandes cinéma haut/bas, « ⟲ RALENTI », barre de progression, aide
//                          « Espace / toucher : passer ». À dessiner EN DERNIER, dans le repère monde (W×H).
//   RL.slow                vitesse du rejeu à cet instant (ex. 0.4) : le client peut s'en servir pour ralentir ses
//                          particules pendant le rejeu.
//
// LA PLUS BELLE ACTION (23/12) — rejouée après le ralenti final, sans rien demander de plus au client :
//   const J = creerJournal({ ralenti: RL });       chaque J.moment(…, poids) est proposé ici ; le plus lourd de la manche
//                          (le premier à égalité, comme « ⭐ Meilleure action » de la carte de fin) garde sa séquence : les
//                          instantanés de ~1,6 s avant à ~0,7 s après. Un bilan (« a gagné sans perdre une vie ») ne se rejoue
//                          pas : J.moment(…, poids, true).
//   Enchaînement : ralenti final → fondu → plus belle action (vitesse presque normale, ralentie au moment fort) → carte de fin.
//   RL.active() reste vrai du début à la fin. Si la plus belle action EST le dernier coup, une seule séquence, titrée comme telle.
//   RL.start(now, { final: false })   seulement la plus belle action (fin de manche sans coup décisif : Micro Machines).
//   RL.frame(now).debut    vrai sur la première image de chaque séquence : le client y remet à zéro ce qu'il accumule (traînées…).
//   RL.vedette(now)        siège du joueur mis en avant (-1 sinon) → dessinerVedette(ctx, x, y, r, now, couleur) au-dessus de sa pièce.
//   opts.nom(siège), opts.couleur(siège)   pour le titre (défaut : pseudo du snapshot, blanc).
//
// Intégration type (client de jeu) :
//   const RL = createRalenti();
//   onState(m) { RL.push(m, performance.now());               // à chaque snapshot, avant toute autre chose
//                if (m.gs === 'over' && prevGs !== 'over' && !A.reduceFx && RL.start(performance.now())) pendingEnd = m;
//                else if (m.gs === 'over') showEndscreen(m); ... }
//   draw() { const f = RL.frame(now);                          // rejeu : on dessine a/b interpolés, sans
//            if (f) { drawWorld(lerp(f.a, f.b, f.u)); RL.drawOverlay(ctx, W, H, now, A); return; }
//            if (pendingEnd && !RL.active(now)) { showEndscreen(pendingEnd); pendingEnd = null; } ... }
//   keydown Espace / pointerdown : if (RL.active(performance.now())) { RL.passer(); }
//   Pendant le rejeu : ne PAS rejouer m.fx (sons, particules) et différer la carte DOM de fin.
import { readable } from './exploits.js';

const AVANT = 1600, APRES = 700, POIDS_MIN = 3;     // plus belle action : ms gardées avant / après le moment fort ; en dessous de ce poids, rien à montrer

export function createRalenti(opts) {
  const o = opts || {};
  const keepMs = Math.max(o.keepMs > 0 ? o.keepMs : 3000, AVANT + APRES + 200);
  const windowMs = o.windowMs > 0 ? o.windowMs : 1400;
  const slow = o.slow > 0 && o.slow <= 1 ? o.slow : 0.4;
  const MAX_DUR = 3500, MIN_SPAN = 500;          // plafond de durée réelle ; tampon minimal (ms) pour qu'un rejeu ait du sens
  let buf = [];                                  // { t, j (JSON), s (snapshot parsé, paresseux) }
  let lastRef = null, lastRound;                 // même objet poussé deux fois → ignoré ; changement de manche → purge
  let best = null;                               // plus belle action : { t, seat, txt, poids, clip (instantanés gardés) }
  let rep = null, t0 = 0, dur = 0, j = 0, used = false, neuf = false;
  let tPasse = -1e9;
  let parts = [], etoile = false, reste = false; // tranches { g0, g1, v } rejouées ; séquence titrée « plus belle action » ; plus belle action encore à jouer

  function parsed(e) { if (!e.s) e.s = JSON.parse(e.j); return e.s; }
  const fin = () => (buf.length ? buf[buf.length - 1].t : 0);
  function decouper(t) { const c = buf.filter(e => e.t >= t - AVANT && e.t <= t + APRES); return c.length > 2 && c[c.length - 1].t - c[0].t >= MIN_SPAN ? c : null; }

  function push(snap, now) {
    if (!snap || snap === lastRef) return;
    lastRef = snap;
    if (typeof snap.round === 'number') {
      if (lastRound !== undefined && snap.round !== lastRound) clear();     // nouvelle manche : plus rien à rejouer
      lastRound = snap.round;
    }
    const c = {};
    for (const k in snap) if (k !== 'fx') c[k] = snap[k];                   // les événements (sons, fx) ne se rejouent pas
    let js;
    try { js = JSON.stringify(c); } catch (e) { return; }
    buf.push({ t: now, j: js, s: null });
    if (best && !best.clip && now - best.t >= APRES) { best.clip = decouper(best.t); if (!best.clip) best = null; }
    while (buf.length && now - buf[0].t > keepMs) buf.shift();
  }
  function moment(seat, txt, poids) {              // appelé par le journal (finpartie.js) : le plus lourd gagne, le premier à égalité
    if (!buf.length || !(poids >= POIDS_MIN) || (best && poids <= best.poids)) return;
    if (used && (!rep || etoile || dur === 0)) return;
    best = { t: fin(), seat: seat, txt: '' + txt, poids: poids, clip: null };
    if (used) { etoile = true; reste = false; }     // annoncé juste après start(), sur l'état de fin (Snake, Bomberman) : le dernier coup est donc le plus beau
  }

  function clear() { buf = []; lastRef = null; rep = null; best = null; used = false; reste = false; j = 0; }

  function lancer(clip, tranches, now, titre) {
    rep = clip; parts = tranches; etoile = titre; t0 = now; j = 0; neuf = true;
    dur = 0; for (const p of parts) { p.d = Math.max(0, p.g1 - p.g0) / p.v; dur += p.d; }
  }
  function lancerBelle(now) {                      // presque à vitesse normale, au ralenti autour du moment fort
    const c = best.clip, a = c[0].t, z = c[c.length - 1].t, m = best.t, l0 = Math.max(a, Math.min(z, m - 480)), l1 = Math.min(z, m + 260);
    reste = false;
    lancer(c, [{ g0: a, g1: l0, v: 0.85 }, { g0: l0, g1: l1, v: 0.34 }, { g0: l1, g1: z, v: 0.7 }], now, true);
  }

  function start(now, opt) {
    if (used || rep || buf.length < 2) return false;
    const tEnd = fin(), final = !(opt && opt.final === false);
    if (best && !best.clip) best.clip = decouper(best.t);
    if (best && !best.clip) best = null;
    if (!final) {
      if (!best) return false;
      used = true; lancerBelle(now); return true;
    }
    const meme = !!best && best.t > tEnd - windowMs;                         // le dernier coup EST la plus belle action : une seule séquence
    const tFrom = Math.max(buf[0].t, Math.min(tEnd - windowMs, meme ? best.t - 800 : 1e15));
    if (tEnd - tFrom < MIN_SPAN) return false;
    let i0 = 0;                                  // dernier snapshot à t <= tFrom : point de départ de l'interpolation
    for (let i = 0; i < buf.length; i++) { if (buf[i].t <= tFrom) i0 = i; else break; }
    used = true; reste = !!best && !meme;
    lancer(buf.slice(i0), [{ g0: tFrom, g1: tEnd, v: Math.max(slow, (tEnd - tFrom) / MAX_DUR) }], now, meme);   // copie de références : les push suivants n'affectent plus le rejeu
    return true;
  }

  function active(now) {
    if (!rep) return false;
    if (now - t0 < dur) return true;
    if (reste) { lancerBelle(now); return true; }
    return false;
  }
  function progress(now) { return active(now) ? Math.max(0, Math.min(1, (now - t0) / dur)) : 1; }
  function skip() { reste = false; if (rep) dur = 0; }
  // Un appui = UNE séquence : la répétition d'une touche tenue ne compte pas, ni le clic qui suit le même appui (pointerdown puis click).
  function passer() {
    const now = performance.now(), e = typeof window !== 'undefined' ? window.event : null;
    if (!rep || (e && e.repeat) || now - tPasse < 600) return reste;
    tPasse = now; dur = 0;
    return reste;
  }
  function vedette(now) { return etoile && best && active(now) ? best.seat : -1; }

  function tranche(now) { let r = Math.max(0, now - t0); for (let i = 0; i < parts.length; i++) { if (r < parts[i].d || i === parts.length - 1) return { p: parts[i], r: r }; r -= parts[i].d; } return null; }
  function frame(now) {
    if (!active(now)) return null;
    const q = tranche(now), g = Math.min(q.p.g1, q.p.g0 + q.r * q.p.v), debut = neuf;   // g : instant de jeu rejoué
    neuf = false;
    const last = rep.length - 1;
    if (last < 1) { const s0 = parsed(rep[0]); return { a: s0, b: s0, u: 0, ta: rep[0].t, tb: rep[0].t, debut: debut }; }
    while (j < last - 1 && rep[j + 1].t <= g) j++;
    const A0 = rep[j], B0 = rep[j + 1];
    const span = B0.t - A0.t;
    const u = span > 0 ? Math.max(0, Math.min(1, (g - A0.t) / span)) : 1;
    return { a: parsed(A0), b: parsed(B0), u: u, ta: A0.t, tb: B0.t, debut: debut };
  }

  // Texte centré, réduit s'il dépasse la largeur (un pseudo long + une phrase longue).
  function texte(ctx, s, x, y, fs, gras, coul, maxW, bord) {
    ctx.font = gras + ' ' + fs + 'px sans-serif';
    const w = ctx.measureText(s).width;
    if (w > maxW) { fs = Math.max(6, fs * maxW / w); ctx.font = gras + ' ' + fs.toFixed(1) + 'px sans-serif'; }
    if (bord) { ctx.lineWidth = Math.max(2, fs * 0.12); ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.strokeText(s, x, y); }
    ctx.fillStyle = coul; ctx.fillText(s, x, y);
  }
  function nomDe(seat) {
    if (o.nom) { try { const n = o.nom(seat); if (n) return '' + n; } catch (e) {} }
    const s = rep && rep.length ? parsed(rep[0]) : null, p = s && s.players && s.players[seat];
    return (p && p.name) || 'P' + (seat + 1);
  }

  // Bandes cinéma + libellé + barre de progression. Textes agrandis par exploits.readable (lisible sur téléphone).
  function drawOverlay(ctx, W, H, now, A) {
    if (!active(now)) return;
    const reduce = A && A.reduceFx, strong = A && A.contrast, star = etoile && !!best;
    const p = (now - t0) / dur, ms = now - t0, left = dur - ms;
    const k = reduce ? 1 : Math.max(0, Math.min(1, Math.min(ms / 250, left / 250)));   // les bandes glissent à l'entrée / la sortie
    const cv = ctx.canvas;
    const fs = Math.round(readable(Math.max(14, H * 0.04), cv, W, 13));
    const bandH = Math.min(H * 0.17, Math.max(H * (star ? 0.1 : 0.085), fs * (star ? 2.9 : 2.4))) * k;
    ctx.save();
    if (star && ms < 260 && !reduce) { ctx.fillStyle = 'rgba(4,3,10,' + (0.85 * (1 - ms / 260)).toFixed(2) + ')'; ctx.fillRect(0, 0, W, H); }   // fondu entre les deux séquences
    ctx.fillStyle = strong ? '#000' : 'rgba(6,4,14,.9)';
    ctx.fillRect(0, 0, W, bandH);
    ctx.fillRect(0, H - bandH, W, bandH);
    if (k > 0.6) {
      ctx.globalAlpha = Math.min(1, (k - 0.6) / 0.4);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const pulse = reduce ? 1 : 0.8 + 0.2 * Math.sin(now / 260), hs = Math.round(readable(Math.max(11, H * 0.026), cv, W, 11));
      if (star) {
        ctx.fillStyle = '#ffd84a'; ctx.fillRect(0, bandH - 2, W, 2); ctx.fillRect(0, H - bandH, W, 2);
        texte(ctx, '⭐ LA PLUS BELLE ACTION', W / 2, bandH * 0.34, fs, '800', 'rgba(255,216,74,' + pulse.toFixed(2) + ')', W * 0.9, true);
        texte(ctx, nomDe(best.seat) + ' ' + best.txt, W / 2, bandH * 0.74, Math.max(hs, fs * 0.72), '700', (o.couleur && !strong && o.couleur(best.seat)) || '#fff', W * 0.94, true);
      } else texte(ctx, '⟲ RALENTI', W / 2, bandH / 2, fs, '800', 'rgba(255,255,255,' + pulse.toFixed(2) + ')', W * 0.9, true);
      // barre de progression dans la bande du bas + aide pour passer
      const bw = W * 0.4, bh = Math.max(4, H * 0.009), by = H - bandH + bandH * 0.36;
      ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect((W - bw) / 2, by, bw, bh);
      ctx.fillStyle = strong ? '#fff' : '#ffd84a'; ctx.fillRect((W - bw) / 2, by, bw * Math.max(0, Math.min(1, p)), bh);
      texte(ctx, 'Espace / toucher : passer', W / 2, by + bh + Math.max(hs * 0.9, bandH * 0.3), hs, '600', 'rgba(255,255,255,.8)', W * 0.9, false);
    }
    ctx.restore();
  }

  return { push, moment, start, active, frame, progress, skip, passer, clear, vedette, drawOverlay, get slow() { const q = rep && tranche(performance.now()); return q ? q.p.v : slow; } };
}

// Repère au-dessus de la pièce du joueur mis en avant : flèche dorée qui tape doucement + anneau. Dans le repère de la pièce.
export function dessinerVedette(ctx, x, y, r, now, couleur) {
  const b = Math.sin(now / 170) * r * 0.16, h = Math.max(6, r * 0.62), ty = y + r * 1.5 + b;   // flèche EN DESSOUS : le nom et la pastille du siège sont au-dessus de la pièce
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(20,12,0,.75)'; ctx.lineWidth = Math.max(3, r * 0.26); ctx.beginPath(); ctx.arc(x, y, r * 1.3, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = Math.max(1.6, r * 0.14); ctx.stroke();
  ctx.fillStyle = '#ffd84a'; ctx.strokeStyle = 'rgba(20,12,0,.85)';
  ctx.beginPath(); ctx.moveTo(x, ty); ctx.lineTo(x - h * 0.8, ty + h * 1.15); ctx.lineTo(x + h * 0.8, ty + h * 1.15); ctx.closePath(); ctx.stroke(); ctx.fill();
  if (couleur) { ctx.fillStyle = couleur; ctx.beginPath(); ctx.arc(x, ty + h * 0.72, h * 0.24, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}
