// Catalogue : produits, zones d'impression, couleurs, matériaux et compatibilité produit/méthode d'impression.
import type { PricingRules } from './pricing';

export type PrintMethodId = 'dtf' | 'dtg' | 'sublimation' | 'screen' | 'vinyl' | 'embroidery';
export type MaterialId = 'cotton' | 'polyester' | 'blend' | 'ceramic' | 'aluminium';

export type PrintMethodInfo = {
  id: PrintMethodId;
  name: string;
  /** Le fichier de production est réellement généré et accepté par la chaîne de fabrication. */
  productionReady: boolean;
  /** Explication affichée quand la méthode est disponible dans le catalogue mais pas encore à la commande. */
  statusNote?: string;
  minDpi: number;
  transparency: boolean;
  fullColor: boolean;
  maxColors?: number;
};

export const PRINT_METHODS: Record<PrintMethodId, PrintMethodInfo> = {
  dtf: { id: 'dtf', name: 'DTF', productionReady: true, minDpi: 300, transparency: true, fullColor: true },
  dtg: { id: 'dtg', name: 'DTG (impression directe)', productionReady: true, minDpi: 300, transparency: true, fullColor: true },
  // 150 dpi : les impressions sublimées couvrent tout le produit (jusqu'à 60 × 70 cm), 300 dpi dépasserait la mémoire des téléphones
  sublimation: { id: 'sublimation', name: 'Sublimation', productionReady: true, minDpi: 150, transparency: true, fullColor: true },
  screen: { id: 'screen', name: 'Sérigraphie', productionReady: false, statusNote: 'Préparation des films de séparation en cours de développement (Phase 5).', minDpi: 300, transparency: true, fullColor: false, maxColors: 6 },
  vinyl: { id: 'vinyl', name: 'Vinyle thermocollant', productionReady: false, statusNote: 'Découpe vectorielle en cours de développement (Phase 5).', minDpi: 200, transparency: true, fullColor: false, maxColors: 3 },
  embroidery: { id: 'embroidery', name: 'Broderie', productionReady: false, statusNote: 'Conversion en points de broderie (DST) en cours de développement (Phase 5).', minDpi: 200, transparency: true, fullColor: false, maxColors: 6 },
};

export type PrintZone = {
  id: string;
  label: string;
  widthMm: number;
  heightMm: number;
  panel: 'front' | 'back' | 'sleeveL' | 'sleeveR' | 'surface';
  /** Le motif fait le tour de l'objet (gourde) : seule la moitié centrale est visible sur l'aperçu. */
  wrap?: boolean;
  /** Distance (mm, mesurée sur le tissu) entre le bas du col et le haut de la zone imprimable. */
  offsetTopMm: number;
};

export type ColorOption = { id: string; name: string; hex: string };
export type ProductDef = {
  id: string;
  name: string;
  description: string;
  category: string;
  /** Modèle 3D procédural utilisé par le studio. Les produits qui partagent un modèle n'ont besoin d'aucun code. */
  model: string;
  /** Vues de l'aperçu (face, dos) réellement disponibles pour ce produit. */
  views: ('face' | 'back')[];
  /** Révision du catalogue d'origine : un produit enregistré avec une révision plus ancienne est remplacé au démarrage. */
  rev?: number;
  /** Résolution maximale du fichier d'impression (grands formats : le fichier reste dans des dimensions raisonnables). */
  printDpi?: number;
  active: boolean;
  materials: MaterialId[];
  defaultMaterial: MaterialId;
  methods: PrintMethodId[];
  zones: PrintZone[];
  colors: ColorOption[];
  sizes: string[];
  pricing: PricingRules;
};

export const MATERIAL_LABELS: Record<MaterialId, string> = {
  cotton: 'Coton 100 %',
  polyester: 'Polyester 100 %',
  blend: 'Mélange coton/polyester',
  ceramic: 'Céramique',
  aluminium: 'Aluminium',
};

// Sublimation : l'encre ne se voit que sur du blanc (ou très clair). Tous les produits sont donc proposés en blanc.
export const WHITE_ONLY: ColorOption[] = [{ id: 'white', name: 'Blanc', hex: '#f5f5f2' }];
export const TSHIRT_COLORS = WHITE_ONLY;

/**
 * Coloris compatibles sublimation : tissu 100 % polyester BLANC ou TRÈS CLAIR uniquement (luminosité ≥ 0,8, voir printMethodAvailability).
 * L'encre de sublimation est transparente : elle se mélange à la couleur du tissu (un motif bleu sur du jaune pâle donne du vert),
 * et le blanc d'un design n'est jamais imprimé (il laisse voir la couleur du tissu). Les teintes foncées et vives sont exclues :
 * le motif n'y serait pas visible.
 */
export const SUBLIMATION_COLORS: ColorOption[] = [
  { id: 'white', name: 'Blanc', hex: '#f5f5f2' },
  { id: 'ivory', name: 'Blanc cassé', hex: '#f3efe2' },
  { id: 'cream', name: 'Crème', hex: '#f6ecd2' },
  { id: 'sand', name: 'Sable', hex: '#eadfc8' },
  { id: 'light-grey', name: 'Gris clair', hex: '#e3e3e1' },
  { id: 'pearl-grey', name: 'Gris perle', hex: '#d9dbdd' },
  { id: 'light-pink', name: 'Rose pâle', hex: '#f8dce4' },
  { id: 'candy-pink', name: 'Rose bonbon', hex: '#f4c6d7' },
  { id: 'powder-pink', name: 'Rose poudré', hex: '#f0d5cc' },
  { id: 'peach', name: 'Pêche', hex: '#fbd9c4' },
  { id: 'apricot', name: 'Abricot', hex: '#fbe1b5' },
  { id: 'pale-yellow', name: 'Jaune pâle', hex: '#fbf3b8' },
  { id: 'lemon', name: 'Citron', hex: '#f6f0a4' },
  { id: 'pale-green', name: 'Vert tendre', hex: '#dff0b8' },
  { id: 'mint', name: 'Vert menthe', hex: '#cdeedc' },
  { id: 'aqua', name: 'Aqua pâle', hex: '#c9f0ee' },
  { id: 'sky-blue', name: 'Bleu ciel', hex: '#cfe6f7' },
  { id: 'baby-blue', name: 'Bleu layette', hex: '#bfdcf5' },
  { id: 'lavender', name: 'Lavande', hex: '#e3d9f5' },
  { id: 'lilac', name: 'Lilas', hex: '#dccdf0' },
];

const SUBLIMATION_ONLY = ['sublimation'] as PrintMethodId[];
const GARMENT_SIZES = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'];
// Devise : la gourde haïtienne (HTG), en unités entières (1 unité = 1 gourde, pas de centimes).
// Prix tout compris : le prix du produit contient déjà l'impression pleine surface (devant et dos). Valeurs approximatives
// données par le propriétaire d'après les prix d'achat sur 1688 ; les produits non cités ont été estimés dans les mêmes proportions.
export const EUR_TO_HTG = 150;
// Autres méthodes d'impression (non proposées aujourd'hui) : anciens tarifs convertis, à revoir si elles sont ouvertes.
const htg = (eurCents: number, step = 5): number => Math.round((eurCents * EUR_TO_HTG) / 100 / step) * step;
const GARMENT_SURCHARGE: Record<string, number> = { XS: 0, S: 0, M: 0, L: 50, XL: 100, '2XL': 150, '3XL': 200 };
const TIERS = [
  { minQty: 1, discountPct: 0 }, { minQty: 6, discountPct: 8 }, { minQty: 13, discountPct: 12 },
  { minQty: 25, discountPct: 18 }, { minQty: 50, discountPct: 22 },
];
const pricingOf = (priceHtg: number, sizes: boolean): PricingRules => ({
  currency: 'HTG',
  basePriceCents: priceHtg,
  sizeSurchargeCents: sizes ? GARMENT_SURCHARGE : {},
  colorSurchargeCents: {},
  methods: {
    dtf: { setupCents: 0, baseCents: htg(180), perDm2Cents: htg(22, 1) },
    dtg: { setupCents: 0, baseCents: htg(250), perDm2Cents: htg(28, 1) },
    sublimation: { setupCents: 0, baseCents: 0, perDm2Cents: 0 },
    screen: { setupCents: htg(1500), baseCents: htg(120), perDm2Cents: htg(15, 1) },
    vinyl: { setupCents: htg(300), baseCents: htg(100), perDm2Cents: htg(10, 1) },
    embroidery: { setupCents: htg(900), baseCents: htg(300), perDm2Cents: htg(40, 1) },
  },
  tiers: TIERS,
  minQty: 1,
  maxQty: 500,
  maxZones: 2,
});

// Zones : impression sur toute la surface du produit (« all-over »). Les dimensions suivent la silhouette des photos d'aperçu.
const sides = (w: number, h: number, back: [number, number] = [w, h]): PrintZone[] => [
  { id: 'front', label: 'Devant', widthMm: w, heightMm: h, panel: 'front', offsetTopMm: 0 },
  { id: 'back', label: 'Dos', widthMm: back[0], heightMm: back[1], panel: 'back', offsetTopMm: 0 },
];
const single = (w: number, h: number, label: string, wrap = false): PrintZone[] => [
  { id: 'front', label, widthMm: w, heightMm: h, panel: 'front', offsetTopMm: 0, ...(wrap ? { wrap: true } : {}) },
];

export const TSHIRT: ProductDef = {
  id: 'tshirt',
  name: 'T-shirt',
  description: 'T-shirt blanc en polyester pour sublimation, col rond. Impression sur toute la surface, devant et dos.',
  category: 'Vêtements',
  model: 'tshirt',
  views: ['face', 'back'],
  active: true,
  materials: ['polyester'],
  defaultMaterial: 'polyester',
  methods: SUBLIMATION_ONLY,
  zones: sides(600, 700),
  colors: SUBLIMATION_COLORS,
  sizes: GARMENT_SIZES,
  pricing: pricingOf(650, true),
};

export const SWEATSHIRT: ProductDef = {
  id: 'sweat',
  name: 'Sweat',
  description: 'Sweat col rond blanc en polyester pour sublimation. Impression sur toute la surface, devant et dos.',
  category: 'Vêtements',
  model: 'sweat',
  views: ['face', 'back'],
  active: true,
  materials: ['polyester'],
  defaultMaterial: 'polyester',
  methods: SUBLIMATION_ONLY,
  zones: sides(520, 570, [500, 610]),
  colors: SUBLIMATION_COLORS,
  sizes: GARMENT_SIZES,
  pricing: pricingOf(1000, true),
};

export const HOODIE: ProductDef = {
  id: 'hoodie',
  name: 'Sweat à capuche',
  description: 'Sweat à capuche blanc avec poche kangourou, en polyester pour sublimation. Impression sur toute la surface, devant et dos.',
  category: 'Vêtements',
  model: 'hoodie',
  views: ['face', 'back'],
  active: true,
  materials: ['polyester'],
  defaultMaterial: 'polyester',
  methods: SUBLIMATION_ONLY,
  zones: sides(510, 620, [520, 670]),
  colors: SUBLIMATION_COLORS,
  sizes: GARMENT_SIZES,
  pricing: pricingOf(1250, true),
};

export const BUCKET_HAT: ProductDef = {
  id: 'bob',
  name: 'Bob',
  description: 'Bob blanc en polyester pour sublimation. Impression sur toute la surface visible.',
  category: 'Accessoires',
  model: 'bob',
  views: ['face'],
  active: true,
  materials: ['polyester'],
  defaultMaterial: 'polyester',
  methods: SUBLIMATION_ONLY,
  zones: single(360, 255, 'Bob'),
  colors: SUBLIMATION_COLORS,
  sizes: [],
  pricing: pricingOf(555, false),
};

export const CAP: ProductDef = {
  id: 'casquette',
  name: 'Casquette',
  description: 'Casquette trucker blanche (face en polyester, filet à l\'arrière) pour sublimation.',
  category: 'Accessoires',
  model: 'casquette',
  views: ['face'],
  active: true,
  materials: ['polyester'],
  defaultMaterial: 'polyester',
  methods: SUBLIMATION_ONLY,
  zones: single(200, 210, 'Casquette'),
  colors: WHITE_ONLY,
  sizes: [],
  pricing: pricingOf(510, false),
};

export const BOTTLE: ProductDef = {
  id: 'gourde',
  name: 'Gourde',
  description: 'Gourde en aluminium blanche, 750 ml, mousqueton inclus. Le motif fait le tour de la gourde.',
  category: 'Accessoires',
  model: 'gourde',
  views: ['face'],
  active: true,
  materials: ['aluminium'],
  defaultMaterial: 'aluminium',
  methods: SUBLIMATION_ONLY,
  zones: single(230, 190, 'Tour de la gourde', true),
  colors: WHITE_ONLY,
  sizes: [],
  pricing: pricingOf(1225, false),
};

const garment = (id: string, name: string, description: string, zones: PrintZone[], price: number, views: ('face' | 'back')[], sizes = true): ProductDef => ({
  id, name, description, category: 'Vêtements', model: id, views, active: true,
  materials: ['polyester'], defaultMaterial: 'polyester', methods: SUBLIMATION_ONLY, zones, colors: SUBLIMATION_COLORS,
  sizes: sizes ? GARMENT_SIZES : [], pricing: pricingOf(price, sizes),
});
export const POLO = garment('polo', 'Polo', 'Polo blanc à col, en polyester pour sublimation. Impression devant et dos, col exclu.', sides(518, 634, [525, 680]), 740, ['face', 'back']);
export const SHORT = garment('short', 'Short', 'Short de bain blanc à cordon, en polyester pour sublimation. Impression devant et dos.', sides(400, 410, [390, 410]), 740, ['face', 'back']);
export const BODY = garment('body', 'Body', 'Body blanc à fines bretelles, en polyester stretch pour sublimation. Impression devant et dos.', sides(265, 534, [200, 510]), 885, ['face', 'back']);
export const POLO_FEMME = garment('polo-femme', 'Polo femme', 'Polo blanc coupe femme, en polyester pour sublimation. Impression devant et dos, col exclu.', sides(492, 586, [538, 627]), 740, ['face', 'back']);
export const CHEMISE = garment('chemise', 'Chemise', 'Chemise blanche à manches longues, en polyester pour sublimation. Impression devant et dos, col exclu.', sides(524, 563, [467, 639]), 1025, ['face', 'back']);
export const LEGGING = garment('legging', 'Legging', 'Legging blanc taille haute, en polyester stretch pour sublimation. Impression devant et dos.', sides(570, 950, [495, 950]), 930, ['face', 'back']);
export const PANTALON_EVASE = garment('pantalon-evase', 'Pantalon évasé', 'Pantalon évasé blanc taille haute, en polyester stretch pour sublimation. Impression devant et dos.', sides(400, 1000, [645, 1000]), 1070, ['face', 'back']);
export const TSHIRT_FEMME = garment('tshirt-femme', 'T-shirt femme oversize', 'T-shirt blanc oversize coupe femme, en polyester pour sublimation. Impression sur toute la surface, devant et dos.', sides(640, 650, [600, 700]), 650, ['face', 'back']);
export const TSHIRT_HOMME = garment('tshirt-homme', 'T-shirt homme oversize', 'T-shirt blanc oversize coupe homme, en polyester pour sublimation. Impression sur toute la surface, devant et dos.', sides(625, 680, [630, 690]), 650, ['face', 'back']);
export const MAILLOT = garment('maillot', 'Maillot de bain', 'Maillot de bain une pièce blanc, asymétrique, en polyester stretch pour sublimation. Impression sur toute la surface du devant.', [{ id: 'front', label: 'Devant', widthMm: 200, heightMm: 400, panel: 'front', offsetTopMm: 0 }], 1025, ['face']);
export const ROLLUP: ProductDef = {
  id: 'rollup', name: 'Roll-up', description: 'Roll-up 85 × 200 cm en toile polyester, avec enrouleur aluminium. Impression grand format (résolution 50 DPI, adaptée à une vue à distance).',
  category: 'Affichage', model: 'rollup', views: ['face'], active: true,
  materials: ['polyester'], defaultMaterial: 'polyester', methods: SUBLIMATION_ONLY,
  zones: single(850, 2130, 'Toile'), colors: WHITE_ONLY, sizes: [], pricing: pricingOf(4650, false),
  printDpi: 50,
};
export const MUG: ProductDef = {
  id: 'mug', name: 'Mug', description: 'Mug blanc en céramique, 330 ml, pour sublimation. Le motif fait le tour du mug.',
  category: 'Accessoires', model: 'mug', views: ['face'], active: true,
  materials: ['ceramic'], defaultMaterial: 'ceramic', methods: SUBLIMATION_ONLY,
  zones: single(226, 94, 'Tour du mug', true), colors: WHITE_ONLY, sizes: [], pricing: pricingOf(750, false),
};
const drink = (id: string, name: string, description: string, w: number, h: number, label: string, price: number, mat: MaterialId): ProductDef => ({
  id, name, description, category: 'Accessoires', model: id, views: ['face'], active: true,
  materials: [mat], defaultMaterial: mat, methods: SUBLIMATION_ONLY, zones: single(w, h, label, true), colors: WHITE_ONLY, sizes: [], pricing: pricingOf(price, false),
});
export const TUMBLER = drink('tumbler', 'Tumbler 40 oz', 'Grand tumbler blanc isotherme de 1,2 L avec poignée, couvercle et paille. Le motif fait le tour du tumbler.', 250, 190, 'Tour du tumbler', 1890, 'aluminium');
export const MUG_VOYAGE = drink('mug-voyage', 'Mug de voyage', 'Mug de voyage blanc en inox, 400 ml, avec poignée et couvercle. Le motif fait le tour du mug.', 235, 115, 'Tour du mug', 1225, 'aluminium');
export const BOUTEILLE = drink('bouteille', 'Bouteille isotherme', 'Bouteille isotherme blanche en inox, 750 ml, bouchon vissé. Le motif fait le tour de la bouteille.', 200, 210, 'Tour de la bouteille', 1510, 'aluminium');
export const THERMOS = drink('thermos', 'Thermos', 'Thermos blanc en inox, 500 ml, garde le chaud et le froid. Le motif fait le tour du thermos.', 190, 170, 'Tour du thermos', 1415, 'aluminium');
export const TOILE: ProductDef = {
  id: 'toile', name: 'Toile', description: 'Toile blanche sur châssis en bois, 40 × 50 cm, prête à accrocher. Impression sur toute la face.',
  category: 'Affichage', model: 'toile', views: ['face'], active: true,
  materials: ['polyester'], defaultMaterial: 'polyester', methods: SUBLIMATION_ONLY,
  zones: single(400, 500, 'Face de la toile'), colors: WHITE_ONLY, sizes: [], pricing: pricingOf(1415, false),
};
export const BAG: ProductDef = {
  id: 'sac', name: 'Sac cabas', description: 'Sac cabas blanc à anses en cordon. Impression sur toute la face visible.',
  category: 'Accessoires', model: 'sac', views: ['face'], active: true,
  materials: ['polyester'], defaultMaterial: 'polyester', methods: SUBLIMATION_ONLY,
  zones: single(300, 340, 'Face du sac'), colors: WHITE_ONLY, sizes: [], pricing: pricingOf(460, false),
};

export const CATALOG_REV = 10;
export const PRODUCTS: Record<string, ProductDef> = {
  tshirt: TSHIRT, sweat: SWEATSHIRT, hoodie: HOODIE, polo: POLO, 'polo-femme': POLO_FEMME, chemise: CHEMISE, short: SHORT, body: BODY, maillot: MAILLOT,
  legging: LEGGING, 'pantalon-evase': PANTALON_EVASE, 'tshirt-femme': TSHIRT_FEMME, 'tshirt-homme': TSHIRT_HOMME,
  bob: BUCKET_HAT, casquette: CAP, gourde: BOTTLE, mug: MUG, tumbler: TUMBLER, 'mug-voyage': MUG_VOYAGE, bouteille: BOUTEILLE, thermos: THERMOS, toile: TOILE, sac: BAG, rollup: ROLLUP,
};

/** Luminosité perçue 0..1 d'une couleur #rrggbb. */
export function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return 0.5;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

export type MethodAvailability = {
  method: PrintMethodId;
  /** Compatible avec ce produit, ce matériau et cette couleur. */
  ok: boolean;
  reason?: string;
  /** Le fichier de production de cette méthode est réellement pris en charge aujourd'hui. */
  orderable: boolean;
  statusNote?: string;
};

/** Quelles méthodes d'impression sont réellement possibles pour ce produit, ce matériau et cette couleur. */
export function printMethodAvailability(product: ProductDef, material: MaterialId, colorHex: string): MethodAvailability[] {
  return product.methods.map((method): MethodAvailability => {
    const info = PRINT_METHODS[method];
    const base = { orderable: info.productionReady, statusNote: info.statusNote };
    if (method === 'sublimation') {
      if (material !== 'polyester' && material !== 'aluminium' && material !== 'ceramic') return { ...base, method, ok: false, reason: 'La sublimation exige un tissu 100 % polyester ou un objet à revêtement spécial (céramique, aluminium).' };
      if (luminance(colorHex) < 0.8) return { ...base, method, ok: false, reason: 'La sublimation ne se voit que sur un tissu blanc ou très clair.' };
    }
    if (method === 'dtg' && material === 'polyester') return { ...base, method, ok: false, reason: "L'impression directe (DTG) convient au coton, pas au polyester." };
    return { ...base, method, ok: true };
  });
}
