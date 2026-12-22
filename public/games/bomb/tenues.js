// Tenues, bombes et feu propres à chaque thème de Bomberman (même ordre que CARTES dans themes.js). Purement visuel.
// Règle : le casque garde la couleur et le motif du siège (la coiffe n'en couvre que le sommet), la bombe reste une boule noire
// (son compte à rebours se lit au centre : les ornements restent au bord), et le contraste renforcé garde le feu orange pour tous.
const TAU = Math.PI * 2;
export function creerTenues({ rr, oval }) {
  const FEU = { teinte: 'rgba(255,110,30,0.3)', couches: [['#c8261a', 0.94, 0], ['#ff6a1f', 0.76, 0], ['#ffc21f', 0.52, 1], ['#fff6c8', 0.26, 1]], lueur: '255,160,50', eclair: '255,200,90', onde: '255,236,170', gerbe: '255,190,70', sol: '#ff9a3c' };
  const FEU_FOLLET = { teinte: 'rgba(70,230,130,0.26)', couches: [['#0b5a3c', 0.94, 0], ['#1fb86a', 0.76, 0], ['#7dff8a', 0.5, 1], ['#f0ffe0', 0.26, 1]], lueur: '110,255,150', eclair: '150,255,170', onde: '200,255,210', gerbe: '140,255,150', sol: '#5cff9a' };
  return [
    {                                                     // Confiserie : toque de pâtissier, bombe glacée de sucre rose
      feu: FEU,
      coiffe(g, S, hy, dir, ink) {
        g.fillStyle = '#fffaf2'; g.strokeStyle = ink; g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(-6.4, hy - 8.4); g.quadraticCurveTo(-11, hy - 12, -8, hy - 15.6); g.quadraticCurveTo(-5.4, hy - 18.6, -2.8, hy - 16.8); g.quadraticCurveTo(0, hy - 21, 2.8, hy - 16.8); g.quadraticCurveTo(5.4, hy - 18.6, 8, hy - 15.6); g.quadraticCurveTo(11, hy - 12, 6.4, hy - 8.4); g.closePath(); g.fill(); g.stroke();
        g.strokeStyle = 'rgba(150,110,120,0.45)'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(-2.6, hy - 11); g.lineTo(-3, hy - 14.5); g.moveTo(2.6, hy - 11); g.lineTo(3, hy - 14.5); g.stroke();
        g.fillStyle = S.col; g.strokeStyle = ink; g.lineWidth = 1.1; g.beginPath(); rr(g, -6.8, hy - 10.6, 13.6, 3.2, 1.2); g.fill(); g.stroke();
      },
      bombe(g) {
        g.save(); g.beginPath(); g.arc(20, 21, 10.7, 0, TAU); g.clip();
        g.fillStyle = '#ff8fc4'; g.beginPath(); g.moveTo(6, 8); g.lineTo(34, 8); g.lineTo(34, 15); g.quadraticCurveTo(30.5, 19.4, 28.6, 15); g.quadraticCurveTo(26, 12.4, 23.6, 14.4); g.quadraticCurveTo(20.6, 18.4, 18, 14); g.quadraticCurveTo(15.6, 12, 13.6, 15.4); g.quadraticCurveTo(10.6, 20.4, 6, 15); g.closePath(); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); oval(g, 14.6, 12.8, 2.6, 0.9); g.fill();
        [['#ffe14d', 18, 12], ['#7ae8ff', 23, 12.2], ['#fff', 26.8, 13.8]].forEach(([c, x, y], i) => { g.save(); g.translate(x, y); g.rotate(i * 1.3 + 0.4); g.fillStyle = c; g.fillRect(-1.2, -0.45, 2.4, 0.9); g.restore(); });
        g.restore();
      },
    },
    {                                                     // Île au trésor : tricorne de pirate et bandana, boulet ceint de cordage
      feu: FEU,
      coiffe(g, S, hy, dir, ink) {
        const k = dir === 2 ? -1 : 1;
        g.fillStyle = S.col; g.strokeStyle = ink; g.lineWidth = 1; g.beginPath(); g.moveTo(-8.6 * k, hy - 6); g.quadraticCurveTo(-14 * k, hy - 5, -14.6 * k, hy - 0.4); g.lineTo(-11 * k, hy - 2.2); g.lineTo(-9.4 * k, hy + 0.6); g.closePath(); g.fill(); g.stroke();   // pan du bandana
        g.fillStyle = '#2a2230'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(-12.2, hy - 5.6); g.quadraticCurveTo(-7, hy - 11, -5.4, hy - 14.6); g.quadraticCurveTo(0, hy - 19, 5.4, hy - 14.6); g.quadraticCurveTo(7, hy - 11, 12.2, hy - 5.6); g.quadraticCurveTo(0, hy - 10.6, -12.2, hy - 5.6); g.closePath(); g.fill(); g.stroke();
        g.strokeStyle = '#f0c04a'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-10.8, hy - 6.6); g.quadraticCurveTo(0, hy - 11.6, 10.8, hy - 6.6); g.stroke();
        if (dir !== 3) { g.fillStyle = '#fff6e4'; g.beginPath(); g.arc(0, hy - 13.4, 1.9, 0, TAU); g.fill(); g.fillRect(-1.1, hy - 12.2, 2.2, 1.7); g.fillStyle = '#2a2230'; g.fillRect(-1.2, hy - 13.8, 0.9, 0.9); g.fillRect(0.3, hy - 13.8, 0.9, 0.9); }
      },
      bombe(g) {
        g.save(); g.beginPath(); g.arc(20, 21, 11, 0, TAU); g.clip();
        g.strokeStyle = '#5c4326'; g.lineWidth = 4.2; g.beginPath(); g.moveTo(7, 26.6); g.quadraticCurveTo(20, 32.6, 33, 26.6); g.stroke();
        g.strokeStyle = '#d8b072'; g.lineWidth = 2.8; g.stroke();
        g.strokeStyle = 'rgba(80,54,24,0.8)'; g.lineWidth = 0.8; g.beginPath(); for (let i = 0; i < 9; i++) { const x = 9 + i * 2.8, y = 29.6 - Math.abs(x - 20) * Math.abs(x - 20) * 0.017; g.moveTo(x - 0.8, y + 1.5); g.lineTo(x + 0.8, y - 1.5); } g.stroke(); g.restore();
      },
    },
    {                                                     // Manoir hanté : chapeau de sorcier, bombe chauve-souris, feux follets
      feu: FEU_FOLLET,
      coiffe(g, S, hy, dir, ink) {
        const k = dir === 2 ? -1 : 1;
        g.fillStyle = '#3b2a5c'; g.strokeStyle = ink; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-6.6, hy - 7.6); g.quadraticCurveTo(-3.4 * k - 1, hy - 14, 1.4 * k, hy - 18.6); g.quadraticCurveTo(4.4 * k, hy - 21.4, 7.6 * k, hy - 18); g.quadraticCurveTo(4.6 * k, hy - 17.4, 4.4 * k, hy - 14.6); g.quadraticCurveTo(5.6, hy - 11, 6.6, hy - 7.6); g.closePath(); g.fill(); g.stroke();
        g.beginPath(); oval(g, 0, hy - 7.4, 12, 2.8); g.fill(); g.stroke();
        g.fillStyle = S.col; g.beginPath(); g.moveTo(-6.2, hy - 8.6); g.quadraticCurveTo(0, hy - 6.6, 6.2, hy - 8.6); g.lineTo(5.4, hy - 11.4); g.quadraticCurveTo(0, hy - 9.6, -5.4, hy - 11.4); g.closePath(); g.fill();
        g.strokeStyle = '#ffd25a'; g.lineWidth = 1; g.strokeRect(-1.6, hy - 10.6, 3.2, 2.6);
      },
      bombe(g, remote, OL) {
        g.fillStyle = '#4a3370'; g.strokeStyle = OL; g.lineWidth = 1.1;
        for (const s of [-1, 1]) { const X = v => 20 + s * v; g.beginPath(); g.moveTo(X(10.4), 17); g.quadraticCurveTo(X(14), 11.4, X(19), 11.6); g.quadraticCurveTo(X(17), 15.4, X(18.4), 18.6); g.quadraticCurveTo(X(15.6), 18.2, X(14.6), 21.4); g.quadraticCurveTo(X(12.8), 20.6, X(11.2), 23); g.closePath(); g.fill(); g.stroke(); }
        g.strokeStyle = 'rgba(125,255,138,0.75)'; g.lineWidth = 1.2; g.beginPath(); g.arc(20, 21, 10, 0.5, Math.PI - 0.5); g.stroke();
      },
    },
  ];
}
