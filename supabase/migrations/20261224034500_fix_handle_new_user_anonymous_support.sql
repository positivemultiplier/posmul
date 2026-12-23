-- 익명 게스트(Supabase signInAnonymously) 계정 생성 시 email = NULL로 인해
-- "user".profiles.username NOT NULL 제약 위반("Database error creating anonymous user")이 발생하는 문제 수정
-- 또한 익명 게스트에게는 PMP 가입 환영 보너스(+1,000 PMP)를 지급하지 않아 경제 악용을 원천 차단

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'economy', 'user'
AS $function$
DECLARE
  v_is_anon BOOLEAN := COALESCE(NEW.is_anonymous, FALSE);
  v_fallback_name TEXT := 'guest_' || SUBSTRING(REPLACE(NEW.id::text, '-', ''), 1, 10);
  v_username TEXT := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'username'), ''),
    NULLIF(SPLIT_PART(COALESCE(NEW.email, ''), '@', 1), ''),
    v_fallback_name
  );
  v_display_name TEXT := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'display_name'), ''),
    NULLIF(SPLIT_PART(COALESCE(NEW.email, ''), '@', 1), ''),
    '익명군주_' || SUBSTRING(REPLACE(NEW.id::text, '-', ''), 1, 6)
  );
BEGIN
  IF NOT v_is_anon THEN
    INSERT INTO economy.pmp_pmc_accounts (user_id, pmp_balance, pmc_balance)
    VALUES (NEW.id, 1000, 0)
    ON CONFLICT (user_id) DO NOTHING;

    INSERT INTO economy.pmp_pmc_transactions (
      transaction_id, user_id, transaction_type, pmp_amount,
      description, timestamp, created_at, metadata
    ) VALUES (
      gen_random_uuid(),
      NEW.id,
      'PMP_EARN',
      1000,
      '신규 가입 환영 보너스 (+1,000 PMP)',
      NOW(),
      NOW(),
      jsonb_build_object('source', 'signup_bonus')
    );
  END IF;

  INSERT INTO "user".profiles (
    id,
    username,
    display_name,
    email_verified,
    account_status,
    created_at,
    updated_at
  )
  VALUES (
    NEW.id,
    v_username,
    v_display_name,
    NEW.email_confirmed_at IS NOT NULL,
    'active',
    NOW(),
    NOW()
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
