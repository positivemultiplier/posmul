-- 1. 예측 게임 이슈별 맞춤 현실 에디토리얼 배경용 공개 Storage 버킷 생성
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'prediction-backdrops',
  'prediction-backdrops',
  true,
  5242880,
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 공개 읽기 전용 정책 (쓰기/삭제는 service_role 전용)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'Public read access for prediction backdrops'
  ) THEN
    CREATE POLICY "Public read access for prediction backdrops"
      ON storage.objects
      FOR SELECT
      USING (bucket_id = 'prediction-backdrops');
  END IF;
END $$;

-- 2. 이미지 권리신고(초상권/저작권 등) 및 즉시 자동교체(Notice & Takedown) 이력 테이블
CREATE TABLE IF NOT EXISTS prediction.image_takedown_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL REFERENCES prediction.prediction_games(game_id) ON DELETE CASCADE,
  reporter_user_id uuid NULL,
  reporter_contact text NOT NULL,
  reason_type text NOT NULL CHECK (
    reason_type IN ('PORTRAIT_RIGHTS', 'COPYRIGHT', 'TRADEMARK', 'INAPPROPRIATE', 'OTHER')
  ),
  reason_detail text NOT NULL,
  previous_image_url text NULL,
  previous_storage_path text NULL,
  status text NOT NULL DEFAULT 'AUTO_REPLACED' CHECK (
    status IN ('PENDING', 'AUTO_REPLACED', 'RESOLVED', 'REJECTED')
  ),
  resolved_at timestamptz NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_image_takedown_requests_game_id
  ON prediction.image_takedown_requests (game_id, created_at DESC);

ALTER TABLE prediction.image_takedown_requests ENABLE ROW LEVEL SECURITY;

-- 본인 접수 이력만 조회 허용 (쓰기/임시조치는 서버 API service_role 전용)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'prediction'
      AND tablename = 'image_takedown_requests'
      AND policyname = 'Users can view own image takedown requests'
  ) THEN
    CREATE POLICY "Users can view own image takedown requests"
      ON prediction.image_takedown_requests
      FOR SELECT
      TO authenticated
      USING ((select auth.uid()) = reporter_user_id);
  END IF;
END $$;
