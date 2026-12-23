// Caméra du MINI-GOLF : un carré de AR/z unités de côté, centré sur (x, y) et borné au terrain. Trou ordinaire : immobile (z = 1), sauf le
// survol d'arrivée et l'approche quand ta balle frôle le trou. Grand trou : elle suit la balle, regarde du côté visé, et peut tout montrer.
import { AR } from './shared.js';
const doux = t => t * t * (3 - 2 * t);
export function creerCamera() {
  let W = AR, L = AR, x = AR / 2, y = AR / 2, z = 1, vol = null;
  const borne = (c, v, T) => (T <= v ? T / 2 : Math.max(v / 2, Math.min(T - v / 2, c)));
  const caler = () => { const v = AR / z; x = borne(x, v, W); y = borne(y, v, L); };
  return {
    terrain(H) { W = H.W; L = H.L; vol = null; },
    grand: () => W > AR || L > AR,
    poser(a, b, k) { x = a; y = b; z = k || 1; caler(); },
    // du trou vers le départ, puis la main revient au suivi ; de = [x, y] du trou, a = [x, y] du départ
    survol(de, a, now, ms) { vol = { de, a, t0: now, ms, z0: W > AR || L > AR ? 1.15 : 1.75 }; },
    annuler() { vol = null; },
    enVol: now => !!vol && now - vol.t0 < vol.ms,
    suivre(a, b, k, dt, now) {
      if (vol) { const t = (now - vol.t0) / vol.ms; if (t < 1) { const e = doux(Math.max(0, (t - 0.16) / 0.84)); z = vol.z0 + (k - vol.z0) * e; x = vol.de[0] + (vol.a[0] - vol.de[0]) * e; y = vol.de[1] + (vol.a[1] - vol.de[1]) * e; caler(); return; } vol = null; }
      const q = 1 - Math.exp(-dt / 170), qz = 1 - Math.exp(-dt / 230), v = AR / k; a = borne(a, v, W); b = borne(b, v, L); x += (a - x) * q; y += (b - y) * q; z += (k - z) * qz; if (Math.abs(z - k) < 0.002) z = k; caler();
    },
    toutVoir: () => AR / Math.max(W, L),
    get z() { return z; }, get cote() { return AR / z; }, get x0() { return x - AR / z / 2; }, get y0() { return y - AR / z / 2; },
    monde(px, py, l) { const v = AR / z; return [x - v / 2 + px / l * v, y - v / 2 + py / l * v]; },     // point de l'écran (px CSS dans un canvas de côté l) → terrain
  };
}
