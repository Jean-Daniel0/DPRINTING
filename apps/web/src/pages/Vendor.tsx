import { useEffect, useState } from 'react';
import { formatMoney } from '@dprinting/core';
import { Container } from '../components/Layout';
import { Button } from '../components/ui';
import { Link, useLocation } from '../lib/router';
import { useTitle } from '../lib/useTitle';

type Vendor = { id: string; shop: string | null; plan: string };
type Listing = { id: string; title: string; priceCents: number; status: string; error?: string | null };
const STATUS: Record<string, string> = { draft: 'Enregistré', published: 'En vente', failed: 'Échec de publication', removed: 'Retiré de Vendza' };

const ERRORS: Record<string, string> = {
  non_eligible: 'Votre compte Vendza n’est pas éligible : il faut une identité vérifiée et un forfait Pro local ou Pro national actif.',
  refuse: 'Vous avez annulé la connexion.',
  session: 'La connexion a expiré. Recommencez.',
  code: 'Réponse de Vendza invalide. Recommencez.',
  echec: 'La connexion avec Vendza a échoué. Réessayez dans un instant.',
  indisponible: 'La vente via Vendza n’est pas encore ouverte.',
};
const PLANS: Record<string, string> = { pro_local: 'Pro local', pro_national: 'Pro national' };

export function Vendor() {
  useTitle('Vendre sur Vendza');
  const location = useLocation();
  const error = location.search.get('erreur');
  const [vendor, setVendor] = useState<Vendor | null | undefined>(undefined);
  const [enabled, setEnabled] = useState(true);
  const [listings, setListings] = useState<Listing[] | null>(null);

  useEffect(() => {
    fetch('/api/vendor/me').then(r => (r.ok ? r.json() : null)).then(d => setVendor(d?.vendor ?? null)).catch(() => setVendor(null));
    fetch('/api/vendor/status').then(r => r.json()).then(d => setEnabled(!!d.enabled)).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!vendor) return;
    fetch('/api/vendor/listings').then(r => r.json()).then(d => setListings(d.listings ?? [])).catch(() => setListings([]));
  }, [vendor]);

  const [retrying, setRetrying] = useState<string | null>(null);
  const retry = async (id: string) => {
    setRetrying(id);
    try {
      await fetch(`/api/vendor/listings/${id}/retry`, { method: 'POST', credentials: 'same-origin', headers: { 'x-dprinting-csrf': '1' } });
      const d = await fetch('/api/vendor/listings').then(r => r.json());
      setListings(d.listings ?? []);
    } finally { setRetrying(null); }
  };

  const logout = async () => {
    await fetch('/api/vendor/logout', { method: 'POST', headers: { 'x-dprinting-csrf': '1' } });
    setVendor(null);
  };

  return (
    <Container className="flex min-h-[60vh] max-w-xl flex-col justify-center gap-5 py-14">
      <h1 className="font-display text-3xl uppercase tracking-tight">Vendre sur Vendza</h1>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{ERRORS[error] ?? ERRORS.echec}</p>}
      {vendor === undefined ? (
        <p className="text-sm text-ink-500">Chargement…</p>
      ) : vendor ? (
        <>
          <p className="text-sm text-ink-600">
            Connecté en tant que <strong>{vendor.shop || 'votre boutique'}</strong> · forfait {PLANS[vendor.plan] ?? vendor.plan}.
          </p>
          <div><Link to="/studio"><Button>Créer un produit</Button></Link></div>
          <section>
            <h2 className="font-display text-lg uppercase tracking-tight">Mes produits</h2>
            {listings === null ? <p className="mt-2 text-sm text-ink-500">Chargement…</p> : listings.length === 0 ? (
              <p className="mt-2 text-sm text-ink-500">Aucun produit pour le moment. Créez un design dans le studio, puis choisissez « Publier sur Vendza ».</p>
            ) : (
              <ul className="mt-2 divide-y divide-ink-200 rounded-2xl border border-ink-200 bg-white">
                {listings.map(l => (
                  <li key={l.id} className="flex flex-wrap items-center justify-between gap-x-3 px-4 py-3 text-sm">
                    <span className="min-w-0 truncate font-semibold">{l.title}</span>
                    <span className="shrink-0 text-xs text-ink-500">{formatMoney(l.priceCents)} · {STATUS[l.status] ?? l.status}</span>
                    {l.status !== 'published' ? (
                      <div className="w-full">
                        {l.error ? <p className="mt-1 text-xs text-red-700">{l.error}</p> : null}
                        <button type="button" disabled={retrying === l.id} onClick={() => void retry(l.id)} className="mt-2 rounded-full border border-ink-300 px-3 py-1.5 text-xs font-bold text-ink-800 hover:border-ink-500 disabled:opacity-50">
                          {retrying === l.id ? (l.status === 'removed' ? 'Publication…' : 'Nouvel essai…') : l.status === 'removed' ? 'Republier sur Vendza' : 'Réessayer la publication'}
                        </button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <div><Button variant="secondary" onClick={logout}>Se déconnecter</Button></div>
        </>
      ) : (
        <>
          <p className="text-sm text-ink-600">Créez vos designs sur Dprinting, publiez-les sur votre boutique Vendza : nous imprimons et livrons vos clients. Réservé aux vendeurs Vendza avec identité vérifiée et forfait Pro local ou Pro national.</p>
          {enabled ? <div><a href="/auth/vendza/start"><Button>Se connecter avec Vendza</Button></a></div> : <p className="text-sm text-ink-500">Bientôt disponible.</p>}
        </>
      )}
    </Container>
  );
}
