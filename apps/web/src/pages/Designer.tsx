import { useEffect, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { formatMoney } from '@dprinting/core';
import { api, type DesignerBalance, type DesignerDesign } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Link, navigate } from '../lib/router';
import { useTitle } from '../lib/useTitle';
import { Container } from '../components/Layout';
import { Badge, Button, Field, Input, Notice, Spinner } from '../components/ui';

const STATUS: Record<DesignerDesign['status'], { label: string; tone: 'gold' | 'mint' | 'danger' }> = {
  pending: { label: 'En attente de validation', tone: 'gold' },
  approved: { label: 'En vente', tone: 'mint' },
  rejected: { label: 'Refusé', tone: 'danger' },
};

/** Réduit l'image à 500 px pour la vitrine : le fichier complet n'est montré qu'au client qui l'utilise. */
async function makePreview(file: File): Promise<File> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 500 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bmp.width * k));
  canvas.height = Math.max(1, Math.round(bmp.height * k));
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Impossible de préparer l’aperçu.');
  return new File([blob], 'apercu.png', { type: 'image/png' });
}

/** Page /designer : profil, dépôt d'un design avec son prix, suivi des ventes et des gains. */
export function DesignerSpace() {
  useTitle('Espace designer');
  const auth = useAuth();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<{ displayName: string; payoutPhone: string } | null>(null);
  const [pct, setPct] = useState(30);
  const [balance, setBalance] = useState<DesignerBalance | null>(null);
  const [designs, setDesigns] = useState<DesignerDesign[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [title, setTitle] = useState('');
  const [tags, setTags] = useState('');
  const [price, setPrice] = useState('150');
  const [file, setFile] = useState<File | null>(null);

  useEffect(() => { if (auth.ready && !auth.customer) navigate('/connexion?retour=/designer', { replace: true }); }, [auth.ready, auth.customer]);

  const refresh = async (): Promise<void> => {
    const me = await api.designer.me();
    setProfile(me.designer); setPct(me.commissionPct);
    if (me.designer) {
      setName(me.designer.displayName); setPhone(me.designer.payoutPhone);
      const list = await api.designer.designs();
      setDesigns(list.designs); setBalance(list.balance);
    }
  };
  useEffect(() => {
    if (!auth.customer) return;
    refresh().catch((err: Error) => setError(err.message)).finally(() => setLoading(false));
  }, [auth.customer]);

  const run = async (task: () => Promise<void>): Promise<void> => {
    setBusy(true); setError(null); setNotice(null);
    try { await task(); } catch (err) { setError(err instanceof Error ? err.message : 'Une erreur est survenue.'); } finally { setBusy(false); }
  };

  const saveProfile = () => run(async () => { await api.designer.saveProfile(name, phone); await refresh(); setNotice('Profil enregistré.'); });

  const priceNumber = Math.round(Number(price));
  const mine = Number.isFinite(priceNumber) ? Math.round((priceNumber * (100 - pct)) / 100) : 0;

  const submit = () => run(async () => {
    if (!file) throw new Error('Choisissez le fichier de votre design.');
    const preview = await makePreview(file);
    const [full, thumb] = await Promise.all([
      api.uploadAsset({ kind: 'source', file, filename: file.name }),
      api.uploadAsset({ kind: 'source', file: preview, filename: preview.name }),
    ]);
    await api.designer.create({ title, tags, priceHtg: priceNumber, assetId: full.id, previewAssetId: thumb.id });
    setTitle(''); setTags(''); setFile(null);
    await refresh();
    setNotice('Design envoyé. Il sera visible dans la boutique dès qu’il aura été validé.');
  });

  if (!auth.ready || !auth.customer || loading) return <Container className="py-24"><Spinner label="Chargement…" /></Container>;

  return (
    <Container className="py-8 sm:py-12">
      <Link to="/compte" className="text-xs font-semibold text-ink-400 hover:text-ink-950">← Mon compte</Link>
      <h1 className="mt-2 font-display text-3xl uppercase leading-none tracking-tight sm:text-4xl">Espace designer</h1>
      <p className="mt-2 max-w-xl text-sm text-ink-500">Vendez vos designs sur Dprinting. Vous fixez le prix ; à chaque commande, vous recevez {100 - pct} % et la plateforme garde {pct} % pour l’impression, la vitrine et le paiement.</p>

      {error ? <div className="mt-4"><Notice tone="danger">{error}</Notice></div> : null}
      {notice ? <div className="mt-4"><Notice tone="success">{notice}</Notice></div> : null}

      <section className="mt-6 rounded-3xl border border-ink-200 bg-white p-5">
        <h2 className="text-sm font-bold">{profile ? 'Votre profil' : 'Créez votre profil de designer'}</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Nom affiché dans la boutique"><Input value={name} maxLength={40} onChange={e => setName(e.target.value)} placeholder="Ex. Jean Art" /></Field>
          <Field label="Numéro MonCash pour recevoir vos gains"><Input value={phone} inputMode="tel" maxLength={20} onChange={e => setPhone(e.target.value)} placeholder="+509 …" /></Field>
        </div>
        <Button className="mt-4" disabled={busy || name.trim().length < 2 || phone.replace(/\D/g, '').length < 8} onClick={() => void saveProfile()}>{profile ? 'Enregistrer' : 'Devenir designer'}</Button>
      </section>

      {profile && balance ? (
        <>
          <section className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {([
              ['À recevoir', formatMoney(balance.earned - balance.paid), 'Gains des commandes confirmées, pas encore payés'],
              ['En attente', formatMoney(balance.pending), 'Commandes pas encore confirmées'],
              ['Déjà payé', formatMoney(balance.paid), 'Envoyé sur votre MonCash'],
              ['Ventes', String(balance.sold), 'Designs vendus'],
            ] as const).map(([label, value, hint]) => (
              <div key={label} className="rounded-3xl border border-ink-200 bg-white p-4" title={hint}>
                <p className="text-[10px] font-bold uppercase tracking-wider text-ink-400">{label}</p>
                <p className="mt-1 text-lg font-bold">{value}</p>
              </div>
            ))}
          </section>

          <section className="mt-4 rounded-3xl border border-ink-200 bg-white p-5">
            <h2 className="text-sm font-bold">Ajouter un design</h2>
            <p className="mt-1 text-xs text-ink-500">Image PNG (de préférence sur fond transparent), au moins 600 pixels de côté. N’envoyez que des créations qui vous appartiennent : pas de marques, de logos d’équipes ni de personnages protégés. Chaque design est vérifié avant d’être mis en vente.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="Titre"><Input value={title} maxLength={60} onChange={e => setTitle(e.target.value)} placeholder="Ex. Lion royal" /></Field>
              <Field label="Mots-clés (séparés par une virgule)"><Input value={tags} maxLength={120} onChange={e => setTags(e.target.value)} placeholder="lion, haïti, streetwear" /></Field>
              <Field label="Votre prix (HTG)" hint={Number.isFinite(priceNumber) && priceNumber > 0 ? `Vous recevrez ${formatMoney(mine)} à chaque vente.` : undefined}>
                <Input value={price} inputMode="numeric" onChange={e => setPrice(e.target.value.replace(/\D/g, ''))} />
              </Field>
              <Field label="Fichier du design">
                <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-2xl border border-dashed border-ink-300 bg-paper px-4 text-sm text-ink-600">
                  <ImagePlus size={16} /> <span className="truncate">{file ? file.name : 'Choisir une image'}</span>
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={e => setFile(e.target.files?.[0] ?? null)} />
                </label>
              </Field>
            </div>
            <Button className="mt-4" disabled={busy || !file || title.trim().length < 2 || !(priceNumber >= 25)} onClick={() => void submit()}>{busy ? 'Envoi…' : 'Envoyer pour validation'}</Button>
          </section>

          <section className="mt-4">
            <h2 className="mb-2 text-sm font-bold">Mes designs</h2>
            {designs.length === 0 ? <p className="text-sm text-ink-500">Vous n’avez pas encore envoyé de design.</p> : (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {designs.map(d => (
                  <li key={d.id} className="overflow-hidden rounded-3xl border border-ink-200 bg-white">
                    <div className="aspect-square bg-[repeating-conic-gradient(#f1efe9_0%_25%,#fff_0%_50%)] [background-size:16px_16px] p-2">
                      {d.previewUrl ? <img src={d.previewUrl} alt={d.title} className="h-full w-full object-contain" /> : null}
                    </div>
                    <div className="space-y-1 p-3">
                      <p className="truncate text-sm font-semibold">{d.title}</p>
                      <Badge tone={STATUS[d.status].tone}>{STATUS[d.status].label}</Badge>
                      <p className="text-[11px] text-ink-500">{formatMoney(d.priceCents)} · {d.sold} vente{d.sold > 1 ? 's' : ''} · {formatMoney(d.earnedCents)} gagnés</p>
                      {d.status === 'rejected' && d.rejectReason ? <p className="text-[11px] text-danger">Motif : {d.rejectReason}</p> : null}
                      <button type="button" disabled={busy} onClick={() => void run(async () => { await api.designer.remove(d.id); await refresh(); })} className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-ink-400 hover:text-danger"><Trash2 size={12} /> Retirer</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}
    </Container>
  );
}
