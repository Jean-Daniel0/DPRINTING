import crypto from 'node:crypto';
import type { Express } from 'express';
import type { AppConfig } from './config';
import { notFound } from './errors';
import type { Sql } from './db';
import { getAsset } from './assets';
import { getProduct } from './products';
import type { Storage } from './storage';

/** Signature des messages Dprinting → Vendza : HMAC-SHA256 de « horodatage.corps », secret partagé (jamais dans le message). */
export function signMessage(secret: string, timestamp: string, body: string): string {
  return crypto.createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
}

type ListingRow = {
  id: string; vendor_id: string; title: string; price_cents: number; cost_cents: number; product_id: string;
  item: { previews: { face: string; back?: string }; previewColorId: string; colorIds?: string[]; colorPreviews?: Record<string, string>; sizeIds?: string[]; description?: string; deliveryTime?: string };
};

/** Envoie le produit à Vendza : texte, prix, et liens temporaires (5 min) vers les aperçus. Le fichier d'impression ne quitte jamais Dprinting. */
export async function publishToVendza(
  sql: Sql, storage: Storage, config: AppConfig, listingId: string, fetchFn: typeof fetch = fetch,
): Promise<{ ok: boolean; status: 'published' | 'failed'; message?: string }> {
  const cfg = config.vendza;
  if (!cfg) return { ok: false, status: 'failed', message: 'Connexion Vendza non configurée.' };
  const { rows } = await sql.query<ListingRow>('select id, vendor_id, title, price_cents, cost_cents, product_id, item from vendor_listings where id = $1', [listingId]);
  const l = rows[0];
  if (!l) return { ok: false, status: 'failed', message: 'Produit introuvable.' };
  try {
    const previews: { view: string; url: string; sha256: string | null }[] = [];
    // La face d'abord : c'est l'image principale du produit sur Vendza (la base de données ne garde pas l'ordre des clés).
    const order = ['face', 'back'];
    for (const [view, id] of Object.entries(l.item.previews).sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))) {
      const asset = await getAsset(sql, id as string);
      const url = previewLink(config, asset.id);
      previews.push({ view, url, sha256: asset.checksum });
    }
    const product = await getProduct(sql, l.product_id, true);
    const wanted = [...new Set([l.item.previewColorId, ...(l.item.colorIds ?? [])])];
    const hexes = wanted.map(id => product.colors.find(c => c.id === id)?.hex).filter((h): h is string => Boolean(h));
    const colorPreviews: { hex: string; url: string; sha256: string | null }[] = [];
    for (const [colorId, assetId] of Object.entries(l.item.colorPreviews ?? {})) {
      const hex = product.colors.find(c => c.id === colorId)?.hex;
      if (!hex || !wanted.includes(colorId)) continue;
      const asset = await getAsset(sql, assetId);
      colorPreviews.push({ hex, url: previewLink(config, asset.id), sha256: asset.checksum });
    }
    const body = JSON.stringify({
      eventId: crypto.randomUUID(), vendorId: l.vendor_id, listingId: l.id, title: l.title,
      priceHtg: l.price_cents, costHtg: l.cost_cents, productType: l.product_id, previews,
      description: l.item.description ?? '', deliveryTime: l.item.deliveryTime ?? '', sizes: l.item.sizeIds ?? [], colors: hexes, colorPreviews,
    });
    const ts = String(Date.now());
    const res = await fetchFn(`${cfg.apiUrl}/api/partner/dprinting/products`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-dprinting-timestamp': ts, 'x-dprinting-signature': signMessage(cfg.clientSecret, ts, body) },
      body, redirect: 'manual', signal: AbortSignal.timeout(20_000),
    });
    if (res.status >= 300 && res.status < 400) throw new Error(`Vendza redirige l’adresse (${res.status}) : corrigez VENDZA_API_URL.`);
    const json = (await res.json().catch(() => ({}))) as { productId?: string; error?: string };
    if (!res.ok || !json.productId) throw new Error(json.error || `Vendza a répondu ${res.status}.`);
    await sql.query("update vendor_listings set status='published', vendza_product_id=$2, last_error=null, updated_at=now() where id=$1", [l.id, json.productId]);
    return { ok: true, status: 'published' };
  } catch (e) {
    const message = (e instanceof Error ? e.message : 'Publication impossible.').slice(0, 200);
    console.error('[vendza] publication impossible :', l.id, message);
    await sql.query("update vendor_listings set status='failed', last_error=$2, updated_at=now() where id=$1", [l.id, message]);
    return { ok: false, status: 'failed', message };
  }
}

/** Demande à Vendza lesquels des produits publiés du vendeur existent encore ; les autres passent en « retiré ». Échec silencieux : on garde l'état précédent. */
export async function syncRemovedListings(sql: Sql, config: AppConfig, vendorId: string, fetchFn: typeof fetch = fetch): Promise<void> {
  const cfg = config.vendza;
  if (!cfg) return;
  try {
    const { rows } = await sql.query<{ id: string }>("select id from vendor_listings where vendor_id = $1 and status = 'published' order by created_at desc limit 100", [vendorId]);
    if (!rows.length) return;
    const body = JSON.stringify({ listingIds: rows.map(r => r.id) });
    const ts = String(Date.now());
    const res = await fetchFn(`${cfg.apiUrl}/api/partner/dprinting/status`, {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(6_000), body,
      headers: { 'content-type': 'application/json', 'x-dprinting-timestamp': ts, 'x-dprinting-signature': signMessage(cfg.clientSecret, ts, body) },
    });
    if (!res.ok) return;
    const json = (await res.json().catch(() => null)) as { existing?: unknown } | null;
    if (!json || !Array.isArray(json.existing)) return;
    const alive = new Set(json.existing.map(String));
    for (const r of rows) if (!alive.has(r.id)) await sql.query("update vendor_listings set status='removed', updated_at=now() where id=$1 and status='published'", [r.id]);
  } catch { /* Vendza injoignable : rien ne change */ }
}

/** Lien temporaire (5 min) vers un aperçu, servi par Dprinting lui-même : Vendza n'accepte que les images venant du site de Dprinting. */
const previewSig = (secret: string, id: string, exp: number): string => crypto.createHmac('sha256', secret).update(`preview.${id}.${exp}`).digest('hex');
export function previewLink(config: AppConfig, assetId: string, now = Date.now()): string {
  const exp = now + 5 * 60_000;
  return `${config.publicUrl}/api/partner/preview/${assetId}?exp=${exp}&sig=${previewSig(config.sessionSecret, assetId, exp)}`;
}

export function registerPartnerPreview(app: Express, config: AppConfig, sql: Sql, storage: Storage): void {
  app.get('/api/partner/preview/:id', async (req, res, next) => {
    try {
      const id = String(req.params.id), exp = Number(req.query.exp), sig = String(req.query.sig ?? '');
      const good = /^[0-9a-f-]{36}$/i.test(id) && Number.isFinite(exp) && exp >= Date.now() && exp - Date.now() <= 10 * 60_000;
      const expected = good ? Buffer.from(previewSig(config.sessionSecret, id, exp)) : null;
      const given = Buffer.from(sig);
      if (!expected || expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) throw notFound('Fichier introuvable.');
      const asset = await getAsset(sql, id);
      if (asset.kind !== 'preview') throw notFound('Fichier introuvable.');
      const buf = await storage.get(asset.storage_key);
      res.setHeader('Content-Type', asset.mime);
      res.setHeader('Cache-Control', 'private, no-store');
      res.end(buf);
    } catch (err) { next(err); }
  });
}
