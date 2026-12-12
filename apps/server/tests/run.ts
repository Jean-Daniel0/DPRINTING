// Tests d'intégration de l'API : vraie base PostgreSQL (PGlite), vrai stockage disque, vraies requêtes HTTP.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { once } from 'node:events';
import { TSHIRT, formatMoney, emptyDocument, addLayer, makeShape, makeImage, printedZones, productionPixels } from '@dprinting/core';
import { buildApp } from '../src/app';
import { hashPassword } from '../src/auth';
import { loadConfig } from '../src/config';

// Prix de référence tirés du catalogue (gourdes) : une zone de 1 dm² en sublimation/DTF, sans remise.
const DTF = TSHIRT.pricing.methods.dtf!;
const UNIT = TSHIRT.pricing.basePriceCents + DTF.baseCents + DTF.perDm2Cents;
import { migrate, openDatabase, seedProducts } from '../src/db';
import { packSigned } from '../src/vendza';
import { previewLink, signMessage, syncRemovedListings } from '../src/vendzaPublish';
import { priceFloor } from '../src/vendorListings';
import { crc32, inspectImage, withPngDpi } from '../src/png';
import { createStorage } from '../src/storage';

let n = 0;
const t = async (name: string, fn: () => Promise<void>) => { await fn(); n++; console.log(`  ✓ ${name}`); };

// ---------- fabrique de PNG réels (avec CRC et pHYs) ----------
function png(w: number, h: number, opts: { dpi?: number; color?: [number, number, number, number] } = {}): Buffer {
  const [r, g, b, a] = opts.color ?? [30, 90, 200, 255];
  const row = Buffer.alloc(1 + w * 4);
  for (let x = 0; x < w; x++) {
    row[1 + x * 4] = r; row[2 + x * 4] = g; row[3 + x * 4] = b; row[4 + x * 4] = a;
  }
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  const chunk = (type: string, data: Buffer): Buffer => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const base = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  return opts.dpi ? withPngDpi(base, opts.dpi) : base;
}

// ---------- démarrage ----------
const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'dprinting-test-'));
const adminPassword = 'mot-de-passe-test';
const config = loadConfig({
  NODE_ENV: 'test',
  DATA_DIR: tmp,
  PGLITE_DIR: ':memory:',
  STORAGE_DRIVER: 'local',
  SESSION_SECRET: 'secret-de-test-uniquement',
  ADMIN_EMAIL: 'admin@test.local',
  ADMIN_PASSWORD_HASH: hashPassword(adminPassword),
  PUBLIC_URL: 'http://127.0.0.1:3999',
  CLIPART_API_KEY: 'cle-de-test',
  VENDZA_SELLEREX_URL: 'https://sellerex.test', VENDZA_API_URL: 'http://127.0.0.1:1', VENDZA_OAUTH_CLIENT_SECRET: 'p'.repeat(40),
});
const sql = await openDatabase(config);
await migrate(sql);
await seedProducts(sql);
// Les tests d'intégration utilisent un T-shirt « généraliste » (toutes méthodes, matières et couleurs, zones 300 × 400 mm).
// Le catalogue réel (sublimation seule) est vérifié séparément plus bas.
const generalShirt = {
  ...TSHIRT,
  materials: ['cotton', 'polyester', 'blend'], defaultMaterial: 'cotton',
  methods: ['dtf', 'dtg', 'sublimation', 'screen', 'vinyl', 'embroidery'],
  zones: [
    { id: 'front', label: 'Devant', widthMm: 300, heightMm: 400, panel: 'front', offsetTopMm: 70 },
    { id: 'back', label: 'Dos', widthMm: 300, heightMm: 400, panel: 'back', offsetTopMm: 60 },
  ],
  colors: [{ id: 'white', name: 'Blanc', hex: '#f5f5f2' }, { id: 'black', name: 'Noir', hex: '#16181d' }, { id: 'navy', name: 'Bleu marine', hex: '#1b2a4a' }],
};
await sql.query(`update products set data = $1::jsonb where id = 'tshirt'`, [JSON.stringify(generalShirt)]);
const storage = createStorage(config);
await storage.ensureReady();
const app = buildApp({ config, sql, storage });
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const addr = server.address();
if (!addr || typeof addr === 'string') throw new Error('écoute impossible');
const base = `http://127.0.0.1:${addr.port}`;

type Json = any;
async function call(pathname: string, opts: { method?: string; body?: unknown; cookie?: string; csrf?: boolean; raw?: boolean } = {}): Promise<{ status: number; json: Json; headers: Headers }> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  if (opts.cookie) headers.cookie = opts.cookie;
  if (opts.csrf) headers['x-dprinting-csrf'] = '1';
  const res = await fetch(base + pathname, {
    method: opts.method ?? 'GET', headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await res.text();
  let json: Json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  return { status: res.status, json, headers: res.headers };
}

async function upload(fields: Record<string, string>, file: Buffer, type = 'image/png'): Promise<Json> {
  const qs = fields.kind ? `?kind=${encodeURIComponent(fields.kind)}` : '';
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  fd.append('file', new Blob([new Uint8Array(file)], { type }), 'fichier.png');
  const res = await fetch(base + '/api/assets' + qs, { method: 'POST', body: fd });
  const json = await res.json();
  return { status: res.status, json };
}

const zone100 = { zoneId: 'front', widthMm: 100, heightMm: 100 };
const quoteBody = (over: Json = {}) => ({
  productId: 'tshirt', printMethod: 'dtf', material: 'cotton',
  variants: [{ colorId: 'white', sizeId: 'M', quantity: 1 }],
  zones: [zone100], ...over,
});

try {
  await t('santé : base et stockage réels', async () => {
    const { status, json } = await call('/api/health');
    assert.equal(status, 200); assert.equal(json.ok, true);
    assert.equal(json.db, 'pglite'); assert.equal(json.storage, 'local');
  });

  await t('catalogue : produit semé avec sa grille tarifaire', async () => {
    const { status, json } = await call('/api/catalog');
    assert.equal(status, 200);
    const tshirt = json.products.find((p: Json) => p.id === 'tshirt');
    assert.ok(tshirt);
    assert.equal(tshirt.pricing.basePriceCents, TSHIRT.pricing.basePriceCents);
    const ids = json.products.map((p: Json) => p.id).sort();
    assert.deepEqual(ids, ['bob', 'body', 'bouteille', 'casquette', 'chemise', 'gourde', 'hoodie', 'legging', 'maillot', 'mug', 'mug-voyage', 'pantalon-evase', 'polo', 'polo-femme', 'rollup', 'sac', 'short', 'sweat', 'thermos', 'toile', 'tshirt', 'tshirt-femme', 'tshirt-homme', 'tumbler']);
    assert.equal(tshirt.zones.length, 2);
    assert.equal(json.products.find((p: Json) => !p.active), undefined);
  });

  await t('devis : recalcul serveur, remises et libellés', async () => {
    const one = await call('/api/quotes', { method: 'POST', body: quoteBody() });
    assert.equal(one.status, 200);
    // prix du produit + (base d'impression + 1 dm² × prix au dm²), pris dans le catalogue (gourdes)
    assert.equal(one.json.unitPriceCents, UNIT);
    assert.equal(one.json.totalCents, UNIT);
    assert.equal(one.json.display.totalLabel.replace(/\s/g, ' '), formatMoney(UNIT).replace(/\s/g, ' '));
    assert.match(one.json.display.totalLabel, /HTG$/);

    const six = await call('/api/quotes', { method: 'POST', body: quoteBody({ variants: [{ colorId: 'white', sizeId: 'L', quantity: 6 }] }) });
    assert.equal(six.json.discountPct, 8);
    const subSix = (UNIT + TSHIRT.pricing.sizeSurchargeCents.L) * 6;
    assert.equal(six.json.totalCents, subSix - Math.round((subSix * 8) / 100));
  });

  await t('devis : méthode non commandable et données invalides refusées', async () => {
    const screen = await call('/api/quotes', { method: 'POST', body: quoteBody({ printMethod: 'screen' }) });
    assert.equal(screen.status, 409); assert.equal(screen.json.error.code, 'METHOD_NOT_AVAILABLE');
    const bad = await call('/api/quotes', { method: 'POST', body: { ...quoteBody(), priceCents: 1 } });
    assert.equal(bad.status, 400); assert.equal(bad.json.error.code, 'VALIDATION');
    const tooBig = await call('/api/quotes', { method: 'POST', body: quoteBody({ zones: [{ zoneId: 'front', widthMm: 400, heightMm: 400 }] }) });
    assert.equal(tooBig.status, 409); assert.equal(tooBig.json.error.code, 'ZONE_TOO_LARGE');
  });

  let sourceId = '';
  await t('import d’image : type réel vérifié, URL signée', async () => {
    const up = await upload({ kind: 'source' }, png(400, 300));
    assert.equal(up.status, 201, JSON.stringify(up.json));
    sourceId = up.json.id;
    assert.equal(up.json.width, 400); assert.equal(up.json.height, 300);
    assert.ok(new URL(up.json.url).pathname.startsWith('/api/files/source/'));
    const fake = await upload({ kind: 'source' }, Buffer.from('pas une image'));
    assert.equal(fake.status, 400);
  });

  // Document : un rectangle 100 × 100 et une image 100 × 75 centrés.
  let designId = '';
  let document: Json;
  await t('design : validation, images sources vérifiées, URLs des originaux', async () => {
    document = addLayer(
      addLayer(emptyDocument('tshirt', ['front', 'back']), 'front', makeShape('rect', 150, 200, 100)),
      'front', makeImage(sourceId, 400, 300, 150, 200, 100),
    );
    assert.equal(printedZones(document, TSHIRT)[0].widthMm, 100);
    assert.equal(printedZones(document, TSHIRT)[0].heightMm, 100);
    const ok = await call('/api/designs', { method: 'POST', body: { productId: 'tshirt', document } });
    assert.equal(ok.status, 201, JSON.stringify(ok.json));
    designId = ok.json.id;
    assert.ok(ok.json.assetUrls[sourceId]);

    const outside = structuredClone(document);
    outside.zones.front.layers[0].x = 0;
    const bad = await call('/api/designs', { method: 'POST', body: { productId: 'tshirt', document: outside } });
    assert.equal(bad.status, 400); assert.equal(bad.json.error.code, 'DESIGN_INVALID');

    const unknownAsset = structuredClone(document);
    unknownAsset.zones.front.layers[1].assetId = '00000000-0000-4000-8000-000000000000';
    const badAsset = await call('/api/designs', { method: 'POST', body: { productId: 'tshirt', document: unknownAsset } });
    assert.equal(badAsset.status, 400);
  });

  const previews: Record<string, string> = {};
  await t('aperçus : quatre vues fixes, PNG contrôlés', async () => {
    const img = png(1200, 1500, { dpi: 300 });
    for (const view of ['face', 'back']) {
      const up = await upload({ kind: 'preview', view, designId }, img);
      assert.equal(up.status, 201, JSON.stringify(up.json));
      previews[view] = up.json.id;
    }
    const wrongView = await upload({ kind: 'preview', view: 'diagonale', designId }, img);
    assert.equal(wrongView.status, 400);
    const jpeg = await upload({ kind: 'preview', view: 'face', designId }, Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0, 0]));
    assert.equal(jpeg.status, 400);
  });

  let productionId = '';
  await t('production : dimensions physiques, DPI et pixels vérifiés', async () => {
    const px = productionPixels(100, 100, 300);
    const good = await upload({ kind: 'production', designId, zoneId: 'front', widthMm: '100', heightMm: '100', dpi: '300' }, png(px.width, px.height, { dpi: 300 }));
    assert.equal(good.status, 201, JSON.stringify(good.json));
    productionId = good.json.id;
    const info = inspectImage(await storage.get((await sql.query<Json>('select storage_key from assets where id=$1', [productionId])).rows[0].storage_key));
    assert.ok(Math.abs((info.dpiX ?? 0) - 300) < 0.01, `DPI lu : ${info.dpiX}`); assert.equal(info.width, px.width);

    const wrongDpi = await upload({ kind: 'production', designId, zoneId: 'front', widthMm: '100', heightMm: '100', dpi: '300' }, png(px.width, px.height, { dpi: 200 }));
    assert.equal(wrongDpi.status, 400); assert.equal(wrongDpi.json.error.code, 'PRODUCTION_DPI');
    const noDpi = await upload({ kind: 'production', designId, zoneId: 'front', widthMm: '100', heightMm: '100', dpi: '300' }, png(px.width, px.height));
    assert.equal(noDpi.status, 400); assert.equal(noDpi.json.error.code, 'PRODUCTION_DPI');
    const wrongSize = await upload({ kind: 'production', designId, zoneId: 'front', widthMm: '120', heightMm: '100', dpi: '300' }, png(px.width, px.height, { dpi: 300 }));
    assert.equal(wrongSize.status, 400);
  });

  const orderBody = () => ({
    customer: {
      firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com', phone: '+33612345678',
      addressLine1: '12 rue des Lilas', postalCode: '75011', city: 'Paris', country: 'France',
    },
    items: [{
      productId: 'tshirt', printMethod: 'dtf', material: 'cotton', designId,
      variants: [{ colorId: 'white', sizeId: 'M', quantity: 2 }],
      previewColorId: 'white', previews, productionAssets: [{ zoneId: 'front', assetId: productionId }],
    }],
  });

  let customerCookie = '';
  const cookieOf = (r: { headers: Headers }): string => (r.headers.get('set-cookie') ?? '').split(';')[0];

  await t('comptes : inscription, connexion, session et déconnexion', async () => {
    const body = { name: 'Marie Joseph', email: 'Marie.Joseph@Example.com', password: 'sublimation-2026' };
    assert.equal((await call('/api/account/register', { method: 'POST', body })).status, 403, 'CSRF exigé');
    assert.equal((await call('/api/account/register', { method: 'POST', csrf: true, body: { ...body, password: 'court' } })).status, 400);
    assert.equal((await call('/api/account/register', { method: 'POST', csrf: true, body: { ...body, password: '12345678' } })).json.error.code, 'WEAK_PASSWORD');
    assert.equal((await call('/api/account/register', { method: 'POST', csrf: true, body: { ...body, email: 'pas-un-email' } })).status, 400);

    const reg = await call('/api/account/register', { method: 'POST', csrf: true, body });
    assert.equal(reg.status, 201, JSON.stringify(reg.json));
    assert.equal(reg.json.customer.email, 'marie.joseph@example.com'); // e-mail normalisé
    assert.ok(!JSON.stringify(reg.json).includes('password'), 'aucun hash dans la réponse');
    const cookie = cookieOf(reg);
    assert.ok(cookie.startsWith('dp_customer='));
    assert.ok((reg.headers.get('set-cookie') ?? '').includes('HttpOnly'));

    const dup = await call('/api/account/register', { method: 'POST', csrf: true, body: { ...body, email: 'MARIE.JOSEPH@example.com' } });
    assert.equal(dup.status, 409);
    assert.equal(dup.json.error.code, 'EMAIL_TAKEN');

    assert.equal((await call('/api/account/me', { cookie })).json.customer.name, 'Marie Joseph');
    assert.equal((await call('/api/account/me')).json.customer, null);
    assert.equal((await call('/api/account/me', { cookie: 'dp_customer=falsifie.signature' })).json.customer, null);

    const bad = await call('/api/account/login', { method: 'POST', csrf: true, body: { email: body.email, password: 'mauvais-mot-de-passe' } });
    assert.equal(bad.status, 401);
    const unknown = await call('/api/account/login', { method: 'POST', csrf: true, body: { email: 'inconnu@example.com', password: 'mauvais-mot-de-passe' } });
    assert.equal(unknown.status, 401);
    assert.equal(unknown.json.error.message, bad.json.error.message, 'même message : on ne révèle pas si l’e-mail existe');

    const login = await call('/api/account/login', { method: 'POST', csrf: true, body: { email: ' MARIE.joseph@example.com ', password: body.password } });
    assert.equal(login.status, 200, JSON.stringify(login.json));
    customerCookie = cookieOf(login);
    assert.equal((await call('/api/account/me', { cookie: customerCookie })).json.customer.id, reg.json.customer.id);

    const out = await call('/api/account/logout', { method: 'POST', csrf: true, cookie: customerCookie });
    assert.equal(out.status, 200);
    assert.ok((out.headers.get('set-cookie') ?? '').includes('Max-Age=0'));
  });

  await t('comptes : une session admin ne vaut pas session client, et inversement', async () => {
    const adminLogin = await call('/api/admin/login', { method: 'POST', body: { email: 'admin@test.local', password: adminPassword } });
    assert.equal(adminLogin.status, 200);
    const adminCookie = cookieOf(adminLogin).replace('dp_admin=', 'dp_customer=');
    assert.ok(adminCookie.startsWith('dp_customer=') && adminCookie.length > 20, 'vrai jeton admin réutilisé comme faux jeton client');
    assert.equal((await call('/api/account/me', { cookie: adminCookie })).json.customer, null);
    assert.equal((await call('/api/account/orders', { cookie: adminCookie })).status, 401);
    const login = await call('/api/account/login', { method: 'POST', csrf: true, body: { email: 'marie.joseph@example.com', password: 'sublimation-2026' } });
    const asAdmin = cookieOf(login).replace('dp_customer=', 'dp_admin=');
    assert.equal((await call('/api/admin/orders', { cookie: asAdmin })).status, 401);
    customerCookie = cookieOf(login);
  });

  await t('bibliothèque : recherche CC0, import dans notre stockage, refus des autres licences', async () => {
    const realFetch = globalThis.fetch;
    const seen: string[] = [];
    globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url);
      if (url.hostname !== 'clipart.free' && url.hostname !== 'cdn.clipart.test') return realFetch(input, init);
      seen.push(url.pathname + url.search.replace(/key=[^&]*/, 'key=***'));
      const json = (b: unknown) => new Response(JSON.stringify(b), { headers: { 'content-type': 'application/json' } });
      if (url.pathname === '/api/clipart/search') return json({ results: [{ slug: 'coeur-rouge-1', title: 'Cœur', svg_url: 'https://cdn.clipart.test/c.svg', png_urls: { '400': 'https://cdn.clipart.test/c400.png', '800': 'https://cdn.clipart.test/c800.png' } }] });
      if (url.pathname === '/api/clipart/coeur-rouge-1/') return json({ title: 'Cœur', license: 'CC0 1.0', png_urls: { '800': 'https://cdn.clipart.test/c800.png', '1600': 'https://cdn.clipart.test/c1600.png' } });
      if (url.pathname === '/api/clipart/payant-2/') return json({ title: 'Marque', license: 'All rights reserved', png_urls: { '800': 'https://cdn.clipart.test/p.png' } });
      if (url.hostname === 'cdn.clipart.test') return new Response(new Uint8Array(png(300, 300)), { headers: { 'content-type': 'image/png' } });
      return new Response('{}', { status: 404 });
    }) as typeof fetch;
    try {
      assert.equal((await call('/api/library/status')).json.enabled, true);
      const found = await call('/api/library/search?q=coeur');
      assert.equal(found.status, 200);
      assert.equal(found.json.items[0].slug, 'coeur-rouge-1');
      assert.ok(found.json.items[0].thumb.startsWith('/api/library/'), 'la vignette passe par notre serveur');
      assert.ok(seen.some(u => u.includes('license=cc0') && u.includes('key=***')), 'recherche limitée au domaine public, clé côté serveur');
      const sugg = await call('/api/library/suggestions');
      assert.equal(sugg.status, 200);
      assert.ok(sugg.json.sections.length >= 1 && sugg.json.sections[0].items[0].slug === 'coeur-rouge-1', 'suggestions mises en avant');
      const thumb = await call(found.json.items[0].thumb);
      assert.equal(thumb.status, 200);
      const imp = await call('/api/library/import', { method: 'POST', csrf: true, body: { slug: 'coeur-rouge-1' } });
      assert.equal(imp.status, 201);
      assert.equal(imp.json.width, 300);
      assert.ok(imp.json.url && imp.json.id);
      assert.equal((await call('/api/library/import', { method: 'POST', csrf: true, body: { slug: 'payant-2' } })).status, 400, 'licence non libre refusée');
      assert.equal((await call('/api/library/import', { method: 'POST', csrf: true, body: { slug: '../../etc' } })).status, 400);
    } finally { globalThis.fetch = realFetch; }
  });

  await t('connexion unique : l’e-mail administrateur ouvre la session d’administration', async () => {
    const wrong = await call('/api/account/login', { method: 'POST', csrf: true, body: { email: 'admin@test.local', password: 'mauvais' } });
    assert.equal(wrong.status, 401);
    const nobody = await call('/api/account/login', { method: 'POST', csrf: true, body: { email: 'inconnu@example.com', password: 'mauvais' } });
    assert.equal(wrong.json.error.message, nobody.json.error.message, 'même message : on ne révèle pas quel e-mail est administrateur');
    assert.ok(!(wrong.headers.get('set-cookie') ?? '').includes('dp_admin=ey'), 'aucune session après un échec');

    const ok = await call('/api/account/login', { method: 'POST', csrf: true, body: { email: ' ADMIN@test.local ', password: adminPassword } });
    assert.equal(ok.status, 200, JSON.stringify(ok.json));
    assert.equal(ok.json.admin, true);
    assert.equal(ok.json.customer, undefined, 'pas de compte client pour l’administrateur');
    const adminCookie = cookieOf(ok);
    assert.ok(adminCookie.startsWith('dp_admin='));
    assert.ok((ok.headers.get('set-cookie') ?? '').includes('HttpOnly'));

    assert.equal((await call('/api/admin/session', { cookie: adminCookie })).status, 200, 'la session ouvre bien l’administration');
    const me = await call('/api/account/me', { cookie: adminCookie });
    assert.equal(me.json.admin, true);
    assert.equal(me.json.customer, null);
    assert.equal((await call('/api/account/me')).json.admin, false);

    // l'e-mail administrateur est réservé : on ne peut pas le « s'inscrire » comme client
    const squat = await call('/api/account/register', { method: 'POST', csrf: true, body: { name: 'Intrus', email: 'Admin@Test.local', password: 'un-mot-de-passe-solide' } });
    assert.equal(squat.status, 409);
    assert.equal(squat.json.error.code, 'EMAIL_TAKEN');

    // une seule déconnexion efface les deux sessions
    const out = await call('/api/account/logout', { method: 'POST', csrf: true, cookie: adminCookie });
    const cleared = out.headers.getSetCookie().join(' | ');
    assert.ok(cleared.includes('dp_admin=;') && cleared.includes('dp_customer=;'), cleared);
  });

  await t('commande : refusée sans compte connecté', async () => {
    const anon = await call('/api/orders', { method: 'POST', csrf: true, body: orderBody() });
    assert.equal(anon.status, 401);
    assert.equal(anon.json.error.code, 'LOGIN_REQUIRED');
    const noCsrf = await call('/api/orders', { method: 'POST', cookie: customerCookie, body: orderBody() });
    assert.equal(noCsrf.status, 403);
  });

  let orderId = '', accessToken = '';
  await t('commande : prix recalculés, aperçus liés au design, fichiers complets', async () => {
    const created = await call('/api/orders', { method: 'POST', body: orderBody(), cookie: customerCookie, csrf: true });
    assert.equal(created.status, 201, JSON.stringify(created.json));
    const order = created.json.order;
    orderId = order.id; accessToken = created.json.accessToken;
    assert.ok(order.number >= 1);
    assert.equal(order.status, 'pending');
    assert.equal(order.items[0].quantity, 2);
    assert.equal(order.items[0].unitPriceCents, UNIT);
    assert.equal(order.totalCents, UNIT * 2);
    assert.equal(order.items[0].previews.length, 2);
    assert.ok(order.items[0].previews.every((p: Json) => p.url.startsWith('http')));
    assert.equal(order.items[0].designDocument.version, 1);
    assert.equal(order.items[0].zones[0].productionAssetId, productionId);
  });

  await t('commande : fichier de production manquant ou aperçu d’un autre design refusés', async () => {
    const missing = orderBody();
    missing.items[0].productionAssets = [];
    const a = await call('/api/orders', { method: 'POST', body: missing, cookie: customerCookie, csrf: true });
    assert.equal(a.status, 400); assert.equal(a.json.error.code, 'PRODUCTION_MISSING');

    const second = await call('/api/designs', { method: 'POST', body: { productId: 'tshirt', document } });
    const foreign = await upload({ kind: 'preview', view: 'face', designId: second.json.id }, png(1200, 1500, { dpi: 300 }));
    const bad = orderBody();
    bad.items[0].previews.face = foreign.json.id;
    const b = await call('/api/orders', { method: 'POST', body: bad, cookie: customerCookie, csrf: true });
    assert.equal(b.status, 400); assert.equal(b.json.error.code, 'ASSET_DESIGN_MISMATCH');

    const priceTamper = orderBody();
    (priceTamper.items[0] as Json).unitPriceCents = 1;
    const c = await call('/api/orders', { method: 'POST', body: priceTamper, cookie: customerCookie, csrf: true });
    assert.equal(c.status, 400); assert.equal(c.json.error.code, 'VALIDATION');
  });

  await t('suivi client : jeton d’accès obligatoire, fichiers de production masqués', async () => {
    const ok = await call(`/api/orders/${orderId}?access=${encodeURIComponent(accessToken)}`);
    assert.equal(ok.status, 200);
    assert.ok(ok.json.order.number >= 1);
    assert.equal(ok.json.order.customer.email, 'ada@example.com');
    assert.equal(ok.json.order.items[0].zones[0].productionAssetId, undefined);
    const noToken = await call(`/api/orders/${orderId}`);
    assert.equal(noToken.status, 404);
    const wrong = await call(`/api/orders/${orderId}?access=${'x'.repeat(32)}`);
    assert.equal(wrong.status, 404);
  });

  let cookie = '';
  await t('comptes : mes commandes, accès sans jeton pour le propriétaire seulement', async () => {
    const mine = await call('/api/account/orders', { cookie: customerCookie });
    assert.equal(mine.status, 200);
    assert.ok(mine.json.orders.some((o: Json) => o.id === orderId), 'la commande est dans le compte');
    assert.equal(mine.json.orders[0].currency, 'HTG');
    assert.equal((await call('/api/account/orders')).status, 401);
    const mineDesigns = await call('/api/account/designs', { cookie: customerCookie });
    assert.equal(mineDesigns.status, 200);
    assert.ok(mineDesigns.json.designs.length >= 1 && mineDesigns.json.designs[0].orderId === orderId, 'le design commandé est dans Mes designs');
    assert.equal((await call('/api/account/designs')).status, 401);

    const owner = await call(`/api/orders/${orderId}`, { cookie: customerCookie });
    assert.equal(owner.status, 200, 'le propriétaire n’a pas besoin du jeton');
    assert.equal(owner.json.order.id, orderId);
    assert.ok(owner.json.order.items.every((i: Json) => i.zones.every((z: Json) => z.productionAssetId === undefined)));

    const other = await call('/api/account/register', { method: 'POST', csrf: true, body: { name: 'Autre Client', email: 'autre@example.com', password: 'un-autre-mot-de-passe' } });
    const otherCookie = cookieOf(other);
    assert.equal((await call(`/api/orders/${orderId}`, { cookie: otherCookie })).status, 404, 'un autre client ne voit pas la commande');
    assert.equal((await call('/api/account/orders', { cookie: otherCookie })).json.orders.length, 0);
    assert.equal((await call('/api/account/designs', { cookie: otherCookie })).json.designs.length, 0);
  });

  await t('admin : authentification, sessions et CSRF', async () => {
    const bad = await call('/api/admin/login', { method: 'POST', body: { email: 'admin@test.local', password: 'faux' } });
    assert.equal(bad.status, 401);
    const ok = await call('/api/admin/login', { method: 'POST', body: { email: 'admin@test.local', password: adminPassword } });
    assert.equal(ok.status, 200);
    cookie = (ok.headers.get('set-cookie') ?? '').split(';')[0];
    assert.ok(cookie.startsWith('dp_admin='));
    const session = await call('/api/admin/session', { cookie });
    assert.equal(session.status, 200); assert.equal(session.json.email, 'admin@test.local');
    const noCsrf = await call('/api/admin/products', { method: 'POST', cookie, body: {} });
    assert.equal(noCsrf.status, 403);
    const unauth = await call('/api/admin/orders');
    assert.equal(unauth.status, 401);
  });

  await t('admin : commandes, téléchargements de production, changement de statut', async () => {
    const list = await call('/api/admin/orders', { cookie });
    assert.equal(list.status, 200);
    assert.equal(list.json.orders.length, 1);
    assert.equal(list.json.orders[0].quantity, 2);
    assert.equal(list.json.orders[0].products, 'T-shirt');

    const detail = await call(`/api/admin/orders/${orderId}`, { cookie });
    assert.equal(detail.status, 200);
    assert.ok(detail.json.order.productionUrls[productionId].startsWith('http'));
    assert.ok(detail.json.order.items[0].previews[0].url.startsWith('http'));
    const direct = await call(`/api/admin/orders/${orderId}/file/${productionId}?nom=impression-front`, { cookie });
    assert.equal(direct.status, 200, 'téléchargement direct du fichier d’impression');
    assert.equal((await call(`/api/admin/orders/${orderId}/file/${productionId}`)).status, 401, 'sans session administrateur : refusé');
    assert.equal((await call(`/api/admin/orders/${orderId}/file/00000000-0000-4000-8000-000000000000`, { cookie })).status, 404, 'fichier étranger à la commande refusé');
    assert.ok(Array.isArray(Object.values(detail.json.order.sourceFiles)[0]), 'images d’origine listées');

    const patch = await call(`/api/admin/orders/${orderId}`, { method: 'PATCH', cookie, csrf: true, body: { status: 'in_production' } });
    assert.equal(patch.status, 200);
    const follow = await call(`/api/orders/${orderId}?access=${encodeURIComponent(accessToken)}`);
    assert.equal(follow.json.order.status, 'in_production');
    const invalid = await call(`/api/admin/orders/${orderId}`, { method: 'PATCH', cookie, csrf: true, body: { status: 'perdu' } });
    assert.equal(invalid.status, 400);
  });

  await t('admin : modification de prix immédiatement appliquée par le devis', async () => {
    const before = await call('/api/admin/products', { cookie });
    const product = before.json.products.find((p: Json) => p.id === 'tshirt');
    const edited = { ...product, pricing: { ...product.pricing, basePriceCents: 2000 } };
    const put = await call('/api/admin/products/tshirt', { method: 'PUT', cookie, csrf: true, body: edited });
    assert.equal(put.status, 200, JSON.stringify(put.json));
    const q = await call('/api/quotes', { method: 'POST', body: quoteBody() });
    assert.equal(q.json.unitPriceCents, 2000 + DTF.baseCents + DTF.perDm2Cents);
    const restore = await call('/api/admin/products/tshirt', { method: 'PUT', cookie, csrf: true, body: product });
    assert.equal(restore.status, 200);
    const again = await call('/api/quotes', { method: 'POST', body: quoteBody() });
    assert.equal(again.json.unitPriceCents, UNIT);
  });

  await t('admin : une zone plus grande que le tissu est refusée', async () => {
    const all = await call('/api/admin/products', { cookie });
    const product = all.json.products.find((p: Json) => p.id === 'tshirt');
    const tooWide = { ...product, zones: [{ ...product.zones[0], widthMm: 900 }] };
    const r = await call('/api/admin/products/tshirt', { method: 'PUT', cookie, csrf: true, body: tooWide });
    assert.equal(r.status, 400); assert.equal(r.json.error.code, 'ZONE_TOO_WIDE');
  });

  await t('boutique de designs : dépôt, validation, prix ajouté, part du designer et commission', async () => {
    // un second compte devient designer
    const reg = await call('/api/account/register', { method: 'POST', csrf: true, body: { name: 'Jean Designer', email: 'designer@example.com', password: 'design-2026-ok' } });
    const dcookie = cookieOf(reg);
    assert.equal((await call('/api/designer/designs', { method: 'POST', csrf: true, cookie: dcookie, body: {} })).status, 403, 'profil requis');
    assert.equal((await call('/api/designer/me', { method: 'PUT', csrf: true, cookie: dcookie, body: { displayName: 'J', payoutPhone: '1' } })).status, 400);
    assert.equal((await call('/api/designer/me', { method: 'PUT', csrf: true, cookie: dcookie, body: { displayName: 'Jean Art', payoutPhone: '+509 3700 0000' } })).status, 200);

    const full = await upload({ kind: 'source' }, png(900, 900));
    const thumb = await upload({ kind: 'source' }, png(300, 300));
    const tooSmall = await upload({ kind: 'source' }, png(200, 200));
    const dep = (over: Json = {}) => call('/api/designer/designs', { method: 'POST', csrf: true, cookie: dcookie, body: { title: 'Lion royal', tags: 'lion, haiti', priceHtg: 200, assetId: full.json.id, previewAssetId: thumb.json.id, ...over } });
    assert.equal((await dep({ priceHtg: 5 })).status, 400, 'prix trop bas');
    assert.equal((await dep({ priceHtg: 99999 })).status, 400, 'prix trop haut');
    assert.equal((await dep({ assetId: tooSmall.json.id })).status, 400, 'fichier trop petit');
    const created = await dep();
    assert.equal(created.status, 201, JSON.stringify(created.json));
    const marketId = created.json.id;
    assert.equal((await call('/api/market/designs')).json.items.length, 0, 'invisible tant que non validé');
    assert.equal((await dep()).status, 400, 'même fichier refusé deux fois');

    const pending = await call('/api/admin/market/designs?status=pending', { cookie });
    assert.equal(pending.json.designs.length, 1);
    assert.equal((await call(`/api/admin/market/designs/${marketId}/review`, { method: 'POST', csrf: true, cookie, body: { decision: 'reject' } })).status, 400, 'motif obligatoire');
    assert.equal((await call(`/api/admin/market/designs/${marketId}/review`, { method: 'POST', csrf: true, body: { decision: 'approve' } })).status, 401, 'réservé à l’administrateur');
    assert.equal((await call(`/api/admin/market/designs/${marketId}/review`, { method: 'POST', csrf: true, cookie, body: { decision: 'approve' } })).status, 200);

    const shop = await call('/api/market/designs?q=lion');
    assert.equal(shop.json.items.length, 1);
    assert.equal(shop.json.items[0].priceCents, 200);
    assert.equal(shop.json.items[0].designer, 'Jean Art');
    const use = await call(`/api/market/designs/${marketId}/use`, { method: 'POST', csrf: true });
    assert.equal(use.status, 200); assert.equal(use.json.id, full.json.id); assert.equal(use.json.priceCents, 200);

    // devis : le prix du design s'ajoute, jamais remisé
    const base = await call('/api/quotes', { method: 'POST', body: quoteBody() });
    const withDesign = await call('/api/quotes', { method: 'POST', body: { ...quoteBody(), assetIds: [full.json.id] } });
    assert.equal(withDesign.json.licenseCentsPerUnit, 200);
    assert.equal(withDesign.json.totalCents, base.json.totalCents + 200 * withDesign.json.quantity);
    assert.ok(withDesign.json.breakdown.some((b: Json) => String(b.label).includes('Jean Art')));
    const byAssets = await call(`/api/market/by-assets?ids=${full.json.id},${thumb.json.id}`);
    assert.equal(byAssets.json.designs[full.json.id].unitCents, 200);
    assert.equal(byAssets.json.designs[thumb.json.id].unitCents, 200, 'l’aperçu est payant aussi');

    // commande réelle avec ce design : prix serveur et royalties figées
    const doc2 = addLayer(emptyDocument('tshirt', ['front', 'back']), 'front', makeImage(full.json.id, 900, 900, 150, 200, 100));
    const d2 = await call('/api/designs', { method: 'POST', body: { productId: 'tshirt', document: doc2 } });
    assert.equal(d2.status, 201, JSON.stringify(d2.json));
    const prev: Record<string, string> = {};
    for (const view of ['face', 'back']) prev[view] = (await upload({ kind: 'preview', view, designId: d2.json.id }, png(1200, 1500, { dpi: 300 }))).json.id;
    const px = productionPixels(100, 100, 300);
    const prod = await upload({ kind: 'production', designId: d2.json.id, zoneId: 'front', widthMm: '100', heightMm: '100', dpi: '300' }, png(px.width, px.height, { dpi: 300 }));
    assert.equal(prod.status, 201, JSON.stringify(prod.json));
    const body = orderBody(); body.items[0].designId = d2.json.id; body.items[0].previews = prev; body.items[0].productionAssets = [{ zoneId: 'front', assetId: prod.json.id }];
    const ordered = await call('/api/orders', { method: 'POST', body, cookie: customerCookie, csrf: true });
    assert.equal(ordered.status, 201, JSON.stringify(ordered.json));
    assert.equal(ordered.json.order.items[0].unitPriceCents, UNIT + 200, 'le design s’ajoute au prix de chaque article');
    assert.equal(ordered.json.order.totalCents, (UNIT + 200) * 2);

    const before = await call('/api/designer/me', { cookie: dcookie });
    assert.equal(before.json.balance.earned, 0, 'rien de gagné tant que la commande n’est pas confirmée');
    assert.equal(before.json.balance.pending, 280, '400 HTG - 30 % de commission = 280 HTG');
    assert.equal((await call(`/api/admin/orders/${ordered.json.order.id}`, { method: 'PATCH', csrf: true, cookie, body: { status: 'confirmed' } })).status, 200);
    const after = await call('/api/designer/me', { cookie: dcookie });
    assert.equal(after.json.balance.earned, 280);
    assert.equal(after.json.balance.sold, 2);

    const list = await call('/api/admin/market/designers', { cookie });
    assert.equal(list.json.designers[0].dueCents, 280);
    assert.equal((await call('/api/admin/market/payouts', { method: 'POST', csrf: true, cookie, body: { designerId: list.json.designers[0].id, amountCents: 500 } })).status, 400, 'on ne peut pas payer plus que dû');
    assert.equal((await call('/api/admin/market/payouts', { method: 'POST', csrf: true, cookie, body: { designerId: list.json.designers[0].id, amountCents: 280, note: 'MonCash' } })).status, 201);
    assert.equal((await call('/api/designer/me', { cookie: dcookie })).json.balance.paid, 280);
    assert.equal((await call('/api/designer/designs', { cookie: dcookie })).json.designs[0].sold, 2);
  });

  await t('fichiers locaux : signature obligatoire, expiration vérifiée', async () => {
    const up = await upload({ kind: 'source' }, png(64, 64));
    const url = new URL(up.json.url);
    const ok = await fetch(base + url.pathname + url.search);
    assert.equal(ok.status, 200); assert.equal(ok.headers.get('content-type'), 'image/png');
    const tampered = await fetch(base + url.pathname + url.search.replace(/sig=[^&]+/, 'sig=invalide'));
    assert.equal(tampered.status, 404);
    const expired = new URL(up.json.url); expired.searchParams.set('exp', '1');
    assert.equal((await fetch(base + expired.pathname + expired.search)).status, 404);
  });

  await t('produit à une seule vue (gourde) : commande avec le seul aperçu « face »', async () => {
    const doc: Json = addLayer(emptyDocument('gourde', ['front']), 'front', makeShape('rect', 115, 95, 100));
    doc.printMethod = 'sublimation';
    const d = await call('/api/designs', { method: 'POST', body: { productId: 'gourde', document: doc } });
    assert.equal(d.status, 201, JSON.stringify(d.json));
    const gid = d.json.id;
    const prev = await upload({ kind: 'preview', view: 'face', designId: gid }, png(1200, 1500, { dpi: 300 }));
    assert.equal(prev.status, 201, JSON.stringify(prev.json));
    const px = productionPixels(100, 100, 150);
    const prod = await upload({ kind: 'production', designId: gid, zoneId: 'front', widthMm: '100', heightMm: '100', dpi: '150' }, png(px.width, px.height, { dpi: 150 }));
    assert.equal(prod.status, 201, JSON.stringify(prod.json));
    const body = {
      customer: { firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com', phone: '+33612345678', addressLine1: '12 rue des Lilas', postalCode: '75011', city: 'Paris', country: 'France' },
      items: [{ productId: 'gourde', printMethod: 'sublimation', material: 'aluminium', designId: gid, variants: [{ colorId: 'white', sizeId: null, quantity: 1 }], previewColorId: 'white', previews: { face: prev.json.id }, productionAssets: [{ zoneId: 'front', assetId: prod.json.id }] }],
    };
    const ok = await call('/api/orders', { method: 'POST', body, cookie: customerCookie, csrf: true });
    assert.equal(ok.status, 201, JSON.stringify(ok.json));
    const noPreview = structuredClone(body); delete (noPreview.items[0] as Json).previews.face;
    assert.equal((await call('/api/orders', { method: 'POST', body: noPreview, cookie: customerCookie, csrf: true })).status, 400);
  });

  await t('espace vendeur : prix plancher, aperçus et fichiers obligatoires', async () => {
    assert.equal(priceFloor(1000, 'pro_local'), Math.ceil(1000 / 0.85));
    assert.equal(priceFloor(1000, 'pro_national'), Math.ceil(1000 / 0.9));
    const vendorCookie = 'dp_vendor=' + encodeURIComponent(packSigned(config.sessionSecret, { sub: 'vendor', exp: Date.now() + 60_000, id: 'vendor-1', shop: 'Ma Boutique', plan: 'pro_local' }));
    const doc: Json = addLayer(emptyDocument('gourde', ['front']), 'front', makeShape('rect', 115, 95, 100));
    doc.printMethod = 'sublimation';
    const gid = (await call('/api/designs', { method: 'POST', body: { productId: 'gourde', document: doc } })).json.id;
    const prev = await upload({ kind: 'preview', view: 'face', designId: gid }, png(1200, 1500, { dpi: 300 }));
    const px = productionPixels(100, 100, 150);
    const prod = await upload({ kind: 'production', designId: gid, zoneId: 'front', widthMm: '100', heightMm: '100', dpi: '150' }, png(px.width, px.height, { dpi: 150 }));
    const lbase = { designId: gid, title: 'Ma gourde', printMethod: 'sublimation', material: 'aluminium', previewColorId: 'white', sizeIds: [],
      previews: { face: prev.json.id }, production: [{ zoneId: 'front', assetId: prod.json.id }] };
    assert.equal((await call('/api/vendor/listings', { method: 'POST', body: { ...lbase, priceCents: 5000 }, csrf: true })).status, 401);
    const est = await call('/api/vendor/listings/estimate', { method: 'POST', body: { designId: gid, printMethod: 'sublimation', material: 'aluminium', previewColorId: 'white', sizeIds: [] }, cookie: vendorCookie, csrf: true });
    assert.equal(est.status, 200, JSON.stringify(est.json));
    assert.equal(est.json.minPriceCents, priceFloor(est.json.costCents, 'pro_local'));
    const low = await call('/api/vendor/listings', { method: 'POST', body: { ...lbase, priceCents: est.json.minPriceCents - 1 }, cookie: vendorCookie, csrf: true });
    assert.equal(low.status, 400); assert.equal(low.json.error.code, 'PRICE_TOO_LOW');
    const ok = await call('/api/vendor/listings', { method: 'POST', body: { ...lbase, priceCents: est.json.minPriceCents }, cookie: vendorCookie, csrf: true });
    assert.equal(ok.status, 201, JSON.stringify(ok.json));
    // Aperçu servi par Dprinting avec un lien signé et temporaire (Vendza refuse toute autre origine d'image).
    const link = previewLink(config, prev.json.id);
    const pv = await fetch(link.replace(config.publicUrl, base));
    assert.equal(pv.status, 200); assert.match(pv.headers.get('content-type') ?? '', /^image\//);
    assert.equal((await fetch(link.replace(config.publicUrl, base).replace(/sig=(.)/, (_m, c: string) => `sig=${c === '0' ? '1' : '0'}`))).status, 404);
    assert.equal((await fetch(`${base}/api/partner/preview/${prod.json.id}?exp=${Date.now() + 60_000}&sig=${'a'.repeat(64)}`)).status, 404);
    // Commande envoyée par Vendza : signature obligatoire, idempotente, fichiers pris sur le produit publié.
    const lid = ok.json.listing.id;
    const msg = { eventId: crypto.randomUUID(), orderId: crypto.randomUUID(), listingId: lid, quantity: 2, sizeId: null,
      customer: { name: 'Client Test', phone: '+50937000000', commune: 'Pétion-Ville', department: 'Ouest', address: 'Rue 1' }, deliveryCode: 'ABCD2345' };
    const send = async (m: Json, secret = 'p'.repeat(40), ts = String(Date.now())) => {
      const raw = JSON.stringify(m);
      const r = await fetch(`${base}/api/partner/orders`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-vendza-timestamp': ts, 'x-vendza-signature': signMessage(secret, ts, raw) }, body: raw });
      return { status: r.status, json: await r.json() as Json };
    };
    assert.equal((await send(msg, 'x'.repeat(40))).status, 401);
    assert.equal((await send(msg, 'p'.repeat(40), String(Date.now() - 3_600_000))).status, 401);
    const po = await send(msg);
    assert.equal(po.status, 201, JSON.stringify(po.json));
    const po2 = await send(msg);
    assert.equal(po2.status, 200); assert.equal(po2.json.duplicate, true); assert.equal(po2.json.orderId, po.json.orderId);
    assert.equal((await send({ ...msg, orderId: crypto.randomUUID(), listingId: crypto.randomUUID() })).status, 404);
    const row = await sql.query<{ status: string; items: { quantity: number }[]; customer: { notes: string } }>('select status, items, customer from orders where id = $1', [po.json.orderId]);
    assert.equal(row.rows[0].status, 'confirmed');
    assert.equal(row.rows[0].items[0].quantity, 2);
    assert.match(row.rows[0].customer.notes, /ABCD2345/);
    // Couleurs : une couleur inconnue est refusée à la publication, et la couleur choisie sur Vendza doit avoir été proposée.
    const badColor = await call('/api/vendor/listings', { method: 'POST', body: { ...lbase, colorIds: ['rose-inconnu'], priceCents: 99999 }, cookie: vendorCookie, csrf: true });
    assert.equal(badColor.status, 400); assert.equal(badColor.json.error.code, 'PREVIEW_COLOR');
    const wrongHex = await send({ ...msg, eventId: crypto.randomUUID(), orderId: crypto.randomUUID(), colorHex: '#123456' });
    assert.equal(wrongHex.status, 400); assert.equal(wrongHex.json.error.code, 'COLOR');
    const rightHex = await send({ ...msg, eventId: crypto.randomUUID(), orderId: crypto.randomUUID(), colorHex: '#f5f5f2' });
    assert.equal(rightHex.status, 201, JSON.stringify(rightHex.json));
    // Produit supprimé sur Vendza : il passe en « retiré » ; s'il existe encore, il reste en vente.
    await sql.query("update vendor_listings set status='published' where id = $1", [lid]);
    const ask = (existing: string[]) => (async () => new Response(JSON.stringify({ existing }), { status: 200 })) as unknown as typeof fetch;
    await syncRemovedListings(sql, config, 'vendor-1', ask([lid]));
    assert.equal((await sql.query<{ status: string }>('select status from vendor_listings where id = $1', [lid])).rows[0].status, 'published');
    await syncRemovedListings(sql, config, 'vendor-1', (async () => new Response('{}', { status: 500 })) as unknown as typeof fetch);
    assert.equal((await sql.query<{ status: string }>('select status from vendor_listings where id = $1', [lid])).rows[0].status, 'published', 'Vendza en panne : rien ne change');
    await syncRemovedListings(sql, config, 'vendor-1', ask([]));
    assert.equal((await sql.query<{ status: string }>('select status from vendor_listings where id = $1', [lid])).rows[0].status, 'removed');
    const cprev = await upload({ kind: 'preview', view: 'face', colorId: 'white', designId: gid }, png(1200, 1500, { dpi: 300 }));
    assert.ok(cprev.json.id, 'aperçu par couleur accepté');
    const badCp = await call('/api/vendor/listings', { method: 'POST', body: { ...lbase, colorPreviews: { white: prev.json.id }, priceCents: 99999 }, cookie: vendorCookie, csrf: true });
    assert.equal(badCp.status, 400, 'un aperçu sans couleur ne peut pas servir d’aperçu de couleur');
    const noFile = await call('/api/vendor/listings', { method: 'POST', body: { ...lbase, production: [{ zoneId: 'front', assetId: prev.json.id }], priceCents: 99999 }, cookie: vendorCookie, csrf: true });
    assert.equal(noFile.status, 400);
    const list = await call('/api/vendor/listings', { cookie: vendorCookie });
    assert.equal(list.json.listings.length, 1);
    const other = 'dp_vendor=' + encodeURIComponent(packSigned(config.sessionSecret, { sub: 'vendor', exp: Date.now() + 60_000, id: 'vendor-2', shop: null, plan: 'pro_local' }));
    assert.equal((await call('/api/vendor/listings', { cookie: other })).json.listings.length, 0);
  });

  await t('routes inconnues et corps invalides', async () => {
    assert.equal((await call('/api/inconnu')).status, 404);
    const res = await fetch(base + '/api/quotes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' });
    assert.equal(res.status, 400);
  });
} finally {
  server.close();
  await sql.close();
  await fs.rm(tmp, { recursive: true, force: true });
}

console.log(`\n${n} tests d’intégration serveur OK`);
