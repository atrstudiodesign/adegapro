import type { User } from '@supabase/supabase-js';

export function pendingOnboardingFor(user: Pick<User,'email'|'user_metadata'>, legacy: unknown): Record<string, unknown> | null {
  if (!user.email) return null;
  const onboarding = user.user_metadata?.adega_onboarding;
  const sameEmail = (candidate: unknown) => !!candidate && typeof candidate === 'object' &&
    typeof (candidate as Record<string,unknown>).email === 'string' &&
    String((candidate as Record<string,unknown>).email).trim().toLowerCase() === user.email!.trim().toLowerCase() &&
    typeof (candidate as Record<string,unknown>).legal_name === 'string' &&
    typeof (candidate as Record<string,unknown>).trade_name === 'string';
  if (sameEmail(onboarding)) return onboarding as Record<string,unknown>;
  if (sameEmail(legacy)) return legacy as Record<string,unknown>;
  return null;
}

