import { useState } from 'react';
import { Eye, EyeOff, Loader2, LogIn, UserPlus } from 'lucide-react';
import { ApiError } from '../lib/api';
import { loginCustomer, registerCustomer } from '../lib/auth';
import type { Customer } from '../lib/api';
import { Button, Field, Input, Notice, Segmented, cn } from './ui';

type Mode = 'login' | 'register';
type Errors = Partial<Record<'name' | 'email' | 'password', string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Connexion et inscription (e-mail + mot de passe). Appelle onSuccess quand le client est connecté. */
export function AuthForm({ initialMode = 'login', onSuccess, onAdmin, className }: { initialMode?: Mode; onSuccess: (customer: Customer) => void; onAdmin?: () => void; className?: string }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const validate = (): Errors => {
    const found: Errors = {};
    if (mode === 'register' && !name.trim()) found.name = 'Indiquez votre nom.';
    if (!EMAIL_RE.test(email.trim())) found.email = 'Adresse e-mail invalide.';
    if (mode === 'register' ? password.length < 8 : password.length < 1) {
      found.password = mode === 'register' ? 'Au moins 8 caractères.' : 'Saisissez votre mot de passe.';
    }
    return found;
  };

  const submit = async () => {
    setFormError(null);
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      if (mode === 'register') {
        onSuccess(await registerCustomer(name.trim(), email.trim(), password));
      } else {
        const result = await loginCustomer(email.trim(), password);
        if (result.admin) {
          // Compte administrateur : on ouvre l'administration. Là où seul un client peut continuer (commande), on l'explique.
          if (onAdmin) onAdmin();
          else setFormError('Ce compte est celui de l’administration. Pour commander, créez un compte client avec une autre adresse e-mail.');
        } else {
          onSuccess(result.customer);
        }
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'EMAIL_TAKEN') setMode('login');
      setFormError(err instanceof Error ? err.message : 'La connexion a échoué. Réessayez.');
    } finally {
      setBusy(false);
    }
  };

  const switchMode = (next: Mode) => { setMode(next); setErrors({}); setFormError(null); };

  return (
    <div className={className}>
      <Segmented<Mode>
        label="Connexion ou inscription"
        value={mode}
        onChange={switchMode}
        options={[{ value: 'login', label: 'Connexion' }, { value: 'register', label: 'Créer un compte' }]}
      />
      <form
        className="mt-5 space-y-3.5"
        noValidate
        onSubmit={e => { e.preventDefault(); void submit(); }}
      >
        {mode === 'register' ? (
          <Field label="Nom complet" htmlFor="auth-name" error={errors.name}>
            <Input id="auth-name" autoComplete="name" value={name} onChange={e => { setName(e.target.value); setErrors(c => ({ ...c, name: undefined })); }} />
          </Field>
        ) : null}
        <Field label="E-mail" htmlFor="auth-email" error={errors.email}>
          <Input
            id="auth-email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
            value={email} onChange={e => { setEmail(e.target.value); setErrors(c => ({ ...c, email: undefined })); }}
          />
        </Field>
        <Field label="Mot de passe" htmlFor="auth-password" hint={mode === 'register' ? '8 caractères minimum' : undefined} error={errors.password}>
          <div className="relative">
            <Input
              id="auth-password" type={show ? 'text' : 'password'} className="pr-12"
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              value={password} onChange={e => { setPassword(e.target.value); setErrors(c => ({ ...c, password: undefined })); }}
            />
            <button
              type="button" onClick={() => setShow(v => !v)}
              className={cn('absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-ink-400 hover:text-ink-950')}
              aria-label={show ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} aria-pressed={show}
            >
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </Field>
        {formError ? <Notice tone="danger">{formError}</Notice> : null}
        <Button type="submit" block size="lg" disabled={busy}>
          {busy ? <Loader2 size={18} className="animate-spin" /> : mode === 'register' ? <UserPlus size={18} /> : <LogIn size={18} />}
          {mode === 'register' ? 'Créer mon compte' : 'Me connecter'}
        </Button>
      </form>
    </div>
  );
}
