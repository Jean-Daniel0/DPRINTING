import { useEffect, useRef, useState } from 'react';
import type { PreviewView, ProductDef } from '@dprinting/core';
import { PREVIEW_LABELS } from '@dprinting/core';
import { drawMockup, mockupFor, zoneIdForView } from '../mockup/render';
import { cn } from './ui';

type Props = {
  product: Pick<ProductDef, 'id' | 'name' | 'views'>;
  view: PreviewView;
  onViewChange?: (view: PreviewView) => void;
  /** Canevas des zones déjà dessinés par le studio (clé : id de la zone). */
  designs?: Record<string, HTMLCanvasElement>;
  /** Change à chaque modification du design pour redessiner l'aperçu. */
  version?: number;
  showControls?: boolean;
  className?: string;
};

/** Aperçu 2D du produit blanc avec le design de l'utilisateur dessus. */
export function MockupViewer({ product, view, onViewChange, designs, version = 0, showControls = true, className }: Props) {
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
    drawMockup(canvas, product, current, designs?.[zoneIdForView(current)] ?? null)
      .then(ok => { if (alive) setFailed(!ok && !mockupFor(product, current)); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [product, current, designs, version, box.w, box.h]);

  return (
    <div className={cn('relative overflow-hidden rounded-3xl bg-[#efece5]', className)}>
      <div ref={hostRef} className="absolute inset-0">
        <canvas ref={canvasRef} className="block h-full w-full" role="img" aria-label={`Aperçu ${PREVIEW_LABELS[current]} — ${product.name}`} />
      </div>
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
