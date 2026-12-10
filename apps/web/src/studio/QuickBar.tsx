import { useEffect, useRef } from 'react';
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Copy, ImagePlus, Layers, Library, Minus, Plus, RotateCcw, RotateCw, SlidersHorizontal, Target, Trash2, Type,
} from 'lucide-react';
import { cn } from '../components/ui';

type Props = {
  /** Aucun élément dans la zone : on affiche un message de démarrage. */
  empty: boolean;
  uploading: boolean;
  /** Un élément est sélectionné : on affiche ses commandes. */
  hasSelection: boolean;
  onUpload: (file: File) => void;
  onAddText: () => void;
  onNudge: (dx: number, dy: number) => void;
  onScale: (factor: number) => void;
  onRotate: (degrees: number) => void;
  onCenter: () => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onOpenLibrary?: () => void;
  onOpenElements?: () => void;
  onOpenSettings?: () => void;
};

/** Un bouton qui répète son action tant qu'on reste appuyé (déplacement fin, agrandissement…). */
function HoldButton({ label, onAct, children, className }: { label: string; onAct: () => void; children: React.ReactNode; className?: string }) {
  const actRef = useRef(onAct);
  actRef.current = onAct; // toujours la dernière version : le design a changé entre deux répétitions
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const delay = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    if (delay.current) clearTimeout(delay.current);
    timer.current = null; delay.current = null;
  };
  useEffect(() => stop, []);
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn('grid h-9 w-9 touch-none select-none place-items-center rounded-xl border border-ink-200 bg-white text-ink-700 transition active:scale-95 active:bg-ink-100 hover:border-ink-950', className)}
      onPointerDown={event => {
        event.preventDefault();
        stop();
        actRef.current();
        delay.current = setTimeout(() => { timer.current = setInterval(() => actRef.current(), 90); }, 350);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); actRef.current(); } }}
    >
      {children}
    </button>
  );
}

function Group({ title, children, wide }: { title: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className={cn(wide && "w-[58px]", "shrink-0 text-[9px] font-bold uppercase leading-tight tracking-[0.06em] text-ink-400")}>{title}</span>
      {children}
    </div>
  );
}

/** Commandes simples, en toutes lettres, sans vocabulaire de logiciel : ajouter une image ou un texte, puis déplacer, agrandir, tourner. */
export function QuickBar(props: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-2 border-t border-ink-200 bg-white/80 px-3 py-2">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={props.uploading}
          className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-ink-950 px-2 text-[12px] font-bold leading-tight sm:flex-none sm:px-4 sm:text-[13px] text-paper transition active:scale-95 hover:bg-ink-800 disabled:opacity-50 sm:flex-none"
        >
          <ImagePlus size={17} className="shrink-0" /> {props.uploading ? 'Envoi…' : <><span className="sm:hidden">Image</span><span className="hidden sm:inline">Ajouter une image</span></>}
        </button>
        <button
          type="button"
          onClick={props.onAddText}
          className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl border border-ink-950 bg-white px-2 text-[12px] font-bold leading-tight sm:flex-none sm:px-4 sm:text-[13px] text-ink-950 transition active:scale-95 hover:bg-ink-100 sm:flex-none"
        >
          <Type size={17} className="shrink-0" /> <span className="sm:hidden">Texte</span><span className="hidden sm:inline">Ajouter un texte</span>
        </button>
        {props.onOpenLibrary ? (
          <button type="button" onClick={props.onOpenLibrary} className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl border border-ink-950 bg-white px-2 text-[12px] font-bold leading-tight sm:flex-none sm:px-4 sm:text-[13px]"><Library size={16} /> <span className="sm:hidden">Modèles</span><span className="hidden sm:inline">Bibliothèque</span></button>
        ) : null}
        {props.onOpenElements ? (
          <button type="button" onClick={props.onOpenElements} aria-label="Tous les éléments du design" title="Tous les éléments du design" className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-ink-200 bg-white text-ink-700 transition active:scale-95 hover:border-ink-950 xl:hidden"><Layers size={18} /></button>
        ) : null}
        {props.onOpenSettings ? (
          <button type="button" onClick={props.onOpenSettings} disabled={!props.hasSelection} aria-label="Réglages détaillés de l’élément" title="Réglages détaillés de l’élément" className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-ink-200 bg-white text-ink-700 transition active:scale-95 hover:border-ink-950 disabled:opacity-40 xl:hidden"><SlidersHorizontal size={18} /></button>
        ) : null}
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={event => {
            const file = event.target.files?.[0];
            if (file) props.onUpload(file);
            event.target.value = '';
          }}
        />
      </div>

      {props.empty ? (
        <p className="text-xs text-ink-500">Pour commencer, ajoutez une image (photo, logo, dessin) ou un texte. Vous le verrez tout de suite sur le produit.</p>
      ) : null}

      {props.hasSelection ? (
        <div className="space-y-1.5 rounded-2xl border border-ink-200 bg-paper/80 p-2">
          <Group title="Déplacer" wide>
            <div className="flex gap-1">
              <HoldButton label="Aller à gauche" onAct={() => props.onNudge(-1.5, 0)}><ArrowLeft size={17} /></HoldButton>
              <HoldButton label="Monter" onAct={() => props.onNudge(0, -1.5)}><ArrowUp size={17} /></HoldButton>
              <HoldButton label="Descendre" onAct={() => props.onNudge(0, 1.5)}><ArrowDown size={17} /></HoldButton>
              <HoldButton label="Aller à droite" onAct={() => props.onNudge(1.5, 0)}><ArrowRight size={17} /></HoldButton>
              <button type="button" onClick={props.onCenter} aria-label="Centrer" title="Centrer sur le produit" className="grid h-9 w-9 place-items-center rounded-xl border border-ink-200 bg-white text-ink-500 transition active:scale-95 hover:border-ink-950 hover:text-ink-950"><Target size={17} /></button>
            </div>
          </Group>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <Group title="Taille">
              <div className="flex gap-1">
                <HoldButton label="Réduire" onAct={() => props.onScale(0.97)}><Minus size={17} /></HoldButton>
                <HoldButton label="Agrandir" onAct={() => props.onScale(1.03)}><Plus size={17} /></HoldButton>
              </div>
            </Group>
            <Group title="Tourner">
              <div className="flex gap-1">
                <HoldButton label="Tourner à gauche" onAct={() => props.onRotate(-3)}><RotateCcw size={17} /></HoldButton>
                <HoldButton label="Tourner à droite" onAct={() => props.onRotate(3)}><RotateCw size={17} /></HoldButton>
              </div>
            </Group>
            <div className="flex gap-1">
              <button type="button" onClick={props.onDuplicate} aria-label="Copier cet élément" title="Copier cet élément" className="grid h-9 w-9 place-items-center rounded-xl border border-ink-200 bg-white text-ink-700 transition active:scale-95 hover:border-ink-950"><Copy size={16} /></button>
              <button type="button" onClick={props.onRemove} aria-label="Supprimer cet élément" title="Supprimer cet élément" className="grid h-9 w-9 place-items-center rounded-xl border border-danger/30 bg-danger/5 text-danger transition active:scale-95 hover:bg-danger/10"><Trash2 size={16} /></button>
            </div>
          </div>
        </div>
      ) : !props.empty ? (
        <p className="text-xs text-ink-500">Touchez un élément sur le produit pour le déplacer, l’agrandir ou le tourner.</p>
      ) : null}
    </div>
  );
}
