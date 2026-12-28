import {
  buildStarterTerritoryCoords,
  formatNewbieShieldRemaining,
  isPlayerUnderNewbieShield,
  selectNewPlayerSpawnCoord,
} from "../services/new-player-spawn-policy";
import { CHEONHA_FACTION_SPAWN_COORDS, CHEONHA_MAP_SIZE } from "../services/cheonha-s1-world.service";
import { generateSurroundingForwardCamps } from "../services/bowling-strike-scatter.service";
import { getProvinceForCoord } from "../services/map-footprint-policy";
import { resolveProvinceZoneAtCoord } from "../services/s1-province-map";
import type { TerrainType } from "../entities/game-models";

function makeGridTiles(
  coords: Array<{
    q: number;
    r: number;
    terrain?: TerrainType;
    ownerPlayerId?: string | null;
    cityId?: string | null;
    resourceLevel?: number;
  }>
) {
  return coords.map((c) => ({
    q: c.q,
    r: c.r,
    terrain: c.terrain ?? ("PLAIN" as TerrainType),
    ownerPlayerId: c.ownerPlayerId ?? null,
    cityId: c.cityId ?? null,
    resourceLevel: c.resourceLevel ?? 2,
  }));
}

function addPatch(
  list: Array<{
    q: number;
    r: number;
    terrain?: TerrainType;
    ownerPlayerId?: string | null;
    cityId?: string | null;
    resourceLevel?: number;
  }>,
  centerQ: number,
  centerR: number,
  radius = 3,
  resourceLevel = 2
) {
  for (let dq = -radius; dq <= radius; dq += 1) {
    for (let dr = -radius; dr <= radius; dr += 1) {
      list.push({ q: centerQ + dq, r: centerR + dr, resourceLevel });
    }
  }
}

describe("new-player-spawn-policy (신규 유저 1존 출생주 2×2 주성 배정 & 보호막)", () => {
  test("위·촉·오 진영 선택에 따라 각 진영의 1존(출생주) 권역 근처에 배정한다", () => {
    const raw: Parameters<typeof makeGridTiles>[0] = [];
    // 중앙 3존(사예) 후보 + 3개 출생주 후보를 모두 배치
    addPatch(raw, 60, 60, 3, 9);
    addPatch(raw, CHEONHA_FACTION_SPAWN_COORDS.SHU.q, CHEONHA_FACTION_SPAWN_COORDS.SHU.r, 3, 2);
    addPatch(raw, CHEONHA_FACTION_SPAWN_COORDS.WEI.q, CHEONHA_FACTION_SPAWN_COORDS.WEI.r, 3, 2);
    addPatch(raw, CHEONHA_FACTION_SPAWN_COORDS.WU.q, CHEONHA_FACTION_SPAWN_COORDS.WU.r, 3, 2);
    const tiles = makeGridTiles(raw);

    const shu = selectNewPlayerSpawnCoord({
      tiles,
      players: [],
      mapSize: CHEONHA_MAP_SIZE,
      loungeFaction: "SHU",
      seedKey: "user-shu",
    });
    const wei = selectNewPlayerSpawnCoord({
      tiles,
      players: [],
      mapSize: CHEONHA_MAP_SIZE,
      loungeFaction: "WEI",
      seedKey: "user-wei",
    });
    const wu = selectNewPlayerSpawnCoord({
      tiles,
      players: [],
      mapSize: CHEONHA_MAP_SIZE,
      loungeFaction: "WU",
      seedKey: "user-wu",
    });

    expect(shu?.matchedBirthZone).toBe(true);
    expect(wei?.matchedBirthZone).toBe(true);
    expect(wu?.matchedBirthZone).toBe(true);
    expect(resolveProvinceZoneAtCoord(shu!.q, shu!.r, CHEONHA_MAP_SIZE).region.tier).toBe("STARTING");
    expect(Math.hypot(shu!.q - CHEONHA_FACTION_SPAWN_COORDS.SHU.q, shu!.r - CHEONHA_FACTION_SPAWN_COORDS.SHU.r)).toBeLessThanOrEqual(4);
    expect(Math.hypot(wei!.q - CHEONHA_FACTION_SPAWN_COORDS.WEI.q, wei!.r - CHEONHA_FACTION_SPAWN_COORDS.WEI.r)).toBeLessThanOrEqual(4);
    expect(Math.hypot(wu!.q - CHEONHA_FACTION_SPAWN_COORDS.WU.q, wu!.r - CHEONHA_FACTION_SPAWN_COORDS.WU.r)).toBeLessThanOrEqual(4);
  });

  test("2×2 주성 풋프린트 중 1칸이라도 강·산맥·타인 소유면 배제하고 온전한 2×2 부지만 선택한다", () => {
    const tiles = makeGridTiles([
      // (24,84) 2×2는 (25,85)가 RIVER라 불가
      { q: 24, r: 84 },
      { q: 25, r: 84 },
      { q: 24, r: 85 },
      { q: 25, r: 85, terrain: "RIVER" },
      // (28,84) 2×2는 4칸 모두 평야
      { q: 28, r: 84 },
      { q: 29, r: 84 },
      { q: 28, r: 85 },
      { q: 29, r: 85 },
    ]);

    const res = selectNewPlayerSpawnCoord({
      tiles,
      players: [],
      mapSize: CHEONHA_MAP_SIZE,
      loungeFaction: "SHU",
      seedKey: "user-river-check",
    });

    expect(res).not.toBeNull();
    expect(res!.q).toBe(28);
    expect(res!.r).toBe(84);
  });

  test("120×120 맵에서 40 초과 좌표(오나라 95,84)도 2×2 본체 4칸 + 외곽 발판 초기 영토를 정상 생성한다", () => {
    const coords = buildStarterTerritoryCoords(95, 84, CHEONHA_MAP_SIZE);
    const keys = new Set(coords.map((c) => c.key()));
    expect(keys.has("95,84")).toBe(true);
    expect(keys.has("96,84")).toBe(true);
    expect(keys.has("95,85")).toBe(true);
    expect(keys.has("96,85")).toBe(true);
    expect(coords.length).toBe(8);
  });

  test("신규/유배 보호막 활성 판정 및 잔여 시간 라벨 포맷이 정확하다", () => {
    const nowMs = Date.UTC(2026, 11, 28, 9, 0, 0);
    const activeMin = { newbieShieldUntil: new Date(nowMs + 45 * 60_000).toISOString() };
    const activeHour = { newbieShieldUntil: new Date(nowMs + 5 * 3600_000).toISOString() };
    const expired = { newbieShieldUntil: new Date(nowMs - 60_000).toISOString() };

    expect(isPlayerUnderNewbieShield(activeMin, nowMs)).toBe(true);
    expect(formatNewbieShieldRemaining(activeMin, nowMs)).toBe("45분");
    expect(formatNewbieShieldRemaining(activeHour, nowMs)).toBe("5시간");
    expect(isPlayerUnderNewbieShield(expired, nowMs)).toBe(false);
    expect(formatNewbieShieldRemaining(expired, nowMs)).toBeNull();
  });

  test("120×120 월드맵 중앙 낙양(60,60)에서 전방 막사 9개 및 주(SILI) 판정이 40×40 잘림 없이 동작한다", () => {
    const camps = generateSurroundingForwardCamps({ centerQ: 60, centerR: 60, count: 9 });
    expect(camps.length).toBe(9);
    expect(getProvinceForCoord(60, 60).code).toBe("SILI");
  });
});
