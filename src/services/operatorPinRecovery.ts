import { supabase } from './supabase';

type RecoveryAction =
  | { action: 'start'; operatorId: string }
  | { action: 'verify'; code: string }
  | { action: 'finish'; recoveryId: string; grant: string; pin: string };

export async function operatorPinRecovery(action: RecoveryAction): Promise<{ grant?: string; recoveryId?: string }> {
  const { data } = await supabase.auth.getSession();
  if (!data.session?.access_token) {
    throw new Error('Entre com a conta administrativa do Adega Pro. Depois, volte a este link.');
  }
  const response = await fetch('/api/operator-pin-recovery', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}` },
    body: JSON.stringify(action),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || 'Não foi possível acessar a recuperação. Tente novamente.');
  return result;
}
