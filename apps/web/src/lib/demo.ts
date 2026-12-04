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

/** Un canevas par zone, à la proportion réelle de la zone ; sur un objet qui fait le tour, le logo reste dans la moitié visible. */
export function demoDesigns(product: Pick<ProductDef, 'zones'>, logo: HTMLImageElement): Record<string, HTMLCanvasElement> {
  const out: Record<string, HTMLCanvasElement> = {};
  for (const zone of product.zones) {
    const ppm = Math.min(6, 1100 / zone.widthMm);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(zone.widthMm * ppm);
    canvas.height = Math.round(zone.heightMm * ppm);
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    const maxW = canvas.width * (zone.wrap ? 0.3 : 0.5);
    const maxH = canvas.height * (zone.wrap ? 0.7 : 0.45);
    const k = Math.min(maxW / logo.width, maxH / logo.height);
    const w = logo.width * k, h = logo.height * k;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(logo, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
    out[zone.id] = canvas;
  }
  return out;
}
