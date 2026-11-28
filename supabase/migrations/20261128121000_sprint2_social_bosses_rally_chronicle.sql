-- ============================================================================
-- Sprint 2 Wave 1: 실시간 채팅 · 맵 보스 4종 · 천하대세 보상 · 연맹 공성 집결
-- 스키마 격리: vertical_game 전용 (public 절대 금지)
-- 보안 규율: 모든 신규 테이블 RLS ON + (SELECT auth.uid()) initplan 최적화
--           모든 SECURITY DEFINER RPC는 SET search_path = vertical_game, public
--           + REVOKE ALL FROM PUBLIC + GRANT EXECUTE TO service_role
-- ============================================================================

-- 1. players 테이블: 천하대세 장 보상 수령 이력 배열 추가
ALTER TABLE vertical_game.players
  ADD COLUMN IF NOT EXISTS claimed_chronicles TEXT[] NOT NULL DEFAULT '{}';

-- 2. 실시간 세계·연맹·시스템 채팅 테이블
CREATE TABLE IF NOT EXISTS vertical_game.chat_messages (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id        UUID NOT NULL REFERENCES vertical_game.seasons(id) ON DELETE CASCADE,
  channel          TEXT NOT NULL CHECK (channel IN ('WORLD', 'ALLIANCE', 'SYSTEM')),
  alliance_id      UUID REFERENCES vertical_game.alliances(id) ON DELETE CASCADE,
  sender_player_id UUID REFERENCES vertical_game.players(id) ON DELETE SET NULL,
  sender_nickname  TEXT NOT NULL,
  sender_tag       TEXT,
  message          TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 220),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vg_chat_messages_season_created
  ON vertical_game.chat_messages (season_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_vg_chat_messages_alliance_created
  ON vertical_game.chat_messages (alliance_id, created_at DESC);

GRANT SELECT ON vertical_game.chat_messages TO authenticated;
GRANT ALL    ON vertical_game.chat_messages TO service_role;

ALTER TABLE vertical_game.chat_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS vg_chat_messages_service_all ON vertical_game.chat_messages;
CREATE POLICY vg_chat_messages_service_all
  ON vertical_game.chat_messages
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS vg_chat_messages_read_auth ON vertical_game.chat_messages;
CREATE POLICY vg_chat_messages_read_auth
  ON vertical_game.chat_messages
  FOR SELECT
  TO authenticated
  USING (
    channel IN ('WORLD', 'SYSTEM')
    OR (
      channel = 'ALLIANCE'
      AND alliance_id IS NOT NULL
      AND alliance_id IN (
        SELECT p.alliance_id
        FROM vertical_game.players p
        WHERE p.user_id = (SELECT auth.uid())
          AND p.alliance_id IS NOT NULL
      )
    )
  );

-- 초기 세계 속보 1건 시드 (활성 시즌에 채팅이 0건일 때)
INSERT INTO vertical_game.chat_messages (
  season_id, channel, sender_nickname, sender_tag, message
)
SELECT
  s.id,
  'SYSTEM',
  '중원 사관',
  '속보',
  '【천하대세 제1장】 황건의 난이 발발했습니다! 중원 4대 보스를 토벌하고 전설 보물을 쟁취하세요.'
FROM vertical_game.seasons s
WHERE s.status = 'ACTIVE'
  AND NOT EXISTS (
    SELECT 1
    FROM vertical_game.chat_messages cm
    WHERE cm.season_id = s.id
  );

-- 3. 중원 4대 월드 보스 테이블 + 활성 시즌 자동 시드
CREATE TABLE IF NOT EXISTS vertical_game.world_bosses (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id        UUID NOT NULL REFERENCES vertical_game.seasons(id) ON DELETE CASCADE,
  code             TEXT NOT NULL,
  name             TEXT NOT NULL,
  title            TEXT NOT NULL,
  level            INT  NOT NULL,
  q                INT  NOT NULL,
  r                INT  NOT NULL,
  current_hp       INT  NOT NULL CHECK (current_hp >= 0),
  max_hp           INT  NOT NULL CHECK (max_hp > 0),
  reward_item_code TEXT NOT NULL,
  status           TEXT NOT NULL DEFAULT 'ALIVE' CHECK (status IN ('ALIVE', 'DEFEATED')),
  respawn_at       TIMESTAMPTZ,
  last_killer_name TEXT,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (season_id, code)
);

CREATE INDEX IF NOT EXISTS idx_vg_world_bosses_season_status
  ON vertical_game.world_bosses (season_id, status);

GRANT SELECT ON vertical_game.world_bosses TO anon, authenticated;
GRANT ALL    ON vertical_game.world_bosses TO service_role;

ALTER TABLE vertical_game.world_bosses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS vg_world_bosses_service_all ON vertical_game.world_bosses;
CREATE POLICY vg_world_bosses_service_all
  ON vertical_game.world_bosses
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS vg_world_bosses_read_public ON vertical_game.world_bosses;
CREATE POLICY vg_world_bosses_read_public
  ON vertical_game.world_bosses
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- 활성 시즌 4대 보스 시드 (정본 equipment-catalog.ts 5★ 보물 코드 사용)
INSERT INTO vertical_game.world_bosses (
  season_id, code, name, title, level, q, r, current_hp, max_hp, reward_item_code, status
)
SELECT
  s.id, b.code, b.name, b.title, b.level, b.q, b.r, b.max_hp, b.max_hp, b.reward_item_code, 'ALIVE'
FROM vertical_game.seasons s
CROSS JOIN (
  VALUES
    ('BOSS_ZHANG_JIAO',  '황건 장각 잔당',      '태평도 대현량사',  6, 14, 15, 3200, 'TAIPING_SCROLL'),
    ('BOSS_DONG_ZHUO',   '동탁 서량 철기',      '폭군 선봉대',      7, 17, 22, 4800, 'FANGTIAN_HALBERD'),
    ('BOSS_LU_BU_RAID',  '여포 비장군 유격대',  '천하무쌍 기병단',  8, 23, 16, 6800, 'RED_HARE'),
    ('BOSS_MENG_HUO',    '남만 맹획 상병대',    '남중 맹수군단',    9, 27, 25, 8800, 'ART_OF_WAR')
) AS b(code, name, title, level, q, r, max_hp, reward_item_code)
WHERE s.status = 'ACTIVE'
  AND NOT EXISTS (
    SELECT 1
    FROM vertical_game.world_bosses wb
    WHERE wb.season_id = s.id AND wb.code = b.code
  );

-- 4. 연맹 공성/토벌 집결 테이블 2종
CREATE TABLE IF NOT EXISTS vertical_game.alliance_rallies (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id        UUID NOT NULL REFERENCES vertical_game.seasons(id) ON DELETE CASCADE,
  alliance_id      UUID NOT NULL REFERENCES vertical_game.alliances(id) ON DELETE CASCADE,
  leader_player_id UUID NOT NULL REFERENCES vertical_game.players(id) ON DELETE CASCADE,
  target_q         INT  NOT NULL,
  target_r         INT  NOT NULL,
  target_name      TEXT NOT NULL,
  target_boss_id   UUID REFERENCES vertical_game.world_bosses(id) ON DELETE SET NULL,
  target_city_id   UUID REFERENCES vertical_game.cities(id) ON DELETE SET NULL,
  launches_at      TIMESTAMPTZ NOT NULL,
  status           TEXT NOT NULL DEFAULT 'GATHERING' CHECK (status IN ('GATHERING', 'LAUNCHED', 'RESOLVED', 'CANCELLED')),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vg_alliance_rallies_due
  ON vertical_game.alliance_rallies (season_id, status, launches_at);

CREATE INDEX IF NOT EXISTS idx_vg_alliance_rallies_alliance
  ON vertical_game.alliance_rallies (alliance_id, status);

CREATE TABLE IF NOT EXISTS vertical_game.alliance_rally_members (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rally_id     UUID NOT NULL REFERENCES vertical_game.alliance_rallies(id) ON DELETE CASCADE,
  player_id    UUID NOT NULL REFERENCES vertical_game.players(id) ON DELETE CASCADE,
  squad_id     UUID NOT NULL REFERENCES vertical_game.squads(id) ON DELETE CASCADE,
  troops_count INT  NOT NULL CHECK (troops_count >= 0),
  joined_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (rally_id, player_id)
);

CREATE INDEX IF NOT EXISTS idx_vg_alliance_rally_members_rally
  ON vertical_game.alliance_rally_members (rally_id);

GRANT SELECT ON vertical_game.alliance_rallies TO authenticated;
GRANT ALL    ON vertical_game.alliance_rallies TO service_role;

GRANT SELECT ON vertical_game.alliance_rally_members TO authenticated;
GRANT ALL    ON vertical_game.alliance_rally_members TO service_role;

ALTER TABLE vertical_game.alliance_rallies ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_game.alliance_rally_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS vg_alliance_rallies_service_all ON vertical_game.alliance_rallies;
CREATE POLICY vg_alliance_rallies_service_all
  ON vertical_game.alliance_rallies
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS vg_alliance_rallies_read_auth ON vertical_game.alliance_rallies;
CREATE POLICY vg_alliance_rallies_read_auth
  ON vertical_game.alliance_rallies
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS vg_alliance_rally_members_service_all ON vertical_game.alliance_rally_members;
CREATE POLICY vg_alliance_rally_members_service_all
  ON vertical_game.alliance_rally_members
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS vg_alliance_rally_members_read_auth ON vertical_game.alliance_rally_members;
CREATE POLICY vg_alliance_rally_members_read_auth
  ON vertical_game.alliance_rally_members
  FOR SELECT
  TO authenticated
  USING (true);

-- 5. Supabase Realtime Publication 등록 (중복 등록 안전 방어)
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE vertical_game.chat_messages;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE vertical_game.world_bosses;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE vertical_game.alliance_rallies;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE vertical_game.marches;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 6-1. 실시간 채팅 작성 RPC
CREATE OR REPLACE FUNCTION vertical_game.rpc_post_chat_message(
    p_player_id UUID,
    p_channel TEXT,
    p_message TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
    v_player vertical_game.players%ROWTYPE;
    v_msg TEXT;
    v_tag TEXT := NULL;
    v_msg_id UUID;
    v_created_at TIMESTAMPTZ;
BEGIN
    v_msg := btrim(COALESCE(p_message, ''));
    IF char_length(v_msg) < 1 OR char_length(v_msg) > 220 THEN
        RAISE EXCEPTION '메시지는 1~220자 이내로 입력하세요.';
    END IF;

    IF p_channel NOT IN ('WORLD', 'ALLIANCE') THEN
        RAISE EXCEPTION '지원하지 않는 채팅 채널입니다.';
    END IF;

    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION '군주를 찾을 수 없습니다.';
    END IF;

    IF p_channel = 'ALLIANCE' AND v_player.alliance_id IS NULL THEN
        RAISE EXCEPTION '연맹에 소속되어야 연맹 채팅을 사용할 수 있습니다.';
    END IF;

    IF v_player.alliance_id IS NOT NULL THEN
        SELECT a.tag INTO v_tag
        FROM vertical_game.alliances a
        WHERE a.id = v_player.alliance_id;
    END IF;

    INSERT INTO vertical_game.chat_messages (
        season_id, channel, alliance_id, sender_player_id,
        sender_nickname, sender_tag, message
    ) VALUES (
        v_player.season_id,
        p_channel,
        CASE WHEN p_channel = 'ALLIANCE' THEN v_player.alliance_id ELSE NULL END,
        v_player.id,
        v_player.nickname,
        v_tag,
        v_msg
    ) RETURNING id, created_at INTO v_msg_id, v_created_at;

    RETURN jsonb_build_object(
        'id', v_msg_id,
        'channel', p_channel,
        'created_at', v_created_at
    );
END;
$$;

-- 6-2. 중원 월드 보스 토벌 원자 RPC
CREATE OR REPLACE FUNCTION vertical_game.rpc_attack_world_boss_atomic(
    p_player_id UUID,
    p_boss_id UUID,
    p_squad_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
    v_player vertical_game.players%ROWTYPE;
    v_boss vertical_game.world_bosses%ROWTYPE;
    v_squad vertical_game.squads%ROWTYPE;
    v_damage INT;
    v_new_hp INT;
    v_defeated BOOLEAN := FALSE;
    v_losses INT;
    v_wounded_raw INT;
    v_new_wounded INT;
    v_wounded_recovered INT;
    v_exp_gain INT;
    v_tactic_gain INT;
    v_reward_slot TEXT;
    v_dropped_item TEXT := NULL;
BEGIN
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '군주를 찾을 수 없습니다.'; END IF;

    SELECT * INTO v_boss
    FROM vertical_game.world_bosses
    WHERE id = p_boss_id AND season_id = v_player.season_id
    FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '월드 보스를 찾을 수 없습니다.'; END IF;

    SELECT * INTO v_squad
    FROM vertical_game.squads
    WHERE id = p_squad_id AND player_id = p_player_id
    FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '부대를 찾을 수 없습니다.'; END IF;

    IF v_squad.status <> 'IDLE' THEN
        RAISE EXCEPTION '대기 중인 부대만 보스 토벌에 출진할 수 있습니다.';
    END IF;

    IF v_squad.troops_count < 200 THEN
        RAISE EXCEPTION '보스 토벌에는 최소 200명 이상의 병력이 필요합니다.';
    END IF;

    -- 리스폰 만료 보스는 자동 부활 후 즉시 전투 진행
    IF v_boss.status = 'DEFEATED' THEN
        IF v_boss.respawn_at IS NOT NULL AND v_boss.respawn_at <= now() THEN
            v_boss.status := 'ALIVE';
            v_boss.current_hp := v_boss.max_hp;
            v_boss.respawn_at := NULL;
        ELSE
            RAISE EXCEPTION '이미 토벌된 보스입니다. 리스폰 후 다시 도전하세요.';
        END IF;
    END IF;

    v_damage := GREATEST(450, ROUND(v_squad.troops_count * 1.15)::INT);
    v_new_hp := GREATEST(0, v_boss.current_hp - v_damage);
    v_defeated := (v_new_hp = 0);

    v_losses := LEAST(v_squad.troops_count, v_boss.level * 65);
    v_wounded_raw := FLOOR(v_losses * 0.5)::INT;
    v_new_wounded := LEAST(GREATEST(0, v_player.max_reserve_troops * 2), v_player.wounded_troops + v_wounded_raw);
    v_wounded_recovered := GREATEST(0, v_new_wounded - v_player.wounded_troops);

    v_exp_gain := v_boss.level * 160;
    v_tactic_gain := 120 + CASE WHEN v_defeated THEN 300 ELSE 0 END;

    -- 부대 병력 차감
    UPDATE vertical_game.squads
    SET
        troops_count = GREATEST(0, troops_count - v_losses),
        updated_at = now()
    WHERE id = v_squad.id;

    -- 참전 장수 EXP 및 레벨업
    UPDATE vertical_game.player_generals
    SET
        exp = exp + v_exp_gain,
        level = LEAST(50, 1 + ((exp + v_exp_gain) / 250))
    WHERE id IN (v_squad.commander_pg_id, v_squad.vice1_pg_id, v_squad.vice2_pg_id);

    -- 부상병 50% 회수 + 전법점 지급
    UPDATE vertical_game.players
    SET
        wounded_troops = v_new_wounded,
        tactic_points = tactic_points + v_tactic_gain,
        updated_at = now()
    WHERE id = v_player.id;

    IF v_defeated THEN
        UPDATE vertical_game.world_bosses
        SET
            current_hp = 0,
            status = 'DEFEATED',
            respawn_at = now() + INTERVAL '10 minutes',
            last_killer_name = v_player.nickname,
            updated_at = now()
        WHERE id = v_boss.id;

        v_reward_slot := CASE v_boss.reward_item_code
            WHEN 'FANGTIAN_HALBERD' THEN 'WEAPON'
            WHEN 'QINGLONG_BLADE'   THEN 'WEAPON'
            WHEN 'YITIAN_SWORD'     THEN 'WEAPON'
            WHEN 'ZHANGBA_SPEAR'    THEN 'WEAPON'
            WHEN 'FEATHER_FAN'      THEN 'WEAPON'
            WHEN 'RED_HARE'         THEN 'MOUNT'
            WHEN 'DILU_HORSE'       THEN 'MOUNT'
            WHEN 'JUEYING_HORSE'    THEN 'MOUNT'
            WHEN 'ZHAOHUANG_HORSE'  THEN 'MOUNT'
            WHEN 'WAR_STEED'        THEN 'MOUNT'
            ELSE 'BOOK'
        END;

        INSERT INTO vertical_game.player_equipments (
            season_id, player_id, item_code, slot, rarity, obtained_from
        ) VALUES (
            v_player.season_id, v_player.id, v_boss.reward_item_code, v_reward_slot, 5, 'WORLD_BOSS'
        );
        v_dropped_item := v_boss.reward_item_code;

        INSERT INTO vertical_game.chat_messages (
            season_id, channel, sender_nickname, sender_tag, message
        ) VALUES (
            v_player.season_id,
            'SYSTEM',
            '중원 속보',
            '토벌',
            format('【보스 격파】 %s 군주가 [%s]을(를) 토벌하고 5★ 전설 보물을 획득했습니다!', v_player.nickname, v_boss.name)
        );
    ELSE
        UPDATE vertical_game.world_bosses
        SET
            current_hp = v_new_hp,
            status = 'ALIVE',
            respawn_at = NULL,
            updated_at = now()
        WHERE id = v_boss.id;
    END IF;

    RETURN jsonb_build_object(
        'boss_name', v_boss.name,
        'damage', v_damage,
        'remaining_hp', v_new_hp,
        'max_hp', v_boss.max_hp,
        'defeated', v_defeated,
        'losses', v_losses,
        'wounded_recovered', v_wounded_recovered,
        'exp_gain', v_exp_gain,
        'tactic_points_gain', v_tactic_gain,
        'dropped_item_code', v_dropped_item
    );
END;
$$;

-- 6-3. 천하대세 장 보상 수령 원자 RPC
CREATE OR REPLACE FUNCTION vertical_game.rpc_claim_chronicle_atomic(
    p_player_id UUID,
    p_chapter_id TEXT,
    p_gold INT,
    p_tactic_points INT,
    p_troops INT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
    v_player vertical_game.players%ROWTYPE;
    v_chapter TEXT;
    v_gold INT;
    v_tp INT;
    v_troops INT;
BEGIN
    v_chapter := btrim(COALESCE(p_chapter_id, ''));
    IF char_length(v_chapter) < 1 OR char_length(v_chapter) > 64 THEN
        RAISE EXCEPTION '유효하지 않은 천하대세 장 ID입니다.';
    END IF;

    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '군주를 찾을 수 없습니다.'; END IF;

    IF v_chapter = ANY(v_player.claimed_chronicles) THEN
        RAISE EXCEPTION '이미 수령한 천하대세 보상입니다.';
    END IF;

    v_gold   := GREATEST(0, LEAST(5000, COALESCE(p_gold, 0)));
    v_tp     := GREATEST(0, LEAST(5000, COALESCE(p_tactic_points, 0)));
    v_troops := GREATEST(0, LEAST(10000, COALESCE(p_troops, 0)));

    UPDATE vertical_game.players
    SET
        claimed_chronicles = array_append(claimed_chronicles, v_chapter),
        gold = gold + v_gold,
        tactic_points = tactic_points + v_tp,
        reserve_troops = LEAST(max_reserve_troops, reserve_troops + v_troops),
        updated_at = now()
    WHERE id = v_player.id;

    RETURN jsonb_build_object(
        'chapter_id', v_chapter,
        'gold', v_gold,
        'tactic_points', v_tp,
        'troops', v_troops
    );
END;
$$;

-- 6-4. 연맹 공성/토벌 집결 선포 원자 RPC (60초 타이머 + 리더 자동 합류)
CREATE OR REPLACE FUNCTION vertical_game.rpc_create_rally_atomic(
    p_player_id UUID,
    p_squad_id UUID,
    p_target_q INT,
    p_target_r INT,
    p_target_name TEXT,
    p_target_boss_id UUID,
    p_target_city_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
    v_player vertical_game.players%ROWTYPE;
    v_alliance vertical_game.alliances%ROWTYPE;
    v_squad vertical_game.squads%ROWTYPE;
    v_target_label TEXT;
    v_launches_at TIMESTAMPTZ;
    v_rally_id UUID;
BEGIN
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '군주를 찾을 수 없습니다.'; END IF;

    IF v_player.alliance_id IS NULL THEN
        RAISE EXCEPTION '연맹에 소속되어야 공성/토벌 집결을 선포할 수 있습니다.';
    END IF;

    SELECT * INTO v_alliance FROM vertical_game.alliances WHERE id = v_player.alliance_id;

    SELECT * INTO v_squad
    FROM vertical_game.squads
    WHERE id = p_squad_id AND player_id = p_player_id
    FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '부대를 찾을 수 없습니다.'; END IF;

    IF v_squad.status <> 'IDLE' OR v_squad.troops_count < 200 THEN
        RAISE EXCEPTION '대기 중이며 병력 200명 이상인 부대만 집결을 선포할 수 있습니다.';
    END IF;

    v_target_label := COALESCE(NULLIF(btrim(p_target_name), ''), format('(%s,%s) 목표 거점', p_target_q, p_target_r));
    v_launches_at := now() + INTERVAL '60 seconds';

    INSERT INTO vertical_game.alliance_rallies (
        season_id, alliance_id, leader_player_id,
        target_q, target_r, target_name,
        target_boss_id, target_city_id, launches_at, status
    ) VALUES (
        v_player.season_id, v_player.alliance_id, v_player.id,
        p_target_q, p_target_r, v_target_label,
        p_target_boss_id, p_target_city_id, v_launches_at, 'GATHERING'
    ) RETURNING id INTO v_rally_id;

    INSERT INTO vertical_game.alliance_rally_members (
        rally_id, player_id, squad_id, troops_count
    ) VALUES (
        v_rally_id, v_player.id, v_squad.id, v_squad.troops_count
    );

    INSERT INTO vertical_game.chat_messages (
        season_id, channel, alliance_id, sender_player_id,
        sender_nickname, sender_tag, message
    ) VALUES (
        v_player.season_id,
        'ALLIANCE',
        v_player.alliance_id,
        v_player.id,
        v_player.nickname,
        v_alliance.tag,
        format('【집결 선포】 [%s](%s,%s) 60초 연합 집결 개시! (%s명 선봉 대기 · 연맹원 합류 요청)', v_target_label, p_target_q, p_target_r, v_squad.troops_count)
    );

    RETURN jsonb_build_object(
        'rally_id', v_rally_id,
        'launches_at', v_launches_at,
        'target_name', v_target_label
    );
END;
$$;

-- 6-5. 연맹 집결 합류 원자 RPC
CREATE OR REPLACE FUNCTION vertical_game.rpc_join_rally_atomic(
    p_player_id UUID,
    p_rally_id UUID,
    p_squad_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
    v_player vertical_game.players%ROWTYPE;
    v_rally vertical_game.alliance_rallies%ROWTYPE;
    v_alliance vertical_game.alliances%ROWTYPE;
    v_squad vertical_game.squads%ROWTYPE;
BEGIN
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '군주를 찾을 수 없습니다.'; END IF;

    SELECT * INTO v_rally FROM vertical_game.alliance_rallies WHERE id = p_rally_id FOR UPDATE;
    IF NOT FOUND OR v_rally.status <> 'GATHERING' THEN
        RAISE EXCEPTION '모집 중인 집결을 찾을 수 없습니다.';
    END IF;

    IF v_player.alliance_id IS NULL OR v_player.alliance_id <> v_rally.alliance_id THEN
        RAISE EXCEPTION '동일 연맹 소속원만 이 집결에 합류할 수 있습니다.';
    END IF;

    SELECT * INTO v_alliance FROM vertical_game.alliances WHERE id = v_rally.alliance_id;

    SELECT * INTO v_squad
    FROM vertical_game.squads
    WHERE id = p_squad_id AND player_id = p_player_id
    FOR UPDATE;
    IF NOT FOUND OR v_squad.status <> 'IDLE' OR v_squad.troops_count < 100 THEN
        RAISE EXCEPTION '대기 중이며 병력 100명 이상인 부대만 집결에 합류할 수 있습니다.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM vertical_game.alliance_rally_members m
        WHERE m.rally_id = v_rally.id AND m.player_id = v_player.id
    ) THEN
        RAISE EXCEPTION '이미 이 집결에 합류했습니다.';
    END IF;

    INSERT INTO vertical_game.alliance_rally_members (
        rally_id, player_id, squad_id, troops_count
    ) VALUES (
        v_rally.id, v_player.id, v_squad.id, v_squad.troops_count
    );

    INSERT INTO vertical_game.chat_messages (
        season_id, channel, alliance_id, sender_player_id,
        sender_nickname, sender_tag, message
    ) VALUES (
        v_player.season_id,
        'ALLIANCE',
        v_player.alliance_id,
        v_player.id,
        v_player.nickname,
        v_alliance.tag,
        format('【집결 합류】 [%s] 연합군에 %s명 지원 합류 완료!', v_rally.target_name, v_squad.troops_count)
    );

    RETURN jsonb_build_object(
        'rally_id', v_rally.id,
        'joined_troops', v_squad.troops_count
    );
END;
$$;

-- 6-6. 만료된 연맹 집결 일제 정산 원자 RPC
CREATE OR REPLACE FUNCTION vertical_game.rpc_resolve_due_rallies(
    p_season_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
    v_season vertical_game.seasons%ROWTYPE;
    v_rally vertical_game.alliance_rallies%ROWTYPE;
    v_alliance vertical_game.alliances%ROWTYPE;
    v_boss vertical_game.world_bosses%ROWTYPE;
    v_city vertical_game.cities%ROWTYPE;
    v_total_troops INT;
    v_member_count INT;
    v_rally_power INT;
    v_new_hp INT;
    v_siege_dmg INT;
    v_new_dur INT;
    v_hold_until TIMESTAMPTZ;
    v_reward_slot TEXT;
    v_summary TEXT;
    v_resolved_count INT := 0;
BEGIN
    SELECT * INTO v_season FROM vertical_game.seasons WHERE id = p_season_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('resolved_rallies', 0);
    END IF;

    FOR v_rally IN
        SELECT *
        FROM vertical_game.alliance_rallies
        WHERE season_id = p_season_id
          AND status = 'GATHERING'
          AND launches_at <= now()
        ORDER BY launches_at
        FOR UPDATE SKIP LOCKED
    LOOP
        SELECT * INTO v_alliance FROM vertical_game.alliances WHERE id = v_rally.alliance_id;

        SELECT COALESCE(SUM(troops_count), 0)::INT, COUNT(*)::INT
        INTO v_total_troops, v_member_count
        FROM vertical_game.alliance_rally_members
        WHERE rally_id = v_rally.id;

        v_rally_power := GREATEST(500, ROUND(v_total_troops * 1.15)::INT);
        v_summary := format('【연맹 집결 완료】 [%s] 연맹(%s부대 · %s명)이 [%s] 일제 강습을 완수했습니다!',
            COALESCE(v_alliance.name, '연합군'), v_member_count, v_total_troops, v_rally.target_name);

        -- 보스 목표 집결 정산
        IF v_rally.target_boss_id IS NOT NULL THEN
            SELECT * INTO v_boss FROM vertical_game.world_bosses WHERE id = v_rally.target_boss_id FOR UPDATE;
            IF FOUND THEN
                IF v_boss.status = 'DEFEATED' AND v_boss.respawn_at IS NOT NULL AND v_boss.respawn_at <= now() THEN
                    v_boss.status := 'ALIVE';
                    v_boss.current_hp := v_boss.max_hp;
                END IF;

                IF v_boss.status = 'ALIVE' THEN
                    v_new_hp := GREATEST(0, v_boss.current_hp - v_rally_power);
                    IF v_new_hp = 0 THEN
                        UPDATE vertical_game.world_bosses
                        SET
                            current_hp = 0,
                            status = 'DEFEATED',
                            respawn_at = now() + INTERVAL '10 minutes',
                            last_killer_name = format('[%s] 연합', COALESCE(v_alliance.tag, '연맹')),
                            updated_at = now()
                        WHERE id = v_boss.id;

                        v_reward_slot := CASE v_boss.reward_item_code
                            WHEN 'FANGTIAN_HALBERD' THEN 'WEAPON'
                            WHEN 'QINGLONG_BLADE'   THEN 'WEAPON'
                            WHEN 'YITIAN_SWORD'     THEN 'WEAPON'
                            WHEN 'ZHANGBA_SPEAR'    THEN 'WEAPON'
                            WHEN 'FEATHER_FAN'      THEN 'WEAPON'
                            WHEN 'RED_HARE'         THEN 'MOUNT'
                            WHEN 'DILU_HORSE'       THEN 'MOUNT'
                            WHEN 'JUEYING_HORSE'    THEN 'MOUNT'
                            WHEN 'ZHAOHUANG_HORSE'  THEN 'MOUNT'
                            WHEN 'WAR_STEED'        THEN 'MOUNT'
                            ELSE 'BOOK'
                        END;

                        INSERT INTO vertical_game.player_equipments (
                            season_id, player_id, item_code, slot, rarity, obtained_from
                        )
                        SELECT v_rally.season_id, m.player_id, v_boss.reward_item_code, v_reward_slot, 5, 'RALLY_BOSS'
                        FROM vertical_game.alliance_rally_members m
                        WHERE m.rally_id = v_rally.id;

                        v_summary := format('【연맹 집결 격파】 [%s] 연합(%s부대 · 피해 %s)이 [%s]을(를) 격파! 참가자 전원 5★ 보물 획득!',
                            COALESCE(v_alliance.name, '연합군'), v_member_count, v_rally_power, v_boss.name);
                    ELSE
                        UPDATE vertical_game.world_bosses
                        SET current_hp = v_new_hp, updated_at = now()
                        WHERE id = v_boss.id;

                        v_summary := format('【연맹 집결 타격】 [%s] 연합(%s부대)이 [%s]에게 %s 대피해! (잔여 HP %s/%s)',
                            COALESCE(v_alliance.name, '연합군'), v_member_count, v_boss.name, v_rally_power, v_new_hp, v_boss.max_hp);
                    END IF;
                END IF;
            END IF;

        -- 성채 공성 목표 집결 정산
        ELSIF v_rally.target_city_id IS NOT NULL THEN
            SELECT * INTO v_city FROM vertical_game.cities WHERE id = v_rally.target_city_id FOR UPDATE;
            IF FOUND AND v_city.status IN ('OPEN', 'HOLDING') THEN
                v_siege_dmg := GREATEST(180, ROUND(v_rally_power * 0.45)::INT);
                v_new_dur := GREATEST(0, v_city.current_durability - v_siege_dmg);

                IF v_new_dur = 0 THEN
                    v_hold_until := now() + make_interval(secs => v_season.hold_duration_seconds);

                    UPDATE vertical_game.cities
                    SET
                        owner_player_id = v_rally.leader_player_id,
                        owner_alliance_id = v_rally.alliance_id,
                        current_durability = v_city.max_durability,
                        garrison_power = GREATEST(400, v_total_troops / 2),
                        occupied_at = now(),
                        hold_confirmed_at = v_hold_until,
                        status = 'HOLDING',
                        updated_at = now()
                    WHERE id = v_city.id;

                    UPDATE vertical_game.city_donation_bounties
                    SET status = 'HOLDING', updated_at = now()
                    WHERE city_id = v_city.id AND status <> 'DONATED';

                    UPDATE vertical_game.hex_tiles
                    SET
                        owner_player_id = v_rally.leader_player_id,
                        owner_alliance_id = v_rally.alliance_id,
                        garrison_power = GREATEST(400, v_total_troops / 2),
                        captured_at = now()
                    WHERE season_id = v_rally.season_id AND q = v_city.center_q AND r = v_city.center_r;

                    v_summary := format('【연맹 공성 함락】 [%s] 연합(%s부대)이 [%s] 성벽을 돌파하고 수성에 돌입했습니다!',
                        COALESCE(v_alliance.name, '연합군'), v_member_count, v_city.name);
                ELSE
                    UPDATE vertical_game.cities
                    SET
                        current_durability = v_new_dur,
                        garrison_power = GREATEST(0, garrison_power - ROUND(v_rally_power * 0.5)::INT),
                        updated_at = now()
                    WHERE id = v_city.id;

                    UPDATE vertical_game.hex_tiles
                    SET garrison_power = GREATEST(0, garrison_power - ROUND(v_rally_power * 0.5)::INT)
                    WHERE season_id = v_rally.season_id AND q = v_city.center_q AND r = v_city.center_r;

                    v_summary := format('【연맹 공성 강습】 [%s] 연합(%s부대)이 [%s] 성벽에 %s 공성 피해! (잔여 내구 %s/%s)',
                        COALESCE(v_alliance.name, '연합군'), v_member_count, v_city.name, v_siege_dmg, v_new_dur, v_city.max_durability);
                END IF;
            END IF;
        END IF;

        -- 참가자 전원 장수 EXP +350 및 레벨업
        UPDATE vertical_game.player_generals pg
        SET
            exp = pg.exp + 350,
            level = LEAST(50, 1 + ((pg.exp + 350) / 250))
        FROM vertical_game.alliance_rally_members m
        JOIN vertical_game.squads s ON s.id = m.squad_id
        WHERE m.rally_id = v_rally.id
          AND pg.id IN (s.commander_pg_id, s.vice1_pg_id, s.vice2_pg_id);

        -- 참가자 전원 전법점 +180 지급
        UPDATE vertical_game.players p
        SET
            tactic_points = p.tactic_points + 180,
            updated_at = now()
        FROM vertical_game.alliance_rally_members m
        WHERE m.rally_id = v_rally.id
          AND p.id = m.player_id;

        -- 시스템 채팅 속보 기록
        INSERT INTO vertical_game.chat_messages (
            season_id, channel, sender_nickname, sender_tag, message
        ) VALUES (
            v_rally.season_id,
            'SYSTEM',
            '연맹 집결',
            COALESCE(v_alliance.tag, '집결'),
            v_summary
        );

        UPDATE vertical_game.alliance_rallies
        SET status = 'RESOLVED'
        WHERE id = v_rally.id;

        v_resolved_count := v_resolved_count + 1;
    END LOOP;

    RETURN jsonb_build_object('resolved_rallies', v_resolved_count);
END;
$$;

-- 7. 신규 SECURITY DEFINER RPC 6종 권한 엄격 잠금 (PUBLIC 박탈 · service_role 전용)
REVOKE ALL ON FUNCTION vertical_game.rpc_post_chat_message(UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_post_chat_message(UUID, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_attack_world_boss_atomic(UUID, UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_attack_world_boss_atomic(UUID, UUID, UUID) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_claim_chronicle_atomic(UUID, TEXT, INT, INT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_claim_chronicle_atomic(UUID, TEXT, INT, INT, INT) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_create_rally_atomic(UUID, UUID, INT, INT, TEXT, UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_create_rally_atomic(UUID, UUID, INT, INT, TEXT, UUID, UUID) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_join_rally_atomic(UUID, UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_join_rally_atomic(UUID, UUID, UUID) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_resolve_due_rallies(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_resolve_due_rallies(UUID) TO service_role;
