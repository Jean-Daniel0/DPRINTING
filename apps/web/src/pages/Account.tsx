import { useEffect, useState } from 'react';
import { ArrowRight, LogOut, PackageSearch, Palette, ShieldCheck, Store } from 'lucide-react';
import { ORDER_STATUS_LABELS, formatMoney, type OrderStatus } from '@dprinting/core';
import { api, type CustomerOrderSummary } from '../lib/api';
import { logoutCustomer, safeNext, useAuth } from '../lib/auth';
import { Link, navigate } from '../lib/router';
import { useTitle } from '../lib/useTitle';
import { Container } from '../components/Layout';
import { AuthForm } from '../components/AuthForm';
import { Badge, Button, EmptyState, Notice, Spinner } from '../components/ui';

const STATUS_TONE: Record<OrderStatus, 'neutral' | 'gold' | 'mint' | 'danger' | 'cobalt'> = {
  pending: 'gold', confirmed: 'cobalt', in_production: 'cobalt', shipped: 'mint', cancelled: 'danger',
};

const formatDate = (value: string): string => {
  try { return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(new Date(value)); } catch { return value; }
};

/** Page /connexion : connexion ou création de compte, puis retour là où le client voulait aller. */
export function Login({ next, mode }: { next: string | null; mode: string | null }) {
  useTitle('Connexion');
  const auth = useAuth();
  const target = safeNext(next);

  // L'administrateur arrive sur l'administration (ou sur la page d'administration demandée), le client sur la page demandée.
  const adminTarget = target.startsWith('/admin') ? target : '/admin';
  useEffect(() => {
    if (!auth.ready) return;
    if (auth.admin) navigate(adminTarget, { replace: true });
    else if (auth.customer) navigate(target, { replace: true });
  }, [auth.ready, auth.customer, auth.admin, target, adminTarget]);

  if (!auth.ready) return <Container className="py-24"><Spinner label="Chargement…" /></Container>;

  return (
    <Container className="py-10 sm:py-16">
      <div className="mx-auto max-w-md">
        <div className="mb-6 text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-cobalt">Mon compte</p>
          <h1 className="mt-2 font-display text-3xl uppercase leading-none tracking-tight sm:text-4xl">Connexion</h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-500">Un compte est nécessaire pour passer commande. Vous retrouverez ensuite toutes vos commandes au même endroit.</p>
        </div>
        <div className="rounded-3xl border border-ink-200 bg-white p-5 shadow-soft sm:p-7">
          <AuthForm initialMode={mode === 'register' ? 'register' : 'login'} onSuccess={() => navigate(target, { replace: true })} onAdmin={() => navigate(adminTarget, { replace: true })} />
        </div>
        <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-[11px] text-ink-400">
          <ShieldCheck size={13} /> Mot de passe chiffré, jamais affiché ni transmis en clair.
        </p>
      </div>
    </Container>
  );
}

/** Page /compte : informations du client et liste de ses commandes. */
export function Account() {
  useTitle('Tableau de bord');
  const auth = useAuth();
  const [orders, setOrders] = useState<CustomerOrderSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { if (auth.ready && !auth.customer) navigate('/connexion?retour=/compte', { replace: true }); }, [auth.ready, auth.customer]);

  useEffect(() => {
    if (!auth.customer) return;
    let alive = true;
    api.account.orders()
      .then(res => { if (alive) setOrders(res.orders); })
      .catch((err: Error) => { if (alive) setError(err.message); });
    return () => { alive = false; };
  }, [auth.customer]);

  if (!auth.ready || !auth.customer) return <Container className="py-24"><Spinner label="Chargement…" /></Container>;
  const customer = auth.customer;
  const inProgress = orders ? orders.filter(o => o.status !== 'shipped' && o.status !== 'cancelled').length : null;

  return (
    <Container className="py-8 sm:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-cobalt">Tableau de bord</p>
          <h1 className="mt-2 font-display text-3xl uppercase leading-none tracking-tight sm:text-4xl">Bonjour {customer.name.split(' ')[0]}</h1>
          <p className="mt-2 text-sm text-ink-500">{customer.email}</p>
        </div>
        <Button variant="secondary" onClick={() => { void logoutCustomer().then(() => navigate('/', { replace: true })); }}>
          <LogOut size={16} /> Me déconnecter
        </Button>
      </div>

      <div className="mt-8 grid gap-3 sm:grid-cols-3">
        <Link to="/studio" className="group rounded-3xl border border-ink-200 bg-white p-5 transition hover:border-ink-400">
          <Palette size={20} className="text-cobalt" />
          <p className="mt-3 text-sm font-bold">Créer un design</p>
          <p className="mt-1 text-xs text-ink-500">Ouvrir le studio et personnaliser un produit.</p>
        </Link>
        <Link to="/suivi" className="group rounded-3xl border border-ink-200 bg-white p-5 transition hover:border-ink-400">
          <PackageSearch size={20} className="text-cobalt" />
          <p className="mt-3 text-sm font-bold">Suivre une commande</p>
          <p className="mt-1 text-xs text-ink-500">{inProgress === null ? 'Chargement…' : inProgress ? `${inProgress} commande${inProgress > 1 ? 's' : ''} en cours` : 'Aucune commande en cours'}</p>
        </Link>
        <a href="/vendeur" className="group rounded-3xl border border-gold/60 bg-gold/10 p-5 transition hover:border-gold">
          <Store size={20} className="text-ink-900" />
          <p className="mt-3 text-sm font-bold">Vendre sur Vendza</p>
          <p className="mt-1 text-xs text-ink-600">Publiez vos designs sur votre boutique Vendza : nous imprimons et livrons.</p>
        </a>
      </div>

      <section className="mt-6 rounded-3xl border border-ink-200 bg-white p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg uppercase tracking-tight">Mes commandes</h2>
          <Link to="/studio"><Button size="sm">Nouveau design <ArrowRight size={15} /></Button></Link>
        </div>
        <div className="mt-4">
          {error ? <Notice tone="danger">{error}</Notice> : null}
          {!error && orders === null ? <Spinner label="Chargement des commandes…" /> : null}
          {orders && orders.length === 0 ? (
            <EmptyState title="Aucune commande pour le moment" action={<Link to="/studio"><Button>Ouvrir le studio <ArrowRight size={16} /></Button></Link>}>
              Composez un design : votre commande apparaîtra ici avec son suivi.
            </EmptyState>
          ) : null}
          {orders && orders.length ? (
            <ul className="divide-y divide-ink-200">
              {orders.map(order => (
                <li key={order.id}>
                  <Link to={`/suivi/${order.id}`} className="flex flex-wrap items-center justify-between gap-3 py-3.5 transition hover:bg-paper-deep/50 sm:px-2">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 text-sm font-semibold">
                        <PackageSearch size={16} className="text-ink-400" /> Commande n° {order.number}
                        <Badge tone={STATUS_TONE[order.status]}>{ORDER_STATUS_LABELS[order.status]}</Badge>
                      </p>
                      <p className="mt-1 truncate text-xs text-ink-500">{order.products} · {order.quantity} pièce{order.quantity > 1 ? 's' : ''} · {formatDate(order.createdAt)}</p>
                    </div>
                    <div className="flex items-center gap-2 text-sm font-bold tabular-nums">{formatMoney(order.totalCents)} <ArrowRight size={15} className="text-ink-400" /></div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </section>
    </Container>
  );
}
