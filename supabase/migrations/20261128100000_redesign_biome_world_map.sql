-- 정통 타일형 삼국지 중원 바이옴(Biome) 재설계:
-- 평야(PLAIN) ~65% 쾌적한 여백 + 연속 산맥 능선 + 연속 강줄기 + 군집 자원지(숲/농장/철광/채석)
-- 이미 점령된 영토와 5대 기부 성채는 절대 훼손하지 않음!

WITH biome AS (
  SELECT
    t.season_id,
    t.q,
    t.r,
    (
      (t.q BETWEEN 5 AND 11 AND t.r BETWEEN 6 AND 11 AND ((t.q + t.r) BETWEEN 13 AND 19)) OR
      (t.q BETWEEN 21 AND 26 AND t.r BETWEEN 11 AND 14 AND ABS((t.q - 21) - (t.r - 11)) <= 2) OR
      (t.q BETWEEN 14 AND 19 AND t.r BETWEEN 28 AND 32 AND ABS((t.q - 14) - (t.r - 28)) <= 2)
    ) AS is_mountain,
    (
      (t.r BETWEEN 12 AND 15 AND ABS(t.r - (13 + ROUND(SIN(t.q * 0.25) * 1.5)::INT)) = 0 AND t.q BETWEEN 3 AND 35) OR
      (t.r BETWEEN 26 AND 29 AND ABS(t.r - (27 + ROUND(COS(t.q * 0.22) * 1.4)::INT)) = 0 AND t.q BETWEEN 6 AND 37)
    ) AS is_river,
    ABS((t.q * 37 + t.r * 73 + (t.q / 2) * 19 + (t.r / 2) * 29) % 100) AS h,
    (ABS(t.q - 20) + ABS(t.r - 20)) AS dist_center
  FROM vertical_game.hex_tiles t
  WHERE t.city_id IS NULL
    AND t.owner_player_id IS NULL
),
classified AS (
  SELECT
    b.season_id,
    b.q,
    b.r,
    b.dist_center,
    CASE
      WHEN b.is_river AND b.q IN (12, 18, 25, 30) THEN 'PASS'
      WHEN b.is_river THEN 'RIVER'
      WHEN b.is_mountain THEN 'MOUNTAIN'
      WHEN b.h < 6  THEN 'FARM'
      WHEN b.h < 12 THEN 'FOREST'
      WHEN b.h < 18 THEN 'IRON'
      WHEN b.h < 24 THEN 'QUARRY'
      ELSE 'PLAIN'
    END AS new_terrain
  FROM biome b
),
leveled AS (
  SELECT
    c.season_id,
    c.q,
    c.r,
    c.new_terrain,
    CASE c.new_terrain
      WHEN 'FARM'   THEN 'FOOD'
      WHEN 'FOREST' THEN 'WOOD'
      WHEN 'IRON'   THEN 'IRON'
      WHEN 'QUARRY' THEN 'STONE'
      WHEN 'PLAIN'  THEN 'FOOD'
      ELSE NULL
    END AS new_res_type,
    CASE
      WHEN c.new_terrain IN ('MOUNTAIN', 'RIVER') THEN 0
      WHEN c.new_terrain = 'PASS' THEN 6 + ((c.q + c.r) % 3)
      WHEN c.new_terrain = 'PLAIN' THEN 1 + ((c.q * 3 + c.r * 5) % 2)
      ELSE GREATEST(1, LEAST(10,
        CASE
          WHEN c.dist_center <= 6  THEN 7 + ((c.q * 7 + c.r * 13) % 4)
          WHEN c.dist_center <= 13 THEN 4 + ((c.q * 11 + c.r * 5) % 6)
          WHEN c.dist_center <= 20 THEN 2 + ((c.q * 5 + c.r * 17) % 6)
          ELSE 1 + ((c.q * 3 + c.r * 11) % 4)
        END
      ))
    END AS new_level
  FROM classified c
)
UPDATE vertical_game.hex_tiles t
SET
  terrain = l.new_terrain,
  resource_type = l.new_res_type,
  resource_level = l.new_level,
  garrison_power = CASE
    WHEN l.new_level = 0 THEN 0
    WHEN l.new_level = 1 THEN 120
    WHEN l.new_level = 2 THEN 260
    WHEN l.new_level = 3 THEN 520
    WHEN l.new_level = 4 THEN 950
    WHEN l.new_level = 5 THEN 1500
    WHEN l.new_level = 6 THEN 2400
    WHEN l.new_level = 7 THEN 3600
    WHEN l.new_level = 8 THEN 5200
    WHEN l.new_level = 9 THEN 7200
    ELSE 9800
  END
FROM leveled l
WHERE t.season_id = l.season_id AND t.q = l.q AND t.r = l.r;
