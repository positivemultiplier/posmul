import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import type {
  PlayerEntity,
  PlayerGeneralEntity,
  SquadEntity,
} from "@/domain/entities/game-models";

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
  const homeQ = anchorCity ? Math.max(1, anchorCity.centerQ - 2) : 20;
  const homeR = anchorCity ? Math.max(1, anchorCity.centerR - 2) : 20;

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
    reserveTroops: 18000,
    maxReserveTroops: 30000,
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
    stamina: 120,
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
      troopsCount: 9000,
      maxTroops: 9000,
      status: "IDLE",
      currentQ: homeQ,
      currentR: homeR,
    },
    {
      id: "guest-squad-2",
      playerId: previewPlayerId,
      slotIndex: 2,
      name: "[DEMO] 제2군 · 철벽 수비",
      troopType: "SHIELD",
      formation: "CRANE_WING",
      commanderPgId: previewGenerals[3]?.id ?? null,
      vice1PgId: previewGenerals[4]?.id ?? null,
      vice2PgId: previewGenerals[5]?.id ?? null,
      troopsCount: 8400,
      maxTroops: 9000,
      status: "IDLE",
      currentQ: homeQ,
      currentR: homeR,
    },
  ];

  return {
    ...snapshot,
    myPlayer: previewPlayer,
    myGenerals: previewGenerals,
    mySquads: previewSquads,
  };
}
