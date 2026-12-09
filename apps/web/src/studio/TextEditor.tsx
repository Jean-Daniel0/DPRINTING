import { useEffect, useRef } from 'react';
import type { TextLayer } from '@dprinting/core';
import { Modal, cn } from '../components/ui';
import { STUDIO_FONTS, fontWeights } from './fonts';

const COLORS = ['#11151f', '#ffffff', '#f2c14e', '#2f4bd8', '#c83535', '#1f9d76', '#6a3fa0', '#e8731c', '#e84393', '#9aa0a6'];
const GROUPS = ['Classique', 'Titres épais', 'Élégant', 'Écriture', 'Fun'];

type Props = {
  layer: TextLayer | null;
  onClose: () => void;
  onText: (text: string) => void;
  onFont: (family: string) => void;
  onWeight: (weight: number) => void;
  onColor: (hex: string) => void;
  onRemove: () => void;
};

/** Fenêtre simple pour écrire et habiller un texte : ouverte dès l'ajout, ou en touchant le texte sur le produit. */
export function TextEditor({ layer, onClose, onText, onFont, onWeight, onColor, onRemove }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const id = layer?.id;
  useEffect(() => {
    if (!id) return;
    const t = window.setTimeout(() => { ref.current?.focus(); ref.current?.select(); }, 60);
    return () => window.clearTimeout(t);
  }, [id]);

  if (!layer) return null;
  const weights = fontWeights(layer.fontFamily);
  return (
    <Modal open onClose={onClose} title="Votre texte">
      <textarea
        ref={ref}
        value={layer.text}
        rows={2}
        maxLength={200}
        onChange={event => onText(event.target.value)}
        placeholder="Écrivez ici…"
        aria-label="Texte à imprimer"
        className="w-full resize-none rounded-2xl border border-ink-200 bg-white px-4 py-3 text-lg outline-none focus:border-cobalt focus:ring-2 focus:ring-cobalt/15"
        style={{ fontFamily: `"${layer.fontFamily}", Inter, sans-serif`, fontWeight: layer.fontWeight, fontStyle: layer.italic ? 'italic' : 'normal' }}
      />

      <p className="mb-1.5 mt-4 text-[10px] font-bold uppercase tracking-wider text-ink-400">Couleur</p>
      <div className="flex flex-wrap gap-2">
        {COLORS.map(c => (
          <button key={c} type="button" onClick={() => onColor(c)} aria-label={`Couleur ${c}`} className={cn('h-9 w-9 rounded-full border-2', layer.fill.toLowerCase() === c ? 'border-ink-950 ring-2 ring-ink-950/10' : 'border-white shadow-[0_0_0_1px_rgba(10,13,20,0.18)]')} style={{ backgroundColor: c }} />
        ))}
        <label className="relative grid h-9 w-9 cursor-pointer place-items-center overflow-hidden rounded-full border border-dashed border-ink-300 text-[10px] font-bold text-ink-500" title="Autre couleur">
          +
          <input type="color" value={/^#[0-9a-f]{6}$/i.test(layer.fill) ? layer.fill : '#11151f'} onChange={event => onColor(event.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Autre couleur" />
        </label>
      </div>

      <p className="mb-1.5 mt-4 text-[10px] font-bold uppercase tracking-wider text-ink-400">Police</p>
      <div className="max-h-[34dvh] space-y-3 overflow-y-auto pr-1">
        {GROUPS.map(group => (
          <div key={group}>
            <p className="mb-1 text-[10px] font-semibold text-ink-400">{group}</p>
            <div className="grid grid-cols-2 gap-1.5">
              {STUDIO_FONTS.filter(f => f.group === group).map(f => (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => onFont(f.value)}
                  className={cn('truncate rounded-xl border px-3 py-2 text-left text-base leading-tight transition', layer.fontFamily === f.value ? 'border-ink-950 bg-ink-950 text-paper' : 'border-ink-200 bg-white hover:border-ink-950')}
                  style={{ fontFamily: `"${f.value}", Inter, sans-serif`, fontWeight: f.weights.includes(700) ? 700 : 400 }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      {weights.length > 1 ? (
        <div className="mt-3 flex items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-ink-400">Épaisseur</span>
          <div className="flex gap-1">
            {weights.map(w => (
              <button key={w} type="button" onClick={() => onWeight(w)} className={cn('min-h-9 rounded-full px-3 text-xs font-semibold', layer.fontWeight === w ? 'bg-ink-950 text-paper' : 'border border-ink-200 bg-white text-ink-600')}>
                {w <= 400 ? 'Fin' : w <= 600 ? 'Moyen' : w <= 700 ? 'Gras' : 'Très gras'}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mt-5 flex gap-2">
        <button type="button" onClick={onRemove} className="min-h-11 rounded-2xl border border-red-200 bg-red-50 px-4 text-sm font-semibold text-red-700">Supprimer</button>
        <button type="button" onClick={onClose} className="min-h-11 flex-1 rounded-2xl bg-ink-950 px-4 text-sm font-bold text-paper">Terminé</button>
      </div>
    </Modal>
  );
}
