-- ==============================================================================
-- Seed: 삼국지 장수 24명 + 테스트 시즌 0 (40x40 육각 중원 맵, 5대 기부 성채, AI 군웅 3세력)
-- ==============================================================================

INSERT INTO vertical_game.generals (
    code, name, faction, rarity, might, intellect, leadership, speed,
    aptitude_cavalry, aptitude_shield, aptitude_archer, aptitude_spear, aptitude_siege,
    skill_name, skill_type, skill_desc, skill_rate, skill_power
) VALUES
    ('CAO_CAO',    '조조',   'WEI', 5, 76, 94, 98, 72, 'S', 'S', 'A', 'A', 'A', '난세의 패도',   'COMMAND', '아군 전체의 피해량을 높이고 받는 피해를 경감한다.', 1.00, 1.35),
    ('ZHANG_LIAO', '장료',   'WEI', 5, 93, 78, 88, 92, 'S', 'A', 'B', 'S', 'B', '합비의 돌풍',   'ACTIVE',  '적 주장을 겨냥해 기병 돌격 피해를 가한다.', 0.48, 1.65),
    ('XIAHOU_DUN', '하후돈', 'WEI', 5, 92, 62, 86, 74, 'S', 'A', 'C', 'A', 'B', '척안의 반격',   'PASSIVE', '피격 시 높은 확률로 적군에 강력한 반격을 가한다.', 0.50, 1.50),
    ('SIMA_YI',    '사마의', 'WEI', 5, 63, 98, 92, 68, 'A', 'S', 'A', 'S', 'A', '응시랑고',      'COMMAND', '후반 라운드에 적 전체에 막대한 책략 피해를 입힌다.', 0.80, 1.60),
    ('XU_CHU',     '허저',   'WEI', 4, 96, 38, 76, 65, 'A', 'S', 'C', 'S', 'B', '호치의 일격',   'ACTIVE',  '단일 적 부대에 압도적인 무력 일격을 가한다.', 0.45, 1.75),
    ('GUO_JIA',    '곽가',   'WEI', 4, 34, 96, 72, 78, 'A', 'B', 'S', 'A', 'A', '십승의 계책',   'ACTIVE',  '적군의 방어 진형을 흔들고 아군 주장을 보호한다.', 0.50, 1.45),
    ('LIU_BEI',    '유비',   'SHU', 5, 74, 82, 88, 68, 'S', 'S', 'A', 'A', 'A', '인덕의 깃발',   'COMMAND', '매 라운드 아군 병력을 회복하고 사기를 진작한다.', 0.85, 1.40),
    ('GUAN_YU',    '관우',   'SHU', 5, 97, 79, 93, 82, 'S', 'A', 'B', 'S', 'B', '청룡의 위엄',   'ACTIVE',  '적 전체에 강력한 무기 피해를 입히고 진형을 교란한다.', 0.42, 1.80),
    ('ZHANG_FEI',  '장비',   'SHU', 5, 98, 42, 85, 76, 'A', 'S', 'C', 'S', 'B', '장판파의 포효', 'COMMAND', '초반 라운드에 적 전체의 통솔을 꺾고 광역 피해를 가한다.', 0.70, 1.55),
    ('ZHAO_YUN',   '조운',   'SHU', 5, 96, 76, 91, 90, 'S', 'A', 'A', 'S', 'B', '일신시담',      'PASSIVE', '모든 기본 능력치가 상승하며 혼란 효과에 면역된다.', 1.00, 1.50),
    ('ZHUGE_LIANG','제갈량', 'SHU', 5, 45, 100, 94, 70, 'B', 'A', 'S', 'S', 'S', '팔진도 신산',   'COMMAND', '적의 액티브 전법을 간파하고 지력 반격 피해를 가한다.', 0.60, 1.75),
    ('HUANG_ZHONG','황충',   'SHU', 4, 93, 60, 82, 70, 'B', 'A', 'S', 'A', 'A', '백보천양',      'ACTIVE',  '치명타 확률을 크게 높여 적 부대에 화살 세례를 퍼붓는다.', 0.45, 1.70),
    ('SUN_QUAN',   '손권',   'WU',  5, 72, 86, 89, 79, 'A', 'A', 'S', 'A', 'A', '강동의 패업',   'COMMAND', '아군의 연격과 통찰 효과를 부여해 전투 효율을 높인다.', 0.85, 1.45),
    ('ZHOU_YU',    '주유',   'WU',  5, 72, 97, 90, 84, 'B', 'A', 'S', 'A', 'S', '적벽의 화공',   'ACTIVE',  '전장에 거대한 화계를 펼쳐 적 전체에 지속 책략 피해를 입힌다.', 0.50, 1.70),
    ('GAN_NING',   '감녕',   'WU',  5, 94, 58, 82, 86, 'A', 'B', 'S', 'A', 'B', '금범의 기습',   'PASSIVE', '아군 부대의 치명타 확률과 치명 피해를 크게 높인다.', 0.55, 1.65),
    ('TAISHI_CI',  '태사자', 'WU',  4, 93, 66, 83, 88, 'A', 'B', 'S', 'A', 'B', '쌍궁 연사',     'PASSIVE', '매 라운드 일반 공격을 2회 연속 실행한다.', 0.90, 1.45),
    ('LU_XUN',     '육손',   'WU',  5, 68, 96, 88, 76, 'B', 'A', 'S', 'S', 'A', '이릉의 연화',   'ACTIVE',  '화상 상태의 적에게 연쇄 폭염 피해를 입힌다.', 0.48, 1.70),
    ('SUN_SHANGXIANG','손상향','WU',4, 86, 70, 76, 89, 'S', 'B', 'S', 'B', 'B', '궁요희의 선봉', 'ACTIVE',  '빠른 속도로 적군에 날카로운 원거리 피해를 가한다.', 0.50, 1.50),
    ('LU_BU',      '여포',   'QUN', 5, 100, 32, 84, 94, 'S', 'B', 'S', 'A', 'C', '천하무쌍',      'ACTIVE',  '적장과 일기토 결투를 벌여 연쇄 무력 피해를 입힌다.', 0.42, 1.95),
    ('DIAO_CHAN',  '초선',   'QUN', 4, 30, 88, 68, 85, 'B', 'A', 'A', 'B', 'A', '연환의 미계',   'ACTIVE',  '적 부대를 현혹해 받는 피해의 일부를 적에게 전가한다.', 0.50, 1.45),
    ('YUAN_SHAO',  '원소',   'QUN', 4, 78, 76, 86, 66, 'A', 'A', 'S', 'A', 'S', '사세삼공의 군세','ACTIVE', '화살비와 공성 지원으로 성벽과 적군에 동시 피해를 준다.', 0.50, 1.50),
    ('HUA_TUO',    '화타',   'QUN', 5, 28, 92, 74, 70, 'B', 'A', 'A', 'B', 'S', '청낭의 의술',   'COMMAND', '아군 부대의 사상자를 응급 치유하고 방어력을 높인다.', 0.90, 1.50),
    ('GONGSUN_ZAN','공손찬', 'QUN', 4, 85, 68, 80, 91, 'S', 'B', 'S', 'B', 'B', '백마의종',      'COMMAND', '기병·궁병 부대의 행군 속도와 선공권을 강화한다.', 0.85, 1.40),
    ('CHEN_GONG',  '진궁',   'QUN', 3, 42, 86, 72, 74, 'B', 'B', 'A', 'B', 'S', '공성 책략',     'ACTIVE',  '적의 수비를 뚫고 성벽 내구도에 추가 공성 피해를 입힌다.', 0.55, 1.40)
ON CONFLICT (code) DO NOTHING;

DO $$
DECLARE
    v_season_id UUID;
    v_city_luoyang UUID;
    v_city_xuchang UUID;
    v_city_changan UUID;
    v_city_ye UUID;
    v_city_jianye UUID;
    v_ai_wei UUID;
    v_ai_shu UUID;
    v_ai_wu UUID;
BEGIN
    INSERT INTO vertical_game.seasons (
        code, name, status, map_size, speed_multiplier, hold_duration_seconds,
        night_shield_start_hour, night_shield_end_hour, newbie_shield_hours
    ) VALUES (
        'S0_TEST_MIDDLE_PLAINS',
        '테스트 시즌 0 · 중원 기부 쟁패 (10x 배속)',
        'ACTIVE', 40, 10.0, 900, 0, 8, 48
    ) ON CONFLICT (code) DO NOTHING;

    SELECT id INTO v_season_id FROM vertical_game.seasons WHERE code = 'S0_TEST_MIDDLE_PLAINS';
    IF EXISTS (SELECT 1 FROM vertical_game.hex_tiles WHERE season_id = v_season_id LIMIT 1) THEN
        RETURN;
    END IF;

    INSERT INTO vertical_game.cities (season_id, code, name, region_name, tier, center_q, center_r, max_durability, current_durability, garrison_power, max_garrison_power, siege_opens_at, status)
    VALUES (v_season_id, 'LUOYANG', '낙양성', '사예 · 중원 왕성', 1, 20, 20, 1200, 1200, 1600, 1600, now(), 'OPEN') RETURNING id INTO v_city_luoyang;

    INSERT INTO vertical_game.cities (season_id, code, name, region_name, tier, center_q, center_r, max_durability, current_durability, garrison_power, max_garrison_power, siege_opens_at, status)
    VALUES (v_season_id, 'XUCHANG', '허창성', '예주 · 중원 요충', 2, 25, 24, 800, 800, 1100, 1100, now(), 'OPEN') RETURNING id INTO v_city_xuchang;

    INSERT INTO vertical_game.cities (season_id, code, name, region_name, tier, center_q, center_r, max_durability, current_durability, garrison_power, max_garrison_power, siege_opens_at, status)
    VALUES (v_season_id, 'CHANGAN', '장안성', '관중 · 서부 요새', 2, 9, 18, 800, 800, 1100, 1100, now(), 'OPEN') RETURNING id INTO v_city_changan;

    INSERT INTO vertical_game.cities (season_id, code, name, region_name, tier, center_q, center_r, max_durability, current_durability, garrison_power, max_garrison_power, siege_opens_at, status)
    VALUES (v_season_id, 'YE', '업성', '기주 · 하북 거점', 2, 27, 10, 800, 800, 1100, 1100, now(), 'OPEN') RETURNING id INTO v_city_ye;

    INSERT INTO vertical_game.cities (season_id, code, name, region_name, tier, center_q, center_r, max_durability, current_durability, garrison_power, max_garrison_power, siege_opens_at, status)
    VALUES (v_season_id, 'JIANYE', '건업성', '양주 · 강동 거점', 2, 31, 30, 800, 800, 1100, 1100, now(), 'OPEN') RETURNING id INTO v_city_jianye;

    INSERT INTO vertical_game.city_donation_bounties (season_id, city_id, bounty_title, bounty_description, sponsor_name, estimated_value_krw, status) VALUES
        (v_season_id, v_city_luoyang, '지역 아동센터 햅쌀 20kg × 20포', '낙양성 함락 후 수성에 성공한 세력 명의로 지역 아동센터에 햅쌀을 전달합니다.', 'PosMul 테스트 왕성 기부 풀', 1200000, 'OPEN'),
        (v_season_id, v_city_xuchang, '결식 아동 영양 도시락 100식', '허창성을 지켜낸 군주/연맹 명의로 지역 아동 급식 지원을 실행합니다.', 'PosMul 테스트 기부 풀', 800000, 'OPEN'),
        (v_season_id, v_city_changan, '농어촌 초등 도서관 동화책 100권', '장안성 수성 성공 시 농어촌 작은 도서관에 신간 도서를 기증합니다.', 'PosMul 테스트 기부 풀', 400000, 'OPEN'),
        (v_season_id, v_city_ye,      '취약계층 겨울 방한 패딩 10벌', '업성 수성 확정 시 독거노인·취약계층 겨울 방한복을 전달합니다.', 'PosMul 테스트 기부 풀', 500000, 'OPEN'),
        (v_season_id, v_city_jianye,  '청년 취업 준비생 면접 정장 5벌', '건업성 수성 확정 시 청년 구직자 지원 센터에 면접 정장을 기증합니다.', 'PosMul 테스트 기부 풀', 500000, 'OPEN');

    INSERT INTO vertical_game.players (season_id, user_id, nickname, faction_type, color_hex, home_q, home_r)
    VALUES (v_season_id, NULL, '조조 (AI 위군)', 'AI', '#3B82F6', 25, 13) RETURNING id INTO v_ai_wei;

    INSERT INTO vertical_game.players (season_id, user_id, nickname, faction_type, color_hex, home_q, home_r)
    VALUES (v_season_id, NULL, '유비 (AI 촉군)', 'AI', '#10B981', 12, 26) RETURNING id INTO v_ai_shu;

    INSERT INTO vertical_game.players (season_id, user_id, nickname, faction_type, color_hex, home_q, home_r)
    VALUES (v_season_id, NULL, '손권 (AI 오군)', 'AI', '#EF4444', 29, 28) RETURNING id INTO v_ai_wu;

    INSERT INTO vertical_game.hex_tiles (season_id, q, r, terrain, resource_type, resource_level, garrison_power)
    SELECT
        v_season_id, q, r,
        CASE
            WHEN (q + r = 28 AND q BETWEEN 6 AND 32) THEN CASE WHEN q IN (12, 18, 24) THEN 'PASS' ELSE 'RIVER' END
            WHEN ((q BETWEEN 14 AND 16 AND r BETWEEN 14 AND 16)
               OR (q BETWEEN 23 AND 24 AND r BETWEEN 17 AND 18)
               OR (q BETWEEN 16 AND 17 AND r BETWEEN 26 AND 28)) THEN 'MOUNTAIN'
            ELSE (ARRAY['PLAIN', 'FARM', 'FOREST', 'IRON', 'QUARRY'])[1 + ((q * 7 + r * 13) % 5)]
        END,
        CASE
            WHEN (q + r = 28 AND q BETWEEN 6 AND 32) THEN NULL
            WHEN ((q BETWEEN 14 AND 16 AND r BETWEEN 14 AND 16)
               OR (q BETWEEN 23 AND 24 AND r BETWEEN 17 AND 18)
               OR (q BETWEEN 16 AND 17 AND r BETWEEN 26 AND 28)) THEN NULL
            ELSE (ARRAY['GOLD', 'FOOD', 'WOOD', 'IRON', 'STONE'])[1 + ((q * 7 + r * 13) % 5)]
        END,
        CASE
            WHEN (q + r = 28 AND q BETWEEN 6 AND 32 AND q NOT IN (12, 18, 24)) THEN 0
            WHEN ((q BETWEEN 14 AND 16 AND r BETWEEN 14 AND 16)
               OR (q BETWEEN 23 AND 24 AND r BETWEEN 17 AND 18)
               OR (q BETWEEN 16 AND 17 AND r BETWEEN 26 AND 28)) THEN 0
            ELSE GREATEST(1, LEAST(6, 7 - (GREATEST(ABS(q - 20), ABS(r - 20)) / 3)))
        END,
        CASE
            WHEN (q + r = 28 AND q BETWEEN 6 AND 32 AND q NOT IN (12, 18, 24)) THEN 0
            WHEN ((q BETWEEN 14 AND 16 AND r BETWEEN 14 AND 16)
               OR (q BETWEEN 23 AND 24 AND r BETWEEN 17 AND 18)
               OR (q BETWEEN 16 AND 17 AND r BETWEEN 26 AND 28)) THEN 0
            ELSE GREATEST(1, LEAST(6, 7 - (GREATEST(ABS(q - 20), ABS(r - 20)) / 3))) * 180
        END
    FROM generate_series(0, 39) AS q
    CROSS JOIN generate_series(0, 39) AS r;

    UPDATE vertical_game.hex_tiles SET terrain = 'CITY', resource_type = 'GOLD', resource_level = 8, city_id = v_city_luoyang, garrison_power = 1600 WHERE season_id = v_season_id AND q = 20 AND r = 20;
    UPDATE vertical_game.hex_tiles SET terrain = 'CITY', resource_type = 'GOLD', resource_level = 7, city_id = v_city_xuchang, garrison_power = 1100 WHERE season_id = v_season_id AND q = 25 AND r = 24;
    UPDATE vertical_game.hex_tiles SET terrain = 'CITY', resource_type = 'GOLD', resource_level = 7, city_id = v_city_changan, garrison_power = 1100 WHERE season_id = v_season_id AND q = 9  AND r = 18;
    UPDATE vertical_game.hex_tiles SET terrain = 'CITY', resource_type = 'GOLD', resource_level = 7, city_id = v_city_ye,      garrison_power = 1100 WHERE season_id = v_season_id AND q = 27 AND r = 10;
    UPDATE vertical_game.hex_tiles SET terrain = 'CITY', resource_type = 'GOLD', resource_level = 7, city_id = v_city_jianye,  garrison_power = 1100 WHERE season_id = v_season_id AND q = 31 AND r = 30;

    UPDATE vertical_game.hex_tiles SET owner_player_id = v_ai_wei, captured_at = now()
    WHERE season_id = v_season_id AND terrain NOT IN ('MOUNTAIN', 'RIVER', 'CITY')
      AND ABS(q - 25) <= 1 AND ABS(r - 13) <= 1 AND ABS((q - 25) + (r - 13)) <= 1;

    UPDATE vertical_game.hex_tiles SET owner_player_id = v_ai_shu, captured_at = now()
    WHERE season_id = v_season_id AND terrain NOT IN ('MOUNTAIN', 'RIVER', 'CITY')
      AND ABS(q - 12) <= 1 AND ABS(r - 26) <= 1 AND ABS((q - 12) + (r - 26)) <= 1;

    UPDATE vertical_game.hex_tiles SET owner_player_id = v_ai_wu, captured_at = now()
    WHERE season_id = v_season_id AND terrain NOT IN ('MOUNTAIN', 'RIVER', 'CITY')
      AND ABS(q - 29) <= 1 AND ABS(r - 28) <= 1 AND ABS((q - 29) + (r - 28)) <= 1;
END $$;

INSERT INTO economy.site_feature_flags (
    flag_key, domain, parent_key, group_name, label, description, enabled, is_locked, badge, config_json, sort_order
) VALUES (
    'economy.vertical.game_slg', 'economy', 'domain.economy', 'module',
    'Game-SLG (game.posmul.com) 버티컬 연동',
    '삼국지 육각 SLG 기부 성채·예측 연동 및 일일 PMP 상한 제어 (Phase 2 활성화 예정)',
    false, false, 'Phase 1 Test', '{"dailyCap": 300}'::jsonb, 525
) ON CONFLICT (flag_key) DO NOTHING;
