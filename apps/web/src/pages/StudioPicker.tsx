import { useEffect, useState } from 'react';
import type { ProductDef } from '@dprinting/core';
import { api } from '../lib/api';
import { useDemoLogo } from '../lib/demo';
import { useTitle } from '../lib/useTitle';
import { Container } from '../components/Layout';
import { Notice, Spinner } from '../components/ui';
import { ORDER, ProductCard } from './Home';

/** Page /studio : on choisit d'abord le produit à personnaliser, puis on ouvre son studio. */
export function StudioPicker() {
  useTitle('Choisissez un produit à personnaliser');
  const [products, setProducts] = useState<ProductDef[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const logo = useDemoLogo();

  useEffect(() => {
    api.catalog()
      .then(res => setProducts(res.products.filter(p => p.active).sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id))))
      .catch((err: Error) => setError(err.message));
  }, []);

  return (
    <Container className="py-8 sm:py-12">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-cobalt">Studio</p>
      <h1 className="mt-2 font-display text-3xl uppercase leading-none tracking-tight sm:text-4xl">Que voulez-vous personnaliser ?</h1>
      <p className="mt-3 max-w-xl text-sm text-ink-500">Choisissez un produit : le studio s’ouvre directement dessus.</p>
      {error ? <div className="mt-6"><Notice tone="danger">{error}</Notice></div> : null}
      {!error && !products ? <div className="mt-10"><Spinner label="Chargement des produits…" /></div> : null}
      {products ? (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-3.5 md:grid-cols-4 lg:grid-cols-5">
          {products.map(p => <ProductCard key={p.id} product={p} logo={logo} to={`/studio/${p.id}`} label="ouvrir le studio" />)}
        </div>
      ) : null}
    </Container>
  );
}
