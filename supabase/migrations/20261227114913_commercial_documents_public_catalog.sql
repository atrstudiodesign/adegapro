-- Commercial drafts and explicit catalog publications; no sale/payment/stock writes.
-- Private tables are inaccessible through PostgREST. Public RPCs are deliberately
-- narrow, with pinned search_path, tenant/store membership and operator-session gates.
create table private.commercial_drafts (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null,
 store_id uuid not null,
 operator_id uuid not null references public.operators(id) on delete restrict,
 kind text not null check(kind in ('QUOTE','ORDER')),
 status text not null default 'DRAFT' check(status in ('DRAFT','CONFIRMED','CANCELLED')),
 request_id uuid not null,
 input jsonb not null,
 reference text not null default '' check(length(reference)<=100),
 store_name text not null,
 currency text not null check(currency in ('BRL','EUR','USD')),
 items jsonb not null check(jsonb_typeof(items)='array' and jsonb_array_length(items) between 1 and 100),
 total numeric(18,2) not null check(total>=0),
 source_quote_id uuid unique references private.commercial_drafts(id) on delete restrict,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(store_id,request_id),
 foreign key(tenant_id,store_id) references public.stores(tenant_id,id) on delete restrict
);
alter table private.commercial_drafts enable row level security;
revoke all on private.commercial_drafts from public,anon,authenticated;
create index commercial_drafts_store_history on private.commercial_drafts(tenant_id,store_id,created_at desc);

create table private.shared_catalogs (
 token uuid primary key default gen_random_uuid(),
 tenant_id uuid not null,
 store_id uuid not null,
 operator_id uuid not null references public.operators(id) on delete restrict,
 request_id uuid not null,
 selection jsonb not null,
 store_name text not null,
 currency text not null check(currency in ('BRL','EUR','USD')),
 items jsonb not null check(jsonb_typeof(items)='array' and jsonb_array_length(items) between 1 and 100),
 consented_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '30 days',
 revoked_at timestamptz,
 unique(store_id,request_id),
 foreign key(tenant_id,store_id) references public.stores(tenant_id,id) on delete restrict
);
alter table private.shared_catalogs enable row level security;
revoke all on private.shared_catalogs from public,anon,authenticated;
create index shared_catalogs_store_history on private.shared_catalogs(tenant_id,store_id,consented_at desc);

create function private.commercial_context(p_store uuid,p_operator_token text,p_permission text)
returns table(tenant uuid,oper uuid,label text,currency text)
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'authentication required'; end if;
 if p_permission not in ('sales.create','products.edit') then raise exception 'invalid permission';end if;
 select s.tenant_id,coalesce(nullif(s.trade_name,''),s.legal_name),t.operating_currency into tenant,label,currency
 from public.user_store_access a join public.stores s on s.id=a.store_id and s.tenant_id=a.tenant_id and s.active
 join public.tenants t on t.id=s.tenant_id and t.active
 join public.profiles p on p.user_id=a.user_id and p.tenant_id=a.tenant_id and p.active
 where a.user_id=auth.uid() and a.store_id=p_store and a.active;
 if tenant is null or not private.has_store_access(p_store) or not private.direct_trial_allows_operations(tenant)
    or not private.has_feature(tenant,p_permission,'USE') then raise exception 'commercial access denied';end if;
 oper:=private.require_operator_session(p_store,p_operator_token);
 if not exists(select 1 from public.operators o where o.id=oper and o.tenant_id=tenant and o.store_id=p_store and o.active)
    or not private.operator_can(oper,p_permission) then raise exception 'operator permission denied';end if;
 return next;
end $$;
revoke all on function private.commercial_context(uuid,text,text) from public,anon,authenticated;

create function private.commercial_draft_payload(d private.commercial_drafts)
returns jsonb language sql stable set search_path='' as $$
select jsonb_build_object('id',d.id,'kind',d.kind,'status',d.status,'reference',d.reference,'store_name',d.store_name,
'currency',d.currency,'items',d.items,'total',d.total,'created_at',d.created_at,'updated_at',d.updated_at,'source_quote_id',d.source_quote_id)
$$;
revoke all on function private.commercial_draft_payload(private.commercial_drafts) from public,anon,authenticated;

create function public.commercial_drafts_api(p_store uuid,p_operator_token text,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c record; d private.commercial_drafts; source_d private.commercial_drafts;
 item jsonb; p public.products; pid uuid; q numeric; amount numeric; total_amount numeric:=0;
 lines jsonb:='[]'::jsonb; seen uuid[]:='{}'; request uuid; ref text; typ text;
begin
 select * into strict c from private.commercial_context(p_store,p_operator_token,'sales.create');
 if jsonb_typeof(p_payload) is distinct from 'object' or pg_column_size(p_payload)>65536 then raise exception 'invalid draft payload';end if;
 if p_action='LIST' then
  return coalesce((select jsonb_agg(private.commercial_draft_payload(x) order by x.created_at desc) from
   (select * from private.commercial_drafts where tenant_id=c.tenant and store_id=p_store order by created_at desc limit 100) x),'[]'::jsonb);
 elsif p_action='CREATE' then
  request:=(p_payload->>'request_id')::uuid; typ:=p_payload->>'kind';ref:=trim(coalesce(p_payload->>'reference',''));
  if request is null or typ not in ('QUOTE','ORDER') or length(ref)>100 or jsonb_typeof(p_payload->'items') is distinct from 'array' then raise exception 'invalid draft';end if;
  if jsonb_array_length(p_payload->'items') not between 1 and 100 then raise exception 'invalid item count';end if;
  perform pg_advisory_xact_lock(hashtextextended(p_store::text||':'||request::text,0));
  select * into d from private.commercial_drafts where tenant_id=c.tenant and store_id=p_store and request_id=request;
  if found then
   if d.input is distinct from p_payload then raise exception 'request key reused with other data';end if;
   return private.commercial_draft_payload(d);
  end if;
  for item in select value from jsonb_array_elements(p_payload->'items') loop
   if jsonb_typeof(item) is distinct from 'object' or not (item ? 'product_id' and item ? 'quantity') then raise exception 'invalid item';end if;
   pid:=(item->>'product_id')::uuid;
   if coalesce(item->>'quantity','') !~ '^([0-9]{1,5})(\.[0-9]{1,3})?$' then raise exception 'invalid quantity';end if;
   q:=(item->>'quantity')::numeric;
   if pid is null or pid=any(seen) or q<=0 or q>10000 then raise exception 'invalid item quantity or duplicate';end if;
   select * into p from public.products where id=pid and tenant_id=c.tenant and status='ACTIVE' and sale_price>=0 and length(trim(name))>0;
   if not found then raise exception 'product is not available in tenant';end if;
   amount:=round(p.sale_price*q,2);total_amount:=total_amount+amount;seen:=array_append(seen,pid);
   if total_amount>99999999999999.99 then raise exception 'invalid draft total';end if;
   lines:=lines||jsonb_build_array(jsonb_build_object('product_id',pid,'name',p.name,'unit',p.unit,'sku',p.sku,'quantity',q,'unit_price',p.sale_price,'subtotal',amount));
  end loop;
  insert into private.commercial_drafts(tenant_id,store_id,operator_id,kind,request_id,input,reference,store_name,currency,items,total)
  values(c.tenant,p_store,c.oper,typ,request,p_payload,ref,c.label,c.currency,lines,total_amount) returning * into d;
  return private.commercial_draft_payload(d);
 elsif p_action in ('CONFIRM','CANCEL','CONVERT') then
  select * into d from private.commercial_drafts where tenant_id=c.tenant and store_id=p_store and id=(p_payload->>'id')::uuid for update;
  if not found then raise exception 'draft not available';end if;
  if p_action='CONVERT' then
   if d.kind<>'QUOTE' or d.status<>'CONFIRMED' then raise exception 'only confirmed quotes may become orders';end if;
   select * into source_d from private.commercial_drafts where tenant_id=c.tenant and store_id=p_store and source_quote_id=d.id;
   if found then return private.commercial_draft_payload(source_d);end if;
   insert into private.commercial_drafts(tenant_id,store_id,operator_id,kind,request_id,input,reference,store_name,currency,items,total,source_quote_id)
   values(c.tenant,p_store,c.oper,'ORDER',gen_random_uuid(),'{}'::jsonb,d.reference,d.store_name,d.currency,d.items,d.total,d.id) returning * into source_d;
   return private.commercial_draft_payload(source_d);
  elsif p_action='CONFIRM' then
   if d.status='CONFIRMED' then return private.commercial_draft_payload(d);end if;
   if d.status<>'DRAFT' then raise exception 'draft state not allowed';end if;
   update private.commercial_drafts set status='CONFIRMED',updated_at=now() where id=d.id returning * into d;
  else
   if d.status='CANCELLED' then return private.commercial_draft_payload(d);end if;
   if exists(select 1 from private.commercial_drafts where source_quote_id=d.id and status<>'CANCELLED') then raise exception 'cancel the derived order first';end if;
   update private.commercial_drafts set status='CANCELLED',updated_at=now() where id=d.id returning * into d;
  end if;
  return private.commercial_draft_payload(d);
 end if;
 raise exception 'invalid commercial action';
end $$;
revoke all on function public.commercial_drafts_api(uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.commercial_drafts_api(uuid,text,text,jsonb) to authenticated;

create function public.shared_catalogs_api(p_store uuid,p_operator_token text,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c record; s private.shared_catalogs; p public.products; pid uuid; item text; request uuid;
 lines jsonb:='[]'::jsonb; seen uuid[]:='{}';
begin
 select * into strict c from private.commercial_context(p_store,p_operator_token,'products.edit');
 if jsonb_typeof(p_payload) is distinct from 'object' or pg_column_size(p_payload)>32768 then raise exception 'invalid catalog payload';end if;
 if p_action='LIST' then
  return coalesce((select jsonb_agg(jsonb_build_object('token',x.token,'count',jsonb_array_length(x.items),'published_at',x.consented_at,'expires_at',x.expires_at,'revoked_at',x.revoked_at) order by x.consented_at desc) from
   (select * from private.shared_catalogs where tenant_id=c.tenant and store_id=p_store order by consented_at desc limit 100) x),'[]'::jsonb);
 elsif p_action='PUBLISH' then
  if p_payload->'consent' is distinct from 'true'::jsonb then raise exception 'explicit consent required';end if;
  request:=(p_payload->>'request_id')::uuid;
  if request is null or jsonb_typeof(p_payload->'product_ids') is distinct from 'array' then raise exception 'invalid selection';end if;
  if jsonb_array_length(p_payload->'product_ids') not between 1 and 100 then raise exception 'invalid item count';end if;
  perform pg_advisory_xact_lock(hashtextextended('shared-catalog:'||p_store::text,0));
  select * into s from private.shared_catalogs where tenant_id=c.tenant and store_id=p_store and request_id=request;
  if found then
   if s.selection is distinct from p_payload->'product_ids' then raise exception 'request key reused with other data';end if;
  else
   if (select count(*) from private.shared_catalogs where tenant_id=c.tenant and store_id=p_store and revoked_at is null and expires_at>now())>=10 then raise exception 'limit of ten active links';end if;
   for item in select value from jsonb_array_elements_text(p_payload->'product_ids') loop
    pid:=item::uuid;
    if pid is null or pid=any(seen) then raise exception 'duplicate product';end if;
    select * into p from public.products where id=pid and tenant_id=c.tenant and status='ACTIVE' and sale_price>=0 and length(trim(name))>0;
    if not found then raise exception 'product is not available in tenant';end if;
    seen:=array_append(seen,pid);
    -- ONLY these retail display fields are shared; no IDs, URLs, costs, stock or customer details.
    lines:=lines||jsonb_build_array(jsonb_build_object('name',p.name,'unit',p.unit,'brand',p.brand,'package_size',p.package_size,'sale_price',p.sale_price));
   end loop;
   insert into private.shared_catalogs(tenant_id,store_id,operator_id,request_id,selection,store_name,currency,items)
   values(c.tenant,p_store,c.oper,request,p_payload->'product_ids',c.label,c.currency,lines) returning * into s;
  end if;
 elsif p_action='REVOKE' then
  select * into s from private.shared_catalogs where tenant_id=c.tenant and store_id=p_store and token=(p_payload->>'token')::uuid for update;
  if not found then raise exception 'catalog unavailable';end if;
  if s.revoked_at is null then update private.shared_catalogs set revoked_at=now() where token=s.token returning * into s;end if;
 else raise exception 'invalid catalog action';
 end if;
 return jsonb_build_object('token',s.token,'count',jsonb_array_length(s.items),'published_at',s.consented_at,'expires_at',s.expires_at,'revoked_at',s.revoked_at);
end $$;
revoke all on function public.shared_catalogs_api(uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.shared_catalogs_api(uuid,text,text,jsonb) to authenticated;

-- Capability URL only; UUID token is in URL fragment, never in public path.
-- Revoke/expiry/tenant disable are enforced server-side, no public enumeration.
create function public.get_shared_catalog(p_token uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('store_name',c.store_name,'currency',c.currency,'published_at',c.consented_at,
 'expires_at',c.expires_at,'items',c.items)
 from private.shared_catalogs c
 join public.stores s on s.tenant_id=c.tenant_id and s.id=c.store_id and s.active
 join public.tenants t on t.id=c.tenant_id and t.active
 where c.token=p_token and c.revoked_at is null and c.expires_at>now()
 and private.direct_trial_allows_operations(c.tenant_id)
 and private.license_allows_feature(c.tenant_id,'products.edit');
$$;
revoke all on function public.get_shared_catalog(uuid) from public,anon,authenticated;
grant execute on function public.get_shared_catalog(uuid) to anon,authenticated;
