-- PosMul Game-SLG v3.0 (3라인 산맥 3일천하 × 1일 연무전) 비파괴 DB 확장 설계
-- 절대 가드레일: vertical_game 스키마 전용 · 비파괴(IF NOT EXISTS) · 전 테이블 RLS ON · PMC 직접 지급 컬럼 금지

CREATE SCHEMA IF NOT EXISTS vertical_game;

-- 1. 진영별 5연맹 배치 (3 고정 라인 + 2 자유 숨김)
CREATE TABLE IF NOT EXISTS vertical_game.faction_deployments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id UUID NOT NULL,
  alliance_id UUID NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('BLUE', 'RED')),
  slot_type TEXT NOT NULL CHECK (slot_type IN ('FIXED_LANE', 'FLEX_HIDDEN')),
  assigned_lane TEXT NOT NULL CHECK (assigned_lane IN ('TOP', 'MID', 'BOT')),
  revealed_to_enemy BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (season_id, alliance_id)
);

-- 2. 라인별 3번째 '버프성' 상태 (선택 후 4시간 고정 · 상실 시 즉시 해제)
CREATE TABLE IF NOT EXISTS vertical_game.buff_cities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id UUID NOT NULL,
  city_id UUID NOT NULL,
  lane TEXT NOT NULL CHECK (lane IN ('TOP', 'MID', 'BOT')),
  owner_side TEXT NULL CHECK (owner_side IN ('BLUE', 'RED')),
  active_buff TEXT NULL CHECK (active_buff IN ('ATTACK', 'DEFENSE', 'RESOURCE', 'MARCH_SPEED')),
  locked_until TIMESTAMPTZ NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (season_id, city_id)
);

-- 3. 1일 연무전 & 3일천하 관문 연무전 경기 테이블 (Prediction 마켓 연동 ID 포함)
CREATE TABLE IF NOT EXISTS vertical_game.arena_matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id UUID NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('DAILY_TOURNAMENT', 'GATE_DUEL', 'OVERTIME_TIEBREAKER')),
  series_format TEXT NOT NULL DEFAULT 'BO3' CHECK (series_format IN ('BO3', 'BO5')),
  phase TEXT NOT NULL DEFAULT 'BLIND_SUBMIT' CHECK (phase IN ('BLIND_SUBMIT', 'PREDICTION_OPEN', 'LIVE_BATTLE', 'SETTLED')),
  blue_player_id UUID NOT NULL,
  red_player_id UUID NOT NULL,
  winner_side TEXT NULL CHECK (winner_side IN ('BLUE', 'RED', 'DRAW')),
  replay_seed BIGINT NOT NULL DEFAULT 0,
  prediction_game_id UUID NULL,
  prediction_closes_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  settled_at TIMESTAMPTZ NULL
);

-- 4. 연무전 블라인드 덱 제출 테이블 (3인 1부대 × 1~3세트)
CREATE TABLE IF NOT EXISTS vertical_game.arena_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES vertical_game.arena_matches(id) ON DELETE CASCADE,
  player_id UUID NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('BLUE', 'RED')),
  blind_deck_hash TEXT NOT NULL,
  squad_snapshots JSONB NOT NULL DEFAULT '[]'::JSONB,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, player_id)
);

-- 5. player_generals Lv.20 병법 특성 영속화 컬럼 추가 (비파괴)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'vertical_game' AND table_name = 'player_generals'
  ) THEN
    ALTER TABLE vertical_game.player_generals
      ADD COLUMN IF NOT EXISTS doctrine_code TEXT NULL;
  END IF;
END $$;

-- 6. tiles 테이블 32×32 AOI 청크 조회 최적화 인덱스 (비파괴)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'vertical_game' AND table_name = 'tiles'
  ) THEN
    ALTER TABLE vertical_game.tiles
      ADD COLUMN IF NOT EXISTS chunk_x INT GENERATED ALWAYS AS (FLOOR(q / 32.0)::INT) STORED,
      ADD COLUMN IF NOT EXISTS chunk_y INT GENERATED ALWAYS AS (FLOOR(r / 32.0)::INT) STORED;
    CREATE INDEX IF NOT EXISTS idx_vertical_game_tiles_season_chunk
      ON vertical_game.tiles (season_id, chunk_x, chunk_y);
  END IF;
END $$;

-- 7. 전 테이블 RLS 활성화 (가드레일)
ALTER TABLE vertical_game.faction_deployments ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_game.buff_cities ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_game.arena_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_game.arena_submissions ENABLE ROW LEVEL SECURITY;
