-- Stable display identity and aggregates. Historical receipts and subscriptions remain intact.
CREATE OR REPLACE FUNCTION public.atr_saas_adega_snapshot(p_token text)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $bridge$
DECLARE
  month_start timestamptz := date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo';
  date_prefix text := to_char(now() AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-');
BEGIN
  IF p_token IS NULL OR length(p_token) <> 64 OR p_token !~ '^[a-f0-9]{64}$' OR NOT EXISTS (
    SELECT 1 FROM private.atr_saas_bridge_credential WHERE singleton AND
      token_digest = pg_catalog.sha256(pg_catalog.convert_to(p_token, 'UTF8'))
  ) THEN
    RAISE insufficient_privilege USING MESSAGE = 'Acesso não autorizado';
  END IF;

  RETURN (
    WITH current_subscriptions AS (
      -- One visible subscription per immutable Adega tenant. No records are changed.
      SELECT DISTINCT ON (s.tenant_id) s.*
      FROM public.billing_subscriptions s
      ORDER BY s.tenant_id,
        CASE s.status WHEN 'ACTIVE' THEN 0 WHEN 'PAST_DUE' THEN 1 WHEN 'SUSPENDED' THEN 2
             WHEN 'TRIALING' THEN 3 WHEN 'PENDING' THEN 4 WHEN 'ENDED' THEN 6
             WHEN 'CANCELLED' THEN 6 WHEN 'CANCELED' THEN 6 ELSE 5 END,
        s.current_period_start DESC NULLS LAST, s.updated_at DESC NULLS LAST,
        s.created_at DESC NULLS LAST, s.id DESC
    ), confirmed AS (
      SELECT DISTINCT ON (e.provider_payment_ref)
        e.provider_payment_ref, e.payload->'payment'->>'value' AS paid_value
      FROM public.billing_provider_events e
      JOIN public.billing_subscriptions s ON (s.id,s.tenant_id)=(e.subscription_id,e.tenant_id)
      WHERE e.provider='ASAAS' AND e.event_type='PAYMENT_RECEIVED'
        AND e.processing_status='PROCESSED' AND s.currency='BRL'
        AND e.provider_payment_ref IS NOT NULL
        AND e.provider_subscription_ref IS NOT NULL
        AND e.provider_subscription_ref=s.provider_subscription_ref
        AND e.payload->'payment'->>'creditDate' LIKE date_prefix || '%'
        AND e.payload->'payment'->>'creditDate' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        AND e.payload->'payment'->>'value' ~ '^[0-9]{1,12}([.][0-9]{1,2})?$'
        AND NOT EXISTS (
          SELECT 1 FROM public.billing_provider_events refund
          WHERE refund.provider=e.provider AND refund.provider_payment_ref=e.provider_payment_ref
            AND refund.event_type IN ('PAYMENT_REFUNDED','PAYMENT_PARTIALLY_REFUNDED','PAYMENT_CHARGEBACK_REQUESTED')
        )
      ORDER BY e.provider_payment_ref, e.created_at DESC, e.id DESC
    ), plan_totals AS (
      SELECT currency, sum(amount) amount
      FROM current_subscriptions
      WHERE status='ACTIVE' AND billing_cycle='MONTHLY'
      GROUP BY currency
    ), seller_counts AS (
      SELECT r.partner_id,count(*) AS total,
        count(*) FILTER (WHERE r.created_at>=month_start) AS month_count,
        count(*) FILTER (WHERE r.status='CONVERTIDO') AS converted,
        count(*) FILTER (WHERE r.status NOT IN ('CONVERTIDO','CANCELADO')) AS in_progress,
        count(*) FILTER (WHERE r.status='CANCELADO') AS cancelled,
        count(*) FILTER (WHERE r.customer_payment_status='CONFIRMADO') AS paid
      FROM public.platform_partner_referrals r GROUP BY r.partner_id
    )
    SELECT jsonb_build_object(
      'source','ADEGA_PRO',
      'checkedAt',now(),
      'subscriptions',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.due_at NULLS LAST, x.id) FROM (
        SELECT s.id, coalesce(nullif(t.trade_name,''), nullif(t.legal_name,''), 'Empresa sem nome') AS company,
          s.plan_code,s.status,s.billing_cycle,s.amount,s.currency,
          coalesce(s.next_due_at, s.current_period_end, s.trial_end) AS due_at
        FROM current_subscriptions s JOIN public.tenants t ON t.id=s.tenant_id
        ORDER BY due_at NULLS LAST,s.id LIMIT 200
      ) x),'[]'::jsonb),
      'subscriptionCount',(SELECT count(*) FROM current_subscriptions),
      'historicalSubscriptionCount',(SELECT count(*) FROM public.billing_subscriptions)-(SELECT count(*) FROM current_subscriptions),
      'activeCount',(SELECT count(*) FROM current_subscriptions WHERE status='ACTIVE'),
      'forecast',coalesce((SELECT jsonb_agg(to_jsonb(plan_totals) ORDER BY currency) FROM plan_totals),'[]'::jsonb),
      'received',jsonb_build_object('currency','BRL','count',(SELECT count(*) FROM confirmed),
        'amount',(SELECT sum(paid_value::numeric) FROM confirmed),
        'pendingLinks',(SELECT count(DISTINCT provider_payment_ref)
          FROM public.billing_provider_events
          WHERE provider='ASAAS' AND event_type='PAYMENT_RECEIVED' AND subscription_id IS NULL
            AND created_at>=month_start AND provider_subscription_ref IS NOT NULL)),
      'sellerCount',(SELECT count(*) FROM public.platform_sales_partners),
      'activeSellerCount',(SELECT count(*) FROM public.platform_sales_partners WHERE active AND registration_status='ATIVO'),
      'referralMonthCount',(SELECT count(*) FROM public.platform_partner_referrals WHERE created_at>=month_start),
      'referralConvertedCount',(SELECT count(*) FROM public.platform_partner_referrals WHERE status='CONVERTIDO'),
      'sellers',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.name,x.id) FROM (
        SELECT p.id,p.full_name AS name,p.active,p.registration_status,
          coalesce(c.total,0) AS referrals,coalesce(c.month_count,0) AS month_count,
          coalesce(c.converted,0) AS converted,coalesce(c.paid,0) AS paid,
          coalesce(c.in_progress,0) AS in_progress,coalesce(c.cancelled,0) AS cancelled
        FROM public.platform_sales_partners p LEFT JOIN seller_counts c ON c.partner_id=p.id
        ORDER BY p.full_name,p.id LIMIT 200
      ) x),'[]'::jsonb)
    )
  );
END
$bridge$;
