import { useEffect, useState, type ReactNode } from 'react';
import { Menu, X, ArrowUpRight, PackageCheck, LayoutDashboard, Palette, PackageSearch, Shirt, LogIn, Download, ShieldCheck } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { Link, useLocation } from '../lib/router';
import { readDraft } from '../lib/draft';
import { useInstall } from '../lib/pwa';
import { cn } from './ui';

const NAV = [
  { to: '/', label: 'Produits', icon: Shirt },
  { to: '/studio', label: 'Studio', icon: Palette },
  { to: '/suivi', label: 'Suivi de commande', icon: PackageSearch },
];

function Brand() {
  return (
    <Link to="/" className="group inline-flex items-center" aria-label="DPRINTING — accueil">
      <img src="/logo.png" alt="DPRINTING — Design, Imprimer, Recevoir" className="h-11 w-auto sm:h-12" width={1059} height={311} />
    </Link>
  );
}

function InstallButton({ className }: { className?: string }) {
  const { available, ios, install } = useInstall();
  const [help, setHelp] = useState(false);
  if (!available) return null;
  return (
    <div>
      <button type="button" onClick={() => (ios ? setHelp(h => !h) : void install())} className={className}>
        <Download size={18} /> Installer l’application
      </button>
      {help ? <p className="mt-2 rounded-xl bg-ink-100 px-3 py-2 text-sm text-ink-800">Sur iPhone : touchez le bouton Partager de Safari, puis « Sur l’écran d’accueil ».</p> : null}
    </div>
  );
}

export function Header() {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const draft = readDraft();
  const auth = useAuth();
  const firstName = auth.customer?.name.split(' ')[0];

  useEffect(() => { setOpen(false); }, [location.path]);

  const active = (to: string) => (to === '/' ? location.path === '/' || location.path.startsWith('/produit') : location.path.startsWith(to));

  return (
    <header className="sticky top-0 z-40 border-b border-ink-200/80 bg-paper/85 backdrop-blur-xl">
      <div className="hidden border-b border-ink-200/70 bg-ink-950 text-paper sm:block">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-1.5 text-[10px] font-medium uppercase tracking-[0.18em]">
          <span>Sublimation sur toute la surface · fichier d’impression prêt</span>
          <span className="text-ink-300">Fabrication à la demande · fabriqué en Haïti · livraison locale</span>
        </div>
      </div>
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Brand />
        <nav className="hidden items-center gap-1 md:flex" aria-label="Navigation principale">
          {NAV.map(item => (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                'rounded-full px-4 py-2 text-sm font-medium transition',
                active(item.to) ? 'bg-ink-950 text-paper' : 'text-ink-600 hover:bg-ink-100 hover:text-ink-950',
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          {draft ? (
            <Link to="/commande" className="hidden items-center gap-1.5 rounded-full border border-gold/60 bg-gold/15 px-3.5 py-2 text-xs font-bold text-ink-900 sm:inline-flex">
              <PackageCheck size={15} /> Commande en cours
              <ArrowUpRight size={13} />
            </Link>
          ) : (
            <Link to="/studio" className="hidden rounded-full bg-ink-950 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-paper transition hover:bg-cobalt sm:inline-flex">
              Créer mon design
            </Link>
          )}
          {auth.ready ? (
            auth.admin ? (
              <Link
                to="/admin"
                className={cn(
                  'hidden items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold transition sm:inline-flex',
                  location.path.startsWith('/admin') ? 'border-ink-950 bg-ink-950 text-paper' : 'border-ink-200 bg-white text-ink-800 hover:border-ink-400',
                )}
                aria-label="Administration"
              >
                <ShieldCheck size={15} /> <span>Administration</span>
              </Link>
            ) : auth.customer ? (
              <Link
                to="/compte"
                className={cn(
                  'hidden items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold transition sm:inline-flex',
                  location.path.startsWith('/compte') ? 'border-ink-950 bg-ink-950 text-paper' : 'border-ink-200 bg-white text-ink-800 hover:border-ink-400',
                )}
                aria-label="Tableau de bord"
              >
                <LayoutDashboard size={15} /> <span>Tableau de bord</span>
              </Link>
            ) : (
              <Link to="/connexion" className="hidden items-center gap-1.5 rounded-full border border-ink-200 bg-white px-3.5 py-2 text-xs font-bold text-ink-800 transition hover:border-ink-400 sm:inline-flex" aria-label="Connexion ou inscription">
                <LogIn size={15} /> <span>Connexion</span>
              </Link>
            )
          ) : null}
          <button
            type="button"
            onClick={() => setOpen(v => !v)}
            className="grid h-11 w-11 place-items-center rounded-full border border-ink-200 text-ink-800 md:hidden"
            aria-expanded={open}
            aria-label={open ? 'Fermer le menu' : 'Ouvrir le menu'}
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
      {open ? (
        <nav className="border-t border-ink-200 bg-paper px-4 pb-5 pt-3 md:hidden" aria-label="Navigation mobile">
          {NAV.map(item => (
            <Link key={item.to} to={item.to} className={cn('flex items-center gap-3 rounded-xl px-3 py-3 text-base font-semibold', active(item.to) ? 'bg-ink-950 text-paper' : 'text-ink-800 hover:bg-ink-100')}>
              <item.icon size={18} /> {item.label}
            </Link>
          ))}
          <Link to={auth.admin ? '/admin' : auth.customer ? '/compte' : '/connexion'} className={cn('flex items-center gap-3 rounded-xl px-3 py-3 text-base font-semibold', location.path.startsWith(auth.admin ? '/admin' : '/compte') ? 'bg-ink-950 text-paper' : 'text-ink-800 hover:bg-ink-100')}>
            {auth.admin ? <><ShieldCheck size={18} /> Administration</> : auth.customer ? <><LayoutDashboard size={18} /> Tableau de bord{firstName ? ` (${firstName})` : ''}</> : <><LogIn size={18} /> Connexion / Inscription</>}
          </Link>
          <InstallButton className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-base font-semibold text-ink-800 hover:bg-ink-100" />
          <Link to="/studio" className="mt-3 flex min-h-12 items-center justify-center rounded-full bg-ink-950 px-4 text-sm font-bold uppercase tracking-wider text-paper">
            Créer mon design
          </Link>
        </nav>
      ) : null}
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mt-20 border-t border-ink-800 bg-ink-950 text-ink-300">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        <div>
          <Brand />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-ink-400">
            Objets personnalisés par sublimation : éditeur millimétrique, aperçu sur le produit et fichiers d’impression générés par le même moteur.
          </p>
        </div>
        <div>
          <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.18em] text-ink-500">Le produit</p>
          <ul className="space-y-2 text-sm">
            <li><Link to="/" className="hover:text-white">Tous les produits</Link></li>
            <li><Link to="/studio" className="hover:text-white">Studio de design</Link></li>
            <li><Link to="/suivi" className="hover:text-white">Suivre une commande</Link></li>
          </ul>
        </div>
        <div>
          <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.18em] text-ink-500">Transparence</p>
          <ul className="space-y-2 text-sm text-ink-400">
            <li>DTF, DTG et sublimation commandables</li>
            <li>Sérigraphie, vinyle, broderie : en développement</li>
            <li>Paiement en ligne non activé</li>
          </ul>
        </div>
        <div>
          <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.18em] text-ink-500">Production</p>
          <p className="text-sm leading-relaxed text-ink-400">
            Chaque commande est enregistrée avec ses quatre aperçus et ses PNG transparents aux dimensions réelles, contrôlés côté serveur avant fabrication.
          </p>
        </div>
      </div>
      <div className="border-t border-ink-800/80">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-5 py-5 text-[11px] text-ink-500 sm:px-6">
          <span>© {new Date().getFullYear()} DPRINTING — démonstration de production réelle, sans paiement encaissé.</span>
          <span>Fait avec React, Three.js et PostgreSQL.</span>
        </div>
      </div>
    </footer>
  );
}

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <main className={cn('min-h-[60vh]', className)}>{children}</main>;
}

export function Container({ children, className, id }: { children: ReactNode; className?: string; id?: string }) {
  return <div id={id} className={cn("mx-auto w-full max-w-7xl px-4 sm:px-6", className)}>{children}</div>;
}
