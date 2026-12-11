import { useEffect } from 'react';
import { Footer, Header, Page } from './components/Layout';
import { matchPath, navigate, useLocation } from './lib/router';
import { Home } from './pages/Home';
import { Product } from './pages/Product';
import { Studio } from './pages/Studio';
import { Checkout } from './pages/Checkout';
import { Track } from './pages/Track';
import { Admin } from './pages/Admin';
import { Account, Login, MyDesigns } from './pages/Account';
import { DesignerSpace } from './pages/Designer';
import { loadAuth } from './lib/auth';
import { StudioPicker } from './pages/StudioPicker';
import { VendorPublish } from './pages/VendorPublish';
import { Vendor } from './pages/Vendor';
import { NotFound } from './pages/NotFound';

function Redirect({ to }: { to: string }) {
  useEffect(() => { navigate(to, { replace: true }); }, [to]);
  return null;
}

function Router() {
  const location = useLocation();
  const path = location.path;

  if (path === '/') return <Home />;
  const product = matchPath('/produit/:id', path);
  if (product) return <Product id={product.id} />;
  const studio = matchPath('/studio/:id', path);
  if (studio) return <Studio id={studio.id} />;
  if (path === '/commande') return <Checkout />;
  const tracking = matchPath('/suivi/:id', path);
  if (tracking) return <Track id={tracking.id} access={location.search.get('access') ?? ''} />;
  if (path === '/suivi') return <Track />;
  if (path === '/connexion') return <Login next={location.search.get('retour')} mode={location.search.get('mode')} />;
  if (path === '/inscription') return <Redirect to="/connexion?mode=register" />;
  if (path === '/compte') return <Account />;
  if (path === '/mes-designs') return <MyDesigns />;
  if (path === '/designer') return <DesignerSpace />;
  if (path === '/admin') return <Admin />;
  if (path === '/vendeur') return <Vendor />;
  if (path === '/vendeur/publier') return <VendorPublish />;
  if (path === '/studio') return <StudioPicker />;
  if (path === '/produit') return <Redirect to="/produit/tshirt" />;
  if (path === '/boutique') return <Redirect to="/produit/tshirt" />;
  return <NotFound />;
}

export function App() {
  useEffect(() => { void loadAuth(); }, []);
  const location = useLocation();
  // Le studio occupe tout l'écran : ni en-tête ni pied de page du site (il a sa propre barre, avec le bouton retour).
  if (matchPath('/studio/:id', location.path)) {
    return (
      <div className="min-h-dvh">
        <div id="contenu"><Router /></div>
      </div>
    );
  }
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-ink-950 focus:px-4 focus:py-2 focus:text-paper">
        Aller au contenu
      </a>
      <Header />
      <Page className="flex-1">
        <div id="contenu"><Router /></div>
      </Page>
      <Footer />
    </div>
  );
}
