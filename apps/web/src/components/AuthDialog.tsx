import { Modal, Notice } from './ui';
import { AuthForm } from './AuthForm';
import type { Customer } from '../lib/api';

/** Fenêtre de connexion/inscription ouverte sans quitter la page (le design en cours n'est pas perdu). */
export function AuthDialog({ open, onClose, onSuccess, reason }: { open: boolean; onClose: () => void; onSuccess: (customer: Customer) => void; reason?: string }) {
  return (
    <Modal open={open} onClose={onClose} title="Connectez-vous pour commander">
      {reason ? <div className="mb-4"><Notice tone="info">{reason}</Notice></div> : null}
      <AuthForm onSuccess={onSuccess} />
    </Modal>
  );
}
