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

/** Pose le canevas du design sur le produit, à la résolution de la photo. */
export async function composeProduct(view: MockupView, design: HTMLCanvasElement | null): Promise<HTMLCanvasElement> {
  const [photo, mask] = await Promise.all([loadMockupImage(view.photo), loadMockupImage(view.zone)]);
  const [out, ctx] = layer(view.width, view.height);
  ctx.drawImage(photo, 0, 0, view.width, view.height);
  if (!design || !design.width || !design.height) return out;

  const [x0, y0, x1, y1] = view.bbox;
  const bw = x1 - x0, bh = y1 - y0;
  const [d, dctx] = layer(view.width, view.height);
  if (view.warp === 'cylinder') {
    // Le motif fait le tour : on ne voit que la moitié centrale, plus serrée vers les bords du cylindre.
    for (let i = 0; i < bw; i += 1) {
      const t = ((i + 0.5) / bw) * 2 - 1;
      const theta = Math.asin(Math.max(-0.999, Math.min(0.999, t)));
      const u = 0.5 + theta / (2 * Math.PI);
      const du = Math.min(0.06, (1 / (2 * Math.PI)) * (1 / Math.sqrt(1 - t * t)) * (2 / bw));
      const sx = Math.max(0, Math.min(design.width - 1, (u - du / 2) * design.width));
      dctx.drawImage(design, sx, 0, Math.max(1, du * design.width), design.height, x0 + i, y0, 1.5, bh);
    }
  } else {
    dctx.drawImage(design, 0, 0, design.width, design.height, x0, y0, bw, bh);
  }
  // Seule la partie imprimable du produit reçoit le design (jamais le cintre, le bouchon, les bras du mannequin…).
  dctx.globalCompositeOperation = 'destination-in';
  dctx.drawImage(mask, 0, 0, view.width, view.height);

  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  // Le blanc des photos n'est jamais à 100 % : on compense pour garder des couleurs fidèles.
  if ('filter' in ctx) (ctx as CanvasRenderingContext2D).filter = 'brightness(1.12)';
  ctx.drawImage(d, 0, 0);
  ctx.restore();
  return out;
}

/** Dessine le produit (avec son design) dans un canevas de sortie, centré avec une marge. */
export async function drawMockup(
  target: HTMLCanvasElement,
  product: Pick<ProductDef, 'id'>,
  view: PreviewView,
  design: HTMLCanvasElement | null,
  options: { background?: string; padding?: number } = {},
): Promise<boolean> {
  const mock = mockupFor(product, view);
  const ctx = target.getContext('2d');
  if (!ctx) return false;
  ctx.clearRect(0, 0, target.width, target.height);
  if (options.background) { ctx.fillStyle = options.background; ctx.fillRect(0, 0, target.width, target.height); }
  if (!mock) return false;
  const composed = await composeProduct(mock, design);
  const pad = options.padding ?? 0.06;
  const scale = Math.min(target.width * (1 - pad * 2) / mock.width, target.height * (1 - pad * 2) / mock.height);
  const w = mock.width * scale, h = mock.height * scale;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(composed, (target.width - w) / 2, (target.height - h) / 2, w, h);
  return true;
}

/** Aperçu de commande (PNG) : fond neutre, mêmes dimensions pour toutes les vues. */
export async function renderPreviewBlob(
  product: Pick<ProductDef, 'id'>, view: PreviewView, design: HTMLCanvasElement | null, width = 1200, height = 1500,
): Promise<Blob> {
  const [canvas] = layer(width, height);
  await drawMockup(canvas, product, view, design, { background: '#f1eee8', padding: 0.08 });
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Impossible de générer l’aperçu.'))), 'image/png'));
}
