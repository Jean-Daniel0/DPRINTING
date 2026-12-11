import { useEffect, useRef, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { Modal, Notice, cn } from '../components/ui';
import { formatMoney } from '@dprinting/core';
import { api, type MarketItem } from '../lib/api';
import { SLOGAN_TEMPLATES, TEMPLATE_GROUPS, type SloganTemplate } from './templates';
import './fonts';

type Item = { slug: string; title: string; thumb: string };

// Le catalogue est en anglais : chaque raccourci français cherche le bon mot.
const QUICK: [string, string][] = [
  ['Cœur', 'heart'], ['Étoile', 'star'], ['Fleur', 'flower'], ['Animaux', 'animal'], ['Couronne', 'crown'],
  ['Drapeau', 'flag'], ['Musique', 'music'], ['Sport', 'sport'], ['Noël', 'christmas'], ['Anniversaire', 'birthday'],
  ['Croix', 'cross'], ['Palmier', 'palm tree'], ['Soleil', 'sun'], ['Papillon', 'butterfly'], ['Lion', 'lion'],
];

type Props = { open: boolean; onClose: () => void; onPick: (slug: string) => Promise<void>; clipartOn: boolean; onPickTemplate: (template: SloganTemplate) => Promise<void>; onPickMarket: (id: string) => Promise<void> };

/** Bibliothèque de cliparts libres de droits (domaine public) : recherche, puis un toucher pour ajouter au design. */
export function LibraryModal({ open, onClose, onPick, clipartOn, onPickTemplate, onPickMarket }: Props) {
  const [tab, setTab] = useState<'designers' | 'suggestions' | 'slogans' | 'cliparts'>('designers');
  const [market, setMarket] = useState<MarketItem[] | null>(null);
  const [marketQuery, setMarketQuery] = useState('');
  const [marketText, setMarketText] = useState('');
  const [marketMore, setMarketMore] = useState(false);
  const [marketPage, setMarketPage] = useState(1);
  const [busyMarket, setBusyMarket] = useState<string | null>(null);
  const [sections, setSections] = useState<{ label: string; q: string; items: Item[] }[] | null>(null);
  const [busyTpl, setBusyTpl] = useState<string | null>(null);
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
    if (!open || !clipartOn || tab !== 'cliparts') return;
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
  }, [open, clipartOn, tab, query, page]);

  useEffect(() => {
    if (!open || !clipartOn || tab !== 'suggestions' || sections) return;
    let alive = true;
    setLoading(true); setError(null);
    api.library.suggestions()
      .then(res => { if (alive) setSections(res.sections); })
      .catch((err: Error) => { if (alive) { setError(err.message); setSections([]); } })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [open, clipartOn, tab, sections]);

  useEffect(() => {
    if (!open || tab !== 'designers') return;
    let alive = true;
    setLoading(true); setError(null);
    api.market.list(marketQuery, marketPage)
      .then(res => { if (!alive) return; setMarket(current => (marketPage === 1 ? res.items : [...(current ?? []), ...res.items])); setMarketMore(res.hasMore); })
      .catch((err: Error) => { if (alive) { setError(err.message); setMarket(current => current ?? []); } })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [open, tab, marketQuery, marketPage]);

  const pickMarket = async (id: string) => {
    setBusyMarket(id); setError(null);
    try { await onPickMarket(id); onClose(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Ajout impossible.'); }
    finally { setBusyMarket(null); }
  };

  const search = (value: string) => { setItems([]); setPage(1); setQuery(value.trim()); };
  const pick = async (slug: string) => {
    setBusySlug(slug); setError(null);
    try { await onPick(slug); onClose(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Ajout impossible.'); }
    finally { setBusySlug(null); }
  };

  const pickTemplate = async (template: SloganTemplate) => {
    setBusyTpl(template.id); setError(null);
    try { await onPickTemplate(template); onClose(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Ajout impossible.'); }
    finally { setBusyTpl(null); }
  };

  return (
    <Modal open={open} onClose={onClose} title="Bibliothèque de designs">
      <div className={cn('mb-3 grid gap-1 rounded-2xl bg-paper-deep p-1', clipartOn ? 'grid-cols-4' : 'grid-cols-2')}>
        {(clipartOn ? ([['designers', 'Designers'], ['suggestions', 'Tendances'], ['slogans', 'Textes'], ['cliparts', 'Cliparts']] as const) : ([['designers', 'Designers'], ['slogans', 'Textes']] as const)).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setTab(id)} className={cn('min-h-10 rounded-xl text-[13px] font-semibold', tab === id ? 'bg-white shadow-sm' : 'text-ink-500')}>{label}</button>
        ))}
      </div>
      {tab === 'designers' ? (
        <>
          <form onSubmit={event => { event.preventDefault(); setMarket(null); setMarketPage(1); setMarketQuery(marketText.trim()); }} className="flex gap-2">
            <input value={marketText} onChange={event => setMarketText(event.target.value)} placeholder="Chercher un design…" aria-label="Rechercher un design de designer" className="min-h-11 min-w-0 flex-1 rounded-2xl border border-ink-200 bg-white px-4 text-sm outline-none focus:border-cobalt focus:ring-2 focus:ring-cobalt/15" />
            <button type="submit" className="grid min-h-11 w-12 place-items-center rounded-2xl bg-ink-950 text-paper" aria-label="Chercher"><Search size={18} /></button>
          </form>
          <p className="mt-2 text-[11px] text-ink-400">Créations de designers haïtiens. Le prix du design s’ajoute à la commande ; il est affiché sur chaque carte.</p>
          <div className="mt-3 grid max-h-[52dvh] grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
            {(market ?? []).map(item => (
              <button key={item.id} type="button" disabled={busyMarket !== null} onClick={() => void pickMarket(item.id)} className="relative overflow-hidden rounded-2xl border border-ink-200 bg-white text-left transition hover:border-ink-950 disabled:opacity-60">
                <div className="aspect-square bg-[repeating-conic-gradient(#f1efe9_0%_25%,#fff_0%_50%)] [background-size:16px_16px] p-1.5">
                  {item.previewUrl ? <img src={item.previewUrl} alt={item.title} loading="lazy" className="h-full w-full object-contain" /> : null}
                </div>
                <div className="px-2.5 py-2">
                  <p className="truncate text-xs font-semibold">{item.title}</p>
                  <p className="truncate text-[10px] text-ink-500">par {item.designer} · <span className="font-bold text-ink-950">{formatMoney(item.priceCents)}</span></p>
                </div>
                {busyMarket === item.id ? <span className="absolute inset-0 grid place-items-center bg-white/70"><Loader2 size={20} className="animate-spin" /></span> : null}
              </button>
            ))}
          </div>
          {loading ? <p className="mt-3 flex items-center justify-center gap-2 text-xs text-ink-500"><Loader2 size={14} className="animate-spin" /> Chargement…</p> : null}
          {!loading && market && market.length === 0 && !error ? <p className="mt-3 text-center text-xs text-ink-500">Aucun design pour le moment. Les premiers designers arrivent bientôt.</p> : null}
          {marketMore && !loading ? <button type="button" onClick={() => setMarketPage(p => p + 1)} className="mt-3 min-h-10 w-full rounded-2xl border border-ink-200 text-sm font-semibold">Voir plus</button> : null}
        </>
      ) : null}
      {error ? <div className="mb-3"><Notice tone="danger">{error}</Notice></div> : null}
      {clipartOn && tab === 'suggestions' ? (
        <div className="max-h-[62dvh] space-y-4 overflow-y-auto pr-1">
          <p className="text-[11px] text-ink-400">Les styles du moment, choisis pour vous. Touchez un design pour l’ajouter.</p>
          {loading && !sections ? <p className="flex items-center justify-center gap-2 py-6 text-xs text-ink-500"><Loader2 size={14} className="animate-spin" /> Chargement…</p> : null}
          {sections?.map(section => (
            <div key={section.q}>
              <div className="mb-1.5 flex items-center justify-between">
                <p className="text-[10px] font-bold uppercase tracking-wider text-ink-400">{section.label}</p>
                <button type="button" onClick={() => { setText(section.q); setTab('cliparts'); search(section.q); }} className="text-[11px] font-semibold text-cobalt">Voir tout</button>
              </div>
              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                {section.items.map(item => (
                  <button key={item.slug} type="button" disabled={busySlug !== null} onClick={() => void pick(item.slug)} title={item.title} className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl border border-ink-200 bg-[repeating-conic-gradient(#f1efe9_0%_25%,#fff_0%_50%)] [background-size:16px_16px] p-1.5 hover:border-ink-950 disabled:opacity-60">
                    <img src={item.thumb} alt={item.title} loading="lazy" className="h-full w-full object-contain" />
                    {busySlug === item.slug ? <span className="absolute inset-0 grid place-items-center bg-white/70"><Loader2 size={18} className="animate-spin" /></span> : null}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {sections && sections.length === 0 && !loading ? <p className="py-4 text-center text-xs text-ink-500">Pas de suggestions pour le moment. Essayez l’onglet Cliparts.</p> : null}
        </div>
      ) : null}
      {tab === 'slogans' ? (
        <div className="max-h-[62dvh] space-y-4 overflow-y-auto pr-1">
          <p className="text-[11px] text-ink-400">Touchez un modèle : il s’ajoute au design, et vous pouvez ensuite changer les mots, la police et la couleur.</p>
          {TEMPLATE_GROUPS.map(group => (
            <div key={group}>
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-400">{group}</p>
              <div className="grid grid-cols-2 gap-2">
                {SLOGAN_TEMPLATES.filter(tpl => tpl.group === group).map(tpl => (
                  <button key={tpl.id} type="button" disabled={busyTpl !== null} onClick={() => void pickTemplate(tpl)} className="relative flex min-h-[104px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-ink-200 bg-white px-2 py-3 transition hover:border-ink-950 disabled:opacity-60">
                    {tpl.lines.map((line, i) => (
                      <span key={i} className="block max-w-full truncate text-center leading-[1.05]" style={{ fontFamily: `"${line.font}", Inter, sans-serif`, fontWeight: line.weight, fontStyle: line.italic ? 'italic' : 'normal', color: line.fill, fontSize: `${Math.round(line.size * 17)}px` }}>{line.text}</span>
                    ))}
                    {busyTpl === tpl.id ? <span className="absolute inset-0 grid place-items-center bg-white/70"><Loader2 size={20} className="animate-spin" /></span> : null}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}
      {clipartOn && tab === 'cliparts' ? (
        <>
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
        </>
      ) : null}
    </Modal>
  );
}
