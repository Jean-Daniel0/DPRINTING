import assert from 'node:assert/strict';
import { TSHIRT } from './fixture';
import { PricingError, ProductDef, quote, discountPctFor, areaDm2, formatMoney, PRODUCTS, SUBLIMATION_COLORS, printMethodAvailability } from '../src/index';

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log(`  ✓ ${name}`); };
const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);
const zone = (id = 'front', widthMm = 300, heightMm = 400) => ({ zoneId: id, widthMm, heightMm });
const base = (over: Partial<Parameters<typeof quote>[0]> = {}) => ({
  product: TSHIRT,
  printMethod: 'dtf' as const,
  material: 'cotton' as const,
  variants: [{ colorId: 'white', sizeId: 'M', quantity: 1 }],
  zones: [zone()],
  ...over,
});
// Valeurs de référence tirées du catalogue (en gourdes, unités entières) : les tests ne dépendent pas des prix provisoires.
const P = TSHIRT.pricing;
const DTF = P.methods.dtf!;
const PRINT = DTF.baseCents + areaDm2(300, 400) * DTF.perDm2Cents; // une zone 300 × 400 mm
const UNIT_M = P.basePriceCents + PRINT;
const L_EXTRA = P.sizeSurchargeCents.L;
const fails = (code: string, fn: () => unknown) => {
  try { fn(); assert.fail(`aurait dû échouer : ${code}`); }
  catch (e) { assert.ok(e instanceof PricingError, String(e)); assert.equal((e as PricingError).code, code); }
};

t('une unité : prix produit + impression, sans remise', () => {
  const q = quote(base());
  // 300 × 400 mm = 12 dm² : coût d'impression = base + 12 × prix au dm², puis + prix du produit
  assert.equal(areaDm2(300, 400), 12);
  assert.equal(q.printCentsPerUnit, PRINT);
  assert.equal(q.unitPriceCents, UNIT_M);
  assert.equal(q.setupCents, 0);
  assert.equal(q.subtotalCents, UNIT_M);
  assert.equal(q.discountPct, 0);
  assert.equal(q.totalCents, UNIT_M);
  assert.equal(q.quantity, 1);
});

t('suppléments de taille et de couleur, calculés par variante', () => {
  const q = quote(base({ variants: [
    { colorId: 'white', sizeId: 'M', quantity: 1 },
    { colorId: 'black', sizeId: 'L', quantity: 1 },
  ] }));
  const [m, l] = q.variants;
  assert.equal(m.unitPriceCents, UNIT_M);
  assert.equal(l.unitPriceCents, UNIT_M + L_EXTRA); // supplément de la taille L
  assert.equal(q.subtotalCents, 2 * UNIT_M + L_EXTRA);
});

t('deux zones imprimées : le coût d\'impression s\'additionne', () => {
  const q = quote(base({ zones: [zone('front'), zone('back')] }));
  assert.equal(q.printCentsPerUnit, 2 * PRINT);
  assert.equal(q.totalCents, P.basePriceCents + 2 * PRINT);
});

t('paliers dégressifs : seuils exacts et quantité totale de la ligne', () => {
  assert.equal(discountPctFor(TSHIRT.pricing.tiers, 1), 0);
  assert.equal(discountPctFor(TSHIRT.pricing.tiers, 5), 0);
  assert.equal(discountPctFor(TSHIRT.pricing.tiers, 6), 8);
  assert.equal(discountPctFor(TSHIRT.pricing.tiers, 12), 8);
  assert.equal(discountPctFor(TSHIRT.pricing.tiers, 13), 12);
  assert.equal(discountPctFor(TSHIRT.pricing.tiers, 24), 12);
  assert.equal(discountPctFor(TSHIRT.pricing.tiers, 25), 18);
  assert.equal(discountPctFor(TSHIRT.pricing.tiers, 500), 22);

  const q = quote(base({ variants: [{ colorId: 'white', sizeId: 'M', quantity: 6 }] }));
  assert.equal(q.subtotalCents, 6 * UNIT_M);
  assert.equal(q.discountCents, Math.round((6 * UNIT_M * 8) / 100)); // 8 %, arrondi à la gourde
  assert.equal(q.totalCents, 6 * UNIT_M - q.discountCents);
});

t('la remise porte sur la quantité totale, pas sur chaque variante isolément', () => {
  const two = quote(base({ variants: [{ colorId: 'white', sizeId: 'M', quantity: 2 }, { colorId: 'black', sizeId: 'L', quantity: 4 }] }));
  assert.equal(two.quantity, 6);
  assert.equal(two.discountPct, 8);
  const twoSub = 2 * UNIT_M + 4 * (UNIT_M + L_EXTRA);
  assert.equal(two.subtotalCents, twoSub);
  assert.equal(two.discountCents, Math.round((twoSub * 8) / 100));
  assert.equal(two.totalCents, twoSub - two.discountCents);

  const three = quote(base({ variants: [{ colorId: 'white', sizeId: 'M', quantity: 3 }, { colorId: 'black', sizeId: 'L', quantity: 3 }] }));
  assert.equal(three.discountPct, 8, '6 unités au total');
  const one = quote(base({ variants: [{ colorId: 'white', sizeId: 'M', quantity: 2 }, { colorId: 'black', sizeId: 'L', quantity: 3 }] }));
  assert.equal(one.discountPct, 0, '5 unités au total');
});

t('frais de mise en route : facturés une fois, jamais remisés', () => {
  const product: ProductDef = {
    ...TSHIRT,
    pricing: {
      ...TSHIRT.pricing,
      methods: { ...TSHIRT.pricing.methods, dtf: { ...DTF, setupCents: 500 } },
    },
  };
  const q = quote(base({ product, variants: [{ colorId: 'white', sizeId: 'M', quantity: 10 }] }));
  assert.equal(q.setupCents, 500);
  assert.equal(q.subtotalCents, 10 * UNIT_M + 500);
  assert.equal(q.discountCents, Math.round((10 * UNIT_M * 8) / 100));
  assert.equal(q.totalCents, 10 * UNIT_M + 500 - q.discountCents);
  assert.ok(q.breakdown.some(b => b.amountCents === 500 && /mise en route/.test(b.label)));
});

t('la méthode doit être compatible, tarifée et réellement disponible', () => {
  fails('METHOD_NOT_AVAILABLE', () => quote(base({ printMethod: 'screen' }))); // compatible mais pas encore commandable
  fails('METHOD_NOT_AVAILABLE', () => quote(base({ product: { ...TSHIRT, methods: ['dtg'] } })));
  const withoutPrice: ProductDef = { ...TSHIRT, pricing: { ...TSHIRT.pricing, methods: {} } };
  fails('METHOD_NOT_PRICED', () => quote(base({ product: withoutPrice })));
  fails('MATERIAL_NOT_AVAILABLE', () => quote(base({ product: { ...TSHIRT, materials: ['cotton'] }, material: 'polyester' })));
});

t('variantes, quantités et zones sont validées côté moteur', () => {
  fails('EMPTY_VARIANTS', () => quote(base({ variants: [] })));
  fails('NO_ZONE', () => quote(base({ zones: [] })));
  fails('UNKNOWN_COLOR', () => quote(base({ variants: [{ colorId: 'fluo', sizeId: 'M', quantity: 1 }] })));
  fails('UNKNOWN_SIZE', () => quote(base({ variants: [{ colorId: 'white', sizeId: 'XXXL', quantity: 1 }] })));
  fails('INVALID_QUANTITY', () => quote(base({ variants: [{ colorId: 'white', sizeId: 'M', quantity: 0 }] })));
  fails('INVALID_QUANTITY', () => quote(base({ variants: [{ colorId: 'white', sizeId: 'M', quantity: 1.5 }] })));
  fails('INVALID_QUANTITY', () => quote(base({ variants: [
    { colorId: 'white', sizeId: 'M', quantity: 2 },
    { colorId: 'white', sizeId: 'M', quantity: 3 },
  ] })));
  fails('ZONE_UNKNOWN', () => quote(base({ zones: [zone('col')] })));
  fails('ZONE_TOO_LARGE', () => quote(base({ zones: [zone('front', 301, 400)] })));
  fails('TOO_MANY_ZONES', () => quote(base({ product: { ...TSHIRT, pricing: { ...TSHIRT.pricing, maxZones: 1 } }, zones: [zone('front'), zone('back')] })));
  // tolérance d'arrondi : 0,4 mm de dépassement accepté
  const ok = quote(base({ zones: [zone('front', 300.4, 400)] }));
  assert.ok(ok.totalCents > 0);
});

t('un produit sans taille et une variante unique', () => {
  const noSize: ProductDef = {
    ...TSHIRT, sizes: [], pricing: { ...TSHIRT.pricing, sizeSurchargeCents: {} },
  };
  const q = quote(base({ product: noSize, variants: [{ colorId: 'white', sizeId: null, quantity: 2 }] }));
  assert.equal(q.totalCents, UNIT_M * 2);
  fails('UNKNOWN_SIZE', () => quote(base({ product: noSize, variants: [{ colorId: 'white', sizeId: 'M', quantity: 1 }] })));
});

t('détail du prix cohérent avec le total et formatage', () => {
  const q = quote(base({ variants: [{ colorId: 'white', sizeId: 'M', quantity: 30 }] }));
  const sum = q.breakdown.reduce((s, b) => s + b.amountCents, 0);
  assert.equal(sum, q.totalCents);
  assert.equal(q.discountPct, 18);
  assert.equal(q.totalCents, Math.round(UNIT_M * 30 * 0.82));
  assert.equal(formatMoney(1634).replace(/\s/g, ' '), '1 634 HTG');
  assert.equal(formatMoney(-250).replace(/\s/g, ' '), '-250 HTG');
});

t('chaque coloris du catalogue est compatible sublimation, avec un identifiant et une teinte uniques', () => {
  assert.ok(SUBLIMATION_COLORS.length >= 15);
  assert.equal(new Set(SUBLIMATION_COLORS.map(c => c.id)).size, SUBLIMATION_COLORS.length);
  assert.equal(new Set(SUBLIMATION_COLORS.map(c => c.hex.toLowerCase())).size, SUBLIMATION_COLORS.length);
  for (const product of Object.values(PRODUCTS)) {
    assert.ok(product.colors.length >= 1 && product.colors[0].id === 'white', `${product.id} : le blanc reste le premier coloris`);
    for (const color of product.colors) {
      const sub = printMethodAvailability(product, product.defaultMaterial, color.hex).find(m => m.method === 'sublimation');
      assert.ok(sub?.ok, `${product.id} / ${color.name} : sublimation refusée (${sub?.reason})`);
    }
  }
});

console.log(`\n${n} tests de tarification OK`);
