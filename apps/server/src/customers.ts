import crypto from 'node:crypto';
import type { Sql } from './db';
import { assetUrl, type AssetRow } from './assets';
import type { Storage } from './storage';
import { HttpError } from './errors';
import { hashPassword, verifyPassword } from './auth';

export type CustomerRecord = { id: string; email: string; name: string; createdAt: string };

type CustomerRow = { id: string; email: string; name: string; password_hash: string; created_at: string | Date };

const toRecord = (r: CustomerRow): CustomerRecord => ({ id: r.id, email: r.email, name: r.name, createdAt: new Date(r.created_at).toISOString() });

// Comparé quand le compte n'existe pas : le temps de réponse ne révèle pas si l'e-mail est inscrit.
const DUMMY_HASH = hashPassword('mot-de-passe-factice-pour-le-temps-de-reponse');

const TOO_COMMON = new Set(['12345678', '123456789', '1234567890', 'password', 'motdepasse', 'azertyuiop', 'qwertyuiop', '11111111', '00000000']);

export async function registerCustomer(sql: Sql, input: { name: string; email: string; password: string }): Promise<CustomerRecord> {
  const email = input.email.trim().toLowerCase();
  if (input.password.toLowerCase() === email || TOO_COMMON.has(input.password.toLowerCase())) {
    throw new HttpError(400, 'WEAK_PASSWORD', 'Ce mot de passe est trop simple. Choisissez-en un autre.');
  }
  const exists = await sql.query('select 1 from customers where email = $1', [email]);
  if (exists.rows.length) throw new HttpError(409, 'EMAIL_TAKEN', 'Un compte existe déjà avec cet e-mail. Connectez-vous.');
  const id = crypto.randomUUID();
  try {
    const { rows } = await sql.query<CustomerRow>(
      'insert into customers (id, email, name, password_hash) values ($1, $2, $3, $4) returning *',
      [id, email, input.name.trim(), hashPassword(input.password)],
    );
    return toRecord(rows[0]);
  } catch (err) {
    // Deux inscriptions simultanées avec le même e-mail : la contrainte d'unicité tranche.
    if (/duplicate key|unique/i.test(err instanceof Error ? err.message : '')) {
      throw new HttpError(409, 'EMAIL_TAKEN', 'Un compte existe déjà avec cet e-mail. Connectez-vous.');
    }
    throw err;
  }
}

export async function loginCustomer(sql: Sql, emailInput: string, password: string): Promise<CustomerRecord> {
  const email = emailInput.trim().toLowerCase();
  const { rows } = await sql.query<CustomerRow>('select * from customers where email = $1', [email]);
  const row = rows[0];
  const ok = verifyPassword(password, row?.password_hash ?? DUMMY_HASH);
  if (!row || !ok) {
    await new Promise(r => setTimeout(r, 250));
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'E-mail ou mot de passe incorrect.');
  }
  return toRecord(row);
}

export async function getCustomer(sql: Sql, id: string): Promise<CustomerRecord | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { rows } = await sql.query<CustomerRow>('select * from customers where id = $1', [id]);
  return rows[0] ? toRecord(rows[0]) : null;
}

export type CustomerOrderSummary = {
  id: string; number: number; status: string; createdAt: string;
  totalCents: number; currency: 'HTG'; quantity: number; products: string;
};

export async function listCustomerOrders(sql: Sql, customerId: string): Promise<CustomerOrderSummary[]> {
  const { rows } = await sql.query<{ id: string; number: string | number; status: string; created_at: string | Date; totals: { totalCents: number }; items: { productName: string; quantity: number }[] }>(
    'select id, number, status, created_at, totals, items from orders where customer_id = $1 order by created_at desc limit 100', [customerId],
  );
  return rows.map(r => ({
    id: r.id,
    number: Number(r.number),
    status: r.status,
    createdAt: new Date(r.created_at).toISOString(),
    totalCents: r.totals.totalCents,
    currency: 'HTG',
    quantity: r.items.reduce((s, i) => s + i.quantity, 0),
    products: [...new Set(r.items.map(i => i.productName))].join(', '),
  }));
}

export type CustomerDesign = {
  id: string; productId: string; productName: string; createdAt: string;
  orderNumber: number; orderId: string; orderStatus: string; previewUrl: string | null;
};

/** Designs déjà commandés par ce client (les brouillons du studio ne sont pas listés). */
export async function listCustomerDesigns(sql: Sql, storage: Storage, customerId: string): Promise<CustomerDesign[]> {
  const { rows } = await sql.query<{ id: string; product_id: string; name: string | null; created_at: string | Date; order_id: string; number: string | number; status: string }>(
    `select distinct on (d.id) d.id, d.product_id, it->>'productName' as name, o.created_at, o.id as order_id, o.number, o.status
       from orders o
       cross join lateral jsonb_array_elements(o.items) it
       join designs d on d.id::text = it->>'designId'
      where o.customer_id = $1
      order by d.id, o.created_at desc`, [customerId],
  );
  rows.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  const top = rows.slice(0, 60);
  const previews = top.length
    ? (await sql.query<AssetRow>(
      `select distinct on (design_id) * from assets where kind = 'preview' and design_id = any($1::uuid[]) order by design_id, (meta->>'view' = 'face') desc, created_at desc`, [top.map(r => r.id)],
    )).rows
    : [];
  const byDesign = new Map(previews.map(p => [p.design_id, p]));
  return Promise.all(top.map(async r => {
    const preview = byDesign.get(r.id);
    return {
      id: r.id, productId: r.product_id, productName: r.name ?? r.product_id,
      createdAt: new Date(r.created_at).toISOString(), orderId: r.order_id, orderNumber: Number(r.number), orderStatus: r.status,
      previewUrl: preview ? await assetUrl(storage, preview, 3600) : null,
    };
  }));
}
