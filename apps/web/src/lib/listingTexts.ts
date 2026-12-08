/** Descriptions proposées pour la vente sur Vendza : deux variantes par type de produit, modifiables par le vendeur. */
const TAIL = 'Fabriqué à la demande en Haïti par Dprinting, impression sublimation haute définition sur toute la surface. Livraison en Haïti.';

export const LISTING_TEXTS: Record<string, string[]> = {
  tshirt: [
    `T-shirt personnalisé avec votre design imprimé en grand format. Coupe confortable, tissu doux, couleurs vives qui durent au lavage. ${TAIL}`,
    `Un T-shirt unique, imprimé à la demande : le design est fait pour vous, personne d’autre n’aura le même. Idéal en cadeau ou pour votre équipe. ${TAIL}`,
  ],
  'tshirt-femme': [
    `T-shirt oversize pour femme, ample et confortable, avec votre design imprimé en grand. Un style décontracté qui va avec tout. ${TAIL}`,
    `T-shirt coupe oversize, doux et léger, avec un design exclusif imprimé à la demande. Idéal au quotidien ou en cadeau. ${TAIL}`,
  ],
  'tshirt-homme': [
    `T-shirt oversize pour homme, coupe ample et épaules tombantes, avec votre design imprimé en grand. ${TAIL}`,
    `T-shirt oversize confortable, avec un design unique imprimé à la demande. Un look streetwear simple et net. ${TAIL}`,
  ],
  legging: [
    `Legging taille haute personnalisé, moulant et extensible, avec un design imprimé sur toute la surface. Parfait pour le sport et le quotidien. ${TAIL}`,
    `Un legging qui vous ressemble : tissu stretch, taille haute qui tient bien, et un motif exclusif imprimé à la demande. ${TAIL}`,
  ],
  'pantalon-evase': [
    `Pantalon évasé taille haute personnalisé, style rétro et confortable, avec votre design imprimé. ${TAIL}`,
    `Pantalon flare extensible, ajusté aux hanches et évasé vers le bas, avec un motif exclusif imprimé à la demande. ${TAIL}`,
  ],
  sweat: [
    `Sweat personnalisé, chaud et confortable, avec un design imprimé sur toute la surface. Parfait pour la saison fraîche. ${TAIL}`,
    `Sweat à col rond, coupe ample et agréable à porter. Un design exclusif, imprimé à la demande, qui ne s’efface pas. ${TAIL}`,
  ],
  hoodie: [
    `Hoodie à capuche personnalisé, doux à l’intérieur, avec un design imprimé en grand. Style streetwear, confort au quotidien. ${TAIL}`,
    `Un hoodie qui vous ressemble : capuche, poche kangourou et un design exclusif imprimé à la demande. ${TAIL}`,
  ],
  polo: [
    `Polo personnalisé pour homme, élégant et léger. Idéal pour une équipe, une entreprise ou une tenue de tous les jours. ${TAIL}`,
    `Polo à col classique avec votre design imprimé. Un rendu net et professionnel, pour le travail comme pour les sorties. ${TAIL}`,
  ],
  'polo-femme': [
    `Polo femme personnalisé, coupe ajustée et confortable. Un design imprimé avec soin, élégant au quotidien comme en uniforme. ${TAIL}`,
    `Polo pour femme avec votre design exclusif. Léger, agréable à porter et facile d’entretien. ${TAIL}`,
  ],
  chemise: [
    `Chemise personnalisée avec un design imprimé sur toute la surface. Une pièce originale pour vous démarquer. ${TAIL}`,
    `Chemise à col, légère et élégante, avec un motif exclusif imprimé à la demande. ${TAIL}`,
  ],
  short: [
    `Short personnalisé, léger et confortable, avec un design imprimé en grand. Idéal pour le sport, la plage ou les journées chaudes. ${TAIL}`,
    `Short unique avec votre design : tissu respirant, couleurs éclatantes, imprimé à la demande. ${TAIL}`,
  ],
  body: [
    `Body personnalisé pour bébé, doux pour la peau, avec un design imprimé avec soin. Un cadeau de naissance original. ${TAIL}`,
    `Body bébé confortable avec un motif exclusif. Parfait pour une naissance, un baptême ou un cadeau qui marque. ${TAIL}`,
  ],
  mug: [
    `Mug personnalisé en céramique avec votre design imprimé tout autour. Brillant, résistant et agréable à utiliser chaque jour. ${TAIL}`,
    `Le cadeau idéal : un mug unique avec votre photo, votre logo ou votre message, imprimé à la demande. ${TAIL}`,
  ],
  maillot: [
    `Maillot de bain une pièce personnalisé, coupe asymétrique, tissu stretch qui épouse le corps. Votre motif imprimé sur toute la surface. ${TAIL}`,
    `Un maillot une pièce qui se démarque : coupe moderne, séchage rapide et un design exclusif imprimé à la demande. ${TAIL}`,
  ],
  tumbler: [
    `Grand tumbler isotherme de 1,2 L avec poignée, couvercle et paille. Il garde vos boissons fraîches ou chaudes, avec votre design tout autour. ${TAIL}`,
    `Le tumbler à emporter partout : poignée confortable, paille incluse et un motif exclusif imprimé à la demande. ${TAIL}`,
  ],
  'mug-voyage': [
    `Mug de voyage en inox avec poignée et couvercle, parfait pour le café en route. Votre design fait tout le tour. ${TAIL}`,
    `Un mug de voyage solide et personnalisé, qui garde la chaleur plus longtemps. Idéal en cadeau ou pour votre équipe. ${TAIL}`,
  ],
  bouteille: [
    `Bouteille isotherme en inox de 750 ml, avec votre design imprimé sur tout le tour. Fraîche ou chaude, à emporter partout. ${TAIL}`,
    `Une bouteille à votre image : solide, étanche et personnalisée à la demande. Parfaite pour le sport, l’école ou le travail. ${TAIL}`,
  ],
  thermos: [
    `Thermos en inox de 500 ml qui garde le chaud et le froid, avec votre design imprimé tout autour. ${TAIL}`,
    `Un thermos pratique et élégant, personnalisé à la demande. Idéal pour le thé, le café ou l’eau fraîche. ${TAIL}`,
  ],
  toile: [
    `Toile personnalisée sur châssis en bois, prête à accrocher, avec votre photo ou votre œuvre imprimée en grand. Un bel objet de décoration. ${TAIL}`,
    `Transformez votre design ou une photo souvenir en tableau. Toile tendue sur châssis, couleurs vives qui durent. ${TAIL}`,
  ],
  gourde: [
    `Gourde personnalisée, solide et pratique, avec un design imprimé sur toute la surface. Pour le sport, le bureau ou l’école. ${TAIL}`,
    `Une gourde à votre image : design exclusif, matériau résistant, à emporter partout. ${TAIL}`,
  ],
  casquette: [
    `Casquette personnalisée avec votre logo ou votre design à l’avant. Légère, réglable et confortable. ${TAIL}`,
    `Casquette unique, idéale pour une équipe, un événement ou un style de tous les jours. ${TAIL}`,
  ],
  bob: [
    `Bob personnalisé avec votre design imprimé. Léger, il protège du soleil et se range facilement. ${TAIL}`,
    `Bob tendance avec un motif exclusif. Parfait pour l’été, la plage et les sorties. ${TAIL}`,
  ],
  sac: [
    `Sac personnalisé, solide et pratique, avec un design imprimé en grand. Pour les courses, l’école ou les sorties. ${TAIL}`,
    `Un sac unique avec votre design exclusif, imprimé à la demande. Spacieux et résistant. ${TAIL}`,
  ],
  rollup: [
    `Roll-up personnalisé pour vos événements, boutiques et salons. Grand format imprimé en couleurs, avec structure enroulable facile à transporter. ${TAIL}`,
    `Affichage roll-up grand format pour faire remarquer votre marque : visuel net, montage rapide, transport simple. ${TAIL}`,
  ],
};

export const DEFAULT_LISTING_TEXTS = [
  `Produit personnalisé avec votre design exclusif, imprimé à la demande. ${TAIL}`,
  `Un article unique, créé pour vous et imprimé avec soin. ${TAIL}`,
];

export const textsFor = (productId: string): string[] => LISTING_TEXTS[productId] ?? DEFAULT_LISTING_TEXTS;
export const DELIVERY_OPTIONS = ['3 à 5 jours', '5 à 7 jours', '7 à 10 jours', '10 à 14 jours'] as const;
