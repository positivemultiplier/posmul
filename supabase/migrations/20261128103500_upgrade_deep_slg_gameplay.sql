-- 1. 타일 건설물 (전진 요새 FORT / 둔전 TUNTIAN)
ALTER TABLE vertical_game.hex_tiles
  ADD COLUMN IF NOT EXISTS building_type TEXT NOT NULL DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS building_built_at TIMESTAMPTZ;

-- 2. 장수 커스텀 육성 (보조 전법 2슬롯 실전 장착 + 자유 스탯 포인트 배분)
ALTER TABLE vertical_game.player_generals
  ADD COLUMN IF NOT EXISTS equipped_tactic_1 TEXT,
  ADD COLUMN IF NOT EXISTS equipped_tactic_2 TEXT,
  ADD COLUMN IF NOT EXISTS bonus_might INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bonus_intellect INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bonus_leadership INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bonus_speed INT NOT NULL DEFAULT 0;

-- 3. 군주 치세 정책 · 탐방 · 전법점
ALTER TABLE vertical_game.players
  ADD COLUMN IF NOT EXISTS policy_code TEXT NOT NULL DEFAULT 'FARM_ARMY',
  ADD COLUMN IF NOT EXISTS last_expedition_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS tactic_points INT NOT NULL DEFAULT 600;

-- 4~8. 심화 게임플레이 원자 RPC 5종 (Supabase 원격 마이그레이션과 동일 스펙)
-- rpc_tile_action_atomic, rpc_upgrade_general_atomic, rpc_market_trade_atomic,
-- rpc_run_expedition_atomic, rpc_set_player_policy_atomic
