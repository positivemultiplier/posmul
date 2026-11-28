-- ============================================================================
-- Sprint 8: 지형지물(산맥·황하·장강+관문) 권역 구획 · 도로(is_road) · 영지 만석 시 저레벨 토지 자동 교체
-- 스키마 격리: vertical_game 전용
-- ============================================================================

ALTER TABLE vertical_game.hex_tiles
  ADD COLUMN IF NOT EXISTS is_road BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE vertical_game.players
  ADD COLUMN IF NOT EXISTS max_roads INT NOT NULL DEFAULT 16,
  ADD COLUMN IF NOT EXISTS auto_abandon_lowest BOOLEAN NOT NULL DEFAULT true;

-- 원격 Supabase 마이그레이션 sprint8_regions_roads_auto_replace 와 동일하게 적용됨:
-- 1) 진령산맥(q=14, 관문 r=9,18,29) · 황하(r=14, q>=15, 관문 q=20,27) · 장강(q+r=56, q>=17, 관문 q=23,28)
-- 2) rpc_pave_road_path_atomic(p_player_id, p_coords)
-- 3) rpc_update_qol_settings_atomic(..., p_auto_abandon_lowest)
-- 4) rpc_auto_abandon_lowest_tile_if_full(p_player_id, p_exclude_q, p_exclude_r)
