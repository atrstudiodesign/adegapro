SET LOCAL lock_timeout = '5s';
-- A company's catalog is shared across its stores. Historical values remain in BRL.
alter table public.tenants
  add column operating_currency text not null default 'BRL',
  add constraint tenants_operating_currency_check check (operating_currency in ('BRL','EUR','USD'));

create function private.prevent_operating_currency_change()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.operating_currency is distinct from old.operating_currency then
    raise exception 'A moeda operacional da empresa não pode mudar após o cadastro.';
  end if;
  return new;
end $$;
revoke all on function private.prevent_operating_currency_change() from public,anon,authenticated;
create trigger tenants_operating_currency_immutable
before update of operating_currency on public.tenants
for each row execute function private.prevent_operating_currency_change();

create function public.get_my_operating_currency(p_store_id uuid)
returns text language plpgsql stable security definer set search_path='' as $$
declare v_currency text;
begin
  select t.operating_currency into v_currency
  from public.user_store_access usa
  join public.stores s on s.id=usa.store_id and s.tenant_id=usa.tenant_id and s.active
  join public.tenants t on t.id=s.tenant_id and t.active
  where usa.user_id=auth.uid() and usa.active and usa.store_id=p_store_id;
  if v_currency is null then raise exception 'Acesso à moeda da loja não autorizado.'; end if;
  return v_currency;
end $$;
revoke all on function public.get_my_operating_currency(uuid) from public,anon,authenticated;
grant execute on function public.get_my_operating_currency(uuid) to authenticated;

create function public.get_supported_operating_currencies()
returns text[] language sql immutable set search_path='' as $$
  select array['BRL','EUR','USD']::text[];
$$;
revoke all on function public.get_supported_operating_currencies() from public,anon,authenticated;
grant execute on function public.get_supported_operating_currencies() to anon,authenticated;

create function private.check_brl_payment()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if (new.method='PIX' or new.provider<>'MANUAL') and exists (
    select 1 from public.tenants t where t.id=new.tenant_id and t.operating_currency<>'BRL'
  ) then raise exception 'Operações em EUR e USD exigem pagamento manual sem PIX.'; end if;
  return new;
end $$;
revoke all on function private.check_brl_payment() from public,anon,authenticated;
create trigger sale_payments_pix_requires_brl
before insert or update of method,tenant_id,provider on public.sale_payments
for each row execute function private.check_brl_payment();

create function private.check_brl_pix_config()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.enabled and exists (
    select 1 from public.tenants t where t.id=new.tenant_id and t.operating_currency<>'BRL'
  ) then raise exception 'PIX só está disponível para operações em BRL.'; end if;
  return new;
end $$;
revoke all on function private.check_brl_pix_config() from public,anon,authenticated;
create trigger store_pix_configs_requires_brl
before insert or update of enabled,tenant_id on public.store_pix_configs
for each row execute function private.check_brl_pix_config();

create or replace function public.bootstrap_adega(store_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path='public','auth'
as $$
declare
  v_user uuid := auth.uid();
  v_tenant uuid;
  v_store uuid;
  v_name text;
  v_trade text;
  v_referral_code text := upper(nullif(trim(store_data->>'referral_code'),''));
  v_partner uuid;
  v_currency text := coalesce(nullif(trim(store_data->>'operating_currency'),''),'BRL');
begin
  if v_user is null then raise exception 'authentication required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));
  if exists(select 1 from public.profiles where user_id=v_user and tenant_id is not null) then
    raise exception 'user already linked to a tenant';
  end if;

  v_name:=nullif(trim(store_data->>'legal_name'),'');
  v_trade:=nullif(trim(store_data->>'trade_name'),'');
  if v_name is null or v_trade is null then raise exception 'legal_name and trade_name are required'; end if;

  if v_currency not in ('BRL','EUR','USD') then raise exception 'Moeda operacional inválida.'; end if;

  insert into public.tenants(legal_name,trade_name,cnpj,plan,operating_currency)
  values(v_name,v_trade,nullif(store_data->>'cnpj',''),'PRO',v_currency)
  returning id into v_tenant;

  insert into public.stores(
    tenant_id,legal_name,trade_name,cnpj,state_registration,phone,whatsapp,email,address,city,state,zip_code,
    instagram,opening_hours,receipt_footer
  ) values(
    v_tenant,v_name,v_trade,nullif(store_data->>'cnpj',''),nullif(store_data->>'state_registration',''),
    nullif(store_data->>'phone',''),nullif(store_data->>'whatsapp',''),nullif(store_data->>'email',''),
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
        v_partner,'ASSINATURA',v_trade,nullif(store_data->>'email',''),nullif(store_data->>'whatsapp',''),
        v_tenant,'CONVERTIDO','LINK',149.00,149.00,now(),'Conversão automática pelo link individual do vendedor.'
      );
    end if;
  end if;

  return jsonb_build_object('tenant_id',v_tenant,'store_id',v_store);
end
$$;

revoke execute on function public.bootstrap_adega(jsonb) from public,anon;
grant execute on function public.bootstrap_adega(jsonb) to authenticated;


create or replace function public.settle_customer_credit(
  p_customer_id uuid,
  p_amount numeric,
  p_payment_method text,
  p_operator_token text,
  p_cash_session_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path=public,private,auth
as $$
declare
  v_customer public.customers%rowtype;
  v_store uuid;
  v_tenant uuid;
  v_operator uuid;
  v_applied numeric;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  if p_amount<=0 then raise exception 'invalid amount'; end if;
  if p_payment_method not in ('DINHEIRO','PIX','DEBITO','CREDITO') then raise exception 'invalid payment method'; end if;

  select * into v_customer from public.customers where id=p_customer_id for update;
  if not found then raise exception 'customer not found'; end if;
  v_tenant:=v_customer.tenant_id;
  if p_payment_method='PIX' and exists (
    select 1 from public.tenants where id=v_tenant and operating_currency<>'BRL'
  ) then raise exception 'PIX só está disponível para operações em BRL.'; end if;
  v_store:=coalesce(v_customer.store_id,(select usa.store_id from public.user_store_access usa where usa.user_id=auth.uid() and usa.tenant_id=v_tenant and usa.active limit 1));
  if v_store is null or not private.has_store_access(v_store) then raise exception 'store access denied'; end if;

  v_operator:=private.require_operator_session(v_store,p_operator_token);
  if not private.operator_can(v_operator,'cash.operate') and not private.operator_can(v_operator,'cash.movement') then
    raise exception 'operator cannot receive customer credit';
  end if;

  v_applied:=least(p_amount,v_customer.credit_balance);
  if v_applied<=0 then raise exception 'customer has no outstanding balance'; end if;

  update public.customers
  set credit_balance=credit_balance-v_applied,updated_at=now()
  where id=p_customer_id;

  insert into public.financial_transactions(
    tenant_id,store_id,transaction_type,category,amount,description,source,created_by
  ) values(
    v_tenant,v_store,'RECEITA','Recebimento de Fiado',v_applied,
    'Recebimento de saldo do cliente '||v_customer.name,'MANUAL',auth.uid()
  );

  if p_payment_method='DINHEIRO' and p_cash_session_id is not null then
    update public.cash_sessions
    set total_cash_sales=total_cash_sales+v_applied,
        total_other_sales=total_other_sales+v_applied,
        expected_cash=expected_cash+v_applied
    where id=p_cash_session_id and store_id=v_store and status='ABERTO' and operator_ref=v_operator;
    if not found then raise exception 'open cash session required for cash receipt'; end if;
  end if;

  insert into public.audit_logs(tenant_id,store_id,user_id,action,entity,entity_id,metadata)
  values(v_tenant,v_store,auth.uid(),'CUSTOMER_CREDIT_SETTLED','customer',p_customer_id::text,
    jsonb_build_object('operator_id',v_operator,'amount',v_applied,'payment_method',p_payment_method));

  return jsonb_build_object('customer_id',p_customer_id,'applied',v_applied,'remaining',v_customer.credit_balance-v_applied);
end $$;

revoke all on function public.settle_customer_credit(uuid,numeric,text,text,uuid) from public,anon;
grant execute on function public.settle_customer_credit(uuid,numeric,text,text,uuid) to authenticated;
