-- Commission for future, fully paid R$ 349 implantations. Existing receipts and commissions are untouched.
ALTER TABLE public.platform_partner_receipts DROP CONSTRAINT platform_partner_receipts_plan_check;
ALTER TABLE public.platform_partner_receipts ADD CONSTRAINT platform_partner_receipts_plan_check
  CHECK (plan IN ('MONTHLY149','MONTHLY7490','CUSTOM990','CUSTOM495','CUSTOM800','CUSTOM349'));

CREATE OR REPLACE FUNCTION private.partner_commission_quote(p_plan text, p_received numeric)
 RETURNS numeric
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select case when p_plan='MONTHLY149' and p_received=149 then 49
 when p_plan='MONTHLY7490' and p_received=74.90 then 30
 when p_plan='CUSTOM990' and p_received=990 then 250
 when p_plan='CUSTOM349' and p_received=349 then 75
 when p_plan='CUSTOM495' and p_received=495 then 150
 when p_plan='CUSTOM800' and p_received=800 then 200 else 0 end::numeric;
$function$;
CREATE OR REPLACE FUNCTION public.confirm_platform_partner_receipt_v2(p_referral_id uuid, p_plan text, p_amount numeric, p_reference text, p_period text, p_paid_at timestamp with time zone DEFAULT now(), p_contract_date date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 r public.platform_partner_referrals%rowtype;
 seller public.platform_sales_partners%rowtype;
 client text; earning text; total numeric; target numeric; commission numeric;
 commission_id uuid; receipt public.platform_partner_receipts%rowtype;
 payout_status text; payout_due date; kind text;
begin
 if auth.uid() is null or not private.is_super_admin() then raise exception 'forbidden'; end if;
 if p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2) or p_paid_at is null or p_paid_at>now()+interval '5 minutes' then raise exception 'Recebimento inválido'; end if;
 if p_reference is null or length(trim(p_reference))<3 or length(trim(p_reference))>180 then raise exception 'Informe referência única do comprovante (3 a 180 caracteres)'; end if;
 if p_period is null or p_period!~'^[0-9]{4}-(0[1-9]|1[0-2])$' then raise exception 'Informe competência AAAA-MM'; end if;
 select * into r from public.platform_partner_referrals where id=p_referral_id for update;
 if r.id is null then raise exception 'Indicação não encontrada'; end if;
 if r.status='CANCELADO' or r.customer_payment_status='ESTORNADO' then raise exception 'Indicação cancelada ou estornada exige revisão administrativa'; end if;
 select * into seller from public.platform_sales_partners where id=r.partner_id and active=true for update;
 if seller.id is null or not seller.email_verified or not seller.phone_verified then raise exception 'Vendedor deve estar ativo e validado'; end if;
 if p_plan not in ('MONTHLY149','MONTHLY7490','CUSTOM990','CUSTOM495','CUSTOM800','CUSTOM349') or p_plan is null then raise exception 'Modalidade inválida'; end if;
 kind:=case when p_plan like 'MONTHLY%' then 'ASSINATURA' else 'PERSONALIZADO' end;
 if kind='PERSONALIZADO' and r.referral_type<>'PERSONALIZADO' then raise exception 'Indicação não é de implantação personalizada'; end if;
 if p_plan in ('MONTHLY7490','CUSTOM495') and (p_contract_date is null or p_contract_date<date '2026-10-08' or p_contract_date>date '2027-01-01') then raise exception 'Valide contratação promocional e limite de 15 clientes no prazo da campanha'; end if;
 -- Stable client identity shared across referrals; no cross-seller duplicate acquisition.
 client:=coalesce((select client_key from public.platform_partner_receipts where referral_id=r.id order by created_at limit 1),'tenant:'||r.tenant_id::text,'email:'||nullif(lower(trim(r.lead_email)),''),'phone:'||nullif(regexp_replace(r.lead_phone,'[^0-9]','','g'),''));
 if client is null then raise exception 'Vincule empresa, e-mail ou telefone do cliente antes do recebimento'; end if;
 earning:=client||':'||kind||':'||case when kind='ASSINATURA' then p_period else 'UNICA' end;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(earning,0));
 -- Repeated transport of the same payment is idempotent; different payment data is rejected.
 select * into receipt from public.platform_partner_receipts where reference=lower(trim(p_reference));
 if receipt.id is not null then
  if receipt.referral_id<>r.id or receipt.plan<>p_plan or receipt.amount<>p_amount or receipt.period<>p_period then raise exception 'Comprovante já vinculado a outro recebimento'; end if;
  select id into commission_id from public.platform_partner_commissions where earning_key=receipt.earning_key;
  return jsonb_build_object('commission_id',commission_id,'received_total',(select sum(amount) from public.platform_partner_receipts where earning_key=receipt.earning_key),'replayed',true);
 end if;
 if exists(select 1 from public.platform_partner_commissions where earning_key=earning) then raise exception 'Comissão já registrada para cliente e competência/implantação'; end if;
 -- Legacy one-time setup prevents a second acquisition commission without rewriting it.
 if kind='PERSONALIZADO' and exists(select 1 from public.platform_partner_commissions c join public.platform_partner_referrals old on old.id=c.referral_id where c.commission_type='PERSONALIZADO' and (old.id=r.id or (r.tenant_id is not null and old.tenant_id=r.tenant_id) or (nullif(lower(trim(r.lead_email)),'') is not null and lower(trim(old.lead_email))=lower(trim(r.lead_email))))) then raise exception 'Implantação já possui comissão histórica'; end if;
 if kind='ASSINATURA' and exists(select 1 from public.platform_partner_commissions c join public.platform_partner_referrals old on old.id=c.referral_id where c.commission_type='ASSINATURA' and c.closing_period=p_period and (old.id=r.id or (r.tenant_id is not null and old.tenant_id=r.tenant_id) or (nullif(lower(trim(r.lead_email)),'') is not null and lower(trim(old.lead_email))=lower(trim(r.lead_email))))) then raise exception 'Competência já possui comissão histórica'; end if;
 if exists(select 1 from public.platform_partner_receipts where earning_key=earning and (plan<>p_plan or partner_id<>r.partner_id)) then raise exception 'Modalidade/vendedor diverge do recebimento já registrado'; end if;
 target:=case p_plan when 'MONTHLY149' then 149 when 'MONTHLY7490' then 74.9 when 'CUSTOM990' then 990 when 'CUSTOM495' then 495 when 'CUSTOM349' then 349 when 'CUSTOM800' then 800 end;
 if p_plan='CUSTOM800' and p_amount<>400 then raise exception 'Personalizado de R$ 800 exige duas parcelas de R$ 400'; end if;
 if p_plan<>'CUSTOM800' and p_amount<>target then raise exception 'Valor não corresponde à modalidade; não gera comissão automática'; end if;
 select coalesce(sum(amount),0)+p_amount into total from public.platform_partner_receipts where earning_key=earning;
 if total>target then raise exception 'Recebimento supera valor contratado'; end if;
 insert into public.platform_partner_receipts(referral_id,partner_id,client_key,earning_key,plan,amount,reference,period,paid_at,validated_by,contract_date,policy_version)
 values(r.id,r.partner_id,client,earning,p_plan,p_amount,lower(trim(p_reference)),p_period,p_paid_at,auth.uid(),p_contract_date,case when p_plan='CUSTOM349' then '2026.12.08-r9' else '2026.10.08-r8' end);
 update public.platform_partner_referrals set customer_payment_status='CONFIRMADO',first_payment_at=coalesce(first_payment_at,p_paid_at),first_payment_amount=coalesce(first_payment_amount,p_amount),payment_validated_by=auth.uid(),payment_validated_at=now(),status='CONVERTIDO',converted_at=coalesce(converted_at,p_paid_at),converted_value=case when kind=r.referral_type then target else converted_value end,updated_at=now() where id=r.id;
 commission:=private.partner_commission_quote(p_plan,total);
 if commission=0 then return jsonb_build_object('commission_id',null,'received_total',total); end if;
 payout_status:=case when seller.payout_mode='IMEDIATO' then 'LIBERADA' else 'AGENDADA' end;
 payout_due:=case when seller.payout_mode='IMEDIATO' then (now() at time zone 'America/Sao_Paulo')::date else (date_trunc('month',p_paid_at at time zone 'America/Sao_Paulo')+interval '1 month')::date+(least(seller.monthly_payout_day,28)-1) end;
 insert into public.platform_partner_commissions(partner_id,referral_id,tenant_id,commission_type,base_amount,commission_mode,commission_value,amount_due,status,due_at,client_paid_at,eligible_at,payout_mode,closing_period,released_at,approved_by,notes,earning_key,policy_version)
 values(r.partner_id,r.id,r.tenant_id,kind,target,'FIXO',commission,commission,payout_status,payout_due,p_paid_at,now(),seller.payout_mode,p_period,case when payout_status='LIBERADA' then now() else null end,auth.uid(),p_plan||' — recebimento confirmado; política '||(case when p_plan='CUSTOM349' then '2026.12.08-r9' else '2026.10.08-r8' end),earning,case when p_plan='CUSTOM349' then '2026.12.08-r9' else '2026.10.08-r8' end) returning id into commission_id;
 return jsonb_build_object('commission_id',commission_id,'received_total',total);
end $function$;

INSERT INTO public.platform_partner_policies(version,title,content,active,effective_at)
SELECT '2026.12.08-r9', 'Comissões de vendedores: nova implantação de R$ 349',
  jsonb_set(content, '{rules}',
    jsonb_build_array(
      'Implantação personalizada de R$ 349: comissão única de R$ 75 por cliente indicado, após confirmação do pagamento integral. Pagamento parcial não libera comissão.',
      'Os seis meses sem mensalidade não geram comissão. Não há comissão antecipada sobre a continuidade opcional de seis meses a R$ 74,50/mês. Essa modalidade não tem comissão automática de renovação.',
      'Os valores e prazos de implantação das versões anteriores são históricos e valem somente para contratações elegíveis sob aquelas regras.'
    ) || coalesce(content->'rules', '[]'::jsonb)
  ) || jsonb_build_object('current_personalization', jsonb_build_object('price',349,'commission',75,'recurrence','UNICA_POR_CLIENTE')),
  true, now()
FROM public.platform_partner_policies
WHERE version='2026.10.08-r8';
DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.platform_partner_policies WHERE version='2026.12.08-r9' AND active) THEN
    RAISE EXCEPTION 'New seller policy was not published';
  END IF;
END
$policy$;
UPDATE public.platform_partner_policies SET active=false WHERE version='2026.10.08-r8';
