import { useEffect, useState } from 'react';
import { Container } from '../components/Layout';
import { Button } from '../components/ui';
import { useLocation } from '../lib/router';
import { useTitle } from '../lib/useTitle';

type Vendor = { id: string; shop: string | null; plan: string };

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

  useEffect(() => {
    fetch('/api/vendor/me').then(r => (r.ok ? r.json() : null)).then(d => setVendor(d?.vendor ?? null)).catch(() => setVendor(null));
    fetch('/api/vendor/status').then(r => r.json()).then(d => setEnabled(!!d.enabled)).catch(() => undefined);
  }, []);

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
          <p className="rounded-xl bg-ink-50 p-4 text-sm text-ink-600">Bientôt : créez vos produits personnalisés ici, ils seront publiés automatiquement sur votre boutique Vendza. Nous imprimons et livrons à votre place.</p>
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
