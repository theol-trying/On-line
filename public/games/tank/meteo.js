// Météo des champs de bataille : une manche sur deux, le ciel s'en mêle (tempête de sable, blizzard, orage sur la ville, averse tropicale).
// Purement visuel : rien ne passe par le serveur, le temps qu'il fait est déduit du numéro de manche (le même pour tous).
// dessous() = ce qui touche le sol (ronds dans l'eau, reflets) ; dessus() = ce qui tombe devant les chars, toujours discret.
const TAU = Math.PI * 2;
export const METEO = {
  desert: { nom: 'tempête de sable', i: '🌪' }, neige: { nom: 'blizzard', i: '🌨' },
  ville: { nom: 'orage', i: '⛈' }, jungle: { nom: 'averse tropicale', i: '🌧' },
};
export function meteoDe(round, dec) { return ((round | 0) + (dec | 0)) % 2 === 1; }

export function creerMeteo() {
  const h = k => { const v = Math.sin(k * 91.7 + 3.1) * 43758.5453; return v - Math.floor(v); };
  const G = Array.from({ length: 110 }, (_, k) => ({ x: h(k), y: h(k + 200), v: 0.75 + 0.5 * h(k + 400), l: 0.6 + 0.8 * h(k + 600) }));
  const R = Array.from({ length: 34 }, (_, k) => ({ p: h(k + 800), s: 700 + 500 * h(k + 900) }));
  let voile = null;                                     // nappe douce teintée (sable, neige) : un seul sprite, étiré
  const nappe = col => {
    if (voile && voile.col === col) return voile.cv;
    const cv = document.createElement('canvas'); cv.width = 320; cv.height = 160; const g = cv.getContext('2d');
    for (let k = 0; k < 13; k++) { const x = 60 + h(k + 31) * 200, y = 50 + h(k + 57) * 60, r = 26 + h(k + 77) * 28, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(' + col + ',0.42)'); gr.addColorStop(1, 'rgba(' + col + ',0)'); g.fillStyle = gr; g.fillRect(0, 0, 320, 160); }
    voile = { cv, col }; return cv;
  };
  const nappes = (ctx, now, W, col, n, v, a) => {
    const cv = nappe(col); ctx.globalAlpha = a;
    for (let k = 0; k < n; k++) { const L = W * (0.7 + 0.25 * h(k + 5)), span = W + L * 1.2, x = (now / 1000 * v * (0.7 + 0.5 * h(k + 11)) + h(k + 17) * span) % span - L * 1.1, y = W * (k + 0.2 + 0.4 * h(k + 23)) / n - L * 0.25 + Math.sin(now / 1700 + k * 2.1) * 12; ctx.drawImage(cv, x, y, L, L * 0.5); }
    ctx.globalAlpha = 1;
  };
  // traits de pluie, de sable ou de neige : un seul tracé pour tous
  const traits = (ctx, now, W, n, vx, vy, l, col, ep) => {
    const m = Math.hypot(vx, vy) || 1, ux = vx / m * l, uy = vy / m * l, t = now / 1000, M = W + 60;
    ctx.strokeStyle = col; ctx.lineWidth = ep; ctx.lineCap = 'round'; ctx.beginPath();
    for (let k = 0; k < n; k++) { const g = G[k], x = ((g.x * M + t * vx * g.v) % M + M) % M - 30, y = ((g.y * M + t * vy * g.v) % M + M) % M - 30; ctx.moveTo(x, y); ctx.lineTo(x - ux * g.l, y - uy * g.l); }
    ctx.stroke();
  };
  // ronds d'impact des gouttes, étalés dans le temps ; la place change à chaque goutte
  const ronds = (ctx, now, W, n, col) => {
    ctx.strokeStyle = col; ctx.lineWidth = 0.9;
    for (let q = 0; q < 3; q++) {
      ctx.globalAlpha = 0.5 - q * 0.16; ctx.beginPath();
      for (let k = q; k < n; k += 3) { const r = R[k], c = now / r.s + r.p, i = Math.floor(c), u = c - i, x = h(i * 7 + k) * W, y = h(i * 13 + k + 50) * W, e = 1 + u * 6; if (u > 0.35 + q * 0.3) continue; ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.62); ctx.moveTo(e, 0); ctx.arc(0, 0, e, 0, TAU); ctx.restore(); }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };
  return {
    dessous(ctx, now, W, dec) {
      if (dec !== 'ville' && dec !== 'jungle') return;
      ctx.save(); ctx.globalAlpha = 1; ctx.fillStyle = dec === 'ville' ? 'rgba(40,70,120,0.13)' : 'rgba(20,60,50,0.12)'; ctx.fillRect(0, 0, W, W);   // sol mouillé
      ronds(ctx, now, W, 34, dec === 'ville' ? 'rgba(190,215,255,0.8)' : 'rgba(200,240,220,0.75)'); ctx.restore();
    },
    dessus(ctx, now, W, dec, contraste) {
      const a = contraste ? 0.5 : 1; ctx.save();
      if (dec === 'desert') { nappes(ctx, now, W, '222,184,120', 4, 85, 0.5 * a); ctx.globalAlpha = 0.5 * a; traits(ctx, now, W, 80, 430, 70, 13, 'rgba(240,214,160,0.6)', 1); }
      else if (dec === 'neige') { nappes(ctx, now, W, '226,238,252', 3, 60, 0.4 * a); ctx.globalAlpha = 0.75 * a; traits(ctx, now, W, 100, 170, 130, 3.2, 'rgba(255,255,255,0.8)', 1.7); }
      else if (dec === 'ville') {
        ctx.globalAlpha = 0.75 * a; traits(ctx, now, W, 110, -90, 620, 17, 'rgba(190,214,255,0.7)', 1.1);
        const c = now / 13000, i = Math.floor(c), u = (c - i) * 13000 - 3000 - h(i) * 7000;      // éclair lointain : une lueur douce, jamais un flash plein écran
        if (u > 0 && u < 700) { ctx.globalAlpha = 0.13 * a * (1 - u / 700); ctx.fillStyle = '#cfe0ff'; ctx.fillRect(0, 0, W, W); }
      } else { ctx.globalAlpha = 0.7 * a; traits(ctx, now, W, 110, -40, 560, 16, 'rgba(205,244,228,0.65)', 1.1); nappes(ctx, now, W, '190,220,190', 2, 22, 0.26 * a); }
      ctx.restore();
    },
  };
}
