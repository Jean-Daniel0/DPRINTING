import { useEffect, useState } from 'react';
import { formatMoney } from '@dprinting/core';
import { readDraft } from '../lib/draft';
import { Link, navigate } from '../lib/router';
import { useTitle } from '../lib/useTitle';
import { Container } from '../components/Layout';
import { Button, Notice, Spinner } from '../components/ui';

type Estimate = { costCents: number; minPriceCents: number };

const post = async (path: string, body: unknown) => {
  const res = await fetch(path, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-dprinting-csrf': '1' }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error?.message ?? 'Une erreur est survenue.');
  return json;
};

/** Page /vendeur/publier : dernière étape avant la mise en vente sur Vendza (titre et prix). */
export function VendorPublish() {
  useTitle('Publier sur Vendza');
  const draft = readDraft();
  const [vendor, setVendor] = useState<{ shop: string | null } | null | undefined>(undefined);
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [title, setTitle] = useState(draft ? `${draft.productName} personnalisé` : '');
  const [price, setPrice] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ status: string } | null>(null);

  const payload = draft ? {
    designId: draft.designId, printMethod: draft.printMethod, material: draft.material, previewColorId: draft.previewColorId,
    sizeIds: draft.variants.map(v => v.sizeId).filter((s): s is string => Boolean(s)),
  } : null;

  useEffect(() => {
    fetch('/api/vendor/me').then(r => (r.ok ? r.json() : null)).then(d => setVendor(d?.vendor ?? null)).catch(() => setVendor(null));
  }, []);
  useEffect(() => {
    if (!vendor || !payload) return;
    post('/api/vendor/listings/estimate', payload).then((e: Estimate) => { setEstimate(e); setPrice(String(Math.ceil(e.minPriceCents * 1.3))); }).catch(e => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendor]);

  if (vendor === undefined) return <Container className="py-24"><Spinner label="Chargement…" /></Container>;
  if (!vendor) { navigate('/vendeur', { replace: true }); return null; }
  if (!draft || !payload) {
    return (
      <Container className="max-w-xl py-14">
        <Notice tone="warning">Aucun design à publier. Ouvrez le studio, créez votre design, puis choisissez « Publier sur Vendza ».</Notice>
        <div className="mt-4"><Link to="/studio"><Button>Ouvrir le studio</Button></Link></div>
      </Container>
    );
  }

  const priceNum = Math.round(Number(price));
  const tooLow = estimate ? priceNum < estimate.minPriceCents : false;
  const preview = draft.previews.face?.url;

  const publish = async () => {
    setBusy(true); setError(null);
    try {
      const res = await post('/api/vendor/listings', {
        ...payload, title, priceCents: priceNum,
        previews: { face: draft.previews.face?.assetId, ...(draft.previews.back ? { back: draft.previews.back.assetId } : {}) },
        production: draft.production.map(p => ({ zoneId: p.zoneId, assetId: p.assetId })),
      });
      setDone({ status: res.listing.status });
    } catch (e) { setError(e instanceof Error ? e.message : 'Publication impossible.'); }
    setBusy(false);
  };

  if (done) {
    return (
      <Container className="max-w-xl py-14">
        <Notice tone="success" title="Produit enregistré">
          {done.status === 'published' ? 'Il est maintenant en vente sur votre boutique Vendza.' : 'Il est enregistré. La mise en vente sur Vendza suivra.'}
        </Notice>
        <div className="mt-4 flex gap-2"><Link to="/vendeur"><Button>Mes produits</Button></Link><Link to="/studio"><Button variant="secondary">Nouveau design</Button></Link></div>
      </Container>
    );
  }

  return (
    <Container className="max-w-xl py-8 sm:py-12">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-cobalt">Vendre sur Vendza</p>
      <h1 className="mt-2 font-display text-3xl uppercase leading-none tracking-tight">Publier mon produit</h1>
      {preview ? <img src={preview} alt="Aperçu de votre produit" className="mt-5 w-full max-w-xs rounded-2xl border border-ink-200 bg-white" /> : null}
      <div className="mt-5 space-y-4">
        <label className="block text-sm font-semibold">Titre
          <input value={title} onChange={e => setTitle(e.target.value)} maxLength={80} className="mt-1 w-full rounded-xl border border-ink-300 px-3 py-2.5 text-sm font-normal" />
        </label>
        <label className="block text-sm font-semibold">Prix de vente (HTG)
          <input type="number" inputMode="numeric" min={estimate?.minPriceCents ?? 1} value={price} onChange={e => setPrice(e.target.value)} className="mt-1 w-full rounded-xl border border-ink-300 px-3 py-2.5 text-sm font-normal" />
        </label>
        {estimate ? (
          <p className="rounded-xl bg-ink-50 p-3 text-xs leading-relaxed text-ink-600">
            Fabrication et livraison par Dprinting : <strong>{formatMoney(estimate.costCents)}</strong>. Prix minimum conseillé : <strong>{formatMoney(estimate.minPriceCents)}</strong> (couvre la fabrication après la commission Vendza). La commission Vendza est prélevée sur le prix de vente total.
          </p>
        ) : !error ? <Spinner label="Calcul du coût…" /> : null}
        {tooLow ? <Notice tone="warning">Le prix doit être d’au moins {formatMoney(estimate!.minPriceCents)}.</Notice> : null}
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Button block size="lg" disabled={busy || !estimate || tooLow || title.trim().length < 3 || !priceNum} onClick={() => void publish()}>
          {busy ? 'Publication…' : 'Publier sur Vendza'}
        </Button>
      </div>
    </Container>
  );
}
