import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  handlePoint, hitTest, layerBounds, layerCorners, renderLayers, resizeFromHandle, rotationFromPointer, snapLayer,
  type Guide, type Handle, type Layer, type PreviewView, type PrintZone,
} from '@dprinting/core';
import { loadMockupImage, mockupFor } from '../mockup/render';
import { peekImage, useImageVersion } from '../lib/images';

type Props = {
  zone: PrintZone;
  /** Produit et vue affichés : la silhouette du produit est montrée en repère (le gris n'est pas imprimé). */
  productId?: string;
  /** Couleur du vêtement : il est teint dans cette couleur sous le design. */
  tintHex?: string;
  view?: PreviewView;
  layers: Layer[];
  selectedId: string | null;
  zoom: number;
  urls: Record<string, string>;
  onSelect: (id: string | null) => void;
  onEditText?: (id: string) => void;
  onUpdate: (id: string, patch: Partial<Layer>, key?: string) => void;
};

type DragState =
  | { mode: 'move'; id: string; start: Layer; pointer: { x: number; y: number } }
  | { mode: 'resize'; id: string; start: Layer; handle: Handle; pointer: { x: number; y: number } }
  | { mode: 'rotate'; id: string; start: Layer; pointer: { x: number; y: number } };

const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

function dashedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, dash = 4) {
  ctx.save();
  ctx.setLineDash([dash, dash]);
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
}

export function StudioCanvas({ zone, productId, tintHex, view, layers, selectedId, zoom, urls, onSelect, onEditText, onUpdate }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const tapRef = useRef<{ id: string; x: number; y: number } | null>(null);
  const [size, setSize] = useState({ width: 640, height: 520 });
  const [guides, setGuides] = useState<Guide[]>([]);
  const version = useImageVersion();
  const [silhouette, setSilhouette] = useState<{ img: HTMLImageElement; bbox: [number, number, number, number]; warp: 'none' | 'cylinder' } | null>(null);

  useEffect(() => {
    const mock = productId ? mockupFor({ id: productId }, view ?? 'face') : null;
    if (!mock) { setSilhouette(null); return; }
    let alive = true;
    loadMockupImage(mock.zone).then(img => { if (alive) setSilhouette({ img, bbox: mock.bbox, warp: mock.warp }); }).catch(() => { if (alive) setSilhouette(null); });
    return () => { alive = false; };
  }, [productId, view]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const observer = new ResizeObserver(entries => {
      const rect = entries[0]?.contentRect;
      if (rect) setSize({ width: Math.max(240, rect.width), height: Math.max(240, rect.height) });
    });
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  // Sur un produit à plat (tout sauf les objets qui font le tour), on édite directement sur la photo du produit :
  // le design est posé dessus (même rendu que l'aperçu) et la zone imprimable se place dans la photo.
  const mock = productId ? mockupFor({ id: productId }, view ?? 'face') : null;
  const photoMode = Boolean(mock && mock.warp !== 'cylinder');
  let ppm: number;
  let photoScale = 0;
  if (photoMode && mock) {
    const fitPhoto = Math.min((size.width - 24) / mock.width, Math.max(size.height - 24, 200) / mock.height);
    photoScale = Math.max(0.1, fitPhoto * zoom);
    ppm = Math.max(0.02, (photoScale * (mock.bbox[2] - mock.bbox[0])) / zone.widthMm);
  } else {
    // Le facteur de zoom s'appuie sur la place disponible : aucune déformation, uniquement une échelle.
    const fit = Math.min((size.width - 44) / zone.widthMm, (size.height - 44) / zone.heightMm);
    ppm = Math.max(0.25, fit * zoom);
  }
  const cssWidth = Math.max(1, Math.round(zone.widthMm * ppm));
  const cssHeight = Math.max(1, Math.round(zone.heightMm * ppm));
  const box = photoMode && mock
    ? { w: Math.round(mock.width * photoScale), h: Math.round(mock.height * photoScale), ox: Math.round(mock.bbox[0] * photoScale), oy: Math.round(mock.bbox[1] * photoScale) }
    : { w: cssWidth, h: cssHeight, ox: 0, oy: 0 };
  const selected = useMemo(() => layers.find(l => l.id === selectedId) ?? null, [layers, selectedId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    if (!photoMode) {
      // Fond du vêtement (le damier CSS reste visible hors de la zone utile).
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.fillRect(0, 0, cssWidth, cssHeight);

      // Grille millimétrique.
      ctx.save();
      for (let x = 10; x < zone.widthMm; x += 10) {
        ctx.strokeStyle = x % 50 === 0 ? 'rgba(10,13,20,0.10)' : 'rgba(10,13,20,0.045)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(Math.round(x * ppm) + 0.5, 0); ctx.lineTo(Math.round(x * ppm) + 0.5, cssHeight); ctx.stroke();
      }
      for (let y = 10; y < zone.heightMm; y += 10) {
        ctx.strokeStyle = y % 50 === 0 ? 'rgba(10,13,20,0.10)' : 'rgba(10,13,20,0.045)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, Math.round(y * ppm) + 0.5); ctx.lineTo(cssWidth, Math.round(y * ppm) + 0.5); ctx.stroke();
      }
      ctx.restore();
    }

    // Rendu réel des calques, par le même moteur que la 3D et l'export.
    renderLayers(ctx, layers, id => peekImage(id) ?? null, ppm);

    // Repère : ce qui est grisé sort du produit (ou reste caché autour de la gourde) et ne sera pas visible.
    if (silhouette && !photoMode) {
      const tmp = document.createElement('canvas');
      tmp.width = Math.round(cssWidth * dpr);
      tmp.height = Math.round(cssHeight * dpr);
      const t = tmp.getContext('2d');
      if (t) {
        t.fillStyle = 'rgba(110,120,140,0.5)';
        t.fillRect(0, 0, tmp.width, tmp.height);
        t.globalCompositeOperation = 'destination-out';
        if (silhouette.warp === 'cylinder') {
          t.fillRect(tmp.width * 0.25, 0, tmp.width * 0.5, tmp.height);
        } else {
          const [x0, y0, x1, y1] = silhouette.bbox;
          t.drawImage(silhouette.img, x0, y0, x1 - x0, y1 - y0, 0, 0, tmp.width, tmp.height);
        }
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(tmp, 0, 0);
        ctx.restore();
      }
    }

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layers, cssWidth, cssHeight, ppm, zone.widthMm, zone.heightMm, version, urls, silhouette, photoMode]);

  // Calque d'interaction : marge de sécurité, guides et poignées, au-dessus du produit (jamais mélangés à la photo).
  useEffect(() => {
    const canvas = overlayRef.current;
    if (!canvas) return;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    canvas.width = Math.round(box.w * dpr);
    canvas.height = Math.round(box.h * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, box.ox * dpr, box.oy * dpr);
    ctx.clearRect(-box.ox, -box.oy, box.w, box.h);
    // Marge de sécurité à 10 mm.
    ctx.strokeStyle = 'rgba(217,165,47,0.75)';
    ctx.lineWidth = 1;
    dashedRect(ctx, 10 * ppm, 10 * ppm, Math.max(0, cssWidth - 20 * ppm), Math.max(0, cssHeight - 20 * ppm), 5);

    // Guides d'alignement.
    ctx.strokeStyle = 'rgba(47,75,216,0.75)';
    ctx.lineWidth = 1;
    for (const guide of guides) {
      ctx.beginPath();
      if (guide.axis === 'x') { const x = guide.position * ppm + 0.5; ctx.moveTo(x, 0); ctx.lineTo(x, cssHeight); }
      else { const y = guide.position * ppm + 0.5; ctx.moveTo(0, y); ctx.lineTo(cssWidth, y); }
      ctx.stroke();
    }

    // Sélection.
    if (selected && !selected.locked) {
      const corners = layerCorners(selected).map(p => ({ x: p.x * ppm, y: p.y * ppm }));
      ctx.strokeStyle = '#2f4bd8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      corners.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.stroke();

      const handle = 9;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#2f4bd8';
      ctx.lineWidth = 1.5;
      for (const h of HANDLES) {
        const p = handlePoint(selected, h);
        ctx.beginPath();
        ctx.rect(p.x * ppm - handle / 2, p.y * ppm - handle / 2, handle, handle);
        ctx.fill();
        ctx.stroke();
      }
      // Poignée de rotation au-dessus du calque.
      const top = handlePoint(selected, 'n');
      const rx = top.x * ppm, ry = top.y * ppm - 26;
      ctx.beginPath();
      ctx.moveTo(top.x * ppm, top.y * ppm);
      ctx.lineTo(rx, ry);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rx, ry, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, selectedId, guides, cssWidth, cssHeight, box.w, box.h, box.ox, box.oy, ppm, zone.widthMm, zone.heightMm]);

  const pointOf = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: (event.clientX - rect.left - box.ox) / ppm, y: (event.clientY - rect.top - box.oy) / ppm };
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const point = pointOf(event);
    const threshold = 12 / ppm;

    tapRef.current = null;
    const textTap = () => { if (selected && selected.type === 'text') tapRef.current = { id: selected.id, x: event.clientX, y: event.clientY }; };
    if (selected && !selected.locked) {
      const rotation = handlePoint(selected, 'n');
      if (Math.hypot(point.x - rotation.x, point.y - (rotation.y - 26 / ppm)) <= threshold) {
        dragRef.current = { mode: 'rotate', id: selected.id, start: selected, pointer: point };
        event.currentTarget.setPointerCapture(event.pointerId);
        return;
      }
      for (const h of HANDLES) {
        const hp = handlePoint(selected, h);
        if (Math.abs(point.x - hp.x) <= threshold && Math.abs(point.y - hp.y) <= threshold) {
          dragRef.current = { mode: 'resize', id: selected.id, start: selected, handle: h, pointer: point };
          textTap();
          event.currentTarget.setPointerCapture(event.pointerId);
          return;
        }
      }
    }

    const hit = hitTest(layers, point.x, point.y, 2);
    onSelect(hit?.id ?? null);
    if (!hit || hit.locked) return;
    dragRef.current = { mode: 'move', id: hit.id, start: hit, pointer: point };
    tapRef.current = hit.type === 'text' ? { id: hit.id, x: event.clientX, y: event.clientY } : null;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const point = pointOf(event);

    if (drag.mode === 'move') {
      const dx = point.x - drag.pointer.x;
      const dy = point.y - drag.pointer.y;
      let next: Layer = { ...drag.start, x: drag.start.x + dx, y: drag.start.y + dy };
      const snap = snapLayer(next, zone, layers, 4 / ppm);
      next = { ...next, x: next.x + snap.dx, y: next.y + snap.dy };
      const b = layerBounds(next);
      let ox = 0, oy = 0;
      const width = b.maxX - b.minX, height = b.maxY - b.minY;
      if (width <= zone.widthMm) { if (b.minX < 0) ox = -b.minX; else if (b.maxX > zone.widthMm) ox = zone.widthMm - b.maxX; }
      if (height <= zone.heightMm) { if (b.minY < 0) oy = -b.minY; else if (b.maxY > zone.heightMm) oy = zone.heightMm - b.maxY; }
      setGuides(snap.guides);
      onUpdate(drag.id, { x: next.x + ox, y: next.y + oy }, `drag:${drag.id}`);
      return;
    }

    if (drag.mode === 'resize') {
      const keepAspect = event.shiftKey || (drag.start.type === 'image' && drag.handle.length === 2);
      const geometry = resizeFromHandle(drag.start, drag.handle, point, { keepAspect });
      const next = constrain({ ...drag.start, ...geometry }, zone);
      onUpdate(drag.id, { x: next.x, y: next.y, width: next.width, height: next.height }, `resize:${drag.id}`);
      return;
    }

    const angle = rotationFromPointer({ x: drag.start.x, y: drag.start.y }, point, event.shiftKey);
    const next = constrain({ ...drag.start, rotation: angle }, zone);
    onUpdate(drag.id, { x: next.x, y: next.y, rotation: next.rotation }, `rotate:${drag.id}`);
  };

  const endDrag = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const tap = tapRef.current;
    tapRef.current = null;
    // Un simple toucher sur un texte (sans le déplacer) ouvre sa modification.
    if (tap && event.type === 'pointerup' && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) < 6) onEditText?.(tap.id);
    dragRef.current = null;
    setGuides([]);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  return (
    <div ref={hostRef} className="relative flex min-h-[320px] w-full flex-1 items-center justify-center overflow-auto p-4 sm:p-6">
      <div
        className={photoMode ? 'relative shrink-0 rounded-2xl bg-[#efece5] shadow-lift' : 'relative shrink-0 checker shadow-lift'}
        style={{ width: box.w, height: box.h, touchAction: 'none' }}
      >
        {photoMode && mock ? (
          <img src={mock.photo} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full select-none" />
        ) : null}
        {photoMode && mock?.tint && tintHex ? (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundColor: tintHex, mixBlendMode: 'multiply', filter: 'brightness(1.04)',
              WebkitMaskImage: `url(${mock.tint})`, maskImage: `url(${mock.tint})`,
              WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat', WebkitMaskSize: '100% 100%', maskSize: '100% 100%',
            }}
          />
        ) : null}
        <canvas
          ref={canvasRef}
          className="pointer-events-none absolute block"
          style={{
            left: box.ox, top: box.oy, width: cssWidth, height: cssHeight,
            ...(photoMode && mock ? {
              mixBlendMode: 'multiply', filter: 'brightness(1.12)',
              WebkitMaskImage: `url(${mock.zone})`, maskImage: `url(${mock.zone})`,
              WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat',
              WebkitMaskSize: `${box.w}px ${box.h}px`, maskSize: `${box.w}px ${box.h}px`,
              WebkitMaskPosition: `${-box.ox}px ${-box.oy}px`, maskPosition: `${-box.ox}px ${-box.oy}px`,
            } : {}),
          }}
        />
        <canvas
          ref={overlayRef}
          className="absolute inset-0 block touch-none"
          style={{ width: box.w, height: box.h }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          role="img"
          aria-label={`Zone d'impression ${zone.label}, ${zone.widthMm} par ${zone.heightMm} millimètres`}
        />
        {photoMode ? null : (
          <span className="pointer-events-none absolute -top-6 left-0 text-[10px] font-semibold uppercase tracking-wider text-ink-400">
            {zone.widthMm} × {zone.heightMm} mm
          </span>
        )}
      </div>
    </div>
  );
}

/** Empêche un calque de sortir de la zone : réduit puis recentre. */
function constrain<T extends Layer>(layer: T, zone: PrintZone): T {
  const b = layerBounds(layer);
  const width = b.maxX - b.minX, height = b.maxY - b.minY;
  const k = Math.min(1, zone.widthMm / Math.max(width, 0.001), zone.heightMm / Math.max(height, 0.001));
  let next = layer;
  if (k < 1) {
    next = { ...layer, width: Math.max(2, layer.width * k), height: Math.max(0.5, layer.height * k) };
  }
  const nb = layerBounds(next);
  let dx = 0, dy = 0;
  if (nb.minX < 0) dx = -nb.minX; else if (nb.maxX > zone.widthMm) dx = zone.widthMm - nb.maxX;
  if (nb.minY < 0) dy = -nb.minY; else if (nb.maxY > zone.heightMm) dy = zone.heightMm - nb.maxY;
  return dx || dy ? { ...next, x: next.x + dx, y: next.y + dy } : next;
}
