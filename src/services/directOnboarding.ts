import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { pendingOnboardingFor } from './directOnboardingData';
import { sendPublicConversion } from './publicConversionTracking';

const PENDING_KEY = 'adega_pro_pending_onboarding';


// Auth metadata is only a convenience for recovering form fields on another
// device; the server owns identity, eligibility, dates, and all pricing/entitlement.
export async function completePendingOnboarding(user: User | null) {
  if (!user) return;
  let legacy: unknown;
  try { legacy = JSON.parse(localStorage.getItem(PENDING_KEY) || 'null'); } catch {}
  const pending = pendingOnboardingFor(user, legacy);
  if (!pending) return;
  const { data, error } = await supabase.rpc('bootstrap_adega', { store_data: pending });
  if (error) throw error;
  if (data?.created === true) sendPublicConversion('signup_success');
  if (legacy && pendingOnboardingFor({...user,user_metadata:{}},legacy)) localStorage.removeItem(PENDING_KEY);
  localStorage.removeItem('adega_pro_referral_code');
}
