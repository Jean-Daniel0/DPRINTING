import { licensesForDocument } from './market';
import { z } from 'zod';
import type { Express, NextFunction, Request, Response } from 'express';
import { PRINT_METHODS, printedZones, quote, validateDesign, type DesignDocument } from '@dprinting/core';
import type { AppConfig } from './config';
import { newId, type Sql } from './db';
import { badRequest, notFound } from './errors';
import { getAsset } from './assets';
import { getProduct } from './products';
import { readVendor } from './vendza';
import { publishToVendza, syncRemovedListings } from './vendzaPublish';
import type { Storage } from './storage';

/** Commission maximale de Vendza selon le forfait (paiement standard ou MonCash) : sert à calculer le prix de vente minimum. */
export const MAX_COMMISSION: Record<string, number> = { pro_local: 0.15, pro_national: 0.10 };

/** Prix minimum : le coût Dprinting doit rester couvert après la commission, calculée sur le prix de vente total. */
export function priceFloor(costCents: number, plan: string): number {
  const rate = MAX_COMMISSION[plan];
  if (rate === undefined) throw new Error('Forfait inconnu');
  return Math.ceil(costCents / (1 - rate));
}

const uuid = z.string().uuid();
export const listingSchema = z.object({
  designId: uuid,
  title: z.string().trim().min(3, 'Le titre est trop court.').max(80),
  priceCents: z.number().int().positive().max(10_000_000),
  printMethod: z.string().min(1).max(20),
  material: z.string().min(1).max(40),
  previewColorId: z.string().min(1).max(60),
  sizeIds: z.array(z.string().min(1).max(10)).max(20),
  colorIds: z.array(z.string().min(1).max(60)).max(4).optional(),
  colorPreviews: z.record(z.string().min(1).max(60), uuid).optional(),
  description: z.string().trim().max(1000).optional(),
  deliveryTime: z.enum(['3 à 5 jours', '5 à 7 jours', '7 à 10 jours', '10 à 14 jours']).optional(),
  previews: z.object({ face: uuid, back: uuid.optional() }).strict(),
  production: z.array(z.object({ zoneId: z.string().min(1).max(60), assetId: uuid }).strict()).min(1).max(12),
}).strict();

export type ListingItem = {
  printMethod: string; material: string; previewColorId: string; colorIds?: string[]; colorPreviews?: Record<string, string>; sizeIds: string[]; description?: string; deliveryTime?: string;
  previews: { face: string; back?: string }; production: { zoneId: string; assetId: string }[];
};

/** Couleurs proposées à la vente : la couleur de l'aperçu est toujours incluse, sans doublon. */
export function colorsOf(body: { previewColorId: string; colorIds?: string[] }): string[] {
  return [...new Set([body.previewColorId, ...(body.colorIds ?? [])])];
}

export function registerVendorListings(app: Express, config: AppConfig, sql: Sql, storage: Storage, csrf: (q: Request, s: Response, n: NextFunction) => void): void {
  const needVendor = (req: Request, res: Response) => {
    const v = readVendor(config, req);
    if (!v) { res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Connexion vendeur requise.' } }); return null; }
    return v;
  };

  /** Coût de production d'une pièce, calculé par le serveur à partir du design enregistré. */
  async function costOf(designId: string, body: z.infer<typeof listingSchema>) {
    const { rows } = await sql.query<{ product_id: string; document: DesignDocument }>('select product_id, document from designs where id = $1', [designId]);
    if (!rows[0]) throw notFound('Design introuvable.');
    const product = await getProduct(sql, rows[0].product_id, true);
    const check = validateDesign(rows[0].document, product);
    if (!check.ok) throw badRequest('DESIGN_INVALID', 'Le design enregistré est invalide.', check.errors);
    const method = PRINT_METHODS[body.printMethod as keyof typeof PRINT_METHODS];
    if (!method?.productionReady) throw badRequest('METHOD', 'Méthode d’impression non disponible.');
    if (!product.colors.some(c => c.id === body.previewColorId)) throw badRequest('PREVIEW_COLOR', 'Couleur inconnue.');
    const colorIds = colorsOf(body);
    if (colorIds.some(id => !product.colors.some(c => c.id === id))) throw badRequest('PREVIEW_COLOR', 'Couleur inconnue.');
    const zones = printedZones(check.document, product, method.minDpi);
    if (!zones.length) throw badRequest('NO_PRINT', 'Le design ne contient aucun élément imprimable.');
    if (body.sizeIds.some(id => !product.sizes.includes(id))) throw badRequest('SIZE', 'Taille inconnue.');
    if (product.sizes.length && !body.sizeIds.length) throw badRequest('SIZE', 'Choisissez au moins une taille.');
    const licenses = (await licensesForDocument(sql, check.document)).map(l => ({ label: l.designerName, unitCents: l.unitCents }));
    // Le coût retenu est celui de la taille et de la couleur les plus chères proposées : le prix minimum couvre tous les cas.
    let unit = 0;
    for (const colorId of colorIds) for (const sizeId of (body.sizeIds.length ? body.sizeIds : [null])) {
      const q = quote({
        product, printMethod: body.printMethod as never, material: body.material as never,
        variants: [{ colorId, sizeId, quantity: Math.max(1, product.pricing?.minQty ?? 1) }],
        zones: zones.map(z => ({ zoneId: z.zoneId, widthMm: z.widthMm, heightMm: z.heightMm })), licenses,
      });
      unit = Math.max(unit, q.unitPriceCents);
    }
    return { product, zones, unitCents: unit };
  }

  app.post('/api/vendor/listings/estimate', csrf, async (req, res) => {
    const v = needVendor(req, res); if (!v) return;
    const body = listingSchema.partial({ title: true, priceCents: true, previews: true, production: true }).parse(req.body);
    const full = { ...body, title: body.title ?? 'xxx', priceCents: body.priceCents ?? 1, previews: body.previews ?? { face: newId() }, production: body.production ?? [{ zoneId: 'x', assetId: newId() }] } as z.infer<typeof listingSchema>;
    const { unitCents } = await costOf(full.designId, full);
    res.json({ costCents: unitCents, minPriceCents: priceFloor(unitCents, v.plan) });
  });

  app.post('/api/vendor/listings', csrf, async (req, res) => {
    const v = needVendor(req, res); if (!v) return;
    const body = listingSchema.parse(req.body);
    const { product, zones, unitCents } = await costOf(body.designId, body);
    const floor = priceFloor(unitCents, v.plan);
    if (body.priceCents < floor) throw badRequest('PRICE_TOO_LOW', `Le prix de vente doit être d’au moins ${floor} HTG pour couvrir la fabrication et la commission.`);

    // Les fichiers enregistrés doivent appartenir à ce design : aperçus (une image par vue) et un fichier de production par zone imprimée.
    for (const [view, id] of Object.entries(body.previews)) {
      const a = await getAsset(sql, id as string);
      if (a.kind !== 'preview' || a.design_id !== body.designId || a.meta.view !== view) throw badRequest('PREVIEW', `Aperçu « ${view} » invalide.`);
    }
    if (product.views.includes('back') !== Boolean(body.previews.back)) throw badRequest('PREVIEW_MISSING', 'Il faut un aperçu pour chaque vue du produit.');
    // Aperçus par couleur : uniquement pour les couleurs proposées, et seulement des aperçus « face » de ce design pour cette couleur.
    const colorPreviews: Record<string, string> = {};
    for (const [colorId, assetId] of Object.entries(body.colorPreviews ?? {})) {
      if (!colorsOf(body).includes(colorId)) continue;
      const a = await getAsset(sql, assetId);
      if (a.kind !== 'preview' || a.design_id !== body.designId || a.meta.view !== 'face' || a.meta.colorId !== colorId) throw badRequest('PREVIEW', 'Aperçu de couleur invalide.');
      colorPreviews[colorId] = assetId;
    }
    const byZone = new Map(body.production.map(p => [p.zoneId, p.assetId]));
    if (byZone.size !== zones.length) throw badRequest('PRODUCTION', 'Un fichier de production est attendu pour chaque zone imprimée.');
    for (const z of zones) {
      const id = byZone.get(z.zoneId);
      const a = id ? await getAsset(sql, id) : null;
      if (!a || a.kind !== 'production' || a.design_id !== body.designId || a.meta.zoneId !== z.zoneId) throw badRequest('PRODUCTION', `Fichier de production invalide pour « ${z.label} ».`);
    }

    const item: ListingItem = {
      printMethod: body.printMethod, material: body.material, previewColorId: body.previewColorId, colorIds: colorsOf(body), colorPreviews,
      sizeIds: body.sizeIds, previews: body.previews, production: body.production,
      description: body.description, deliveryTime: body.deliveryTime,
    };
    const id = newId();
    await sql.query(
      `insert into vendor_listings (id, vendor_id, product_id, design_id, title, price_cents, cost_cents, plan, item)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)`,
      [id, v.id, product.id, body.designId, body.title, body.priceCents, unitCents, v.plan, JSON.stringify(item)],
    );
    // Publication automatique sur Vendza ; en cas d'échec le produit reste enregistré et peut être relancé.
    const pub = await publishToVendza(sql, storage, config, id);
    res.status(201).json({ listing: { id, title: body.title, priceCents: body.priceCents, costCents: unitCents, status: pub.status }, message: pub.message });
  });

  app.post('/api/vendor/listings/:id/retry', csrf, async (req, res) => {
    const v = needVendor(req, res); if (!v) return;
    const { rows } = await sql.query<{ status: string }>('select status from vendor_listings where id = $1 and vendor_id = $2', [req.params.id, v.id]);
    if (!rows[0]) throw notFound('Produit introuvable.');
    if (rows[0].status === 'published') { res.json({ status: 'published' }); return; }
    // Produit retiré de Vendza : republication = nouvelle fiche créée par Vendza avec le même design.
    const pub = await publishToVendza(sql, storage, config, String(req.params.id));
    res.json({ status: pub.status, message: pub.message });
  });

  app.get('/api/vendor/listings', async (req, res) => {
    const v = needVendor(req, res); if (!v) return;
    await syncRemovedListings(sql, config, v.id);
    const { rows } = await sql.query<{ id: string; product_id: string; title: string; price_cents: number; cost_cents: number; status: string; created_at: string; last_error: string | null }>(
      'select id, product_id, title, price_cents, cost_cents, status, created_at, last_error from vendor_listings where vendor_id = $1 order by created_at desc limit 100', [v.id],
    );
    res.json({ listings: rows.map(r => ({ id: r.id, productId: r.product_id, title: r.title, priceCents: r.price_cents, costCents: r.cost_cents, status: r.status, error: r.last_error, createdAt: new Date(r.created_at).toISOString() })) });
  });
}
