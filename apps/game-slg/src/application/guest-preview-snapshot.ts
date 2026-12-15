import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import type {
  PlayerEntity,
  PlayerGeneralEntity,
  SquadEntity,
} from "@/domain/entities/game-models";
import {
  PLAYER_LOOP_NUMBERS,
  scaleLegacyPowerTo1000,
} from "@/domain/services/player-loop-config";

const PREFERRED_PREVIEW_CODES = [
  "LU_BU",
  "GUAN_YU",
  "ZHANG_FEI",
  "CAO_CAO",
  "LIU_BEI",
  "SUN_QUAN",
] as const;

/**
 * 비로그인 게스트 프리뷰(기획 검토용) 전용 메모리 스냅샷 주입기
 * - 실제 DB에 어떤 쓰기/결제/운영 데이터 변경도 수행하지 않습니다.
 * - UI 상단에 반드시 DEMO / PREVIEW 배지와 함께 노출합니다.
 */
export function applyGuestPreviewSnapshot(snapshot: WorldSnapshotDto): WorldSnapshotDto {
  if (snapshot.myPlayer) return snapshot;

  const nowIso = snapshot.serverNowIso;
  const previewPlayerId = "guest-preview-readonly";
  const anchorCity = snapshot.cities[0];
  const homeQ = anchorCity ? Math.max(2, anchorCity.centerQ - 5) : 16;
  const homeR = anchorCity ? Math.max(2, anchorCity.centerR - 4) : 16;

  // 주성 2×2 외곽에서 충분히 떨어진 서로 다른 방향의 육지 타일 선택 (본성·본성 이름표와 겹침 0건!)
  const occupiedCheck = (q: number, r: number): boolean =>
    q >= homeQ - 1 && q <= homeQ + 2 && r >= homeR - 1 && r <= homeR + 2;
  const campCandidates = [
    { q: homeQ + 3, r: homeR },
    { q: homeQ - 2, r: homeR + 1 },
    { q: homeQ + 2, r: homeR - 2 },
    { q: homeQ - 2, r: homeR - 1 },
  ];
  const squadCandidates = [
    { q: homeQ + 3, r: homeR - 2 },
    { q: homeQ - 3, r: homeR + 2 },
    { q: homeQ + 4, r: homeR + 1 },
    { q: homeQ - 2, r: homeR - 2 },
    { q: homeQ + 3, r: homeR + 2 },
  ];
  const tileByKey = new Map(snapshot.tiles.map((t) => [`${t.q},${t.r}`, t]));
  const isCleanLand = ({ q, r }: { q: number; r: number }): boolean => {
    if (occupiedCheck(q, r)) return false;
    const t = tileByKey.get(`${q},${r}`);
    if (!t || t.cityId || t.terrain === "MOUNTAIN" || t.terrain === "RIVER") return false;
    // 성채 공성 교전 배지·명패와 부대 이름표(조조 8,400 등)가 겹치지 않도록 성채 중심과 최소 4타일 이격
    for (const c of snapshot.cities) {
      if (Math.abs(c.centerQ - q) + Math.abs(c.centerR - r) < 4) return false;
    }
    return true;
  };
  const openCamps = campCandidates.filter(isCleanLand);
  const openSquads = squadCandidates.filter(isCleanLand);
  const campKeys = new Set(openCamps.slice(0, 2).map((c) => `${c.q},${c.r}`));
  const squad1Coord = openSquads[0] ?? { q: homeQ + 3, r: homeR - 2 };
  const squad2Coord = openSquads[1] ?? { q: homeQ - 3, r: homeR + 2 };

  const previewTiles = snapshot.tiles.map((t) => {
    const key = `${t.q},${t.r}`;
    if (campKeys.has(key)) {
      return {
        ...t,
        ownerPlayerId: previewPlayerId,
        buildingType: "FORT" as const,
      };
    }
    return t;
  });

  const previewPlayer: PlayerEntity = {
    id: previewPlayerId,
    seasonId: snapshot.season.id,
    userId: null,
    nickname: "[DEMO] 프리뷰 관람 군주",
    factionType: "USER",
    allianceId: null,
    colorHex: "#D97706",
    homeQ,
    homeR,
    resources: { food: 48000, wood: 45000, iron: 42000, stone: 39000, gold: 12000 },
    hourlyRates: { food: 1800, wood: 1650, iron: 1500, stone: 1350, gold: 400 },
    storageCap: 120000,
    reserveTroops: scaleLegacyPowerTo1000(18000),
    maxReserveTroops: scaleLegacyPowerTo1000(30000),
    woundedTroops: 0,
    fameMaxTiles: 25,
    buildings: {
      hall: 5,
      farm: 5,
      lumber: 5,
      iron_mine: 5,
      quarry: 5,
      warehouse: 5,
      barracks: 5,
      wall: 5,
    },
    gachaPityCount: 12,
    claimedQuests: [],
    claimedChronicles: [],
    lastFreeSummonAt: null,
    policyCode: "STRONG_ARMY",
    lastExpeditionAt: null,
    tacticPoints: 2400,
    lastSyncedAt: nowIso,
    newbieShieldUntil: nowIso,
  };

  const pickedGenerals = PREFERRED_PREVIEW_CODES.map((code) =>
    snapshot.allGenerals.find((g) => g.code === code)
  ).filter((g): g is NonNullable<typeof g> => Boolean(g));

  const fallbackGenerals =
    pickedGenerals.length >= 6
      ? pickedGenerals
      : [
          ...pickedGenerals,
          ...snapshot.allGenerals.filter(
            (g) => !pickedGenerals.some((picked) => picked.id === g.id)
          ),
        ].slice(0, 6);

  const previewGenerals: PlayerGeneralEntity[] = fallbackGenerals.map((general, idx) => ({
    id: `guest-pg-${idx + 1}`,
    playerId: previewPlayerId,
    generalId: general.id,
    level: 30 - idx,
    exp: 0,
    stamina: PLAYER_LOOP_NUMBERS.MAX_STAMINA,
    stars: 2,
    isAwakened: idx < 3,
    tacticLevel: 5,
    general,
  }));

  const previewSquads: SquadEntity[] = [
    {
      id: "guest-squad-1",
      playerId: previewPlayerId,
      slotIndex: 1,
      name: "[DEMO] 제1군 · 무쌍 선봉",
      troopType: "CAVALRY",
      formation: "FISH_SCALE",
      commanderPgId: previewGenerals[0]?.id ?? null,
      vice1PgId: previewGenerals[1]?.id ?? null,
      vice2PgId: previewGenerals[2]?.id ?? null,
      troopsCount: PLAYER_LOOP_NUMBERS.MAIN_SQUAD_POWER,
      maxTroops: PLAYER_LOOP_NUMBERS.MAIN_SQUAD_POWER,
      status: "GARRISONED",
      currentQ: squad1Coord.q,
      currentR: squad1Coord.r,
    },
    {
      id: "guest-squad-2",
      playerId: previewPlayerId,
      slotIndex: 2,
      name: "[DEMO] 제2군 · 신궁 수비",
      troopType: "ARCHER",
      formation: "CRANE_WING",
      commanderPgId: previewGenerals[3]?.id ?? null,
      vice1PgId: previewGenerals[4]?.id ?? null,
      vice2PgId: previewGenerals[5]?.id ?? null,
      troopsCount: scaleLegacyPowerTo1000(8400),
      maxTroops: PLAYER_LOOP_NUMBERS.MAIN_SQUAD_POWER,
      status: "GARRISONED",
      currentQ: squad2Coord.q,
      currentR: squad2Coord.r,
    },
  ];

  return {
    ...snapshot,
    tiles: previewTiles,
    players: [...snapshot.players, previewPlayer],
    myPlayer: previewPlayer,
    myGenerals: previewGenerals,
    mySquads: previewSquads,
  };
}
