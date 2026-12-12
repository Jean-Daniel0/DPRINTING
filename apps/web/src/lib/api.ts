import type {
  CheckoutPayload, DesignDocument, DesignRecord, OrderRecord, OrderStatus, PreviewView, ProductDef,
  QuotePayload, QuoteResponse, UploadedAsset,
} from '@dprinting/core';

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly details?: unknown) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, init: RequestInit & { admin?: boolean } = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData)) headers.set('content-type', 'application/json');
  // En-tête de sécurité sur toute écriture (admin, compte, commande) : impossible à envoyer depuis un simple formulaire externe.
  if (init.admin || (init.method && init.method.toUpperCase() !== 'GET')) headers.set('x-dprinting-csrf', '1');
  // Réseau mobile instable (ou service qui se réveille) : on réessaie les lectures et les envois sans risque de doublon de commande.
  const method = (init.method ?? 'GET').toUpperCase();
  const retriable = method === 'GET' || path.startsWith('/api/assets') || path.startsWith('/api/designs');
  let res: Response | null = null;
  for (let attempt = 0; attempt < (retriable ? 4 : 1) && !res; attempt += 1) {
    try { res = await fetch(path, { ...init, headers, credentials: 'same-origin' }); }
    catch {
      if (attempt === (retriable ? 3 : 0)) throw new ApiError(0, 'NETWORK', 'Connexion interrompue. Vérifiez votre réseau puis réessayez.');
      await new Promise(r => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  if (!res) throw new ApiError(0, 'NETWORK', 'Connexion interrompue. Vérifiez votre réseau puis réessayez.');
  const text = await res.text();
  let body: unknown = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!res.ok) {
    const err = body as { error?: { code?: string; message?: string; details?: unknown } } | null;
    throw new ApiError(res.status, err?.error?.code ?? 'HTTP_ERROR', err?.error?.message ?? `Erreur ${res.status}.`, err?.error?.details);
  }
  return body as T;
}

export type Customer = { id: string; email: string; name: string; createdAt: string };
export type CustomerDesignSummary = {
  id: string; productId: string; productName: string; createdAt: string;
  orderNumber: number; orderId: string; orderStatus: OrderStatus; previewUrl: string | null;
};

export type MarketItem = { id: string; title: string; tags: string; priceCents: number; designer: string; previewUrl: string | null };
export type DesignerBalance = { earned: number; paid: number; pending: number; sold: number };
export type DesignerDesign = MarketItem & { status: 'pending' | 'approved' | 'rejected'; rejectReason: string | null; createdAt: string; sold: number; earnedCents: number };
export type AdminMarketDesign = MarketItem & { status: string; createdAt: string; fullUrl: string | null };
export type AdminDesigner = { id: string; displayName: string; payoutPhone: string; email: string; earned: number; paid: number; pending: number; sold: number; dueCents: number };

export type CustomerOrderSummary = {
  id: string; number: number; status: OrderStatus; createdAt: string;
  totalCents: number; currency: 'HTG'; quantity: number; products: string;
};

const json = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });

type AdminOrderSummary = {
  id: string; number: number; status: OrderStatus; email: string;
  customer: OrderRecord['customer']; totals: { subtotalCents: number; discountCents: number; totalCents: number };
  createdAt: string; quantity: number; products: string;
};
export type AdminOrderDetail = OrderRecord & { productionUrls: Record<string, string>; sourceFiles: Record<string, { assetId: string; width: number | null; height: number | null; bytes: number }[]> };

export const api = {
  account: {
    me: () => request<{ customer: Customer | null; admin: boolean }>('/api/account/me'),
    register: (input: { name: string; email: string; password: string }) => request<{ customer: Customer }>('/api/account/register', json(input)),
    login: (input: { email: string; password: string }) => request<{ customer?: Customer; admin?: boolean }>('/api/account/login', json(input)),
    logout: () => request<{ ok: boolean }>('/api/account/logout', { method: 'POST' }),
    orders: () => request<{ orders: CustomerOrderSummary[] }>('/api/account/orders'),
    designs: () => request<{ designs: CustomerDesignSummary[] }>('/api/account/designs'),
  },
  health: () => request<{ ok: boolean; db: string; storage: string }>('/api/health'),
  catalog: () => request<{ products: ProductDef[] }>('/api/catalog'),
  product: (id: string) => request<{ product: ProductDef }>(`/api/products/${encodeURIComponent(id)}`),
  quote: (payload: QuotePayload) => request<QuoteResponse>('/api/quotes', json(payload)),
  market: {
    list: (q: string, page: number) => request<{ items: MarketItem[]; page: number; hasMore: boolean }>(`/api/market/designs?q=${encodeURIComponent(q)}&page=${page}`),
    use: (id: string) => request<{ id: string; url: string; width: number; height: number; name: string; priceCents: number }>(`/api/market/designs/${encodeURIComponent(id)}/use`, { method: 'POST' }),
    byAssets: (ids: string[]) => request<{ designs: Record<string, { id: string; title: string; unitCents: number }> }>(`/api/market/by-assets?ids=${ids.join(',')}`),
  },
  designer: {
    me: () => request<{ designer: { displayName: string; payoutPhone: string } | null; commissionPct: number; balance?: DesignerBalance }>('/api/designer/me'),
    saveProfile: (displayName: string, payoutPhone: string) => request<{ ok: true }>('/api/designer/me', { ...json({ displayName, payoutPhone }), method: 'PUT' }),
    designs: () => request<{ designs: DesignerDesign[]; balance: DesignerBalance; commissionPct: number }>('/api/designer/designs'),
    create: (body: { title: string; tags: string; priceHtg: number; assetId: string; previewAssetId: string }) => request<{ id: string; status: string }>('/api/designer/designs', json(body)),
    remove: (id: string) => request<{ ok: true }>(`/api/designer/designs/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },
  library: {
    status: () => request<{ enabled: boolean }>('/api/library/status'),
    search: (q: string, page: number) => request<{ items: { slug: string; title: string; thumb: string }[]; page: number; hasMore: boolean }>(`/api/library/search?q=${encodeURIComponent(q)}&page=${page}`),
    suggestions: () => request<{ sections: { label: string; q: string; items: { slug: string; title: string; thumb: string }[] }[] }>('/api/library/suggestions'),
    importClipart: (slug: string) => request<{ id: string; url: string; name: string; width: number; height: number }>('/api/library/import', json({ slug })),
  },
  saveDesign: (productId: string, document: DesignDocument) =>
    request<DesignRecord>('/api/designs', json({ productId, document })),
  design: (id: string) => request<DesignRecord>(`/api/designs/${encodeURIComponent(id)}`),
  placeOrder: (payload: CheckoutPayload) => request<{ order: OrderRecord; accessToken: string }>('/api/orders', json(payload)),
  order: (id: string, access: string) => request<{ order: OrderRecord }>(`/api/orders/${encodeURIComponent(id)}?access=${encodeURIComponent(access)}`),

  uploadAsset: async (input: {
    kind: 'source' | 'preview' | 'production';
    file: Blob;
    filename?: string;
    view?: PreviewView;
    zoneId?: string;
    colorId?: string;
    widthMm?: number;
    heightMm?: number;
    dpi?: number;
    designId?: string;
  }): Promise<UploadedAsset> => {
    const fd = new FormData();
    fd.append('kind', input.kind);
    if (input.view) fd.append('view', input.view);
    if (input.zoneId) fd.append('zoneId', input.zoneId);
    if (input.colorId) fd.append('colorId', input.colorId);
    if (input.widthMm !== undefined) fd.append('widthMm', String(input.widthMm));
    if (input.heightMm !== undefined) fd.append('heightMm', String(input.heightMm));
    if (input.dpi !== undefined) fd.append('dpi', String(input.dpi));
    if (input.designId) fd.append('designId', input.designId);
    fd.append('file', input.file, input.filename ?? 'fichier.png');
    return request<UploadedAsset>(`/api/assets?kind=${input.kind}`, { method: 'POST', body: fd });
  },

  admin: {
    login: (email: string, password: string) => request<{ email: string }>('/api/admin/login', json({ email, password })),
    logout: () => request<{ ok: true }>('/api/admin/logout', { method: 'POST' }),
    session: () => request<{ email: string }>('/api/admin/session'),
    products: () => request<{ products: ProductDef[] }>('/api/admin/products'),
    createProduct: (product: ProductDef) => request<{ product: ProductDef }>('/api/admin/products', { ...json(product), admin: true }),
    updateProduct: (product: ProductDef) => request<{ product: ProductDef }>(`/api/admin/products/${encodeURIComponent(product.id)}`, { ...json(product), method: 'PUT', admin: true }),
    disableProduct: (id: string) => request<{ ok: true }>(`/api/admin/products/${encodeURIComponent(id)}`, { method: 'DELETE', admin: true }),
    orders: (limit = 100) => request<{ orders: AdminOrderSummary[] }>(`/api/admin/orders?limit=${limit}`),
    order: (id: string) => request<{ order: AdminOrderDetail }>(`/api/admin/orders/${encodeURIComponent(id)}`),
    setStatus: (id: string, status: OrderStatus) =>
      request<{ ok: true }>(`/api/admin/orders/${encodeURIComponent(id)}`, { ...json({ status }), method: 'PATCH', admin: true }),
    stats: () => request<{ orders: number; pending: number; revenueCents: number }>('/api/admin/stats'),
    marketDesigns: (status: string) => request<{ designs: AdminMarketDesign[]; commissionPct: number }>(`/api/admin/market/designs?status=${status}`),
    reviewDesign: (id: string, decision: 'approve' | 'reject', reason = '') => request<{ ok: true }>(`/api/admin/market/designs/${encodeURIComponent(id)}/review`, { ...json({ decision, reason }), admin: true }),
    designers: () => request<{ designers: AdminDesigner[] }>('/api/admin/market/designers'),
    payDesigner: (designerId: string, amountCents: number, note: string) => request<{ ok: true }>('/api/admin/market/payouts', { ...json({ designerId, amountCents, note }), admin: true }),
  },
};

export type { AdminOrderSummary };
