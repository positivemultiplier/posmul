-- MOD-02: 장수별 개별 병력(commander_troops, vice1_troops, vice2_troops) 영속화 마이그레이션
-- 실행 대상: Supabase vertical_game.squads

ALTER TABLE vertical_game.squads
  ADD COLUMN IF NOT EXISTS commander_troops INTEGER,
  ADD COLUMN IF NOT EXISTS vice1_troops INTEGER,
  ADD COLUMN IF NOT EXISTS vice2_troops INTEGER;

COMMENT ON COLUMN vertical_game.squads.commander_troops IS '주장 슬롯 개별 배치 병력 (0~10,000)';
COMMENT ON COLUMN vertical_game.squads.vice1_troops IS '부장1 슬롯 개별 배치 병력 (0~10,000)';
COMMENT ON COLUMN vertical_game.squads.vice2_troops IS '부장2 슬롯 개별 배치 병력 (0~10,000)';
