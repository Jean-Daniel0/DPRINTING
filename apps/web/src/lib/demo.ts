// Design d'exemple affiché sur les produits : le logo DPRINTING, centré sur chaque zone sans déformation.
import { useEffect, useState } from 'react';
import type { ProductDef } from '@dprinting/core';
import { loadMockupImage } from '../mockup/render';

const DEMO_LOGO = '/demo-logo.webp';

export function useDemoLogo(): HTMLImageElement | null {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    let alive = true;
    loadMockupImage(DEMO_LOGO).then(i => { if (alive) setImg(i); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  return img;
}

export type Placement = { cx: number; cy: number; w: number };
// Placement du logo (fractions de la zone), d'après les exemples fournis : grand logo au centre de la poitrine sous le col,
// petit logo sur la poitrine du polo, logo sur la face avant de la casquette et du bob.
const PLACEMENT: Record<string, Placement> = {
  hoodie: { cx: 0.5, cy: 0.44, w: 0.48 },
  sweat: { cx: 0.5, cy: 0.42, w: 0.48 },
  tshirt: { cx: 0.5, cy: 0.4, w: 0.46 },
  polo: { cx: 0.66, cy: 0.19, w: 0.2 },
  'polo-femme': { cx: 0.66, cy: 0.19, w: 0.2 },
  chemise: { cx: 0.66, cy: 0.2, w: 0.18 },
  'tshirt-femme': { cx: 0.5, cy: 0.4, w: 0.46 },
  'tshirt-homme': { cx: 0.5, cy: 0.4, w: 0.46 },
  legging: { cx: 0.3, cy: 0.22, w: 0.2 },
  'legging:back': { cx: 0.5, cy: 0.16, w: 0.3 },
  'pantalon-evase': { cx: 0.3, cy: 0.3, w: 0.18 },
  'pantalon-evase:back': { cx: 0.5, cy: 0.2, w: 0.3 },
  toile: { cx: 0.5, cy: 0.5, w: 0.6 },
  'tshirt-femme:back': { cx: 0.5, cy: 0.3, w: 0.45 },
  'tshirt-homme:back': { cx: 0.5, cy: 0.3, w: 0.45 },
  maillot: { cx: 0.5, cy: 0.45, w: 0.5 },
  rollup: { cx: 0.5, cy: 0.4, w: 0.7 },
  'polo:back': { cx: 0.5, cy: 0.3, w: 0.45 },
  'polo-femme:back': { cx: 0.5, cy: 0.3, w: 0.45 },
  'chemise:back': { cx: 0.5, cy: 0.3, w: 0.45 },
  casquette: { cx: 0.5, cy: 0.33, w: 0.5 },
  bob: { cx: 0.5, cy: 0.31, w: 0.38 },
  short: { cx: 0.8, cy: 0.74, w: 0.33 },
  body: { cx: 0.5, cy: 0.3, w: 0.5 },
  'body:back': { cx: 0.46, cy: 0.62, w: 0.5 },
  'short:back': { cx: 0.42, cy: 0.5, w: 0.33 },
  sac: { cx: 0.5, cy: 0.5, w: 0.55 },
};

/** Placement (fractions de la zone) du logo d'exemple d'un produit, pour poser d'autres éléments au même endroit. */
export function placementFor(productId: string, zoneId: string, wrap = false): Placement {
  if (wrap) return { cx: 0.5, cy: 0.5, w: 0.3 };
  return PLACEMENT[`${productId}:${zoneId}`] ?? PLACEMENT[productId] ?? { cx: 0.5, cy: 0.5, w: 0.5 };
}

/** Un canevas par zone, à la proportion réelle de la zone ; sur un objet qui fait le tour, le logo reste dans la moitié visible. */
export function demoDesigns(product: Pick<ProductDef, 'id' | 'zones'>, logo: HTMLImageElement): Record<string, HTMLCanvasElement> {
  const out: Record<string, HTMLCanvasElement> = {};
  for (const zone of product.zones) {
    const ppm = Math.min(6, 1100 / zone.widthMm);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(zone.widthMm * ppm);
    canvas.height = Math.round(zone.heightMm * ppm);
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    const place = zone.wrap ? { cx: 0.5, cy: 0.5, w: 0.3 } : (PLACEMENT[`${product.id}:${zone.id}`] ?? PLACEMENT[product.id] ?? { cx: 0.5, cy: 0.5, w: 0.5 });
    const w = canvas.width * place.w;
    const h = w * (logo.height / logo.width);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(logo, canvas.width * place.cx - w / 2, canvas.height * place.cy - h / 2, w, h);
    out[zone.id] = canvas;
  }
  return out;
}
