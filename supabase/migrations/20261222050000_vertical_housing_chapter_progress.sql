-- PosMul Housing-Pro: 3단계 합격 코스 — 단원별 회독·마스터리·망각복습 영구 기록 테이블
-- 가드레일: vertical_housing 스키마 전용 · RLS ON · (select auth.uid()) = user_id 강제

CREATE SCHEMA IF NOT EXISTS vertical_housing;

CREATE TABLE IF NOT EXISTS vertical_housing.study_chapter_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  detail_code TEXT NOT NULL,
  exam_stage TEXT NOT NULL DEFAULT '2차',
  subject TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'NOT_STARTED'
    CHECK (status IN ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED_1R', 'MASTERED')),
  completed_rounds INT NOT NULL DEFAULT 0 CHECK (completed_rounds >= 0),
  solved_count INT NOT NULL DEFAULT 0 CHECK (solved_count >= 0),
  total_questions INT NOT NULL DEFAULT 0 CHECK (total_questions >= 0),
  real_skill_count INT NOT NULL DEFAULT 0 CHECK (real_skill_count >= 0),
  weak_count INT NOT NULL DEFAULT 0 CHECK (weak_count >= 0),
  raw_accuracy_pct INT NULL,
  true_skill_score INT NULL,
  first_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_studied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_completed_at TIMESTAMPTZ NULL,
  next_review_at TIMESTAMPTZ NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, detail_code)
);

CREATE INDEX IF NOT EXISTS idx_study_chapter_progress_user_stage
  ON vertical_housing.study_chapter_progress (user_id, exam_stage, status);

CREATE INDEX IF NOT EXISTS idx_study_chapter_progress_user_review
  ON vertical_housing.study_chapter_progress (user_id, next_review_at);

ALTER TABLE vertical_housing.study_chapter_progress ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS study_chapter_progress_user_all ON vertical_housing.study_chapter_progress;
CREATE POLICY study_chapter_progress_user_all ON vertical_housing.study_chapter_progress
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);
