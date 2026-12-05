// Ajuste un bouton rond à la zone imprimable réelle : il reste dans le tissu (jamais sur les cheveux, les bras ou le fond),
// le plus près possible de l'endroit prévu pour le design, à la taille voulue ou à la plus grande qui rentre.
import { loadMockupImage } from './render';
import type { MockupView } from './mockups';

export type Fit = { cx: number; cy: number; r: number }; // en pixels de la photo

type Field = { dist: Float32Array; sw: number; sh: number; k: number };
const fields = new Map<string, Promise<Field>>();

/** Distance (en pixels de la photo) de chaque point de la zone jusqu'au bord le plus proche. */
function distanceField(view: MockupView): Promise<Field> {
  let p = fields.get(view.zone);
  if (!p) {
    p = loadMockupImage(view.zone).then(img => {
      const sw = 160, sh = Math.max(1, Math.round((sw * view.height) / view.width));
      const c = document.createElement('canvas');
      c.width = sw; c.height = sh;
      const ctx = c.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0, sw, sh);
      const data = ctx.getImageData(0, 0, sw, sh).data;
      const INF = 1e6;
      const d = new Float32Array(sw * sh);
      for (let i = 0; i < d.length; i += 1) d[i] = data[i * 4 + 3] > 128 ? INF : 0;
      const at = (x: number, y: number) => (x < 0 || y < 0 || x >= sw || y >= sh ? 0 : d[y * sw + x]);
      // Transformée de distance « chamfer » en deux passes (hors image = hors zone).
      for (let y = 0; y < sh; y += 1) for (let x = 0; x < sw; x += 1) {
        const i = y * sw + x;
        if (d[i] === 0) continue;
        d[i] = Math.min(d[i], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.414, at(x + 1, y - 1) + 1.414);
      }
      for (let y = sh - 1; y >= 0; y -= 1) for (let x = sw - 1; x >= 0; x -= 1) {
        const i = y * sw + x;
        if (d[i] === 0) continue;
        d[i] = Math.min(d[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.414, at(x - 1, y + 1) + 1.414);
      }
      return { dist: d, sw, sh, k: view.width / sw };
    });
    fields.set(view.zone, p);
  }
  return p;
}

/**
 * @param want  centre et rayon souhaités (pixels de la photo)
 * Renvoie le cercle qui rentre dans la zone : le rayon voulu s'il tient, sinon le plus grand possible à proximité.
 */
export async function fitCircle(view: MockupView, want: Fit): Promise<Fit> {
  const { dist, sw, sh, k } = await distanceField(view);
  const [x0, y0, x1, y1] = view.bbox;
  const rx = (x1 - x0) * 0.22, ry = (y1 - y0) * 0.14; // on ne s'éloigne pas trop de l'endroit prévu
  let best: Fit | null = null, bestScore = -Infinity;
  const gx0 = Math.max(0, Math.floor((want.cx - rx) / k)), gx1 = Math.min(sw - 1, Math.ceil((want.cx + rx) / k));
  const gy0 = Math.max(0, Math.floor((want.cy - ry) / k)), gy1 = Math.min(sh - 1, Math.ceil((want.cy + ry) / k));
  for (let gy = gy0; gy <= gy1; gy += 1) for (let gx = gx0; gx <= gx1; gx += 1) {
    const room = dist[gy * sw + gx] * k; // rayon maximal qui rentre ici
    if (room <= 0) continue;
    const r = Math.min(room, want.r);
    const px = (gx + 0.5) * k, py = (gy + 0.5) * k;
    const away = Math.hypot(px - want.cx, py - want.cy) / Math.max(1, want.r);
    // Priorité : la taille voulue, puis la proximité de l'endroit prévu.
    const score = r / want.r - 0.18 * away;
    if (score > bestScore) { bestScore = score; best = { cx: px, cy: py, r }; }
  }
  return best ?? want;
}
