import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, Box, Check, FileImage, Layers, Ruler, Search, ShieldCheck, Sparkles, Truck,
} from 'lucide-react';
import { PRINT_METHODS, formatMoney, type PreviewView, type ProductDef } from '@dprinting/core';
import { api } from '../lib/api';
import { fromPriceCents } from '../lib/design';
import { Link } from '../lib/router';
import { useTitle } from '../lib/useTitle';
import { Container } from '../components/Layout';
import { Badge, Button, Notice, SectionTitle, Spinner } from '../components/ui';
import { MockupViewer } from '../components/MockupViewer';
import { demoDesigns, useDemoLogo } from '../lib/demo';

const ORDER = ['hoodie', 'sweat', 'tshirt', 'polo', 'short', 'body', 'mug', 'gourde', 'casquette', 'bob', 'sac'];

const STEPS = [
  { n: '01', title: 'Composez votre design', text: 'Texte, formes et images sont placés sur toute la surface du produit. Les dimensions sont réelles, en millimètres, avec guides et aimantation.', icon: Ruler },
  { n: '02', title: 'Vérifiez sur le produit', text: 'Votre design est posé sur la photo du produit blanc, devant et dos, avec les plis du tissu. Ce que vous voyez est ce qui sera imprimé.', icon: Box },
  { n: '03', title: 'Nous imprimons et livrons', text: 'Chaque zone devient un fichier d’impression aux dimensions exactes, contrôlé par le serveur avant fabrication par sublimation.', icon: FileImage },
];

function ProductCard({ product, logo }: { product: ProductDef; logo: HTMLImageElement | null }) {
  const price = fromPriceCents(product);
  const designs = useMemo(() => (logo ? demoDesigns(product, logo) : undefined), [product, logo]);
  const [view, setView] = useState<PreviewView>('face');
  const hasBack = product.views.includes('back');
  return (
    <article
      className="group flex flex-col overflow-hidden rounded-2xl border border-ink-200 bg-white transition hover:-translate-y-0.5 hover:shadow-lift"
      onMouseEnter={() => hasBack && setView('back')}
      onMouseLeave={() => setView('face')}
    >
      <Link to={`/produit/${product.id}`} aria-label={`Voir ${product.name}`} className="relative block">
        <MockupViewer product={product} view={view} showControls={false} designs={designs} className="aspect-[4/5] w-full rounded-none" />
        {hasBack ? <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-ink-600">Devant + dos</span> : null}
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-3 sm:p-4">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-ink-400">{product.category}</p>
        <h3 className="font-display text-base uppercase leading-tight tracking-tight sm:text-lg">{product.name}</h3>
        <p className="font-display text-lg sm:text-xl">
          <span className="mr-1 text-[10px] font-bold uppercase tracking-wider text-ink-400">Dès</span>
          {price !== null ? formatMoney(price) : '—'}
        </p>
        <Link to={`/studio/${product.id}`} className="mt-auto pt-1"><Button size="sm" block>Personnaliser <ArrowRight size={15} /></Button></Link>
      </div>
    </article>
  );
}

export function Home() {
  useTitle('Objets personnalisés par sublimation');
  const [products, setProducts] = useState<ProductDef[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const logo = useDemoLogo();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('Tout');

  useEffect(() => {
    api.catalog()
      .then(res => setProducts(res.products.filter(p => p.active).sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id))))
      .catch((err: Error) => setError(err.message));
  }, []);

  const [heroView, setHeroView] = useState<PreviewView>('face');
  const heroProduct = products?.find(p => p.id === 'hoodie') ?? products?.[0] ?? null;
  const heroDesigns = useMemo(() => (heroProduct && logo ? demoDesigns(heroProduct, logo) : undefined), [heroProduct, logo]);
  const categories = useMemo(() => ['Tout', ...Array.from(new Set((products ?? []).map(p => p.category)))], [products]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (products ?? []).filter(p => (category === 'Tout' || p.category === category) && (!q || `${p.name} ${p.description}`.toLowerCase().includes(q)));
  }, [products, query, category]);

  return (
    <>
      <section className="relative overflow-hidden border-b border-ink-200">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-gold/20 blur-3xl" />
        <Container className="grid items-center gap-10 py-10 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:py-16">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="gold"><Sparkles size={12} /> Sublimation grand format</Badge>
              <Badge tone="cobalt">Impression sur toute la surface</Badge>
            </div>
            <h1 className="mt-5 font-display text-[clamp(2.6rem,7vw,5.4rem)] uppercase leading-[0.92] tracking-[-0.03em]">
              Votre design.<br />
              <span className="text-cobalt">Partout.</span><br />
              Sur vos objets.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-ink-500 sm:text-lg">
              Sweats, polos, mugs, gourdes, casquettes et bien plus : composez votre motif, voyez-le sur le produit et recevez-le imprimé par sublimation, couleurs vives et durables.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link to="/studio/hoodie"><Button size="lg">Ouvrir le studio <ArrowRight size={18} /></Button></Link>
              <a href="#produits"><Button size="lg" variant="secondary">Voir les produits</Button></a>
            </div>
            <dl className="mt-9 grid max-w-lg grid-cols-3 gap-4 border-t border-ink-200 pt-5">
              <div><dt className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink-400">Produits</dt><dd className="mt-1 font-condensed text-3xl leading-none">{products ? products.length : '—'}</dd></div>
              <div><dt className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink-400">Impression</dt><dd className="mt-1 font-condensed text-3xl leading-none">Intégrale</dd></div>
              <div><dt className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink-400">Précision</dt><dd className="mt-1 font-condensed text-3xl leading-none">1 mm</dd></div>
            </dl>
          </div>
          <div className="relative">
            {heroProduct ? <MockupViewer product={heroProduct} view={heroView} onViewChange={setHeroView} designs={heroDesigns} className="aspect-[4/5] w-full shadow-lift sm:aspect-[5/5]" /> : <div className="aspect-[4/5] w-full rounded-3xl bg-[#efece5] sm:aspect-[5/5]" />}
            <div className="absolute left-3 top-3 rounded-full border border-white/70 bg-white/85 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-700 shadow-soft backdrop-blur">
              Exemple de rendu
            </div>
          </div>
        </Container>
      </section>

      <Container className="py-12 sm:py-16">
        <div className="grid gap-px overflow-hidden rounded-3xl border border-ink-200 bg-ink-200 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Ruler, title: 'Dimensions physiques', text: 'Chaque calque est mesuré en millimètres sur le vêtement, pas en pixels.' },
            { icon: Layers, title: 'Un seul document', text: 'Éditeur, aperçu et fichier d’impression lisent le même design.' },
            { icon: ShieldCheck, title: 'Prix côté serveur', text: 'Le total est recalculé par l’API : aucun prix client n’est accepté.' },
            { icon: Truck, title: 'Commande suivie', text: 'Un aperçu par vue et un fichier d’impression par zone, archivés avec la commande.' },
          ].map(item => (
            <div key={item.title} className="bg-paper p-5">
              <item.icon size={20} className="text-cobalt" />
              <p className="mt-3 text-sm font-semibold">{item.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-ink-500">{item.text}</p>
            </div>
          ))}
        </div>
      </Container>

      <Container className="py-8 sm:py-12" id="produits">
        <SectionTitle eyebrow="La boutique" title="Tous les objets à personnaliser">
          Tous nos produits sont blancs, prêts pour la sublimation. Ouvrez-en un et couvrez-le de votre design : ici, le logo DPRINTING sert d’exemple.
        </SectionTitle>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Catégories">
            {categories.map(c => (
              <button
                key={c}
                type="button"
                role="tab"
                aria-selected={category === c}
                onClick={() => setCategory(c)}
                className={`min-h-9 shrink-0 rounded-full border px-4 text-xs font-bold uppercase tracking-wider transition ${category === c ? 'border-ink-950 bg-ink-950 text-paper' : 'border-ink-200 bg-white text-ink-600 hover:border-ink-400'}`}
              >
                {c}
              </button>
            ))}
          </div>
          <label className="relative block sm:w-72">
            <span className="sr-only">Rechercher un produit</span>
            <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400" />
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Rechercher un produit"
              className="h-10 w-full rounded-full border border-ink-200 bg-white pl-10 pr-4 text-sm outline-none focus:border-cobalt"
            />
          </label>
        </div>
        <div className="mt-6">
          {error ? <Notice tone="danger" title="Catalogue indisponible">{error}</Notice> : null}
          {!products && !error ? <div className="py-10"><Spinner label="Chargement du catalogue…" /></div> : null}
          {products && shown.length === 0 ? <p className="py-10 text-center text-sm text-ink-500">Aucun produit ne correspond à votre recherche.</p> : null}
          <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
            {shown.map(product => <ProductCard key={product.id} product={product} logo={logo} />)}
          </div>
        </div>
      </Container>

      <section className="border-y border-ink-200 bg-paper-deep/60">
        <Container className="py-14">
          <SectionTitle eyebrow="Le parcours" title="Du calque au colis, sans boîte noire">
            Trois étapes, un seul document de design. Aucune donnée statique ne simule une fonctionnalité : si un maillon n’est pas prêt, il est signalé.
          </SectionTitle>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {STEPS.map(step => (
              <div key={step.n} className="relative rounded-3xl border border-ink-200 bg-paper p-6">
                <span className="font-condensed text-5xl leading-none text-ink-200">{step.n}</span>
                <step.icon size={22} className="mt-4 text-cobalt" />
                <h3 className="mt-3 font-display text-lg uppercase tracking-tight">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-500">{step.text}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <Container className="py-14">
        <SectionTitle eyebrow="La technique" title="La sublimation, en bref">
          L’encre passe de l’état solide à gazeux et pénètre la fibre : le motif ne s’écaille pas, ne se sent pas au toucher et résiste aux lavages.
        </SectionTitle>
        <div className="mt-7 grid gap-4 sm:grid-cols-3">
          {[
            { t: 'Supports blancs', d: 'L’encre ne se voit que sur du blanc ou du très clair. C’est pourquoi tous nos produits sont blancs.' },
            { t: 'Polyester et revêtements', d: 'Textiles 100 % polyester, aluminium et céramique revêtus : la matière est choisie pour fixer l’encre.' },
            { t: `Fichier ${PRINT_METHODS.sublimation.minDpi} DPI`, d: 'Un fichier à la taille réelle de la zone imprimée, généré par le même moteur que l’aperçu.' },
          ].map(item => (
            <div key={item.t} className="rounded-3xl border border-ink-200 bg-white p-5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-xl uppercase tracking-tight">{item.t}</h3>
                <Check size={18} className="text-mint" />
              </div>
              <p className="mt-3 text-sm leading-relaxed text-ink-500">{item.d}</p>
            </div>
          ))}
        </div>
      </Container>

      <Container className="pb-16">
        <div className="relative overflow-hidden rounded-[2rem] bg-ink-950 p-7 text-paper sm:p-12">
          <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-cobalt/30 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-gold/20 blur-3xl" />
          <div className="relative grid items-center gap-8 lg:grid-cols-[1.2fr_auto]">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-gold">Prêt à imprimer</p>
              <h2 className="mt-2 font-display text-3xl uppercase leading-tight tracking-tight sm:text-4xl">Ouvrez le studio et composez votre première pièce.</h2>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-300">
                Le design est conservé côté serveur au moment de la commande, avec ses aperçus et ses fichiers de production. Le règlement en ligne n’étant pas activé, chaque commande est confirmée par l’équipe avant fabrication.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to="/studio/hoodie"><Button size="lg" variant="gold">Créer mon design <ArrowRight size={18} /></Button></Link>
              <Link to="/suivi"><Button size="lg" variant="ghost" className="border-white/20 text-paper hover:bg-white/10">Suivre une commande</Button></Link>
            </div>
          </div>
        </div>
      </Container>
    </>
  );
}
