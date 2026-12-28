import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import { recalculateSquadsMaxTroops } from "@/domain/services/troop-capacity-policy";
import type {
  AllianceEntity,
  AllianceRallyEntity,
  GeneralEntity,
  PlayerEntity,
  PlayerGeneralEntity,
  SquadEntity,
} from "@/domain/entities/game-models";
import {
  PLAYER_LOOP_NUMBERS,
  scaleLegacyPowerTo1000,
} from "@/domain/services/player-loop-config";
import { getMainCastleFootprintCoords } from "@/domain/services/map-footprint-policy";
import { filterSeason1ThreeKingdomsGenerals } from "@/domain/services/season-macro-policy";

/** E-16: 시즌 1 삼국지 정통 27종 로스터 보장용 보충 시드 */
const SEASON1_ROSTER_27_SEEDS: ReadonlyArray<{
  readonly code: string;
  readonly name: string;
  readonly faction: "WEI" | "SHU" | "WU" | "QUN";
  readonly rarity: number;
  readonly might: number;
  readonly intellect: number;
  readonly leadership: number;
  readonly speed: number;
  readonly bestTroop: "CAVALRY" | "SPEAR" | "ARCHER" | "SHIELD";
  readonly skillName: string;
}> = [
  { code: "LU_BU", name: "여포", faction: "QUN", rarity: 5, might: 100, intellect: 38, leadership: 88, speed: 95, bestTroop: "CAVALRY", skillName: "천하무쌍" },
  { code: "GUAN_YU", name: "관우", faction: "SHU", rarity: 5, might: 97, intellect: 80, leadership: 94, speed: 86, bestTroop: "SPEAR", skillName: "청룡의 위엄" },
  { code: "ZHANG_FEI", name: "장비", faction: "SHU", rarity: 5, might: 98, intellect: 45, leadership: 86, speed: 84, bestTroop: "SPEAR", skillName: "연인포효" },
  { code: "ZHAO_YUN", name: "조운", faction: "SHU", rarity: 5, might: 96, intellect: 78, leadership: 92, speed: 94, bestTroop: "CAVALRY", skillName: "일신시담" },
  { code: "LIU_BEI", name: "유비", faction: "SHU", rarity: 5, might: 76, intellect: 84, leadership: 96, speed: 78, bestTroop: "SHIELD", skillName: "인덕재세" },
  { code: "ZHUGE_LIANG", name: "제갈량", faction: "SHU", rarity: 5, might: 44, intellect: 100, leadership: 95, speed: 82, bestTroop: "ARCHER", skillName: "신기묘산" },
  { code: "MA_CHAO", name: "마초", faction: "SHU", rarity: 5, might: 97, intellect: 52, leadership: 85, speed: 96, bestTroop: "CAVALRY", skillName: "소기장구" },
  { code: "HUANG_ZHONG", name: "황충", faction: "SHU", rarity: 5, might: 93, intellect: 65, leadership: 84, speed: 80, bestTroop: "ARCHER", skillName: "백보천양" },
  { code: "PANG_TONG", name: "방통", faction: "SHU", rarity: 5, might: 42, intellect: 97, leadership: 82, speed: 76, bestTroop: "ARCHER", skillName: "연환계" },
  { code: "CAO_CAO", name: "조조", faction: "WEI", rarity: 5, might: 78, intellect: 93, leadership: 98, speed: 85, bestTroop: "CAVALRY", skillName: "난세간웅" },
  { code: "SIMA_YI", name: "사마의", faction: "WEI", rarity: 5, might: 63, intellect: 98, leadership: 94, speed: 80, bestTroop: "SHIELD", skillName: "응시낭고" },
  { code: "ZHANG_LIAO", name: "장료", faction: "WEI", rarity: 5, might: 94, intellect: 82, leadership: 92, speed: 91, bestTroop: "CAVALRY", skillName: "함진돌격" },
  { code: "XIAHOU_DUN", name: "하후돈", faction: "WEI", rarity: 5, might: 92, intellect: 66, leadership: 89, speed: 84, bestTroop: "CAVALRY", skillName: "강렬담기" },
  { code: "GUO_JIA", name: "곽가", faction: "WEI", rarity: 5, might: 38, intellect: 96, leadership: 80, speed: 82, bestTroop: "ARCHER", skillName: "십승십패" },
  { code: "XU_CHU", name: "허저", faction: "WEI", rarity: 5, might: 96, intellect: 40, leadership: 84, speed: 76, bestTroop: "SHIELD", skillName: "호치" },
  { code: "DIAN_WEI", name: "전위", faction: "WEI", rarity: 5, might: 95, intellect: 39, leadership: 82, speed: 78, bestTroop: "SHIELD", skillName: "고지악래" },
  { code: "CAO_REN", name: "조인", faction: "WEI", rarity: 5, might: 86, intellect: 72, leadership: 93, speed: 74, bestTroop: "SHIELD", skillName: "팔문금쇄" },
  { code: "JIA_XU", name: "가후", faction: "WEI", rarity: 5, might: 48, intellect: 96, leadership: 83, speed: 84, bestTroop: "ARCHER", skillName: "위모혼란" },
  { code: "SUN_QUAN", name: "손권", faction: "WU", rarity: 5, might: 76, intellect: 86, leadership: 93, speed: 84, bestTroop: "ARCHER", skillName: "좌단동남" },
  { code: "ZHOU_YU", name: "주유", faction: "WU", rarity: 5, might: 74, intellect: 97, leadership: 94, speed: 88, bestTroop: "ARCHER", skillName: "신화계" },
  { code: "LU_XUN", name: "육손", faction: "WU", rarity: 5, might: 70, intellect: 96, leadership: 92, speed: 86, bestTroop: "ARCHER", skillName: "화소연영" },
  { code: "GAN_NING", name: "감녕", faction: "WU", rarity: 5, might: 94, intellect: 68, leadership: 86, speed: 90, bestTroop: "ARCHER", skillName: "금범백기" },
  { code: "TAISHI_CI", name: "태사자", faction: "WU", rarity: 5, might: 93, intellect: 70, leadership: 87, speed: 92, bestTroop: "ARCHER", skillName: "신사연격" },
  { code: "SUN_SHANGXIANG", name: "손상향", faction: "WU", rarity: 5, might: 89, intellect: 74, leadership: 82, speed: 93, bestTroop: "ARCHER", skillName: "궁요희" },
  { code: "HUANG_GAI", name: "황개", faction: "WU", rarity: 4, might: 86, intellect: 72, leadership: 85, speed: 78, bestTroop: "SHIELD", skillName: "고육계" },
  { code: "DIAO_CHAN", name: "초선", faction: "QUN", rarity: 5, might: 40, intellect: 90, leadership: 78, speed: 91, bestTroop: "ARCHER", skillName: "폐월" },
  { code: "HUA_TUO", name: "화타", faction: "QUN", rarity: 5, might: 35, intellect: 94, leadership: 82, speed: 84, bestTroop: "SHIELD", skillName: "청낭서" },
];

function ensureSeason1Roster27(existing: ReadonlyArray<GeneralEntity>): GeneralEntity[] {
  const s1 = [...filterSeason1ThreeKingdomsGenerals(existing)];
  const existingCodes = new Set(s1.map((g) => g.code));
  for (const seed of SEASON1_ROSTER_27_SEEDS) {
    if (s1.length >= 27) break;
    if (existingCodes.has(seed.code)) continue;
    existingCodes.add(seed.code);
    s1.push({
      id: `seed-s1-${seed.code.toLowerCase()}`,
      code: seed.code,
      name: seed.name,
      faction: seed.faction,
      rarity: seed.rarity,
      might: seed.might,
      intellect: seed.intellect,
      leadership: seed.leadership,
      speed: seed.speed,
      aptitudes: {
        CAVALRY: seed.bestTroop === "CAVALRY" ? "S" : "A",
        SPEAR: seed.bestTroop === "SPEAR" ? "S" : "A",
        ARCHER: seed.bestTroop === "ARCHER" ? "S" : "A",
        SHIELD: seed.bestTroop === "SHIELD" ? "S" : "A",
        SIEGE: "B",
      },
      skillName: seed.skillName,
      skillType: "ACTIVE",
      skillDesc: `${seed.name}의 삼국지 고유 전법`,
      skillRate: 45,
      skillPower: 185,
      portraitUrl: null,
    });
  }
  return s1;
}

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
  const homeFootprintKeys = new Set(
    getMainCastleFootprintCoords(homeQ, homeR).map((pt) => `${pt.q},${pt.r}`)
  );
  const squad1Coord = openSquads[0] ?? { q: homeQ + 3, r: homeR - 2 };
  const squad2Coord = openSquads[1] ?? { q: homeQ - 3, r: homeR + 2 };

  // Cycle 1-1: 내 본성에서 거리 5~9 범위에 실제 AI 군벌 3세력(조조·손권·여포) 영토 클러스터(각 4~5타일 + 중심 전진 막사) 시딩!
  const existingAiPlayers = snapshot.players.filter((p) => p.factionType === "AI");
  const fallbackAiSeeds: PlayerEntity[] = [
    {
      id: "ai-wei-caocao",
      seasonId: snapshot.season.id,
      userId: null,
      nickname: "조조 위군",
      factionType: "AI",
      aiTier: "L1_EMPIRE",
      allianceId: null,
      colorHex: "#2563EB",
      homeQ: Math.min(37, homeQ + 7),
      homeR: Math.max(2, homeR - 4),
      resources: { food: 20000, wood: 20000, iron: 18000, stone: 18000, gold: 2000 },
      hourlyRates: { food: 1200, wood: 1200, iron: 1000, stone: 1000, gold: 200 },
      storageCap: 50000,
      reserveTroops: 3000,
      maxReserveTroops: 5000,
      woundedTroops: 0,
      fameMaxTiles: 30,
      buildings: { hall: 4, farm: 3, lumber: 3, iron_mine: 3, quarry: 3, warehouse: 3, barracks: 4, wall: 3 },
      gachaPityCount: 0,
      claimedQuests: [],
      lastFreeSummonAt: null,
      policyCode: "STRONG_ARMY",
      lastExpeditionAt: null,
      tacticPoints: 1000,
      lastSyncedAt: nowIso,
      newbieShieldUntil: nowIso,
    },
    {
      id: "ai-wu-sunquan",
      seasonId: snapshot.season.id,
      userId: null,
      nickname: "손권 오군",
      factionType: "AI",
      aiTier: "L1_EMPIRE",
      allianceId: null,
      colorHex: "#DC2626",
      homeQ: Math.min(37, homeQ + 6),
      homeR: Math.min(37, homeR + 6),
      resources: { food: 20000, wood: 20000, iron: 18000, stone: 18000, gold: 2000 },
      hourlyRates: { food: 1200, wood: 1200, iron: 1000, stone: 1000, gold: 200 },
      storageCap: 50000,
      reserveTroops: 3000,
      maxReserveTroops: 5000,
      woundedTroops: 0,
      fameMaxTiles: 30,
      buildings: { hall: 4, farm: 3, lumber: 3, iron_mine: 3, quarry: 3, warehouse: 3, barracks: 4, wall: 3 },
      gachaPityCount: 0,
      claimedQuests: [],
      lastFreeSummonAt: null,
      policyCode: "STRONG_ARMY",
      lastExpeditionAt: null,
      tacticPoints: 1000,
      lastSyncedAt: nowIso,
      newbieShieldUntil: nowIso,
    },
    {
      id: "ai-qun-lubu",
      seasonId: snapshot.season.id,
      userId: null,
      nickname: "여포 군벌",
      factionType: "AI",
      aiTier: "L2_WARLORD",
      allianceId: null,
      colorHex: "#9333EA",
      homeQ: Math.max(2, homeQ - 6),
      homeR: Math.max(2, homeR - 3),
      resources: { food: 18000, wood: 18000, iron: 16000, stone: 16000, gold: 1500 },
      hourlyRates: { food: 1000, wood: 1000, iron: 900, stone: 900, gold: 150 },
      storageCap: 50000,
      reserveTroops: 2600,
      maxReserveTroops: 4500,
      woundedTroops: 0,
      fameMaxTiles: 25,
      buildings: { hall: 3, farm: 3, lumber: 3, iron_mine: 3, quarry: 3, warehouse: 3, barracks: 3, wall: 3 },
      gachaPityCount: 0,
      claimedQuests: [],
      lastFreeSummonAt: null,
      policyCode: "STRONG_ARMY",
      lastExpeditionAt: null,
      tacticPoints: 800,
      lastSyncedAt: nowIso,
      newbieShieldUntil: nowIso,
    },
  ];
  const addedAiPlayers: PlayerEntity[] = [];
  const frontierAiFactions: PlayerEntity[] = [...existingAiPlayers.slice(0, 3)];
  for (const fb of fallbackAiSeeds) {
    if (frontierAiFactions.length >= 3) break;
    if (!snapshot.players.some((p) => p.id === fb.id)) {
      frontierAiFactions.push(fb);
      addedAiPlayers.push(fb);
    }
  }

  const aiTileOwnerMap = new Map<string, { readonly playerId: string; readonly isFort: boolean }>();
  const clusterAnchors = [
    { q: Math.min(36, homeQ + 6), r: Math.max(3, homeR - 4) },
    { q: Math.min(36, homeQ + 5), r: Math.min(36, homeR + 6) },
    { q: Math.max(3, homeQ - 6), r: Math.max(3, homeR - 2) },
  ];
  const clusterOffsets = [
    [0, 0],
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;

  frontierAiFactions.slice(0, 3).forEach((aiP, idx) => {
    const anchor = clusterAnchors[idx]!;
    for (let oi = 0; oi < clusterOffsets.length; oi++) {
      const [dq, dr] = clusterOffsets[oi]!;
      const tq = anchor.q + dq;
      const tr = anchor.r + dr;
      const k = `${tq},${tr}`;
      if (homeFootprintKeys.has(k) || campKeys.has(k) || aiTileOwnerMap.has(k)) continue;
      const distHome = Math.abs(tq - homeQ) + Math.abs(tr - homeR);
      if (distHome < 5) continue;
      const t = tileByKey.get(k);
      if (!t || t.cityId || t.terrain === "MOUNTAIN" || t.terrain === "RIVER" || t.ownerPlayerId) continue;
      aiTileOwnerMap.set(k, { playerId: aiP.id, isFort: oi === 0 });
    }
  });

  const previewTiles = snapshot.tiles.map((t) => {
    const key = `${t.q},${t.r}`;
    if (t.q === homeQ && t.r === homeR) {
      return {
        ...t,
        ownerPlayerId: previewPlayerId,
      };
    }
    if (campKeys.has(key)) {
      return {
        ...t,
        ownerPlayerId: previewPlayerId,
        buildingType: "FORT" as const,
      };
    }
    const aiAssign = aiTileOwnerMap.get(key);
    if (aiAssign) {
      return {
        ...t,
        ownerPlayerId: aiAssign.playerId,
        buildingType: aiAssign.isFort ? ("FORT" as const) : t.buildingType,
      };
    }
    return t;
  });

  const previewPlayer: PlayerEntity = {
    id: previewPlayerId,
    seasonId: snapshot.season.id,
    userId: null,
    nickname: "[게스트] 중원 도전자",
    factionType: "USER",
    allianceId: null,
    colorHex: "#D97706",
    homeQ,
    homeR,
    resources: { food: 12000, wood: 12000, iron: 10000, stone: 10000, gold: 3000 },
    hourlyRates: { food: 1200, wood: 1200, iron: 1000, stone: 1000, gold: 300 },
    storageCap: 50000,
    reserveTroops: scaleLegacyPowerTo1000(18000),
    maxReserveTroops: scaleLegacyPowerTo1000(30000),
    woundedTroops: 0,
    fameMaxTiles: 25,
    buildings: {
      hall: 2,
      farm: 2,
      lumber: 2,
      iron_mine: 2,
      quarry: 2,
      warehouse: 2,
      barracks: 2,
      wall: 2,
    },
    gachaPityCount: 12,
    claimedQuests: [],
    claimedChronicles: [],
    lastFreeSummonAt: null,
    policyCode: "STRONG_ARMY",
    lastExpeditionAt: null,
    tacticPoints: 2400,
    lastSyncedAt: nowIso,
    newbieShieldUntil: new Date(Date.now() + 60 * 60_000).toISOString(),
  };

  const roster27 = ensureSeason1Roster27(snapshot.allGenerals);

  const pickedGenerals = PREFERRED_PREVIEW_CODES.map((code) =>
    roster27.find((g) => g.code === code)
  ).filter((g): g is NonNullable<typeof g> => Boolean(g));

  const fallbackGenerals =
    pickedGenerals.length >= 6
      ? pickedGenerals
      : [
          ...pickedGenerals,
          ...roster27.filter(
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

  const rawPreviewSquads: SquadEntity[] = [
    {
      id: "guest-squad-1",
      playerId: previewPlayerId,
      slotIndex: 1,
      name: "제1군 · 무쌍 선봉",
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
      name: "제2군 · 신궁 수비",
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
  const previewSquads: SquadEntity[] = recalculateSquadsMaxTroops({
    squads: rawPreviewSquads,
    generals: previewGenerals,
    barracksLevel: previewPlayer.buildings.barracks ?? 2,
  });

  const seededAlliances: AllianceEntity[] =
    snapshot.alliances.length >= 3
      ? snapshot.alliances
      : [
          ...snapshot.alliances,
          ...(
            [
              {
                id: "guest-ally-shu",
                seasonId: snapshot.season.id,
                name: "도원결의",
                tag: "촉한",
                bannerColor: "#16A34A",
                leaderPlayerId: "ai-shu-leader",
                totalDonatedKrw: 1850000,
                memberCount: 14,
                notice: "공병대·운송대 낙양 (60, 60) 공성 도로 합동 집결 중!",
              },
              {
                id: "guest-ally-wei",
                seasonId: snapshot.season.id,
                name: "조위철기",
                tag: "위무",
                bannerColor: "#2563EB",
                leaderPlayerId: "ai-wei-leader",
                totalDonatedKrw: 1620000,
                memberCount: 12,
                notice: "관문 돌파 선봉 및 기병 연참 지원!",
              },
              {
                id: "guest-ally-wu",
                seasonId: snapshot.season.id,
                name: "오월수군",
                tag: "강동",
                bannerColor: "#DC2626",
                leaderPlayerId: "ai-wu-leader",
                totalDonatedKrw: 1480000,
                memberCount: 11,
                notice: "부두 병목 방어 및 충차 호위 합류 환영!",
              },
            ] as AllianceEntity[]
          ).filter((a) => !snapshot.alliances.some((ex) => ex.id === a.id)),
        ];

  const anchorTargetQ = anchorCity?.centerQ ?? 20;
  const anchorTargetR = anchorCity?.centerR ?? 20;
  const seededRallies: AllianceRallyEntity[] =
    snapshot.activeRallies.length > 0
      ? snapshot.activeRallies
      : [
          {
            id: "guest-rally-luoyang-1",
            seasonId: snapshot.season.id,
            allianceId: seededAlliances[0]?.id ?? "guest-ally-shu",
            allianceTag: seededAlliances[0]?.tag ?? "촉한",
            leaderPlayerId: "ai-shu-leader",
            leaderNickname: "제갈량",
            targetQ: anchorTargetQ,
            targetR: anchorTargetR,
            targetName: anchorCity?.name ?? "낙양",
            targetBossId: null,
            targetCityId: anchorCity?.id ?? null,
            launchesAt: new Date(Date.parse(nowIso) + 180_000).toISOString(),
            status: "GATHERING",
            totalTroops: 2400,
            memberCount: 3,
            memberPlayerIds: ["ai-shu-leader", "ai-guan", "ai-zhang"],
          },
        ];

  return {
    ...snapshot,
    season: {
      ...snapshot.season,
      // B-5 · A-4: 게스트 기본 배속은 1x 정본으로 시작(표시된 22초 행군이 3초 즉시 판정되는 문제 방지!)
      speedMultiplier: 1,
    },
    allGenerals: roster27,
    alliances: seededAlliances,
    activeRallies: seededRallies,
    tiles: previewTiles,
    players: [...snapshot.players, ...addedAiPlayers, previewPlayer],
    myPlayer: previewPlayer,
    myGenerals: previewGenerals,
    mySquads: previewSquads,
  };
}
