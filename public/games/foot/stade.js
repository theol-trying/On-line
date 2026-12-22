// LE STADE du Foot (22/12) : gradins et public qui réagit, pylônes d'éclairage, filets souples, pelouse qui s'use.
// Purement visuel, rien ne vient du serveur. Repère « terrain » du client : le polygone des cages dans [0, AR]², entouré d'une bande
// de tribunes de TR unités (le client recule un peu la vue). Tout ce qui ne bouge pas va dans le décor pré-rendu (`gradins`) ; les
// spectateurs sont des vignettes pré-dessinées, recopiées une par une (quelques centaines) et animées selon l'humeur de leur côté.
const TAU = Math.PI * 2;
const PEAU = ['#f1c4a0', '#d6a076', '#a8704e', '#784e34'], CHEVEUX = ['#2a1a10', '#6b3e1e', '#c99a4a', '#141414'];
const NEUTRES = ['#e9ecf2', '#c9463f', '#3a78bd', '#dcae3f', '#2f3542', '#8a96a4'];
// ambiance des gradins par terrain : béton (près → loin), siège, accessoire porté par une partie du public
const AMB = {
  stade:   { pres: [74, 84, 98], loin: [20, 25, 34], siege: '#274b86', acc: '' },
  boue:    { pres: [70, 74, 78], loin: [18, 21, 26], siege: '#3d4a58', acc: 'parapluie' },
  glace:   { pres: [92, 118, 142], loin: [22, 36, 52], siege: '#2d6fb0', acc: 'bonnet' },
  flipper: { pres: [58, 34, 112], loin: [10, 5, 26], siege: '#6a2fb8', acc: 'lunettes' },
  tempete: { pres: [168, 132, 84], loin: [58, 44, 26], siege: '#8a6236', acc: 'chapeau' },
};
// traces laissées sur le sol : passage, glissade (couleur, largeur). null : rien (dalles du flipper)
const SOL = {
  stade:   { pas: 'rgba(148,134,62,0.034)', r: 10, gl: 'rgba(104,78,42,0.3)', motte: 'rgba(62,42,22,0.5)' },
  boue:    { pas: 'rgba(56,40,22,0.034)', r: 10, gl: 'rgba(52,34,20,0.42)', motte: 'rgba(38,25,14,0.55)' },
  glace:   { fil: 'rgba(255,255,255,0.6)', gl: 'rgba(255,255,255,0.5)' },
  tempete: { empreinte: 'rgba(122,92,46,0.17)', gl: 'rgba(130,98,52,0.3)', motte: 'rgba(246,228,186,0.5)' },
  flipper: null,
};

export function creerStade({ rng, oval, lumiere }) {
  let G = null, AR = 720, TR = 40, U = 1, A = AMB.stade, ter = 'stade', cotes = [], atlas = null, cell = 0, pyl = [], olaT = -1e9, prochaineOla = 0;
  const fum = [], CELL = 20, POSES = 3, VAR = 4;

  /* ---------- une vignette de spectateur : +y vers le haut des gradins, il regarde vers -y (le terrain) ---------- */
  function bonhomme(g, col, v, pose, acc, echarpe) {
    const peau = PEAU[v], chev = CHEVEUX[(v * 3 + 1) % 4];
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); oval(g, 0.8, 1.8, 6, 3.8); g.fill();
    if (pose !== 1) { g.fillStyle = '#1c2230'; g.fillRect(-3.4, -5.4, 2.6, 5); g.fillRect(0.8, -5.4, 2.6, 5); }       // assis : les genoux dépassent
    g.fillStyle = col; g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 0.7; g.beginPath(); oval(g, 0, 0, 5.4, 3.2); g.fill(); g.stroke();
    if (pose === 1) {                                                                                                  // debout, bras levés
      g.strokeStyle = col; g.lineWidth = 2.3; g.lineCap = 'round'; g.beginPath(); g.moveTo(-4.4, -0.4); g.lineTo(-5.4, -5.4); g.moveTo(4.4, -0.4); g.lineTo(5.4, -5.4); g.stroke();
      if (echarpe) { g.fillStyle = '#f4f6fa'; g.fillRect(-7, -8, 14, 3); g.fillStyle = col; for (let k = 0; k < 4; k++) g.fillRect(-7 + k * 3.7, -8, 1.9, 3); }
      g.fillStyle = peau; g.beginPath(); g.arc(-5.5, -6.2, 1.5, 0, TAU); g.arc(5.5, -6.2, 1.5, 0, TAU); g.fill();
    }
    g.fillStyle = peau; g.beginPath(); g.arc(0, -1.1, 3, 0, TAU); g.fill();
    g.fillStyle = chev; g.beginPath(); g.arc(0, pose === 2 ? -1.1 : 0, 2.9, 0, TAU); g.fill();
    if (pose === 2) { g.fillStyle = peau; g.beginPath(); g.arc(-2.5, -2, 1.5, 0, TAU); g.arc(2.5, -2, 1.5, 0, TAU); g.fill(); }   // consterné : la tête dans les mains
    if (acc === 'bonnet') { g.fillStyle = col; g.beginPath(); g.arc(0, -0.2, 3, 0, TAU); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(0, 0.4, 1.3, 0, TAU); g.fill(); }
    if (acc === 'chapeau') { g.fillStyle = '#e8cf94'; g.beginPath(); g.arc(0, -0.6, 4.6, 0, TAU); g.fill(); g.fillStyle = '#c9a662'; g.beginPath(); g.arc(0, -0.6, 2.5, 0, TAU); g.fill(); }
    if (acc === 'lunettes') { g.fillStyle = '#7ae8ff'; g.fillRect(-2.6, -3.6, 5.2, 1.4); }
    if (acc === 'parapluie' && pose !== 1) {
      g.fillStyle = col; g.beginPath(); g.arc(0, -1, 7.6, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 0.7; g.beginPath();
      for (let k = 0; k < 8; k++) { g.moveTo(0, -1); g.lineTo(Math.cos(k * TAU / 8) * 7.6, -1 + Math.sin(k * TAU / 8) * 7.6); } g.stroke();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(0, -1, 0.9, 0, TAU); g.fill();
    }
  }
  // Atlas : une ligne par couleur de maillot, puis 4 visages × 3 poses × (sans / avec accessoire)
  function faireAtlas(cols, px) {
    cell = Math.max(10, Math.ceil(CELL * U * px)); const k = cell / CELL;
    if (!atlas) atlas = document.createElement('canvas');
    atlas.width = cell * VAR * POSES * 2; atlas.height = cell * cols.length;
    const g = atlas.getContext('2d');
    cols.forEach((c, l) => { for (let v = 0; v < VAR; v++) for (let p = 0; p < POSES; p++) for (let a = 0; a < 2; a++) { g.setTransform(k, 0, 0, k, (v * POSES * 2 + p * 2 + a + 0.5) * cell, (l + 0.55) * cell); bonhomme(g, c, v, p, a ? A.acc : '', (v + a) % 2 === 0); } });
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(8,12,22,0.2)'; g.fillRect(0, 0, atlas.width, atlas.height); g.globalCompositeOperation = 'source-over';   // dans l'ombre : la pelouse reste le plus clair
  }

  return {
    /* À appeler quand le terrain, les camps ou la taille changent. couleur(i) → couleur du camp du côté i, ou null (côté-mur) ; px = pixels par unité */
    construire(o) {
      G = o.G; AR = o.AR; TR = o.TR; ter = o.ter; U = AR / 720; A = AMB[ter] || AMB.stade;
      const rnd = rng(0x57ade + G.length * 31 + ter.length), rang = 12.5 * U, pas = (o.petit ? 13.5 : 12) * U, lim = AR + TR - 3, cols = NEUTRES.slice();
      const avant = cotes.length === G.length ? cotes : null;                                        // simple changement de taille : le public garde son humeur
      cotes = G.map((e, i) => {
        const col = o.couleur(i); let l = -1; if (col) { l = cols.indexOf(col); if (l < 0) { l = cols.length; cols.push(col); } }
        // repère du côté : +x le long du côté, +y vers l'extérieur (s = -1 : il faut retourner l'axe)
        const s = (-e.nx) * (-e.ty) + (-e.ny) * e.tx > 0 ? 1 : -1, v = avant && avant[i], c = { e, s, col, gens: [], sieges: [], humeur: v ? v.humeur : '', t0: v ? v.t0 : 0, dur: v ? v.dur : 0, tens: 0, drap: [] };
        for (let r = 0, d = 33.5; d < TR * 2.6 + 40 * U; r++, d += rang) {
          const demi = e.len / 2 + d * 1.5;
          for (let u = -demi + (r % 2) * pas / 2; u < demi; u += pas) {
            const x = e.mx + e.tx * u - e.nx * d, y = e.my + e.ty * u - e.ny * d;
            if (x < -TR + 3 || y < -TR + 3 || x > lim || y > lim) continue;
            let max = -1e9; for (let j = 0; j < G.length; j++) if (j !== i) max = Math.max(max, -((x - G[j].mx) * G[j].nx + (y - G[j].my) * G[j].ny));
            if (max > d - 7 * U) continue;                                                          // l'autre côté est plus proche, ou escalier d'angle
            const all = ((u + 4000) % (118 * U)); if (all < 9 * U) continue;                        // escaliers entre les blocs
            c.sieges.push([u, d]);
            if (rnd() < 0.1 + r * 0.012) continue;                                                  // quelques places vides, surtout en haut
            const pour = l >= 0 && rnd() < 0.64;
            c.gens.push({ u, d, l: pour ? l : (rnd() * NEUTRES.length) | 0, v: (rnd() * VAR) | 0, a: A.acc && rnd() < 0.42 ? 1 : 0, ph: rnd() * TAU, k: 0.6 + rnd() * 0.4, an: Math.atan2(y - AR / 2, x - AR / 2), pour });
          }
        }
        if (col) for (const f of [-0.33, 0.33]) c.drap.push({ u: f * e.len, d: 33.5 + rang * (o.petit ? 0.4 : 1.6), ph: rnd() * TAU });
        return c;
      });
      const q = AR + TR - 19 * U, p = -TR + 19 * U;
      pyl = [[p, p], [q, p], [q, q], [p, q]].map(([x, y]) => ({ x, y, a: Math.atan2(AR / 2 - y, AR / 2 - x) }));
      faireAtlas(cols, o.px);
    },
    /* Décor fixe : marches, sièges, escaliers, faisceaux. chemin(g, retrait) trace le polygone du terrain agrandi de -retrait */
    gradins(g, chemin) {
      const n = Math.ceil((TR * 2.6 + 40 * U) / (12.5 * U)), ton = t => { const a = A.pres, b = A.loin; return 'rgb(' + [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * t)).join(',') + ')'; };
      g.fillStyle = ton(1); g.fillRect(-TR, -TR, AR + 2 * TR, AR + 2 * TR);
      for (let r = n; r >= 0; r--) {
        const d = 33.5 + (r + 0.5) * 12.5 * U; chemin(g, -d); g.fillStyle = ton(Math.min(1, r / Math.max(4, n * 0.7))); g.fill();
        g.strokeStyle = ter === 'flipper' ? 'rgba(255,79,216,0.35)' : 'rgba(255,255,255,0.1)'; g.lineWidth = 1; g.stroke();
        chemin(g, -d + 1.6); g.strokeStyle = 'rgba(0,0,0,0.28)'; g.stroke();
      }
      for (const c of cotes) {
        g.save(); g.translate(c.e.mx, c.e.my); g.rotate(Math.atan2(c.e.ty, c.e.tx)); g.scale(1, c.s);
        g.fillStyle = A.siege; for (const [u, d] of c.sieges) g.fillRect(u - 4.4 * U, d - 1.5 * U, 8.8 * U, 5 * U);
        g.fillStyle = 'rgba(255,255,255,0.13)'; for (const [u, d] of c.sieges) g.fillRect(u - 4.4 * U, d - 1.5 * U, 8.8 * U, 1);
        g.restore();
      }
      g.save(); g.globalCompositeOperation = 'lighter';                                            // faisceaux des quatre pylônes
      for (const p of pyl) {
        const L = AR * 0.72, w = 0.3, gr = g.createLinearGradient(p.x, p.y, p.x + Math.cos(p.a) * L, p.y + Math.sin(p.a) * L);
        gr.addColorStop(0, ter === 'flipper' ? 'rgba(190,120,255,0.2)' : 'rgba(255,248,214,0.17)'); gr.addColorStop(1, 'rgba(255,248,214,0)');
        g.fillStyle = gr; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + Math.cos(p.a - w) * L, p.y + Math.sin(p.a - w) * L); g.lineTo(p.x + Math.cos(p.a + w) * L, p.y + Math.sin(p.a + w) * L); g.closePath(); g.fill();
      }
      g.restore();
    },
    /* Humeurs. estPour(i) : le côté i soutient-il celui qui vient de marquer ? */
    but(i, estPour, now) {
      cotes.forEach((c, k) => {
        const pour = estPour(k); c.humeur = pour ? 'joie' : k === i ? 'peine' : 'applaudit'; c.t0 = now + (pour ? 0 : 120); c.dur = pour ? 4600 : k === i ? 3400 : 1700;
        if (pour && c.col) for (let n = 0; n < 3; n++) { const u = (n - 1) * c.e.len * 0.3, d = 33.5 + 14 * U; fum.push({ src: 1, x: c.e.mx + c.e.tx * u - c.e.nx * d, y: c.e.my + c.e.ty * u - c.e.ny * d, col: c.col, t0: now, fin: now + 2600, dern: 0, e: c.e }); }
      });
    },
    frisson(x, y, now) { let m = -1, b = 1e9; cotes.forEach((c, k) => { const d = Math.hypot(c.e.mx - x, c.e.my - y); if (d < b) { b = d; m = k; } }); cotes.forEach((c, k) => { if (c.humeur && now < c.t0 + c.dur) return; if (k === m || b > AR * 0.3) { c.humeur = 'ooh'; c.t0 = now; c.dur = 900; } }); },
    fete(estPour, now) { cotes.forEach((c, k) => { if (estPour(k)) { c.humeur = 'joie'; c.t0 = now; c.dur = 12000; } }); },
    calme() { for (const c of cotes) c.humeur = ''; olaT = -1e9; prochaineOla = 0; fum.length = 0; },
    /* Public. balle : {x, y} ou null (le côté dont la cage est menacée se lève) ; fixe = « Réduire les effets » */
    public(ctx, now, balle, enJeu, fixe) {
      if (!atlas) return;
      if (enJeu && !fixe) { if (!prochaineOla) prochaineOla = now + 14000; else if (now > prochaineOla) { olaT = now; prochaineOla = now + 26000 + Math.random() * 16000; } }
      const ola = (now - olaT) / 5200, front = -Math.PI + ola * TAU * 1.15, T = CELL * U;
      for (const c of cotes) {
        const age = now - c.t0, h = c.humeur && age >= 0 && age < c.dur && !fixe ? c.humeur : '', fond = h ? Math.min(1, (c.dur - age) / 700) * Math.min(1, age / 120 + 0.2) : 0;
        const vise = balle && enJeu ? Math.max(0, 1 - Math.hypot(balle.x - c.e.mx, balle.y - c.e.my) / (c.e.apo * 0.62)) : 0; c.tens += (vise - c.tens) * 0.08;
        ctx.save(); ctx.translate(c.e.mx, c.e.my); ctx.rotate(Math.atan2(c.e.ty, c.e.tx)); ctx.scale(1, c.s);
        for (const p of c.gens) {
          let pose = 0, j = 0;
          if (h === 'joie') { if (p.pour || p.k > 0.72) { pose = 1; j = Math.abs(Math.sin(now / 105 + p.ph)) * fond * p.k; } }
          else if (h === 'peine') { if (p.pour) pose = fond > 0.3 ? 2 : 0; else j = 0; }
          else if (h === 'applaudit') { if (p.k > 0.74) { pose = 1; j = Math.abs(Math.sin(now / 130 + p.ph)) * 0.45 * fond; } }
          else if (h === 'ooh') { pose = p.k > 0.68 ? 1 : 0; j = Math.sin(Math.PI * age / c.dur) * p.k * 0.8; }
          else if (!fixe) {
            if (ola >= 0 && ola < 1) { let q = front - p.an; if (q > Math.PI) q -= TAU; if (q > 0 && q < 0.62) { pose = 1; j = Math.sin(Math.PI * q / 0.62); } }
            if (!j) j = (c.tens > 0.12 ? Math.abs(Math.sin(now / 120 + p.ph)) * c.tens * 0.55 * p.k : 0) + (p.k > 0.95 ? Math.max(0, Math.sin(now / 260 + p.ph)) * 0.25 : 0);
          }
          const t = T * (1 + 0.16 * j), col = (p.v * POSES * 2 + pose * 2 + p.a) * cell;
          ctx.drawImage(atlas, col, p.l * cell, cell, cell, p.u - t / 2 + (fixe ? 0 : Math.sin(now / 900 + p.ph) * 0.35 * U), p.d - t * 0.55 - j * 3.4 * U, t, t);
        }
        for (const f of c.drap) {                                                                  // grands drapeaux du camp
          const force = h === 'joie' ? 1 : h === 'peine' ? 0.08 : 0.35, L = 34 * U * (h === 'joie' ? 1.15 : 1), H = 17 * U, bat = fixe ? 0 : Math.sin(now / (h === 'joie' ? 150 : 520) + f.ph) * 0.5 * (0.35 + force);
          ctx.save(); ctx.translate(f.u, f.d + 4 * U); ctx.rotate(-0.5 + bat); ctx.globalAlpha = 0.94;
          ctx.strokeStyle = '#d8d2c0'; ctx.lineWidth = 1.7 * U; ctx.beginPath(); ctx.moveTo(-4 * U, 0); ctx.lineTo(L + 2, 0); ctx.stroke();
          const onde = k => (fixe ? 0 : Math.sin(now / 130 + f.ph - k * 1.1) * 2.6 * U * k / 5 * (0.4 + force));
          for (let b = 0; b < 3; b++) {
            ctx.fillStyle = b === 1 ? '#f4f6fa' : c.col; ctx.beginPath();
            for (let k = 0; k <= 5; k++) ctx.lineTo(L * 0.32 + L * 0.68 * k / 5, 1 + onde(k) + H * b / 3);
            for (let k = 5; k >= 0; k--) ctx.lineTo(L * 0.32 + L * 0.68 * k / 5, 1 + onde(k) + H * (b + 1) / 3 + 0.3);
            ctx.closePath(); ctx.fill();
          }
          ctx.restore();
        }
        ctx.restore();
      }
      if (fixe) { fum.length = 0; return; }
      ctx.save();                                                                                   // fumigènes du camp qui a marqué
      for (let i = fum.length - 1; i >= 0; i--) {
        const f = fum[i];
        if (f.src) {
          if (now > f.fin) { fum.splice(i, 1); continue; }
          lumiere(ctx, f.x, f.y, 46 * U, f.col, 0.5 + 0.2 * Math.sin(now / 40 + f.x));
          if (now - f.dern > 70 && fum.length < 90) { f.dern = now; fum.push({ x: f.x, y: f.y, vx: f.e.nx * 0.35 + (Math.random() - 0.5) * 0.5, vy: f.e.ny * 0.35 + (Math.random() - 0.5) * 0.5, col: f.col, t0: now, vie: 1500 + Math.random() * 700 }); }
          continue;
        }
        const t = (now - f.t0) / f.vie; if (t >= 1) { fum.splice(i, 1); continue; }
        f.x += f.vx * U; f.y += f.vy * U; ctx.globalAlpha = 0.26 * (1 - t); ctx.fillStyle = f.col; ctx.beginPath(); ctx.arc(f.x, f.y, (5 + 17 * t) * U, 0, TAU); ctx.fill();
      }
      ctx.restore();
    },
    /* Pylônes : par-dessus le public, dans les quatre coins ; plus vifs au crépuscule */
    pylones(ctx, now, nuit, fixe) {
      for (let i = 0; i < pyl.length; i++) {
        const p = pyl[i], v = fixe ? 1 : 1 + 0.03 * Math.sin(now / 70 + i * 2);
        if (!fixe) lumiere(ctx, p.x + Math.cos(p.a) * 8 * U, p.y + Math.sin(p.a) * 8 * U, (62 + 36 * nuit) * U, ter === 'flipper' ? '#d58bff' : '#fff6d2', (0.42 + 0.3 * nuit) * v);
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.scale(U, U);
        ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.arc(-1, 3, 10, 0, TAU); ctx.fill();
        ctx.fillStyle = '#3b434e'; ctx.beginPath(); ctx.arc(-3, 0, 8, 0, TAU); ctx.fill(); ctx.fillStyle = '#59636f'; ctx.fillRect(-3, -2.5, 13, 5);
        ctx.fillStyle = '#20262e'; ctx.fillRect(5, -18, 12, 36);
        ctx.fillStyle = ter === 'flipper' ? '#f0c8ff' : '#fffbe6'; ctx.beginPath(); for (let k = 0; k < 5; k++) { ctx.moveTo(10.6, -14 + k * 7); ctx.arc(8.4, -14 + k * 7, 2.3, 0, TAU); ctx.moveTo(16, -14 + k * 7); ctx.arc(13.8, -14 + k * 7, 2.3, 0, TAU); } ctx.fill();
        ctx.restore();
      }
    },
    /* Filet souple : h demi-largeur, prof profondeur ; touche = { t, x, y } dernier but. Le filet respire, se creuse à l'impact puis bat. */
    filet(ctx, e, h, prof, touche, now, fixe) {
      const n = Math.max(8, Math.round(h * 2 / 6)), age = touche ? now - touche.t : 1e9, vif = !fixe && age < 1700, uh = touche ? (touche.x - e.mx) * e.tx + (touche.y - e.my) * e.ty : 0;
      const amp = vif ? 17 * Math.exp(-age / 430) * Math.cos(age / 85) + 5 * Math.exp(-age / 700) : 0, POIDS = [0, 0.55, 1, 0.8];
      const pt = (i, j) => {
        const u = -h + 2 * h * i / n, creux = amp * Math.exp(-Math.pow((u - uh) / (h * 0.42), 2)) * POIDS[j], air = fixe ? 0 : Math.sin(now / 620 + i * 0.55 + e.mx) * 0.8 * POIDS[j];
        const d = prof * j / 3 + creux + air, w = u * (1 - 0.05 * j) + (vif ? (uh - u) * 0.06 * Math.max(0, amp) / 17 * POIDS[j] : 0);
        return [e.mx + e.tx * w - e.nx * d, e.my + e.ty * w - e.ny * d];
      };
      ctx.strokeStyle = 'rgba(244,247,250,0.62)'; ctx.lineWidth = 0.8; ctx.beginPath();
      const L = []; for (let i = 0; i <= n; i++) L.push([pt(i, 0), pt(i, 1), pt(i, 2), pt(i, 3)]);
      for (let i = 0; i <= n; i++) { ctx.moveTo(L[i][0][0], L[i][0][1]); for (let j = 1; j < 4; j++) ctx.lineTo(L[i][j][0], L[i][j][1]); }
      for (let j = 1; j < 4; j++) { ctx.moveTo(L[0][j][0], L[0][j][1]); for (let i = 1; i <= n; i++) ctx.lineTo(L[i][j][0], L[i][j][1]); }
      ctx.stroke();
    },
  };
}

/* ---------- pelouse qui s'use : calque transparent posé sur le terrain, marqué par les courses et les tacles ---------- */
export function creerUsure() {
  const N = 768; let cv = null, g = null, AR = 720, S = null, cle = '';
  const der = {};
  function pret(ar, ter) {
    const k = ar + '|' + ter; if (k === cle && cv) return; cle = k; AR = ar; S = SOL[ter] || null;
    if (!cv) { cv = document.createElement('canvas'); cv.width = cv.height = N; g = cv.getContext('2d'); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, N, N); g.setTransform(N / ar, 0, 0, N / ar, 0, 0); for (const s in der) delete der[s];
  }
  return {
    pret,
    // entre deux manches, le jardinier passe : un tiers des traces s'efface, le reste s'accumule d'une manche à l'autre
    entretien() { if (!cv) return; g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 0, AR, AR); g.restore(); for (const s in der) delete der[s]; },
    marquer(s, x, y, a, glisse) {
      if (!cv || !S) return;
      const d = der[s]; if (!d || Math.hypot(x - d.x, y - d.y) > 60) { der[s] = { x, y, n: 0 }; return; }
      const dist = Math.hypot(x - d.x, y - d.y); if (dist < (glisse ? 2.5 : 5)) return;
      if (glisse) {
        g.strokeStyle = S.gl; g.lineWidth = S.fil ? 5 : 8; g.lineCap = 'round'; g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(x, y); g.stroke();
        if (S.motte) { g.fillStyle = S.motte; for (let k = 0; k < 2; k++) { const o = (Math.random() - 0.5) * 16; g.fillRect(x + Math.sin(a) * o, y - Math.cos(a) * o, 1.5 + Math.random() * 2.5, 1.2 + Math.random() * 1.6); } }
      } else if (S.fil) {                                                                            // glace : deux sillons de patin
        g.strokeStyle = S.fil; g.lineWidth = 0.7; g.beginPath(); for (const o of [-4, 4]) { g.moveTo(d.x + Math.sin(a) * o, d.y - Math.cos(a) * o); g.lineTo(x + Math.sin(a) * o, y - Math.cos(a) * o); } g.stroke();
      } else if (S.empreinte) {                                                                      // sable : un pas à gauche, un pas à droite
        if (dist < 9) return; const o = d.n % 2 ? 4.5 : -4.5; g.save(); g.translate(x + Math.sin(a) * o, y - Math.cos(a) * o); g.rotate(a); g.scale(4.2, 2.1); g.fillStyle = S.empreinte; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore();
      } else { g.fillStyle = S.pas; for (let k = 0; k < 3; k++) { const q = Math.random() * TAU, o = Math.random() * S.r * 0.8; g.beginPath(); g.arc(x + Math.cos(q) * o, y + Math.sin(q) * o, S.r * (0.35 + Math.random() * 0.5), 0, TAU); g.fill(); } }
      d.x = x; d.y = y; d.n++;
    },
    dessiner(ctx) { if (cv && S) ctx.drawImage(cv, 0, 0, AR, AR); },
  };
}
