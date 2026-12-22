// LA SALLE du Sumo (22/12) : public assis sur des coussins, juges, arbitre (gyōji) et sable du dohyō qui garde les traces.
// Purement visuel, rien ne vient du serveur. Repère « arène » du client ([0, AR]², dohyō au centre), entouré d'une bande de TR unités
// que le client gagne en reculant un peu la vue. Coussins, box et juges sont cuits dans le décor ; les spectateurs sont des vignettes
// pré-dessinées, recopiées une par une et animées selon l'humeur. Le public agite l'éventail de SON lutteur.
const TAU = Math.PI * 2;
const PEAU = ['#f0c6a2', '#dba87e', '#b98258', '#f4d0b0'], CHEVEUX = ['#17120f', '#2b1d14', '#8d8a86', '#120f0e'];
const KIMONO = ['#7d6fa8', '#4f86b5', '#b8604e', '#6f9160', '#c9aa6e', '#56607a', '#b9bec8', '#a8638a'];
const COUSSIN = ['#4c2b62', '#6e2430'];
const CELL = 24, POSES = 3, VAR = 4;

export function creerSalle({ rng, oval }) {
  let AR = 600, TR = 36, HP = 279, U = 1, cotes = [[], [], [], []], sieges = [], atlas = null, cell = 0, camps = [];
  let joie = null, oh = null, fin = null;
  const vol = [];

  /* ---------- un spectateur : il regarde vers +y (le dohyō) ---------- */
  function bonhomme(g, col, v, pose) {
    const peau = PEAU[v], chev = CHEVEUX[v];
    g.fillStyle = 'rgba(0,0,0,0.32)'; g.beginPath(); oval(g, 0.8, 1.4, 6.6, 4.6); g.fill();
    if (pose !== 1) { g.fillStyle = col; g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 0.6; g.beginPath(); oval(g, 0, 3.6, 4.6, 2.8); g.fill(); g.stroke(); }   // à genoux : les cuisses devant
    g.fillStyle = col; g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.7; g.beginPath(); oval(g, 0, 0, 5.6, 3.3); g.fill(); g.stroke();
    if (pose === 1) {                                                                                       // bras levés
      g.strokeStyle = col; g.lineWidth = 2.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(-4.6, 0.4); g.lineTo(-6, 5.4); g.moveTo(4.6, 0.4); g.lineTo(6, 5.4); g.stroke();
      g.fillStyle = peau; g.beginPath(); g.arc(-6.1, 6.3, 1.6, 0, TAU); g.arc(6.1, 6.3, 1.6, 0, TAU); g.fill();
    } else { g.fillStyle = peau; g.beginPath(); g.arc(-1.4, pose === 2 ? 3 : 4.2, 1.4, 0, TAU); g.arc(1.4, pose === 2 ? 3 : 4.2, 1.4, 0, TAU); g.fill(); }
    const ty = pose === 2 ? 2.2 : 0.8;                                                                       // penché en avant : la tête s'avance
    g.fillStyle = peau; g.beginPath(); g.arc(0, ty + 0.5, 3.1, 0, TAU); g.fill();
    g.fillStyle = chev; g.beginPath(); g.arc(0, ty - 0.5, 3, 0, TAU); g.fill();
    if (v === 1) { g.beginPath(); g.arc(0, ty - 3.2, 1.7, 0, TAU); g.fill(); g.fillStyle = '#d8483a'; g.fillRect(-2.2, ty - 3.1, 4.4, 0.9); }   // chignon et peigne
  }
  function eventail(g, col) {                                                                               // uchiwa : disque de couleur cerclé de clair
    g.strokeStyle = '#d8c69a'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(0, -5); g.lineTo(0, -1); g.stroke();
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.arc(0.7, 2.7, 3.9, 0, TAU); g.fill();
    g.fillStyle = col; g.beginPath(); g.arc(0, 2, 3.9, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,248,228,0.85)'; g.lineWidth = 0.9; g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 0.5; g.beginPath(); for (const a of [-0.7, 0, 0.7]) { g.moveTo(0, -1.4); g.lineTo(Math.sin(a) * 3.6, 2 + Math.cos(a) * 3.2); } g.stroke();
  }
  function faireAtlas(px) {
    cell = Math.max(10, Math.ceil(CELL * U * px)); const k = cell / CELL;
    if (!atlas) atlas = document.createElement('canvas');
    atlas.width = cell * Math.max(VAR * POSES, camps.length); atlas.height = cell * (KIMONO.length + 1);
    const g = atlas.getContext('2d');
    KIMONO.forEach((c, l) => { for (let v = 0; v < VAR; v++) for (let p = 0; p < POSES; p++) { g.setTransform(k, 0, 0, k, (v * POSES + p + 0.5) * cell, (l + 0.42) * cell); bonhomme(g, c, v, p); } });
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(24,12,8,0.2)'; g.fillRect(0, 0, atlas.width, atlas.height); g.globalCompositeOperation = 'source-over';   // la salle est dans la pénombre : l'argile reste le plus clair
    camps.forEach((c, i) => { g.setTransform(k, 0, 0, k, (i + 0.5) * cell, (KIMONO.length + 0.5) * cell); eventail(g, c.col); });
  }

  return {
    /* camps : [{ id, col }] lutteurs (ou équipes) à soutenir ; px = pixels par unité ; petit = téléphone (rangs plus serrés) */
    construire(o) {
      AR = o.AR; TR = o.TR; HP = o.hp; U = AR / 600 * 1.1; camps = o.camps;
      const rnd = rng(0x5a11e + camps.length), rang = 15.5 * U, pas = 16.5 * U, bord = AR / 2 + TR - 6 * U;
      sieges = []; cotes = [0, 1, 2, 3].map(k => {
        const gens = [];
        for (let r = 0, d = 13 * U; HP + d < bord; r++, d += rang) {
          const demi = HP + d - 23 * U, n = Math.floor(demi / pas);
          for (let i = -n; i <= n; i++) {
            const u = i * pas; if (i % 5 === 0 && r > 0 && k % 2) { if (i === 0) continue; }                 // allée des lutteurs, à l'est et à l'ouest
            if (r === 0 && Math.abs(i) < 1) continue;                                                        // place du juge
            sieges.push([k, u, -(HP + d), (Math.floor((i + 500) / 4) + r) % 2]);
            if (rnd() < 0.07 + r * 0.03) continue;
            gens.push({ u, d: -(HP + d), l: (rnd() * KIMONO.length) | 0, v: (rnd() * VAR) | 0, f: camps.length && rnd() < 0.42 ? (rnd() * camps.length) | 0 : -1, ph: rnd() * TAU, k: 0.55 + rnd() * 0.45 });
          }
        }
        return gens;
      });
      faireAtlas(o.px);
    },
    /* Décor fixe : tapis, box, coussins, juges */
    decor(g) {
      const c = AR / 2, B = AR / 2 + TR;
      for (let k = 0; k < 4; k++) {
        g.save(); g.translate(c, c); g.rotate(k * Math.PI / 2);
        g.beginPath(); g.moveTo(-HP - 2, -HP - 5 * U); g.lineTo(HP + 2, -HP - 5 * U); g.lineTo(B, -B); g.lineTo(-B, -B); g.closePath();
        g.fillStyle = '#43161a'; g.fill(); g.save(); g.clip();
        for (let y = -HP - 5 * U, r = 0; y > -B - 10; y -= 15.5 * U, r++) { g.fillStyle = r % 2 ? 'rgba(0,0,0,0.16)' : 'rgba(255,190,140,0.05)'; g.fillRect(-B, y - 15.5 * U, B * 2, 15.5 * U); g.fillStyle = 'rgba(214,168,92,0.5)'; g.fillRect(-B, y - 0.6, B * 2, 1.1); }   // barres des box
        if (k % 2) { g.fillStyle = '#5b3c26'; g.fillRect(-7.5 * U, -B, 15 * U, B - HP - 21 * U); g.fillStyle = 'rgba(255,220,170,0.14)'; g.fillRect(-7.5 * U, -B, 1.2, B); g.fillRect(7.5 * U - 1.2, -B, 1.2, B - HP - 21 * U); }   // allée des lutteurs
        g.restore(); g.restore();
      }
      for (const [k, u, d, t] of sieges) {
        g.save(); g.translate(c, c); g.rotate(k * Math.PI / 2); g.translate(u, d); g.scale(U, U);
        g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(-5.6, -4.6, 12.4, 11.6); g.fillStyle = COUSSIN[t]; g.fillRect(-6.2, -5.4, 12.4, 11.6);
        g.fillStyle = 'rgba(255,255,255,0.13)'; g.fillRect(-6.2, -5.4, 12.4, 1.1); g.fillStyle = 'rgba(240,210,120,0.6)'; g.fillRect(-0.7, -0.2, 1.4, 1.4); g.restore();
      }
      for (let k = 0; k < 4; k++) {                                                                          // les quatre juges, en noir, au premier rang
        g.save(); g.translate(c, c); g.rotate(k * Math.PI / 2); g.translate(0, -HP - 14 * U); g.scale(U * 1.12, U * 1.12);
        g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(-8.2, -6.4, 18, 15); g.fillStyle = '#3d2a6a'; g.fillRect(-9, -7.4, 18, 15); g.strokeStyle = '#d9b354'; g.lineWidth = 0.9; g.strokeRect(-8.2, -6.6, 16.4, 13.4);
        g.fillStyle = '#17171c'; g.strokeStyle = 'rgba(255,255,255,0.28)'; g.lineWidth = 0.6; g.beginPath(); oval(g, 0, 3.8, 5.6, 3); g.fill(); g.beginPath(); oval(g, 0, 0, 7, 4); g.fill(); g.stroke();
        g.fillStyle = '#f4efe2'; g.beginPath(); g.arc(-4.4, 0.4, 0.9, 0, TAU); g.arc(4.4, 0.4, 0.9, 0, TAU); g.fill();   // armoiries
        g.fillStyle = PEAU[k]; g.beginPath(); g.arc(0, 1.2, 3.3, 0, TAU); g.fill(); g.fillStyle = CHEVEUX[k === 2 ? 2 : 0]; g.beginPath(); g.arc(0, 0.3, 3.1, 0, TAU); g.fill(); g.restore();
      }
    },
    /* Paniers de sel et seaux d'eau, aux coins du dohyō (à `top` du centre) : après la plate-forme */
    accessoires(g, top) {
      const c = AR / 2, q = top - 24;
      for (const [sx, sy] of [[-1, 1], [1, -1]]) {                                                           // paniers de sel
        const x = c + sx * q, y = c + sy * q; g.fillStyle = 'rgba(40,20,8,0.35)'; g.beginPath(); g.arc(x + 2, y + 3, 9.5, 0, TAU); g.fill();
        g.fillStyle = '#9c7338'; g.beginPath(); g.arc(x, y, 9.5, 0, TAU); g.fill(); g.strokeStyle = '#5d431f'; g.lineWidth = 1; g.beginPath(); for (let k = 0; k < 12; k++) { g.moveTo(x + Math.cos(k * TAU / 12) * 7, y + Math.sin(k * TAU / 12) * 7); g.lineTo(x + Math.cos(k * TAU / 12) * 9.5, y + Math.sin(k * TAU / 12) * 9.5); } g.stroke();
        g.fillStyle = '#e4ded0'; g.beginPath(); g.arc(x, y, 7, 0, TAU); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x - 1.2, y - 1.4, 4.4, 0, TAU); g.fill();
      }
      for (const [sx, sy] of [[-1, -1], [1, 1]]) {                                                           // seaux d'eau et louche
        const x = c + sx * q, y = c + sy * q; g.fillStyle = 'rgba(40,20,8,0.35)'; g.beginPath(); g.arc(x + 2, y + 3, 9, 0, TAU); g.fill();
        g.fillStyle = '#c39a5c'; g.beginPath(); g.arc(x, y, 9, 0, TAU); g.fill(); g.strokeStyle = '#6d4c22'; g.lineWidth = 1.4; g.stroke(); g.fillStyle = '#2f5668'; g.beginPath(); g.arc(x, y, 6.6, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(220,240,250,0.6)'; g.lineWidth = 1; g.beginPath(); g.arc(x - 1, y - 1, 3.6, 3.4, 4.9); g.stroke(); g.strokeStyle = '#e5cf9c'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 1, y + 1); g.lineTo(x + 9, y - 6); g.stroke();
      }
    },
    /* Humeurs : bravo(id) = ses supporters se lèvent ; frisson(x, y) = le côté le plus proche se penche ; victoire(id) = ovation et coussins lancés */
    bravo(id, now) { if (!fin) joie = { id, t0: now, dur: 2300 }; },
    frisson(x, y, now) { const dx = x - AR / 2, dy = y - AR / 2; if (!fin && (!oh || now > oh.t0 + 700)) oh = { k: Math.abs(dy) > Math.abs(dx) ? (dy < 0 ? 0 : 2) : (dx > 0 ? 1 : 3), t0: now, dur: 850 }; },
    victoire(id, now, petit) {
      if (fin) return; fin = { id, t0: now };
      for (let i = 0; i < (petit ? 14 : 26); i++) {
        const k = (Math.random() * 4) | 0, u = (Math.random() * 0.9 + 0.05) * AR, p = [[u, -14], [AR + 14, u], [u, AR + 14], [-14, u]][k], a = Math.atan2(AR / 2 - p[1], AR / 2 - p[0]) + (Math.random() - 0.5) * 0.9, v = AR * (0.0045 + Math.random() * 0.0055);
        vol.push({ x: p[0], y: p[1], vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * TAU, vr: (Math.random() - 0.5) * 0.22, t0: now + Math.random() * 1500, dur: 1500 + Math.random() * 900, c: COUSSIN[(Math.random() * 2) | 0], s: 0.8 + Math.random() * 0.5 });
      }
    },
    calme() { joie = oh = fin = null; vol.length = 0; },
    public(ctx, now, fixe) {
      if (!atlas) return;
      const c = AR / 2, T = CELL * U, aJ = joie ? now - joie.t0 : 1e9, aO = oh ? now - oh.t0 : 1e9, aF = fin ? now - fin.t0 : 1e9, lE = KIMONO.length * cell;
      const fJ = !fixe && aJ < 2300 ? Math.min(1, aJ / 120 + 0.2) * Math.min(1, (2300 - aJ) / 600) : 0, fO = !fixe && oh && aO < oh.dur ? Math.sin(Math.PI * aO / oh.dur) : 0, fF = !fixe && fin ? Math.min(1, aF / 200) * Math.max(0.35, 1 - aF / 14000) : 0;
      for (let k = 0; k < 4; k++) {
        ctx.save(); ctx.translate(c, c); ctx.rotate(k * Math.PI / 2);
        for (const p of cotes[k]) {
          const id = p.f >= 0 && camps[p.f] ? camps[p.f].id : -9; let pose = 0, j = 0, bat = 0;
          if (fF) { if (id === fin.id || p.k > 0.8) { pose = 1; j = Math.abs(Math.sin(now / 110 + p.ph)) * fF * p.k; } bat = fF; }
          else if (fJ && id === joie.id) { pose = 1; j = Math.abs(Math.sin(now / 110 + p.ph)) * fJ * p.k; bat = 1; }
          else if (fO && oh.k === k) { pose = 2; j = fO * 0.8 * p.k; }
          else if (!fixe) j = Math.sin(now / 1500 + p.ph) * 0.12;
          const x = p.u, y = p.d + j * 3.2 * U;
          ctx.drawImage(atlas, (p.v * POSES + pose) * cell, p.l * cell, cell, cell, x - T / 2, y - T * 0.42, T, T);
          if (p.f >= 0) { const s = fixe ? 0 : Math.sin(now / (bat ? 85 : 520) + p.ph) * (bat ? 3.2 : 1.1); ctx.drawImage(atlas, p.f * cell, lE, cell, cell, x + (5.4 + s) * U - T / 2, y + (pose === 1 ? 6.5 : 2.5) * U - T / 2, T, T); }
        }
        ctx.restore();
      }
    },
    /* Coussins lancés sur le dohyō à la victoire (zabuton-nage), par-dessus le podium */
    coussins(ctx, now) {
      for (let i = vol.length - 1; i >= 0; i--) {
        const q = vol[i], t = (now - q.t0) / q.dur; if (t < 0) continue; if (t >= 1) { vol.splice(i, 1); continue; }
        const n = (now - q.t0) / 16.7, z = Math.sin(Math.PI * Math.min(1, t * 1.1)), s = (1 + z * 0.7) * q.s * AR / 600, x = q.x + q.vx * n, y = q.y + q.vy * n - z * AR * 0.05;
        ctx.save(); ctx.globalAlpha = t > 0.75 ? (1 - t) / 0.25 : 1; ctx.translate(x, y); ctx.rotate(q.r + q.vr * n); ctx.scale(s, s * (0.55 + 0.45 * Math.abs(Math.cos(n * 0.09 + q.r))));
        ctx.fillStyle = q.c; ctx.fillRect(-9, -9, 18, 18); ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(-9, -9, 18, 3); ctx.fillStyle = '#e8c860'; ctx.fillRect(-1.2, -1.2, 2.4, 2.4);
        for (const [a, b] of [[-9, -9], [9, -9], [9, 9], [-9, 9]]) ctx.fillRect(a - 1.3, b - 1.3, 2.6, 2.6); ctx.restore();
      }
    },
  };
}

/* ---------- le gyōji : il tourne au bord du cercle, à l'opposé de l'action, et lève l'éventail (gunbai) ---------- */
export function creerArbitre({ oval }) {
  let th = -Math.PI * 0.75, vise = th, a = 0, x = 0, y = 0, pas = 0, geste = null, mot = '', motT = -1e9, dernier = 0, choix = 0, R0 = 1;
  const lieu = (t, R, c, lim) => { const co = Math.cos(t), si = Math.sin(t), r = Math.min(R + 23, lim / Math.max(Math.abs(co), Math.abs(si))); return [c + co * r, c + si * r]; };
  return {
    remise() { geste = null; motT = -1e9; dernier = 0; th = vise = -Math.PI * 0.75; },
    /* geste : 'garde' (éventail tendu à plat), 'leve' (retourné au départ), 'designe' (vers x, y) */
    geste(type, now, dur, px, py) { geste = { type, t0: now, dur, px, py }; },
    dire(t, now, force) { if (!force && now - dernier < 6500) return; mot = t; motT = dernier = now; },
    suivre(now, kdt, R, AR, lim, gens, fixe) {
      const c = AR / 2; R0 = R;
      if (!fixe && now > choix && gens.length) {                                                            // la place la plus dégagée, sans changer d'avis à chaque image
        choix = now + 420; let best = -1, bt = vise;
        for (let k = 0; k < 12; k++) { const t = k * TAU / 12 + 0.26, p = lieu(t, R, c, lim); let m = 1e9; for (const g of gens) m = Math.min(m, Math.hypot(g.x - p[0], g.y - p[1])); m = Math.min(m, R * 0.95) - Math.abs(Math.atan2(Math.sin(t - th), Math.cos(t - th))) * R * 0.09; if (m > best) { best = m; bt = t; } }
        vise = bt;
      }
      const d = Math.atan2(Math.sin(vise - th), Math.cos(vise - th)), v = Math.max(-0.02, Math.min(0.02, d * 0.06)) * kdt; th += v; pas += Math.abs(v) * R * 0.16;
      const p = lieu(th, R, c, lim); x = p[0]; y = p[1];
      let gx = c, gy = c; if (geste && geste.type === 'designe' && now < geste.t0 + geste.dur) { gx = geste.px; gy = geste.py; } else if (gens.length) { gx = gy = 0; for (const g of gens) { gx += g.x; gy += g.y; } gx /= gens.length; gy /= gens.length; }
      const w = Math.atan2(gy - y, gx - x), da = Math.atan2(Math.sin(w - a), Math.cos(w - a)); a += da * Math.min(1, 0.14 * kdt);
    },
    dessiner(ctx, now, fixe) {
      const g = geste && now < geste.t0 + geste.dur ? geste.type : '', m = fixe ? 0 : Math.sin(pas) * 0.9;
      ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = 'rgba(40,20,8,0.34)'; ctx.beginPath(); oval(ctx, 3, 5, 15, 13); ctx.fill();
      ctx.rotate(a); ctx.lineJoin = 'round';
      ctx.fillStyle = '#f4efe4'; ctx.beginPath(); oval(ctx, 5 + m, -4, 4, 2.4); oval(ctx, 5 - m, 4, 4, 2.4); ctx.fill();                          // tabi blancs
      ctx.fillStyle = '#e9d8ae'; ctx.strokeStyle = '#4c3514'; ctx.lineWidth = 1; ctx.beginPath(); oval(ctx, -1.5, 0, 9, 11.5); ctx.fill(); ctx.stroke();   // robe de brocart
      const lv = g === 'leve', ds = g === 'designe', gd = g === 'garde';
      const hx = ds ? 15 : lv ? 11 : gd ? 13 : 8, hy = ds ? 3 : lv ? 11 : gd ? 1 : 8;
      for (const [sx, sy] of [[3, -9.5], [ds ? 7 : 4, ds ? 6.5 : 9.5]]) {                                                                             // larges manches
        ctx.fillStyle = '#e9d8ae'; ctx.beginPath(); oval(ctx, sx, sy, 6.4, 5.4); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#b23a2a'; ctx.beginPath(); oval(ctx, sx + 4, sy, 2, 4); ctx.fill();
      }
      ctx.fillStyle = '#c79a34'; for (const [px, py] of [[-6, -5], [-6, 5], [-3, 0], [2, -8.6], [2, 8.6]]) { ctx.beginPath(); ctx.arc(px, py, 1.3, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#5a2a78'; ctx.fillRect(-9.6, -2.2, 4, 4.4);                                                                                    // nœud violet dans le dos
      // gunbai : laque noire, liseré d'or, disque rouge, cordon violet
      ctx.save(); ctx.translate(hx, hy); ctx.rotate(ds ? 0 : lv ? -0.5 : gd ? -Math.PI / 2 : -0.75);
      ctx.fillStyle = '#e8bd92'; ctx.beginPath(); ctx.arc(0, 0, 2.2, 0, TAU); ctx.fill(); ctx.strokeStyle = '#5a2a78'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-2, 0); ctx.lineTo(-6, fixe ? 2 : 2 + Math.sin(now / 260) * 1.4); ctx.stroke();
      ctx.strokeStyle = '#2a1c10'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(15, 0); ctx.stroke();
      const sc = lv && !fixe ? Math.max(0.2, Math.abs(Math.cos((now - geste.t0) / 130))) : 1; ctx.scale(1, sc);
      ctx.fillStyle = '#e0b23c'; ctx.beginPath(); ctx.arc(7.5, 0, 4.9, 0, TAU); ctx.arc(13.5, 0, 5.6, 0, TAU); ctx.fill(); ctx.fillStyle = '#17120e'; ctx.beginPath(); ctx.arc(7.5, 0, 3.8, 0, TAU); ctx.arc(13.5, 0, 4.5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#d8402c'; ctx.beginPath(); ctx.arc(12.6, 0, 2.3, 0, TAU); ctx.fill(); ctx.restore();
      // tête et haute coiffe noire (eboshi)
      ctx.fillStyle = '#e8bd92'; ctx.strokeStyle = '#6a4428'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(1.4, 0, 4.7, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#15110f'; ctx.beginPath(); ctx.moveTo(3.4, 0); ctx.quadraticCurveTo(1.5, -5.4, -4, -3.4); ctx.quadraticCurveTo(-10.5, -1.6, -11.5, 0); ctx.quadraticCurveTo(-10.5, 1.6, -4, 3.4); ctx.quadraticCurveTo(1.5, 5.4, 3.4, 0); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(1, 0); ctx.lineTo(-10, 0); ctx.stroke(); ctx.strokeStyle = '#d8402c'; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.arc(-1.4, 0, 4, -1.35, 1.35); ctx.stroke();
      ctx.restore();
    },
    /* Sa voix : étiquette de papier au-dessus de lui (fs = corps du texte en unités) */
    parole(ctx, now, fs, police, AR) {
      const t = (now - motT) / 1500; if (t < 0 || t >= 1) return;
      ctx.save(); ctx.globalAlpha = Math.min(1, t * 9) * (t > 0.8 ? (1 - t) / 0.2 : 1); ctx.font = fs.toFixed(1) + 'px ' + police; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(mot).width + fs * 0.9, h = fs * 1.55, bx = Math.max(w / 2 + 4, Math.min(AR - w / 2 - 4, x)), by = y - 20 - h / 2 < 4 ? y + 22 + h / 2 : y - 20 - h / 2;
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(bx - w / 2 + 1.5, by - h / 2 + 2, w, h); ctx.fillStyle = '#f1e6d0'; ctx.fillRect(bx - w / 2, by - h / 2, w, h); ctx.fillStyle = '#e0452f'; ctx.fillRect(bx - w / 2, by - h / 2, 2.5, h);
      ctx.fillStyle = '#1c1a17'; ctx.fillText(mot, bx, by + fs * 0.05); ctx.restore();
    },
  };
}

/* ---------- sable du dohyō : traces de pas glissés, mottes et sel sur un calque ; poussière en suspension ---------- */
export function creerSable() {
  const N = 768; let cv = null, g = null, AR = 600, agit = 0, usure = 0;
  const der = {}, flous = Object.create(null);
  function flou(col) {                                                                                       // bouffée douce pré-dessinée par couleur
    if (flous[col]) return flous[col]; const s = document.createElement('canvas'); s.width = s.height = 64; const q = s.getContext('2d'), r = q.createRadialGradient(32, 32, 2, 32, 32, 31);
    r.addColorStop(0, 'rgba(' + col + ',1)'); r.addColorStop(0.45, 'rgba(' + col + ',0.55)'); r.addColorStop(1, 'rgba(' + col + ',0)'); q.fillStyle = r; q.fillRect(0, 0, 64, 64); return (flous[col] = s);
  }
  return {
    pret(ar) { if (cv && ar === AR) return; AR = ar; if (!cv) { cv = document.createElement('canvas'); cv.width = cv.height = N; g = cv.getContext('2d'); } this.balayer(0); },
    /* entre deux manches, le sable est balayé : anneaux de balai frais autour du cercle */
    balayer(R, lim) {
      agit = 0; for (const s in der) delete der[s]; if (!cv) return;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, N, N); g.setTransform(N / AR, 0, 0, N / AR, 0, 0); if (!R) return;
      g.save(); g.beginPath(); g.rect(AR / 2 - lim, AR / 2 - lim, lim * 2, lim * 2); g.clip(); g.lineWidth = 1; for (let k = 0; k < 5; k++) { g.strokeStyle = k % 2 ? 'rgba(120,86,44,0.2)' : 'rgba(255,244,214,0.3)'; for (let i = 0; i < 24; i++) { const a = i * TAU / 24 + k * 0.05; g.beginPath(); g.arc(AR / 2, AR / 2, R + 10 + k * 3.4, a, a + TAU / 24 - 0.05); g.stroke(); } } g.restore();
    },
    /* un lutteur passe : ses pieds ne quittent pas le sol (suri-ashi), deux sillons ; force = charge ou glissade */
    marquer(s, x, y, r, force) {
      if (!cv) return; const d = der[s]; if (!d || Math.hypot(x - d.x, y - d.y) > 60) { der[s] = { x, y }; return; }
      const dx = x - d.x, dy = y - d.y, L = Math.hypot(dx, dy); if (L < 4) return;
      const nx = -dy / L * r * 0.45, ny = dx / L * r * 0.45; g.lineCap = 'round';
      for (const q of [-1, 1]) {
        g.strokeStyle = force ? 'rgba(104,70,34,0.27)' : 'rgba(112,78,40,0.13)'; g.lineWidth = force ? 5 : 3.6; g.beginPath(); g.moveTo(d.x + nx * q, d.y + ny * q); g.lineTo(x + nx * q, y + ny * q); g.stroke();
        g.strokeStyle = force ? 'rgba(255,238,200,0.3)' : 'rgba(255,238,200,0.13)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(d.x + nx * q * 1.34, d.y + ny * q * 1.34); g.lineTo(x + nx * q * 1.34, y + ny * q * 1.34); g.stroke();
      }
      if (force) { g.fillStyle = 'rgba(126,90,48,0.6)'; for (let k = 0; k < 2; k++) g.fillRect(x + (Math.random() - 0.5) * r * 1.8, y + (Math.random() - 0.5) * r * 1.8, 1 + Math.random() * 2, 1 + Math.random() * 1.6); agit = Math.min(1, agit + 0.02); }
      d.x = x; d.y = y;
    },
    impact(x, y, r) { if (!cv) return; for (let k = 0; k < r * 1.6; k++) { const a = Math.random() * TAU, o = Math.random() * r; g.fillStyle = k % 2 ? 'rgba(112,78,40,0.4)' : 'rgba(255,240,206,0.4)'; g.fillRect(x + Math.cos(a) * o, y + Math.sin(a) * o, 1.2 + Math.random() * 1.8, 1.2 + Math.random() * 1.4); } agit = Math.min(1, agit + r / 160); },
    sel(x, y) { if (!cv) return; g.fillStyle = 'rgba(255,253,246,0.85)'; const s = 0.9 + Math.random() * 0.9; g.fillRect(x, y, s, s); },
    /* dans le cercle (rayon R), le piétinement efface peu à peu les vieilles traces : le sable ne vire jamais au brun */
    dessiner(ctx, now, R) {
      if (!cv) return;
      if (now > usure) { usure = now + 600; g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,0.045)'; g.beginPath(); g.arc(AR / 2, AR / 2, R, 0, TAU); g.fill(); g.restore(); }
      ctx.drawImage(cv, 0, 0, AR, AR);
    },
    bouffee(ctx, x, y, r, al, col) { ctx.globalAlpha = al; ctx.drawImage(flou(col), x - r, y - r, r * 2, r * 2); },
    /* poussière en suspension, plus dense quand ça se bouscule ; dérive lente autour du centre */
    brume(ctx, now, R, kdt) {
      agit = Math.max(0, agit - 0.0022 * kdt); const s = flou('232,206,158'), c = AR / 2; ctx.save();
      for (let i = 0; i < 7; i++) { const t = now / (15000 + i * 1700) * (i % 2 ? 1 : -1) + i * 2.4, d = R * (0.25 + 0.62 * ((i * 0.37) % 1)), r = R * (0.34 + 0.05 * (i % 4)); ctx.globalAlpha = (0.035 + 0.14 * agit) * (0.75 + 0.25 * Math.sin(now / 2300 + i)); ctx.drawImage(s, c + Math.cos(t) * d - r, c + Math.sin(t) * d - r, r * 2, r * 2); }
      ctx.restore();
    },
  };
}
