import {test,expect} from 'bun:test';
import {readFileSync} from 'node:fs';
import {pendingOnboardingFor} from '../src/services/directOnboardingData';
const form={legal_name:'Fixture',trade_name:'Fixture',email:'new@example.test'};
test('confirmed-session onboarding follows the same email and not another user’s local storage',()=>{
 expect(pendingOnboardingFor({email:'NEW@EXAMPLE.TEST',user_metadata:{adega_onboarding:form}},null)).toEqual(form);
 expect(pendingOnboardingFor({email:'other@example.test',user_metadata:{adega_onboarding:form}},form)).toBeNull();
 expect(pendingOnboardingFor({email:'new@example.test',user_metadata:{}},form)).toEqual(form);
});
test('monthly interest is an unbilled request, and trial creation is atomic and constrained',()=>{
 const sql=readFileSync('supabase/migrations/20261227030500_direct_signup_trial.sql','utf8');
 expect(sql).toContain("pg_catalog.pg_advisory_xact_lock");
 expect(sql).toContain("u.email_confirmed_at is not null");
 expect(sql).toContain("v_trial_end timestamptz := pg_catalog.now() + interval '30 days'");
 expect(sql).toContain("'TRIALING','MONTHLY',0");
 expect(sql).toContain("'requested_brl_monthly',case when v_interest='MONTHLY' then 29.90");
 expect(sql).toContain("'requested_loyalty_months',case when v_interest='MONTHLY' then 12");
 expect(sql).toContain("'automatic_charge',false");
 expect(sql).toContain("return jsonb_build_object('tenant_id',v_tenant,'store_id',v_store,'created',false)");
 expect(sql).toContain("revoke all on private.direct_trial_enrollments from public,anon,authenticated");
 expect(sql).toContain("direct_trial_allows_operations(os.tenant_id)");
 expect(sql).toContain("'LEAD','LINK',0,0,null");
});
test('public offer price and loyalty terms agree in page and registration',()=>{
 for(const file of ['src/components/auth/SaasAccessScreen.tsx','src/components/auth/AcquisitionCampaign.tsx','public/politica-comercial.js']){
  const text=readFileSync(file,'utf8');
  expect(text).toContain('R$ 29,90');
  expect(text).toContain('12 meses');
  expect(text).toContain('R$ 358,80');
 }
});
