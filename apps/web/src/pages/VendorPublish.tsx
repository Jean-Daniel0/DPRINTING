import { useEffect, useState } from 'react';
import { formatMoney, type ProductDef } from '@dprinting/core';
import { api } from '../lib/api';
import { DELIVERY_OPTIONS, textsFor } from '../lib/listingTexts';
import { readDraft } from '../lib/draft';
import { clearAutosave } from '../lib/autosave';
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
  const [product, setProduct] = useState<ProductDef | null>(null);
  const [sizes, setSizes] = useState<string[]>([]);
  const [extraColors, setExtraColors] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [delivery, setDelivery] = useState<string>('5 à 7 jours');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ status: string } | null>(null);

  const payload = draft ? {
    designId: draft.designId, printMethod: draft.printMethod, material: draft.material, previewColorId: draft.previewColorId, sizeIds: sizes, colorIds: extraColors,
  } : null;
  const suggestions = draft ? textsFor(draft.productId) : [];

  useEffect(() => {
    if (!draft) return;
    api.product(draft.productId).then(r => {
      setProduct(r.product);
      setSizes(r.product.sizes);
    }).catch(() => undefined);
    setDescription(textsFor(draft.productId)[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetch('/api/vendor/me').then(r => (r.ok ? r.json() : null)).then(d => setVendor(d?.vendor ?? null)).catch(() => setVendor(null));
  }, []);
  const sizesKey = `${sizes.join(',')}|${extraColors.join(',')}`;
  useEffect(() => {
    if (!vendor || !payload || !product) return;
    if (product.sizes.length && !sizes.length) { setEstimate(null); return; }
    setError(null);
    post('/api/vendor/listings/estimate', payload)
      .then((e: Estimate) => { setEstimate(e); setPrice(prev => (prev ? prev : String(Math.ceil(e.minPriceCents * 1.3)))); })
      .catch(e => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendor, product, sizesKey]);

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
        ...payload, title, priceCents: priceNum, description, deliveryTime: delivery,
        colorPreviews: Object.fromEntries(Object.entries(draft.colorPreviews ?? {}).filter(([id]) => extraColors.includes(id)).map(([id, p]) => [id, p.assetId])),
        previews: { face: draft.previews.face?.assetId, ...(draft.previews.back ? { back: draft.previews.back.assetId } : {}) },
        production: draft.production.map(p => ({ zoneId: p.zoneId, assetId: p.assetId })),
      });
      clearAutosave(draft.productId); // publié : le studio repart d'une page vierge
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
        <div>
          <label className="block text-sm font-semibold" htmlFor="desc">Description</label>
          <div className="mt-1 flex flex-wrap gap-2">
            {suggestions.map((t, i) => (
              <button key={i} type="button" onClick={() => setDescription(t)} className={`rounded-full border px-3 py-1 text-xs font-bold ${description === t ? 'border-ink-950 bg-ink-950 text-paper' : 'border-ink-300 text-ink-700 hover:border-ink-500'}`}>Proposition {i + 1}</button>
            ))}
          </div>
          <textarea id="desc" value={description} onChange={e => setDescription(e.target.value)} maxLength={1000} rows={5} className="mt-2 w-full rounded-xl border border-ink-300 px-3 py-2.5 text-sm font-normal" />
          <p className="mt-1 text-right text-[11px] text-ink-400">{description.length} / 1000</p>
        </div>
        {product && product.sizes.length ? (
          <fieldset>
            <legend className="text-sm font-semibold">Tailles proposées</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {product.sizes.map(sz => (
                <label key={sz} className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-bold ${sizes.includes(sz) ? 'border-ink-950 bg-ink-950 text-paper' : 'border-ink-300 text-ink-700'}`}>
                  <input type="checkbox" className="sr-only" checked={sizes.includes(sz)} onChange={() => setSizes(cur => (cur.includes(sz) ? cur.filter(x => x !== sz) : product.sizes.filter(x => cur.includes(x) || x === sz)))} />
                  {sz}
                </label>
              ))}
            </div>
            {!sizes.length ? <p className="mt-1 text-xs text-red-700">Choisissez au moins une taille.</p> : null}
          </fieldset>
        ) : null}
        {product && product.colors.length > 1 ? (
          <fieldset>
            <legend className="text-sm font-semibold">Couleurs proposées <span className="font-normal text-ink-500">(4 au maximum)</span></legend>
            <div className="mt-2 flex flex-wrap gap-2.5">
              {product.colors.map(c => {
                const main = c.id === draft.previewColorId;
                const on = main || extraColors.includes(c.id);
                const full = !on && extraColors.length >= 3;
                return (
                  <label key={c.id} title={main ? `${c.name} (couleur de votre aperçu)` : c.name} className={`grid h-10 w-10 place-items-center rounded-full border-2 ${on ? 'border-ink-950' : 'border-ink-200'} ${main ? 'cursor-default' : full ? 'cursor-not-allowed opacity-40' : 'cursor-pointer'}`}>
                    <input type="checkbox" className="sr-only" aria-label={c.name} checked={on} disabled={main || full}
                      onChange={() => setExtraColors(cur => (cur.includes(c.id) ? cur.filter(x => x !== c.id) : [...cur, c.id]))} />
                    <span className="h-7 w-7 rounded-full border border-ink-300" style={{ backgroundColor: c.hex }} />
                  </label>
                );
              })}
            </div>
            <p className="mt-1 text-xs text-ink-500">L’acheteur choisira parmi ces couleurs. La photo montre la couleur de votre aperçu.</p>
          </fieldset>
        ) : null}
        <label className="block text-sm font-semibold">Délai de livraison annoncé
          <select value={delivery} onChange={e => setDelivery(e.target.value)} className="mt-1 w-full rounded-xl border border-ink-300 bg-white px-3 py-2.5 text-sm font-normal">
            {DELIVERY_OPTIONS.map(o => <option key={o}>{o}</option>)}
          </select>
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
        <Button block size="lg" disabled={busy || !estimate || tooLow || (product ? product.sizes.length > 0 && !sizes.length : true) || title.trim().length < 3 || !priceNum} onClick={() => void publish()}>
          {busy ? 'Publication…' : 'Publier sur Vendza'}
        </Button>
      </div>
    </Container>
  );
}
