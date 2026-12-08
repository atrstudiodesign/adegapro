-- Apply only to future referral estimates. Payments, commissions, and existing rows do not change.
DO $migration$
DECLARE
  definition text := pg_catalog.pg_get_functiondef('public.save_my_partner_referral(jsonb)'::regprocedure);
  old_price constant text := 'then 990 else 149 end';
BEGIN
  IF pg_catalog.strpos(definition, old_price) = 0
      OR pg_catalog.length(definition) - pg_catalog.length(pg_catalog.replace(definition, old_price, '')) <> pg_catalog.length(old_price) THEN
    RAISE EXCEPTION 'Unexpected seller referral definition; no change applied';
  END IF;
  EXECUTE pg_catalog.replace(definition, old_price, 'then 349 else 149 end');
END
$migration$;
