-- New registrations only. No historical tenant, billing or commercial row is changed.
create table private.direct_trial_enrollments (
  user_id uuid primary key references auth.users(id) on delete cascade,
  tenant_id uuid not null unique references public.tenants(id) on delete cascade,
  trial_start timestamptz not null,
  trial_end timestamptz not null check(trial_end=trial_start+interval '30 days')
);
alter table private.direct_trial_enrollments enable row level security;
revoke all on private.direct_trial_enrollments from public,anon,authenticated;

-- Enforce expiry also if a trial-only license is accidentally removed.
-- Legacy tenants remain governed by their existing contracts and permissions.
create function private.direct_trial_allows_operations(p_tenant uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select not exists (select 1 from private.direct_trial_enrollments e where e.tenant_id=p_tenant)
    or exists(select 1 from public.commercial_licenses l where l.tenant_id=p_tenant
      and l.status='ACTIVE' and l.starts_at<=now() and (l.ends_at is null or l.ends_at>now())
      and (l.contract_reference is distinct from 'DIRECT_TRIAL_V1'
        or exists(select 1 from private.direct_trial_enrollments e where e.tenant_id=p_tenant and e.trial_end>now())))
$$;
revoke all on function private.direct_trial_allows_operations(uuid) from public,anon,authenticated;
grant execute on function private.direct_trial_allows_operations(uuid) to authenticated;
create or replace function public.bootstrap_adega(store_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  v_user uuid := auth.uid();
  v_tenant uuid;
  v_store uuid;
  v_name text;
  v_trade text;
  v_referral_code text := upper(nullif(trim(store_data->>'referral_code'),''));
  v_partner uuid;
  v_license uuid;
  v_trial_start timestamptz := pg_catalog.now();
  v_trial_end timestamptz := pg_catalog.now() + interval '30 days';
  v_verified_email text;
  v_doc text;
  v_interest text := coalesce(store_data->>'commercial_interest','TRIAL');
  v_currency text := coalesce(nullif(trim(store_data->>'operating_currency'),''),'BRL');
begin
  if v_user is null then raise exception 'authentication required'; end if;
  if store_data is null or jsonb_typeof(store_data) <> 'object' then raise exception 'invalid onboarding'; end if;
  -- Existing accounts never receive a second trial or modified contract.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text, 0));
  select p.tenant_id into v_tenant from public.profiles p
    where p.user_id=v_user and p.tenant_id is not null;
  if v_tenant is not null then
    select a.store_id into v_store from public.user_store_access a
      join public.stores st on st.id=a.store_id and st.tenant_id=a.tenant_id and st.active
      join public.profiles p on p.user_id=a.user_id and p.tenant_id=a.tenant_id and p.active
      where a.user_id=v_user and a.tenant_id=v_tenant and a.active order by a.created_at,a.store_id limit 1;
    if v_store is null then raise exception 'linked account has no active store'; end if;
    return jsonb_build_object('tenant_id',v_tenant,'store_id',v_store,'created',false);
  end if;
  if exists(select 1 from public.profiles where user_id=v_user and (not active or is_super_admin or role='SUPER_ADMIN')) then
    raise exception 'account is not eligible for direct onboarding';
  end if;
  if private.is_super_admin() then raise exception 'platform account is not eligible'; end if;
  select u.email into v_verified_email from auth.users u
    where u.id=v_user and u.email_confirmed_at is not null and coalesce(u.banned_until,'-infinity'::timestamptz)<=now();
  if v_verified_email is null then raise exception 'confirm your registered e-mail before onboarding'; end if;
  if exists(select 1 from private.direct_trial_enrollments where user_id=v_user) then raise exception 'trial already granted'; end if;
  if v_interest not in ('TRIAL','STANDARD','MONTHLY','PERSONALIZED') then v_interest:='TRIAL'; end if;

  v_name:=nullif(trim(store_data->>'legal_name'),'');
  v_trade:=nullif(trim(store_data->>'trade_name'),'');
  if v_name is null or v_trade is null then raise exception 'legal_name and trade_name are required'; end if;

  if v_currency not in ('BRL','EUR','USD') then raise exception 'Moeda operacional inválida.'; end if;

  -- A provided CNPJ cannot be used for repeated trials across verified accounts.
  -- Do not match unrelated companies by name or overwrite a previous record.
  v_doc := case when v_currency='BRL' then nullif(regexp_replace(coalesce(store_data->>'cnpj',''), '[^0-9]','','g'),'') end;
  if v_doc is not null then
    if length(v_doc)<>14 then raise exception 'CNPJ inválido.'; end if;
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('direct-trial-cnpj:'||v_doc,0));
    if exists(select 1 from public.tenants t where regexp_replace(coalesce(t.cnpj,''),'[^0-9]','','g')=v_doc) then
      raise exception 'Este cadastro precisa de revisão pelo suporte.';
    end if;
  end if;
  insert into public.tenants(legal_name,trade_name,cnpj,plan,operating_currency)
  values(v_name,v_trade,v_doc,'PRO',v_currency)
  returning id into v_tenant;

  insert into public.stores(
    tenant_id,legal_name,trade_name,cnpj,state_registration,phone,whatsapp,email,address,city,state,zip_code,
    instagram,opening_hours,receipt_footer
  ) values(
    v_tenant,v_name,v_trade,v_doc,nullif(store_data->>'state_registration',''),
    nullif(store_data->>'phone',''),nullif(store_data->>'whatsapp',''),v_verified_email,
    nullif(store_data->>'address',''),nullif(store_data->>'city',''),nullif(store_data->>'state',''),
    nullif(store_data->>'zip_code',''),nullif(store_data->>'instagram',''),nullif(store_data->>'opening_hours',''),
    'Obrigado pela preferência!'
  ) returning id into v_store;

  insert into public.profiles(user_id,tenant_id,full_name,role,active,permissions)
  values(v_user,v_tenant,coalesce(nullif(auth.jwt()->>'email',''),v_trade),'ADMINISTRADOR',true,'["*"]'::jsonb)
  on conflict(user_id) do update set
    tenant_id=excluded.tenant_id,full_name=excluded.full_name,role=excluded.role,
    active=true,permissions=excluded.permissions,updated_at=now();

  insert into public.user_store_access(user_id,tenant_id,store_id,active)
  values(v_user,v_tenant,v_store,true);

  insert into public.cash_registers(tenant_id,store_id,name,number)
  values(v_tenant,v_store,'Caixa principal','Caixa 01');

  -- All new direct signups are granted the same server-timed free trial;
  -- preferences are requests only and cannot grant a paid plan, discount or entitlement.
  if v_currency <> 'BRL' or coalesce(store_data->>'commercial_terms_version','') <> '2026.12.26-v8'
     or store_data->>'commercial_interest_accepted' is distinct from 'true' then
    if v_interest in ('MONTHLY','PERSONALIZED') then v_interest := 'TRIAL'; end if;
  end if;
  insert into public.commercial_licenses(tenant_id,modality,contract_reference,scope,starts_at,ends_at,status,notes)
    values(v_tenant,'SUBSCRIPTION','DIRECT_TRIAL_V1',
      jsonb_build_object('features',jsonb_build_array('*'),'source','DIRECT_TRIAL_V1'),
      v_trial_start,v_trial_end,'ACTIVE','30 dias gratuitos; sem contrato pago ou cobrança automática.')
    returning id into v_license;
  insert into public.billing_subscriptions(tenant_id,commercial_license_id,provider,plan_code,status,
    billing_cycle,amount,currency,current_period_start,current_period_end,trial_start,trial_end,
    cancel_at_period_end,metadata,admin_notes)
    values(v_tenant,v_license,'MANUAL','PRO','TRIALING','MONTHLY',0,v_currency,
      v_trial_start,v_trial_end,v_trial_start,v_trial_end,true,
      jsonb_build_object('source','DIRECT_TRIAL_V1','requested_offer',v_interest,
        'requested_terms_version',case when v_interest='MONTHLY' or v_interest='PERSONALIZED' then '2026.12.26-v8' else null end,
        'requested_brl_monthly',case when v_interest='MONTHLY' then 29.90 else null end,
        'requested_loyalty_months',case when v_interest='MONTHLY' then 12 else null end,
        'commercial_status','PENDING_COMMERCIAL_VALIDATION','automatic_charge',false),
      'Teste direto; contratação e cobrança posteriores dependem de aceite expresso.');
  insert into private.direct_trial_enrollments(user_id,tenant_id,trial_start,trial_end)
    values(v_user,v_tenant,v_trial_start,v_trial_end);

  if v_referral_code is not null then
    select id into v_partner
    from public.platform_sales_partners
    where referral_code=v_referral_code and active=true
    limit 1;

    if v_partner is not null then
      insert into public.platform_partner_referrals(
        partner_id,referral_type,lead_name,lead_email,lead_phone,tenant_id,status,source,
        estimated_value,converted_value,converted_at,notes
      ) values(
        v_partner,'ASSINATURA',v_trade,v_verified_email,nullif(store_data->>'whatsapp',''),
        v_tenant,'LEAD','LINK',0,0,null,'Cadastro em teste direto; sem contratação ou comissão confirmada.'
      );
    end if;
  end if;

  return jsonb_build_object('tenant_id',v_tenant,'store_id',v_store,'created',true,'trial_end',v_trial_end);
end
$$;

revoke execute on function public.bootstrap_adega(jsonb) from public,anon;
grant execute on function public.bootstrap_adega(jsonb) to authenticated;

create or replace function private.license_allows_feature(
  p_tenant uuid,
  p_feature text
)
returns boolean
language plpgsql
stable
security definer
set search_path=public
as $$
declare
  v_total integer;
  v_license public.commercial_licenses%rowtype;
  v_features jsonb;
begin
  select count(*) into v_total
  from public.commercial_licenses
  where tenant_id=p_tenant;

  if not private.direct_trial_allows_operations(p_tenant) then return false; end if;

  -- Tenants not yet assigned to a commercial contract remain in setup mode.
  if v_total=0 then return true; end if;

  select * into v_license
  from public.commercial_licenses
  where tenant_id=p_tenant
    and status='ACTIVE'
    and starts_at<=now()
    and (ends_at is null or ends_at>now())
  order by created_at desc
  limit 1;

  if v_license.id is null then return false; end if;

  v_features:=v_license.scope->'features';
  if v_features is null or jsonb_typeof(v_features)<>'array' then
    return v_license.modality <> 'PARTIAL_LICENSE';
  end if;

  return (v_features ? '*') or (v_features ? p_feature);
end
$$;

revoke all on function private.license_allows_feature(uuid,text) from public,anon;
grant execute on function private.license_allows_feature(uuid,text) to authenticated;



create or replace function public.get_my_entitlement()
returns jsonb
language plpgsql
stable security definer
set search_path to 'public','private','auth'
as $$
declare
  v_tenant uuid;
  v_total integer;
  v_license public.commercial_licenses%rowtype;
  v_is_platform_admin boolean := false;
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;

  select tenant_id into v_tenant
  from public.profiles
  where user_id=auth.uid() and active=true
  limit 1;

  if v_tenant is null then
    v_is_platform_admin := private.is_super_admin();
    return jsonb_build_object(
      'managed', false,
      'active', false,
      'mode', case when v_is_platform_admin then 'PLATFORM_ADMIN_ACCOUNT' else 'NO_TENANT' end,
      'reason', 'NO_TENANT'
    );
  end if;

  if not private.direct_trial_allows_operations(v_tenant) then
    return jsonb_build_object('managed',true,'active',false,'mode','SUSPENDED_OR_ENDED','tenant_id',v_tenant);
  end if;

  select count(*) into v_total
  from public.commercial_licenses
  where tenant_id=v_tenant;

  if v_total=0 then
    return jsonb_build_object('managed',false,'active',true,'mode','SETUP','tenant_id',v_tenant);
  end if;

  select * into v_license
  from public.commercial_licenses
  where tenant_id=v_tenant
    and status='ACTIVE'
    and starts_at<=now()
    and (ends_at is null or ends_at>now())
  order by created_at desc
  limit 1;

  if v_license.id is null then
    return jsonb_build_object('managed',true,'active',false,'mode','SUSPENDED_OR_ENDED','tenant_id',v_tenant);
  end if;

  return jsonb_build_object(
    'managed',true,
    'active',true,
    'tenant_id',v_tenant,
    'license_id',v_license.id,
    'modality',v_license.modality,
    'scope',v_license.scope,
    'starts_at',v_license.starts_at,
    'ends_at',v_license.ends_at,
    'hosting_included',v_license.hosting_included,
    'maintenance_included',v_license.maintenance_included,
    'updates_included',v_license.updates_included
  );
end;
$$;

create or replace function private.require_operator_session(
  p_store_id uuid,
  p_token text
)
returns uuid
language plpgsql
stable
security definer
set search_path = public, auth, extensions
as $$
declare
  v_operator uuid;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  if p_token is null or length(p_token) < 32 then raise exception 'operator session required'; end if;

  select os.operator_id into v_operator
  from public.operator_sessions os
  join public.operators o on o.id=os.operator_id and o.active=true
  where os.auth_user_id=auth.uid()
    and os.store_id=p_store_id
    and os.token_hash=encode(digest(p_token,'sha256'),'hex')
    and os.revoked_at is null
    and os.expires_at>now()
    and private.direct_trial_allows_operations(os.tenant_id)
  limit 1;

  if v_operator is null then raise exception 'operator session invalid or expired'; end if;
  return v_operator;
end
$$;
revoke all on function private.require_operator_session(uuid,text) from public, anon;
grant execute on function private.require_operator_session(uuid,text) to authenticated;



-- Preserve existing policies and add expiry guard only to operational writes.
do $guard$
declare tab text;
begin
  foreach tab in array array['products','categories','suppliers','stock_balances','customers','accounts_receivable','accounts_payable','stores','sales','sale_items','sale_payments','cash_sessions','cash_movements','stock_movements','combos','combo_items','inventory_audits','inventory_audit_items','purchases','purchase_items','financial_transactions'] loop
    execute format('create policy direct_trial_insert on public.%I as restrictive for insert to authenticated with check(private.is_super_admin() or private.direct_trial_allows_operations(tenant_id))',tab);
    execute format('create policy direct_trial_update on public.%I as restrictive for update to authenticated using(private.is_super_admin() or private.direct_trial_allows_operations(tenant_id)) with check(private.is_super_admin() or private.direct_trial_allows_operations(tenant_id))',tab);
    execute format('create policy direct_trial_delete on public.%I as restrictive for delete to authenticated using(private.is_super_admin() or private.direct_trial_allows_operations(tenant_id))',tab);
  end loop;
end
$guard$;
