import { useCallback, useEffect, useState } from 'react';
import { formatMoney } from '@dprinting/core';
import { api, type AdminDesigner, type AdminMarketDesign } from '../lib/api';
import { Button, Notice, Spinner, cn } from '../components/ui';

export function AdminMarket() {
  const [view, setView] = useState<'pending' | 'designers'>('pending');
  const [designs, setDesigns] = useState<AdminMarketDesign[] | null>(null);
  const [designers, setDesigners] = useState<AdminDesigner[] | null>(null);
  const [commission, setCommission] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [d, p] = await Promise.all([api.admin.marketDesigns('pending'), api.admin.designers()]);
      setDesigns(d.designs); setCommission(d.commissionPct); setDesigners(p.designers);
    } catch (err) { setError(err instanceof Error ? err.message : 'Chargement impossible.'); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const review = async (id: string, decision: 'approve' | 'reject') => {
    let reason = '';
    if (decision === 'reject') {
      reason = window.prompt('Raison du refus (le designer la verra) :') ?? '';
      if (!reason.trim()) return;
    }
    setBusy(id);
    try { await api.admin.reviewDesign(id, decision, reason.trim()); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Action impossible.'); }
    finally { setBusy(null); }
  };

  const pay = async (designer: AdminDesigner) => {
    const raw = window.prompt(`Montant payé à ${designer.displayName} par MonCash (HTG). Dû : ${formatMoney(designer.dueCents)}`, String(designer.dueCents));
    if (!raw) return;
    const amount = Math.round(Number(raw));
    if (!Number.isFinite(amount) || amount <= 0) { setError('Montant invalide.'); return; }
    const note = window.prompt('Note (numéro de transaction MonCash, optionnel) :') ?? '';
    setBusy(designer.id);
    try { await api.admin.payDesigner(designer.id, amount, note.trim()); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Paiement non enregistré.'); }
    finally { setBusy(null); }
  };

  return (
    <div>
      <div className="mb-3 flex gap-2">
        {([['pending', `À valider${designs ? ` (${designs.length})` : ''}`], ['designers', 'Designers']] as const).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setView(id)} className={cn('min-h-9 rounded-xl border px-3 text-xs font-semibold', view === id ? 'border-ink-950 bg-ink-950 text-paper' : 'border-ink-200 bg-white text-ink-600')}>{label}</button>
        ))}
        {commission !== null ? <span className="ml-auto self-center text-[11px] text-ink-400">Commission : {commission} %</span> : null}
      </div>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {designs === null || designers === null ? <div className="grid place-items-center py-10"><Spinner /></div> : null}

      {view === 'pending' && designs ? (
        designs.length === 0 ? <p className="py-8 text-center text-sm text-ink-500">Aucun design en attente.</p> : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {designs.map(d => (
              <li key={d.id} className="rounded-2xl border border-ink-200 bg-white p-3">
                <div className="grid aspect-square place-items-center bg-[repeating-conic-gradient(#f1efe9_0%_25%,#fff_0%_50%)] [background-size:16px_16px] p-2">
                  {d.fullUrl || d.previewUrl ? <img src={(d.fullUrl ?? d.previewUrl) as string} alt={d.title} className="max-h-full max-w-full object-contain" /> : null}
                </div>
                <p className="mt-2 text-sm font-semibold">{d.title}</p>
                <p className="text-xs text-ink-500">par {d.designer} · {formatMoney(d.priceCents)}{d.tags ? ` · ${d.tags}` : ''}</p>
                <div className="mt-2 flex gap-2">
                  <Button className="flex-1" disabled={busy === d.id} onClick={() => void review(d.id, 'approve')}>Accepter</Button>
                  <Button variant="secondary" className="flex-1" disabled={busy === d.id} onClick={() => void review(d.id, 'reject')}>Refuser</Button>
                </div>
              </li>
            ))}
          </ul>
        )
      ) : null}

      {view === 'designers' && designers ? (
        designers.length === 0 ? <p className="py-8 text-center text-sm text-ink-500">Aucun designer inscrit.</p> : (
          <ul className="grid gap-2">
            {designers.map(d => (
              <li key={d.id} className="rounded-2xl border border-ink-200 bg-white p-3 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{d.displayName}</p>
                    <p className="truncate text-xs text-ink-500">{d.email} · MonCash : {d.payoutPhone || 'non renseigné'}</p>
                  </div>
                  <Button disabled={busy === d.id || d.dueCents <= 0} onClick={() => void pay(d)}>Payer</Button>
                </div>
                <p className="mt-2 text-xs text-ink-600">
                  Gagné {formatMoney(d.earned)} · Déjà payé {formatMoney(d.paid)} · <b>À payer {formatMoney(d.dueCents)}</b> · En attente {formatMoney(d.pending)} · {d.sold} vendu{d.sold > 1 ? 's' : ''}
                </p>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </div>
  );
}
