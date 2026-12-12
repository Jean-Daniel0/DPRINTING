import { licensesForDocument, recordRoyalties } from './market';
import crypto from 'node:crypto';
import { z } from 'zod';
import type { Express, Request, Response } from 'express';
import {
  PRINT_METHODS, printedZones, quote, validateDesign, type DesignDocument, type OrderItemSnapshot,
} from '@dprinting/core';
import type { AppConfig } from './config';
import { newId, type Sql } from './db';
import { badRequest, notFound } from './errors';
import { getProduct } from './products';
import { signMessage } from './vendzaPublish';
import type { ListingItem } from './vendorListings';

const uuid = z.string().uuid();
export const partnerOrderSchema = z.object({
  eventId: uuid,
  orderId: uuid,
  listingId: uuid,
  quantity: z.number().int().min(1).max(100),
  sizeId: z.string().min(1).max(10).nullable().optional(),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
  customer: z.object({
    name: z.string().trim().min(1).max(120),
    phone: z.string().trim().max(40).default(''),
    commune: z.string().trim().max(80).default(''),
    department: z.string().trim().max(80).default(''),
    address: z.string().trim().max(300).default(''),
  }).strict(),
  deliveryCode: z.string().trim().max(32).default(''),
}).strict();

export function verifyPartnerSignature(secret: string, ts: string, body: string, signature: string, now = Date.now()): boolean {
  const t = Number(ts);
  if (!Number.isFinite(t) || Math.abs(now - t) > 5 * 60_000) return false;
  const a = Buffer.from(signMessage(secret, ts, body)), b = Buffer.from(String(signature || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Vendza envoie ici une commande déjà payée. Le design, les aperçus et les fichiers d'impression viennent du produit publié, jamais du message. */
export async function createPartnerOrder(sql: Sql, config: AppConfig, input: z.infer<typeof partnerOrderSchema>): Promise<{ id: string; number: number; duplicate: boolean }> {
  const dup = await sql.query<{ id: string; number: string | number }>(`select id, number from orders where customer->'partner'->>'orderId' = $1`, [input.orderId]);
  if (dup.rows[0]) return { id: dup.rows[0].id, number: Number(dup.rows[0].number), duplicate: true };

  const { rows } = await sql.query<{ id: string; vendor_id: string; product_id: string; design_id: string; item: ListingItem }>(
    'select id, vendor_id, product_id, design_id, item from vendor_listings where id = $1', [input.listingId]);
  const listing = rows[0];
  if (!listing) throw notFound('Produit partenaire introuvable.');
  const design = await sql.query<{ document: DesignDocument }>('select document from designs where id = $1', [listing.design_id]);
  const product = await getProduct(sql, listing.product_id, true);
  const check = validateDesign(design.rows[0].document, product);
  if (!check.ok) throw badRequest('DESIGN_INVALID', 'Le design enregistré est invalide.', check.errors);
  const method = PRINT_METHODS[listing.item.printMethod as keyof typeof PRINT_METHODS];
  const zones = printedZones(check.document, product, method.minDpi);
  const sizeId = input.sizeId ?? null;
  if (sizeId && !product.sizes.includes(sizeId)) throw badRequest('SIZE', 'Taille inconnue.');
  // Couleur choisie par l'acheteur sur Vendza : elle doit faire partie des couleurs proposées à la publication.
  const offered = [...new Set([listing.item.previewColorId, ...(listing.item.colorIds ?? [])])];
  let colorId = listing.item.previewColorId;
  if (input.colorHex) {
    const found = product.colors.find(c => c.hex.toLowerCase() === input.colorHex!.toLowerCase() && offered.includes(c.id));
    if (!found) throw badRequest('COLOR', 'Couleur non proposée pour ce produit.');
    colorId = found.id;
  }
  const variants = [{ colorId, sizeId, quantity: input.quantity }];
  const licenses = await licensesForDocument(sql, check.document);
  const pricing = quote({
    licenses: licenses.map(l => ({ label: l.designerName, unitCents: l.unitCents })),
    product, printMethod: listing.item.printMethod as never, material: listing.item.material as never, variants,
    zones: zones.map(z => ({ zoneId: z.zoneId, widthMm: z.widthMm, heightMm: z.heightMm })),
  });
  const byZone = new Map(listing.item.production.map(p => [p.zoneId, p.assetId]));
  const item = {
    id: newId(), productId: product.id, productName: product.name, model: product.model,
    printMethod: listing.item.printMethod, material: listing.item.material, previewColorId: colorId,
    variants: pricing.variants, quantity: pricing.quantity, designId: listing.design_id, designDocument: check.document,
    zones: zones.map(z => ({ zoneId: z.zoneId, label: z.label, widthMm: z.widthMm, heightMm: z.heightMm, dpi: z.dpi, productionAssetId: byZone.get(z.zoneId) ?? '' })),
    previews: Object.entries(listing.item.previews).map(([view, assetId]) => ({ view, assetId })),
    unitPriceCents: pricing.unitPriceCents, totalCents: pricing.totalCents, pricing,
  } as unknown as OrderItemSnapshot;
  if (item.zones.some(z => !z.productionAssetId)) throw badRequest('PRODUCTION', 'Fichier de production manquant.');

  const c = input.customer;
  const customer = {
    firstName: c.name, lastName: '', email: `vendza+${input.orderId.slice(0, 8)}@partenaire.dprinting.local`, phone: c.phone,
    addressLine1: c.address || c.commune, postalCode: '', city: [c.commune, c.department].filter(Boolean).join(', '), country: 'Haïti',
    notes: `Commande Vendza ${input.orderId}${input.deliveryCode ? ` · code de livraison ${input.deliveryCode}` : ''}`,
    partner: { provider: 'vendza', orderId: input.orderId, listingId: input.listingId, vendorId: listing.vendor_id },
  };
  const totals = { subtotalCents: pricing.subtotalCents, discountCents: pricing.discountCents, shippingCents: 0, totalCents: pricing.totalCents, currency: 'HTG' };
  const id = newId();
  const ins = await sql.query<{ number: string | number }>(
    `insert into orders (id, status, email, customer, items, totals, access_token_hash) values ($1,'confirmed',$2,$3::jsonb,$4::jsonb,$5::jsonb,$6) returning number`,
    [id, customer.email, JSON.stringify(customer), JSON.stringify([item]), JSON.stringify(totals), crypto.randomBytes(24).toString('hex')],
  );
  await recordRoyalties(sql, config, id, licenses.map(license => ({ license, quantity: pricing.quantity })));
  return { id, number: Number(ins.rows[0].number), duplicate: false };
}

export function registerPartnerOrders(app: Express, config: AppConfig, sql: Sql): void {
  app.post('/api/partner/orders', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!config.vendza) { res.status(404).json({ error: 'Non disponible.' }); return; }
    const ok = verifyPartnerSignature(config.vendza.clientSecret, String(req.headers['x-vendza-timestamp'] || ''), JSON.stringify(req.body ?? {}), String(req.headers['x-vendza-signature'] || ''));
    if (!ok) { res.status(401).json({ error: 'Signature invalide.' }); return; }
    const input = partnerOrderSchema.parse(req.body);
    const out = await createPartnerOrder(sql, config, input);
    res.status(out.duplicate ? 200 : 201).json({ orderId: out.id, number: out.number, duplicate: out.duplicate });
  });
}
