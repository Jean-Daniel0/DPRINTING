import { PRODUCTS } from '@dprinting/core';

/** Nom lisible du coloris d'une commande (repli sur l'identifiant si le produit a changé depuis). */
export const colorLabel = (productId: string, colorId: string): string =>
  PRODUCTS[productId]?.colors.find(c => c.id === colorId)?.name ?? colorId;
