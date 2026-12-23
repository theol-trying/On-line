// RÈGLES SURPRISES côté page (23/12) : annonce de la règle pendant le décompte, pastille pendant la manche, obscurité de « Dans le noir ».
// La liste et les textes : regles.js. Le tirage : games/surprise.js (serveur). Chaque état reçu porte `surp` (id de la règle, '' = aucune)
// et `sx` (2 quand le jeu avance deux fois plus vite).
import { REGLES, regleDe } from './regles.js';

/* ---------- annonce : une carte dans le plateau (les icônes défilent, puis la règle s'arrête), qui devient une pastille en jeu ---------- */
export function creerAnnonce(calme) {                      // calme() : « réduire les effets » (pas de défilement)
  const el = document.createElement('div'); el.id = 'regleBox'; el.className = 'hidden'; el.setAttribute('role', 'status');
  let cle = '', phase = '', roul = 0, petitT = 0;
  function poser(r, roule) {
    el.innerHTML = '<span class="rgtete">🃏 Règle surprise</span><span class="rgico"></span><b></b><small></small>';
    el.querySelector('.rgico').textContent = r.i; el.querySelector('b').textContent = r.nom; el.querySelector('small').textContent = r.d;
    el.classList.toggle('roule', !!roule);
  }
  function rouler(r) {                                    // 0,8 s de tirage : l'icône défile, le nom n'apparaît qu'à l'arrêt
    clearInterval(roul); const ico = el.querySelector('.rgico'); let n = Math.floor(Math.random() * REGLES.length), k = 0;
    roul = setInterval(() => {
      if (++k > 9) { clearInterval(roul); ico.textContent = r.i; el.classList.remove('roule'); return; }
      n = (n + 1) % REGLES.length; ico.textContent = REGLES[n].i;
    }, 85);
  }
  function cacher() { clearInterval(roul); clearTimeout(petitT); el.classList.add('hidden'); el.classList.remove('puce'); el.classList.remove('mini'); document.body.classList.remove('rg-tangage'); phase = ''; cle = ''; }
  function maj(s, jeu) {
    const enJeu = s && (s.gs === 'countdown' || s.gs === 'play' || s.gs === 'paused'), r = enJeu && s.surp ? regleDe(s.surp, jeu) : null;
    if (!r) { if (cle) cacher(); return; }
    const c = jeu + ':' + r.id + ':' + (s.round || 0), ph = s.gs === 'countdown' ? 'annonce' : 'jeu';
    el.classList.toggle('vif', s.sx === 2);                 // vitesse doublée : la pastille clignote (« Montagnes russes »)
    if (c === cle && ph === phase) return;
    const wrap = document.querySelector('#' + jeu + '-root .canvas-wrap'); if (!wrap) return;
    if (el.parentNode !== wrap) wrap.appendChild(el);
    clearTimeout(petitT); clearInterval(roul);
    const neuve = c !== cle; cle = c; phase = ph;
    el.classList.remove('hidden'); el.classList.remove('mini'); el.classList.toggle('puce', ph === 'jeu');
    document.body.classList.toggle('rg-tangage', r.id === 'tangage' && ph === 'jeu');
    poser(r, neuve && ph === 'annonce' && !calme());
    if (ph === 'annonce' && neuve && !calme()) rouler(r);
    if (ph === 'jeu') petitT = setTimeout(() => el.classList.add('mini'), 5000);      // puis l'icône seule : le plateau reste dégagé
  }
  return { maj, cacher };
}

/* ---------- « Dans le noir » : un voile percé autour de soi ----------
   noir(ctx, x, y, w, h, snap, rejeu, now, lum, calme) — à appeler dans le repère du monde, après toutes les pièces et avant le HUD.
   (x, y, w, h) : ce que le voile couvre ; lum : [[x, y, rayon]…], vide si je ne joue plus (éliminé, spectateur) : le voile s'allège alors.
   Un éclair toutes les 7 s laisse voir tout le terrain un instant ; fondu lent, sans flash, avec « Réduire les effets ». */
const N = 200, CYCLE = 7000;
export function creerNoir() {
  let c = null, g = null, k = 0, t0 = 0, prec = 0;
  return function noir(ctx, x, y, w, h, snap, rejeu, now, lum, calme) {
    if (!snap || snap.surp !== 'noir' || rejeu || (snap.gs !== 'play' && snap.gs !== 'paused')) { k = 0; t0 = 0; return; }
    if (!t0) { t0 = now; prec = now; }
    const dt = Math.min(100, now - prec), vu = lum && lum.length > 0, p = ((now - t0) % CYCLE - (CYCLE - 1300)) / 1300; prec = now;
    let eclair = 0; if (p > 0) eclair = calme ? Math.sin(Math.PI * p) * 0.7 : p < 0.1 ? p / 0.1 : p < 0.2 ? 0.45 : p < 0.28 ? 1 : 1 - (p - 0.28) / 0.72;
    k += ((vu ? 0.975 : 0.4) - k) * Math.min(1, dt / 400);  // la nuit tombe en une seconde
    if (!c) { c = document.createElement('canvas'); c.width = c.height = N; g = c.getContext('2d'); }
    const sx = N / w, sy = N / h;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, N, N);
    g.fillStyle = 'rgba(4,5,14,' + (k * (1 - 0.82 * eclair)).toFixed(3) + ')'; g.fillRect(0, 0, N, N);
    g.globalCompositeOperation = 'destination-out'; g.setTransform(sx, 0, 0, sy, -x * sx, -y * sy);
    for (let i = 0; vu && i < lum.length; i++) {
      const q = lum[i], d = g.createRadialGradient(q[0], q[1], q[2] * 0.4, q[0], q[1], q[2]);
      d.addColorStop(0, 'rgba(0,0,0,1)'); d.addColorStop(0.6, 'rgba(0,0,0,.72)'); d.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = d; g.beginPath(); g.arc(q[0], q[1], q[2], 0, Math.PI * 2); g.fill();
    }
    ctx.save(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.imageSmoothingEnabled = true; ctx.drawImage(c, x, y, w, h); ctx.restore();
  };
}
