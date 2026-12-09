import { useEffect, useRef, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { Modal, Notice, cn } from '../components/ui';
import { api } from '../lib/api';

type Item = { slug: string; title: string; thumb: string };

// Le catalogue est en anglais : chaque raccourci français cherche le bon mot.
const QUICK: [string, string][] = [
  ['Cœur', 'heart'], ['Étoile', 'star'], ['Fleur', 'flower'], ['Animaux', 'animal'], ['Couronne', 'crown'],
  ['Drapeau', 'flag'], ['Musique', 'music'], ['Sport', 'sport'], ['Noël', 'christmas'], ['Anniversaire', 'birthday'],
  ['Croix', 'cross'], ['Palmier', 'palm tree'], ['Soleil', 'sun'], ['Papillon', 'butterfly'], ['Lion', 'lion'],
];

type Props = { open: boolean; onClose: () => void; onPick: (slug: string) => Promise<void> };

/** Bibliothèque de cliparts libres de droits (domaine public) : recherche, puis un toucher pour ajouter au design. */
export function LibraryModal({ open, onClose, onPick }: Props) {
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    if (!open) return;
    const my = ++seq.current;
    setLoading(true); setError(null);
    api.library.search(query, page)
      .then(res => {
        if (my !== seq.current) return;
        setItems(current => (page === 1 ? res.items : [...current, ...res.items.filter(i => !current.some(c => c.slug === i.slug))]));
        setMore(res.hasMore);
      })
      .catch((err: Error) => { if (my === seq.current) setError(err.message); })
      .finally(() => { if (my === seq.current) setLoading(false); });
  }, [open, query, page]);

  const search = (value: string) => { setItems([]); setPage(1); setQuery(value.trim()); };
  const pick = async (slug: string) => {
    setBusySlug(slug); setError(null);
    try { await onPick(slug); onClose(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Ajout impossible.'); }
    finally { setBusySlug(null); }
  };

  return (
    <Modal open={open} onClose={onClose} title="Bibliothèque de designs">
      <form onSubmit={event => { event.preventDefault(); search(text); }} className="flex gap-2">
        <input
          value={text}
          onChange={event => setText(event.target.value)}
          placeholder="Chercher : cœur, lion, flower…"
          aria-label="Rechercher un design"
          className="min-h-11 min-w-0 flex-1 rounded-2xl border border-ink-200 bg-white px-4 text-sm outline-none focus:border-cobalt focus:ring-2 focus:ring-cobalt/15"
        />
        <button type="submit" className="grid min-h-11 w-12 place-items-center rounded-2xl bg-ink-950 text-paper" aria-label="Chercher"><Search size={18} /></button>
      </form>
      <div className="-mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {QUICK.map(([label, term]) => (
          <button key={term} type="button" onClick={() => { setText(term); search(term); }} className={cn('shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold', query === term ? 'border-ink-950 bg-ink-950 text-paper' : 'border-ink-200 bg-white text-ink-700')}>{label}</button>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-ink-400">Designs libres de droits (domaine public) : utilisables et vendables sans citer l’auteur. Le catalogue est en anglais.</p>

      {error ? <div className="mt-3"><Notice tone="danger">{error}</Notice></div> : null}

      <div className="mt-3 grid max-h-[52dvh] grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4">
        {items.map(item => (
          <button key={item.slug} type="button" disabled={busySlug !== null} onClick={() => void pick(item.slug)} title={item.title} className="relative aspect-square overflow-hidden rounded-2xl border border-ink-200 bg-[repeating-conic-gradient(#f1efe9_0%_25%,#fff_0%_50%)] [background-size:16px_16px] p-1.5 transition hover:border-ink-950 disabled:opacity-60">
            <img src={item.thumb} alt={item.title} loading="lazy" className="h-full w-full object-contain" />
            {busySlug === item.slug ? <span className="absolute inset-0 grid place-items-center bg-white/70"><Loader2 size={20} className="animate-spin" /></span> : null}
          </button>
        ))}
      </div>
      {loading ? <p className="mt-3 flex items-center justify-center gap-2 text-xs text-ink-500"><Loader2 size={14} className="animate-spin" /> Chargement…</p> : null}
      {!loading && !error && items.length === 0 ? <p className="mt-3 text-center text-xs text-ink-500">Aucun résultat. Essayez un autre mot, de préférence en anglais.</p> : null}
      {more && !loading ? <button type="button" onClick={() => setPage(p => p + 1)} className="mt-3 min-h-10 w-full rounded-2xl border border-ink-200 text-sm font-semibold">Voir plus</button> : null}
    </Modal>
  );
}
