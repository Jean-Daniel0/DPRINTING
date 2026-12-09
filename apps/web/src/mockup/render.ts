// Aperçu sur photo : le design est posé sur la photo du produit blanc (même principe que la sublimation :
// l'encre se mélange au blanc et garde les plis et les ombres du tissu). Un seul rendu sert à l'écran et aux aperçus de commande.
import type { PreviewView, ProductDef } from '@dprinting/core';
import { MOCKUPS, type MockupView } from './mockups';

const cache = new Map<string, Promise<HTMLImageElement>>();
export function loadMockupImage(url: string): Promise<HTMLImageElement> {
  let p = cache.get(url);
  if (!p) {
    p = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => { cache.delete(url); reject(new Error(`Image d’aperçu introuvable : ${url}`)); };
      img.src = url;
    });
    cache.set(url, p);
  }
  return p;
}

export const mockupFor = (product: Pick<ProductDef, 'id'>, view: PreviewView): MockupView | null => MOCKUPS[product.id]?.[view] ?? null;
export const zoneIdForView = (view: PreviewView): string => (view === 'back' ? 'back' : 'front');

function layer(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  return [c, c.getContext('2d')!];
}

const hexToRgb = (hex: string): [number, number, number] | null => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** Teint le vêtement de la couleur choisie en gardant les plis et les ombres du tissu (même principe que l'encre : on multiplie). */
async function tintGarment(ctx: CanvasRenderingContext2D, photo: HTMLImageElement, view: MockupView, colorHex: string): Promise<void> {
  const rgb = hexToRgb(colorHex);
  if (!rgb || !view.tint) return;
  // Le blanc des photos n'est jamais à 255 : on compense pour que le blanc reste identique à la photo d'origine.
  const [r, g, b] = rgb.map(c => Math.min(255, Math.round((c * 255) / 245)));
  if (r >= 252 && g >= 252 && b >= 252) return;
  const tint = await loadMockupImage(view.tint);
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const [t, tctx] = layer(W, H);
  tctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
  tctx.fillRect(0, 0, W, H);
  tctx.globalCompositeOperation = 'destination-in';
  tctx.drawImage(tint, 0, 0, W, H);
  tctx.drawImage(photo, 0, 0, W, H); // jamais de couleur hors du produit (fond transparent de la photo)
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(t, 0, 0);
  ctx.restore();
}


/** Flou rapide (moyenne glissante, deux passes) sur une image à un canal. */
function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
  const n = 2 * r + 1;
  for (let y = 0; y < h; y += 1) {
    let acc = 0; const row = y * w;
    for (let x = -r; x <= r; x += 1) acc += src[row + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x += 1) {
      tmp[row + x] = acc / n;
      acc += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x += 1) {
    let acc = 0;
    for (let y = -r; y <= r; y += 1) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y += 1) {
      out[y * w + x] = acc / n;
      acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  return out;
}

const lumaMaps = new Map<string, { w: number; h: number; luma: Float32Array; coarse: Float32Array; dx: Float32Array; dy: Float32Array; gain: number }>();

/** Relief du tissu tiré de la photo : plis, ombres, grain. Calculé une fois par photo. */
function fabricMaps(key: string, photo: HTMLImageElement, w: number, h: number) {
  const hit = lumaMaps.get(key);
  if (hit) return hit;
  const [c, cctx] = layer(w, h);
  cctx.drawImage(photo, 0, 0, w, h);
  const px = cctx.getImageData(0, 0, w, h).data;
  const luma = new Float32Array(w * h), alpha = new Float32Array(w * h), la = new Float32Array(w * h);
  const vals: number[] = [];
  for (let i = 0; i < w * h; i += 1) {
    const a = px[i * 4 + 3] / 255;
    const l = (0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]) / 255;
    luma[i] = l; alpha[i] = a; la[i] = l * a;
    if (a > 0.98 && i % 7 === 0) vals.push(l);
  }
  // Moyenne locale sans tenir compte du fond transparent (sinon les bords s'assombrissent).
  const bl = boxBlur(la, w, h, 9), ba = boxBlur(alpha, w, h, 9);
  const coarse = new Float32Array(w * h);
  for (let i = 0; i < coarse.length; i += 1) coarse[i] = ba[i] > 0.05 ? bl[i] / ba[i] : luma[i];
  // Le tissu blanc n'est jamais à 100 % sur la photo : on remonte sa luminosité typique à blanc.
  vals.sort((a, b) => a - b);
  const ref = vals.length ? vals[Math.floor(vals.length * 0.9)] : 0.9;
  const smooth = boxBlur(la, w, h, 2);
  const dx = new Float32Array(w * h), dy = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y += 1) for (let x = 1; x < w - 1; x += 1) {
    const i = y * w + x;
    dx[i] = smooth[i + 1] - smooth[i - 1];
    dy[i] = smooth[i + w] - smooth[i - w];
  }
  const m = { w, h, luma, coarse, dx, dy, gain: Math.min(1.4, 1 / Math.max(0.55, ref)) };
  lumaMaps.set(key, m);
  return m;
}

/** Fait « entrer » l'impression dans le tissu : elle suit les plis, prend les ombres et la lumière, en gardant les détails nets.
 *  `k` = rapport entre la résolution de travail et celle des cartes du tissu (calculées sur la photo d'origine). */
function inkIntoFabric(base: CanvasRenderingContext2D, designLayer: HTMLCanvasElement, maps: ReturnType<typeof fabricMaps>, k: number): void {
  const W = designLayer.width, H = designLayer.height;
  const ink = designLayer.getContext('2d')!.getImageData(0, 0, W, H).data;
  const img = base.getImageData(0, 0, W, H);
  const out = img.data;
  const covered = new Uint8Array(W * H);
  const WARP = 55 * k; // déformation maximale en pixels : suit les plis sans casser les lignes droites
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const p = y * W + x;
    const mi = Math.min(maps.h - 1, Math.floor(y / k)) * maps.w + Math.min(maps.w - 1, Math.floor(x / k));
    // Point de l'impression qui se trouve sous ce pixel, décalé selon la pente des plis.
    const sx = x - maps.dx[mi] * WARP, sy = y - maps.dy[mi] * WARP;
    const x0 = Math.max(0, Math.min(W - 2, Math.floor(sx))), y0 = Math.max(0, Math.min(H - 2, Math.floor(sy)));
    const fx = Math.max(0, Math.min(1, sx - x0)), fy = Math.max(0, Math.min(1, sy - y0));
    const k00 = (y0 * W + x0) * 4, k10 = k00 + 4, k01 = k00 + W * 4, k11 = k01 + 4;
    const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
    const a00 = ink[k00 + 3] * w00, a10 = ink[k10 + 3] * w10, a01 = ink[k01 + 3] * w01, a11 = ink[k11 + 3] * w11;
    const tot = a00 + a10 + a01 + a11;
    const a = tot / 255;
    if (a < 0.004) continue;
    covered[p] = 1;
    // Lumière : les plis et les ombres de la photo, renforcés, jouent sur l'encre comme sur le tissu.
    const detail = (maps.luma[mi] - maps.coarse[mi]) / Math.max(0.35, maps.coarse[mi]);
    const tone = Math.pow(Math.min(1.2, maps.coarse[mi] * maps.gain), 1.35) * maps.gain;
    const shade = Math.max(0.5, Math.min(1.35, tone * (1 + 1.9 * detail)));
    for (let c = 0; c < 3; c += 1) {
      // Les pixels du calque ne sont pas prémultipliés : on pondère la couleur par l'opacité.
      const col = (ink[k00 + c] * a00 + ink[k10 + c] * a10 + ink[k01 + c] * a01 + ink[k11 + c] * a11) / tot;
      const fabric = out[p * 4 + c];
      // L'encre de sublimation est absorbée par le tissu : un peu de blanc du tissu reste visible.
      const v = fabric * (1 - a) + fabric * (col / 255) * shade * a;
      out[p * 4 + c] = v > 255 ? 255 : v < 0 ? 0 : v;
    }
  }
  // Netteté : l'interpolation des plis adoucit légèrement l'image, on la redresse là où il y a de l'impression.
  const src = new Uint8ClampedArray(out);
  const S = 0.35;
  for (let y = 1; y < H - 1; y += 1) for (let x = 1; x < W - 1; x += 1) {
    const p = y * W + x;
    if (!covered[p]) continue;
    for (let c = 0; c < 3; c += 1) {
      const i = p * 4 + c;
      const v = src[i] * (1 + 4 * S) - S * (src[i - 4] + src[i + 4] + src[i - W * 4] + src[i + W * 4]);
      out[i] = v > 255 ? 255 : v < 0 ? 0 : v;
    }
  }
  base.putImageData(img, 0, 0);
}

/** Pose le canevas du design sur le produit, à la résolution de la photo. */
export async function composeProduct(view: MockupView, design: HTMLCanvasElement | null, colorHex?: string, quality: 1 | 2 = 1): Promise<HTMLCanvasElement> {
  const [photo, mask] = await Promise.all([loadMockupImage(view.photo), loadMockupImage(view.zone)]);
  const k = quality; // 2 = travail en double résolution : design plus net sur grand écran (téléphone, commande)
  const W = view.width * k, H = view.height * k;
  const [out, ctx] = layer(W, H);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo, 0, 0, W, H);
  if (colorHex) await tintGarment(ctx, photo, view, colorHex);
  if (!design || !design.width || !design.height) return out;

  const [x0, y0, x1, y1] = view.bbox.map(v => v * k) as [number, number, number, number];
  const bw = x1 - x0, bh = y1 - y0;
  const [d, dctx] = layer(W, H);
  dctx.imageSmoothingQuality = 'high';
  if (view.warp === 'cylinder') {
    // Le motif fait le tour : on ne voit que la moitié centrale, plus serrée vers les bords du cylindre.
    for (let i = 0; i < bw; i += 1 / k) {
      const t = ((i + 0.5) / bw) * 2 - 1;
      const theta = Math.asin(Math.max(-0.999, Math.min(0.999, t)));
      const u = 0.5 + theta / (2 * Math.PI);
      const du = Math.min(0.06, (1 / (2 * Math.PI)) * (1 / Math.sqrt(1 - t * t)) * (2 / bw));
      const sx = Math.max(0, Math.min(design.width - 1, (u - du / 2) * design.width));
      dctx.drawImage(design, sx, 0, Math.max(1, du * design.width), design.height, x0 + i, y0, 1.5 * k, bh);
    }
  } else {
    dctx.drawImage(design, 0, 0, design.width, design.height, x0, y0, bw, bh);
  }
  // Seule la partie imprimable du produit reçoit le design (jamais le cintre, le bouchon, les bras du mannequin…).
  dctx.globalCompositeOperation = 'destination-in';
  dctx.drawImage(mask, 0, 0, W, H);

  if (view.warp === 'cylinder') {
    // Mug et gourde (céramique, aluminium) : pas de plis de tissu, le design est simplement multiplié sur la photo.
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    // Le blanc des photos n'est jamais à 100 % : on compense pour garder des couleurs fidèles.
    if ('filter' in ctx) (ctx as CanvasRenderingContext2D).filter = 'brightness(1.12)';
    ctx.drawImage(d, 0, 0);
    ctx.restore();
  } else {
    inkIntoFabric(ctx, d, fabricMaps(view.photo, photo, view.width, view.height), k);
  }
  return out;
}

/** Dessine le produit (avec son design) dans un canevas de sortie, centré avec une marge. */
export async function drawMockup(
  target: HTMLCanvasElement,
  product: Pick<ProductDef, 'id'>,
  view: PreviewView,
  design: HTMLCanvasElement | null,
  options: { background?: string; padding?: number; colorHex?: string; quality?: 1 | 2 } = {},
): Promise<boolean> {
  const mock = mockupFor(product, view);
  const ctx = target.getContext('2d');
  if (!ctx) return false;
  ctx.clearRect(0, 0, target.width, target.height);
  if (options.background) { ctx.fillStyle = options.background; ctx.fillRect(0, 0, target.width, target.height); }
  if (!mock) return false;
  const pad = options.padding ?? 0.06;
  const scale = Math.min(target.width * (1 - pad * 2) / mock.width, target.height * (1 - pad * 2) / mock.height);
  // Écran qui montre le produit plus grand que la photo (téléphone, commande) : on travaille en double résolution pour garder le design net.
  const composed = await composeProduct(mock, design, options.colorHex, options.quality ?? (scale > 1.15 ? 2 : 1));
  const w = mock.width * scale, h = mock.height * scale;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(composed, (target.width - w) / 2, (target.height - h) / 2, w, h);
  return true;
}

/** Aperçu de commande (JPEG léger, fond opaque, envoi rapide même en 4G) : fond neutre, mêmes dimensions pour toutes les vues. */
export async function renderPreviewBlob(
  product: Pick<ProductDef, 'id'>, view: PreviewView, design: HTMLCanvasElement | null, width = 1200, height = 1500, colorHex?: string,
): Promise<Blob> {
  const [canvas] = layer(width, height);
  await drawMockup(canvas, product, view, design, { background: '#f1eee8', padding: 0.08, colorHex, quality: 2 });
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Impossible de générer l’aperçu.'))), 'image/jpeg', 0.9));
}
