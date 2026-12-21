-- PosMul Housing-Pro: 풀이+복기 2구간 종합 학습시간 & 방치시간 상한 캡 컬럼 추가
-- 가드레일: vertical_housing 스키마 전용 · 기존 행 무중단 DEFAULT 0 유지

ALTER TABLE vertical_housing.study_attempt_events
  ADD COLUMN IF NOT EXISTS review_ms INT NOT NULL DEFAULT 0
    CHECK (review_ms >= 0 AND review_ms <= 600000),
  ADD COLUMN IF NOT EXISTS is_time_capped BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE vertical_housing.study_chapter_progress
  ADD COLUMN IF NOT EXISTS total_solve_ms BIGINT NOT NULL DEFAULT 0
    CHECK (total_solve_ms >= 0),
  ADD COLUMN IF NOT EXISTS total_review_ms BIGINT NOT NULL DEFAULT 0
    CHECK (total_review_ms >= 0);
