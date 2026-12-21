-- PosMul Housing-Pro: 태블릿 스터디 데스크 · 텔레메트리 누적 로그 · 어절 흔적 저장소
-- 가드레일: vertical_housing 스키마 전용 · 전 테이블 RLS ON · (select auth.uid()) = user_id 강제

CREATE SCHEMA IF NOT EXISTS vertical_housing;

-- 1. 문항 시도 누적 이벤트 로그 (Append-Only 풀이 블랙박스)
CREATE TABLE IF NOT EXISTS vertical_housing.study_attempt_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES vertical_housing.exam_questions(id) ON DELETE CASCADE,
  attempt_no INT NOT NULL DEFAULT 1 CHECK (attempt_no >= 1),
  mode TEXT NOT NULL DEFAULT 'AUTOPILOT'
    CHECK (mode IN ('AUTOPILOT', 'CHAPTER', 'WEAK_DRILL', 'SUBJECTIVE', 'MOCK')),
  selected_option INT NULL,
  subjective_input TEXT NULL,
  is_correct BOOLEAN NOT NULL,
  confidence TEXT NOT NULL DEFAULT 'SURE'
    CHECK (confidence IN ('SURE', 'UNSURE', 'GUESS')),
  diagnosis TEXT NOT NULL DEFAULT 'REAL_SKILL'
    CHECK (diagnosis IN ('REAL_SKILL', 'SLOW_CORRECT', 'DISGUISED_CORRECT', 'DANGEROUS_ILLUSION', 'UNLEARNED')),
  active_ms INT NOT NULL DEFAULT 0 CHECK (active_ms >= 0),
  first_pick_ms INT NULL CHECK (first_pick_ms IS NULL OR first_pick_ms >= 0),
  selection_changes INT NOT NULL DEFAULT 0 CHECK (selection_changes >= 0),
  selection_trace JSONB NOT NULL DEFAULT '[]'::jsonb,
  eliminated_options INT[] NOT NULL DEFAULT '{}',
  option_marks JSONB NOT NULL DEFAULT '{}'::jsonb,
  snapshot_highlights JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_study_attempt_events_user_recent
  ON vertical_housing.study_attempt_events (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_study_attempt_events_user_question
  ON vertical_housing.study_attempt_events (user_id, question_id, attempt_no DESC);

CREATE INDEX IF NOT EXISTS idx_study_attempt_events_user_diagnosis
  ON vertical_housing.study_attempt_events (user_id, diagnosis, created_at DESC);

-- 2. 문항별 영구 흔적 저장소 (어절 형광펜 · 회독별 레이어 · 취소선 · 포스트잇 메모 · SVG 벡터 낙서)
CREATE TABLE IF NOT EXISTS vertical_housing.study_question_traces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES vertical_housing.exam_questions(id) ON DELETE CASCADE,
  highlights JSONB NOT NULL DEFAULT '{}'::jsonb,
  round_layers JSONB NOT NULL DEFAULT '{}'::jsonb,
  eliminated_options INT[] NOT NULL DEFAULT '{}',
  sticky_note TEXT NULL CHECK (sticky_note IS NULL OR char_length(sticky_note) <= 500),
  svg_strokes JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, question_id)
);

CREATE INDEX IF NOT EXISTS idx_study_question_traces_user_updated
  ON vertical_housing.study_question_traces (user_id, updated_at DESC);

-- 3. 대표님 테스트베드 1초 현장 오류/개정법령 신고
CREATE TABLE IF NOT EXISTS vertical_housing.study_question_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES vertical_housing.exam_questions(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT 'LAW_AMENDED'
    CHECK (category IN ('LAW_AMENDED', 'TYPO_OR_ANSWER', 'UX_IDEA', 'OTHER')),
  note TEXT NOT NULL CHECK (char_length(trim(note)) BETWEEN 2 AND 500),
  status TEXT NOT NULL DEFAULT 'OPEN'
    CHECK (status IN ('OPEN', 'REVIEWED', 'RESOLVED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_study_question_feedback_user_recent
  ON vertical_housing.study_question_feedback (user_id, created_at DESC);

-- ============================================================================
-- RLS 활성화 & 보안 정책 (본인 데이터만 읽기/쓰기 허용)
-- ============================================================================
ALTER TABLE vertical_housing.study_attempt_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_housing.study_question_traces ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_housing.study_question_feedback ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS study_attempt_events_user_all ON vertical_housing.study_attempt_events;
CREATE POLICY study_attempt_events_user_all ON vertical_housing.study_attempt_events
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS study_question_traces_user_all ON vertical_housing.study_question_traces;
CREATE POLICY study_question_traces_user_all ON vertical_housing.study_question_traces
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS study_question_feedback_user_all ON vertical_housing.study_question_feedback;
CREATE POLICY study_question_feedback_user_all ON vertical_housing.study_question_feedback
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);
