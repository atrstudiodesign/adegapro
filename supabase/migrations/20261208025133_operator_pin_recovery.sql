-- Recovery changes only an operator credential. The account password and billing are untouched.
create table private.operator_pin_recoveries (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  operator_id uuid not null references public.operators(id) on delete cascade,
  email text not null,
  code_hash text,
  grant_hash text,
  attempts smallint not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '15 minutes'),
  closed_at timestamptz
);
alter table private.operator_pin_recoveries enable row level security;
revoke all on private.operator_pin_recoveries from public, anon, authenticated;
create index operator_pin_recovery_by_user on private.operator_pin_recoveries(user_id, created_at desc);
create index operator_pin_recovery_by_expiry on private.operator_pin_recoveries(expires_at);

create function private.operator_pin_recovery(
  p_user uuid, p_email text, p_action text, p_id uuid,
  p_code text default null, p_grant text default null, p_new_pin text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r private.operator_pin_recoveries%rowtype;
  operator_row public.operators%rowtype;
  operator_id_for_request uuid;
  recovery_id uuid;
  confirmed_email text;
  denied constant jsonb := '{"status":"denied"}'::jsonb;
begin
  if p_user is null or p_action is null or p_action not in ('start','verify','finish') then return denied; end if;
  -- Serialize all recovery requests for an account, including concurrent starts.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('operator-pin:' || p_user::text, 0));
  select u.email into confirmed_email from auth.users u
    where u.id = p_user and u.email_confirmed_at is not null and u.email = p_email
    and coalesce(u.banned_until, '-infinity'::timestamptz) <= now();
  if confirmed_email is null then return denied; end if;

  if p_action = 'start' then
    operator_id_for_request := p_id;
  else
    select * into r from private.operator_pin_recoveries pr where pr.id = p_id
      and pr.user_id = p_user and pr.email = confirmed_email and pr.closed_at is null
      and pr.expires_at > now() for update;
    if not found then return denied; end if;
    operator_id_for_request := r.operator_id;
  end if;

  select o.* into operator_row
    from public.operators o
    join public.stores s on s.id = o.store_id and s.tenant_id = o.tenant_id and s.active
    join public.tenants t on t.id = o.tenant_id and t.active
    join public.profiles p on p.user_id = p_user and p.tenant_id = o.tenant_id and p.active and p.role = 'ADMINISTRADOR'
    join public.user_store_access a on a.user_id = p_user and a.store_id = o.store_id and a.tenant_id = o.tenant_id and a.active
    where o.id = operator_id_for_request and o.active for update of o;
  if not found then return denied; end if;

  if p_action = 'start' then
    if p_code is null or p_code !~ '^[0-9]{8}$' then return denied; end if;
    if exists (select from private.operator_pin_recoveries pr where pr.user_id = p_user and pr.created_at > now() - interval '1 minute')
       or (select count(*) from private.operator_pin_recoveries pr where pr.user_id = p_user and pr.created_at > now() - interval '1 hour') >= 5
    then return '{"status":"limited"}'::jsonb; end if;
    delete from private.operator_pin_recoveries where expires_at < now() - interval '1 day';
    update private.operator_pin_recoveries pr set closed_at = now(), code_hash = null, grant_hash = null
      where pr.user_id = p_user and pr.closed_at is null;
    insert into private.operator_pin_recoveries(user_id, operator_id, email, code_hash)
      values (p_user, operator_row.id, confirmed_email, extensions.crypt(p_code, extensions.gen_salt('bf', 10)))
      returning id into recovery_id;
    return jsonb_build_object('status', 'ok', 'id', recovery_id);
  end if;

  if p_action = 'verify' then
    if r.grant_hash is not null or r.code_hash is null or r.attempts >= 5 or p_code is null or p_code !~ '^[0-9]{8}$'
      or p_grant is null or p_grant !~ '^[a-f0-9]{64}$' then return denied; end if;
    if extensions.crypt(p_code, r.code_hash) <> r.code_hash then
      update private.operator_pin_recoveries set attempts = attempts + 1,
        closed_at = case when attempts >= 4 then now() else null end,
        code_hash = case when attempts >= 4 then null else code_hash end
        where id = r.id;
      return denied;
    end if;
    update private.operator_pin_recoveries set grant_hash = encode(extensions.digest(p_grant, 'sha256'), 'hex'),
      expires_at = least(expires_at, now() + interval '5 minutes') where id = r.id;
    return '{"status":"ok"}'::jsonb;
  end if;

  if r.grant_hash is null or p_grant is null or p_grant !~ '^[a-f0-9]{64}$'
    or encode(extensions.digest(p_grant, 'sha256'), 'hex') <> r.grant_hash
    or p_new_pin is null or p_new_pin !~ '^[0-9]{4,8}$' then return denied; end if;
  if extensions.crypt(p_new_pin, r.code_hash) = r.code_hash
    or extensions.crypt(p_new_pin, operator_row.pin_hash) = operator_row.pin_hash then
    return '{"status":"new_pin_required"}'::jsonb;
  end if;
  update public.operators set pin_hash = extensions.crypt(p_new_pin, extensions.gen_salt('bf', 12)),
    failed_attempts = 0, locked_until = null, updated_at = now() where id = operator_row.id;
  update public.operator_sessions set revoked_at = now()
    where operator_id = operator_row.id and store_id = operator_row.store_id and revoked_at is null;
  update private.operator_pin_recoveries set closed_at = now(), grant_hash = null, code_hash = null where id = r.id;
  insert into public.audit_logs(tenant_id, store_id, user_id, action, entity, entity_id, metadata)
    values (operator_row.tenant_id, operator_row.store_id, p_user, 'OPERATOR_PIN_RECOVERED', 'operators', operator_row.id::text, '{}'::jsonb);
  return '{"status":"ok"}'::jsonb;
end
$$;
revoke all on function private.operator_pin_recovery(uuid,text,text,uuid,text,text,text) from public, anon, authenticated;
grant usage on schema private to service_role;
grant execute on function private.operator_pin_recovery(uuid,text,text,uuid,text,text,text) to service_role;

create function public.operator_pin_recovery(
  p_user uuid, p_email text, p_action text, p_id uuid,
  p_code text default null, p_grant text default null, p_new_pin text default null
) returns jsonb language sql security invoker set search_path = '' as $$
  select private.operator_pin_recovery(p_user,p_email,p_action,p_id,p_code,p_grant,p_new_pin)
$$;
revoke all on function public.operator_pin_recovery(uuid,text,text,uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.operator_pin_recovery(uuid,text,text,uuid,text,text,text) to service_role;
