import { useEffect, useRef, useState } from 'react';
import type { PreviewView, ProductDef } from '@dprinting/core';
import { PREVIEW_LABELS } from '@dprinting/core';
import { drawMockup, mockupFor, zoneIdForView } from '../mockup/render';
import { fitCircle, type Fit } from '../mockup/fit';
import { placementFor } from '../lib/demo';
import { Link } from '../lib/router';
import { cn } from './ui';

const ACTION_IMAGE = '/ton-logo.webp';
const ACTION_RATIO = 664 / 658; // hauteur / largeur de l'image « Ton logo ici »

type Props = {
  product: Pick<ProductDef, 'id' | 'name' | 'views'>;
  view: PreviewView;
  onViewChange?: (view: PreviewView) => void;
  /** Canevas des zones déjà dessinés par le studio (clé : id de la zone). */
  designs?: Record<string, HTMLCanvasElement>;
  /** Change à chaque modification du design pour redessiner l'aperçu. */
  version?: number;
  showControls?: boolean;
  /** Couleur du vêtement (le produit est teint dans cette couleur). */
  colorHex?: string;
  /** Image « Ton logo ici » posée sur le produit, qui sert de bouton vers cette page. */
  action?: { to: string; label: string };
  className?: string;
};

/** Aperçu 2D du produit blanc avec le design de l'utilisateur dessus. */
export function MockupViewer({ product, view, onViewChange, designs, version = 0, showControls = true, colorHex, action, className }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const [box, setBox] = useState({ w: 0, h: 0 });

  const current: PreviewView = product.views.includes(view) ? view : (product.views[0] ?? 'face');

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const observer = new ResizeObserver(entries => {
      const r = entries[0]?.contentRect;
      if (r) setBox({ w: Math.round(r.width), h: Math.round(r.height) });
    });
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !box.w || !box.h) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(box.w * dpr);
    canvas.height = Math.round(box.h * dpr);
    let alive = true;
    drawMockup(canvas, product, current, designs?.[zoneIdForView(current)] ?? null, { colorHex })
      .then(ok => { if (alive) setFailed(!ok && !mockupFor(product, current)); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [product, current, designs, version, box.w, box.h, colorHex]);

  // Position du bouton : l'endroit prévu pour le design, ajusté à la vraie zone imprimable du produit (cf. mockup/fit.ts).
  const mock = mockupFor(product, current);
  const [fit, setFit] = useState<Fit | null>(null);
  const hasAction = Boolean(action);
  useEffect(() => {
    setFit(null);
    if (!hasAction || !mock) return;
    let alive = true;
    const [x0, y0, x1, y1] = mock.bbox;
    const bw = x1 - x0, bh = y1 - y0;
    const place = placementFor(product.id, zoneIdForView(current), mock.warp === 'cylinder');
    const width = Math.min(place.w * bw * (mock.warp === 'cylinder' ? 1.6 : 1), bh * 0.9);
    fitCircle(mock, { cx: x0 + place.cx * bw, cy: y0 + place.cy * bh, r: width / 2 })
      .then(f => { if (alive) setFit(f); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [product.id, current, hasAction, mock]);

  let actionBox: { left: number; top: number; size: number } | null = null;
  if (action && mock && fit && box.w && box.h) {
    const pad = 0.06;
    const scale = Math.min(box.w * (1 - pad * 2) / mock.width, box.h * (1 - pad * 2) / mock.height);
    const offX = (box.w - mock.width * scale) / 2, offY = (box.h - mock.height * scale) / 2;
    // L'anneau de l'image remplit ~98 % de sa largeur : le diamètre du cercle ajusté donne la largeur de l'image.
    const size = Math.max(fit.r * 2 * scale * 1.02, 72); // 72 px minimum pour rester lisible et touchable
    const cx = offX + fit.cx * scale, cy = offY + fit.cy * scale, half = size / 2, halfH = (size * ACTION_RATIO) / 2;
    actionBox = {
      size,
      left: Math.min(Math.max(cx - half, 4), box.w - size - 4),
      top: Math.min(Math.max(cy - halfH, 4), box.h - halfH * 2 - 4),
    };
  }

  return (
    <div className={cn('relative overflow-hidden rounded-3xl bg-[#efece5]', className)}>
      <div ref={hostRef} className="absolute inset-0">
        <canvas ref={canvasRef} className="block h-full w-full" role="img" aria-label={`Aperçu ${PREVIEW_LABELS[current]} — ${product.name}`} />
      </div>
      {actionBox && action ? (
        <Link
          to={action.to}
          aria-label={action.label}
          title={action.label}
          className="absolute block rounded-full transition duration-200 hover:scale-105 focus-visible:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-950 active:scale-95"
          style={{ left: actionBox.left, top: actionBox.top, width: actionBox.size, filter: 'drop-shadow(0 6px 12px rgba(10,13,20,0.22))' }}
        >
          <img src={ACTION_IMAGE} alt="" draggable={false} className="block h-auto w-full select-none" />
        </Link>
      ) : null}
      {failed ? <p className="absolute inset-0 grid place-items-center p-6 text-center text-xs text-ink-500">Aperçu indisponible pour ce produit.</p> : null}
      {showControls && product.views.length > 1 ? (
        <div className="absolute inset-x-0 bottom-0 flex justify-center p-3">
          <div className="flex gap-1 rounded-full border border-white/60 bg-white/80 p-1 shadow-soft backdrop-blur">
            {product.views.map(v => (
              <button
                key={v}
                type="button"
                onClick={() => onViewChange?.(v)}
                aria-pressed={current === v}
                className={cn(
                  'min-h-8 rounded-full px-4 text-[11px] font-bold uppercase tracking-wider transition',
                  current === v ? 'bg-ink-950 text-paper' : 'text-ink-600 hover:text-ink-950',
                )}
              >
                {PREVIEW_LABELS[v]}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
