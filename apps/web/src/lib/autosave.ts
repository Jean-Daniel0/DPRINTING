import type { DesignDocument } from '@dprinting/core';

/** Sauvegarde automatique du design dans le navigateur : on retrouve son travail en revenant sur le produit. */
const key = (productId: string) => `dp-autosave-v1:${productId}`;
export type Autosave = { document: DesignDocument; colorId: string; savedAt: number };
const MAX_AGE_MS = 30 * 24 * 3600 * 1000;

export const hasLayers = (doc: DesignDocument | null | undefined): boolean =>
  Object.values(doc?.zones ?? {}).some(z => z.layers.length > 0);

export function saveAutosave(productId: string, document: DesignDocument, colorId: string): boolean {
  try {
    if (!hasLayers(document)) { localStorage.removeItem(key(productId)); return false; }
    localStorage.setItem(key(productId), JSON.stringify({ document, colorId, savedAt: Date.now() } satisfies Autosave));
    return true;
  } catch { return false; }
}

export function loadAutosave(productId: string): Autosave | null {
  try {
    const raw = localStorage.getItem(key(productId));
    if (!raw) return null;
    const a = JSON.parse(raw) as Autosave;
    if (!a?.document || !hasLayers(a.document) || Date.now() - Number(a.savedAt) > MAX_AGE_MS) { localStorage.removeItem(key(productId)); return null; }
    return a;
  } catch { return null; }
}

export function clearAutosave(productId: string): void {
  try { localStorage.removeItem(key(productId)); } catch { /* rien */ }
}
