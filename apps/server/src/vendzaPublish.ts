import crypto from 'node:crypto';
import type { AppConfig } from './config';
import type { Sql } from './db';
import { assetUrl, getAsset } from './assets';
import type { Storage } from './storage';

/** Signature des messages Dprinting → Vendza : HMAC-SHA256 de « horodatage.corps », secret partagé (jamais dans le message). */
export function signMessage(secret: string, timestamp: string, body: string): string {
  return crypto.createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
}

type ListingRow = {
  id: string; vendor_id: string; title: string; price_cents: number; cost_cents: number; product_id: string;
  item: { previews: { face: string; back?: string } };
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
    for (const [view, id] of Object.entries(l.item.previews)) {
      const asset = await getAsset(sql, id as string);
      let url = await assetUrl(storage, asset, 300);
      if (url.startsWith('/')) url = config.publicUrl + url;
      previews.push({ view, url, sha256: asset.checksum });
    }
    const body = JSON.stringify({
      eventId: crypto.randomUUID(), vendorId: l.vendor_id, listingId: l.id, title: l.title,
      priceHtg: l.price_cents, costHtg: l.cost_cents, productType: l.product_id, previews,
    });
    const ts = String(Date.now());
    const res = await fetchFn(`${cfg.apiUrl}/api/partner/dprinting/products`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-dprinting-timestamp': ts, 'x-dprinting-signature': signMessage(cfg.clientSecret, ts, body) },
      body, signal: AbortSignal.timeout(20_000),
    });
    const json = (await res.json().catch(() => ({}))) as { productId?: string; error?: string };
    if (!res.ok || !json.productId) throw new Error(json.error || `Vendza a répondu ${res.status}.`);
    await sql.query("update vendor_listings set status='published', vendza_product_id=$2, updated_at=now() where id=$1", [l.id, json.productId]);
    return { ok: true, status: 'published' };
  } catch (e) {
    await sql.query("update vendor_listings set status='failed', updated_at=now() where id=$1", [l.id]);
    return { ok: false, status: 'failed', message: e instanceof Error ? e.message : 'Publication impossible.' };
  }
}
