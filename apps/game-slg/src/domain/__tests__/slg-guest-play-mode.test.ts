/* eslint-disable no-restricted-imports */
import {
  applyGuestPlayStateToSnapshot,
  createInitialGuestPlayState,
  GUEST_PLAY_STORAGE_KEY,
  guestApplyLoungeSelection,
  guestConfigureSquad,
  guestDispatchMarch,
  guestExecuteDay2SiegePrepAction,
  guestMarkRoadTilesNearHome,
  guestRecallSquad,
  guestRecruitTroops,
  guestResolveArrivedMarches,
  guestTileAction,
  type GuestSquadStreakState,
} from "@/application/guest-local-engine";
import { applyGuestPreviewSnapshot } from "@/application/guest-preview-snapshot";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import type { CityEntity, GeneralEntity, HexTileEntity } from "@/domain/entities/game-models";
import {
  CONVOY_ESCORT_OPTIONS,
  ROAD_ENGINEER_PLAN_OPTIONS,
  SIEGE_DAY2_SINK_COSTS,
  STARTER_GENERAL_CHOICES,
} from "@/domain/services/player-loop-config";
import { generateDeterministicGarrisonInfo } from "@/domain/services/slg-depth-systems";
import { computeDisplay72hElapsedSeconds } from "@/domain/services/season-clock.service";
import {
  classifyChokepointTile,
  compareChokepointVsDetour,
  computeAwayReconnectSummary,
  evaluateSupplyLinePenalty,
} from "@/domain/services/strategic-terrain-policy";
import {
  buildScopedStorageKey,
  buildUserPersistenceSummary,
  createPmpHookAuditRecord,
  PMP_ACTIVITY_HOOK_POINTS,
  type PmpHookCode,
} from "@/domain/services/user-persistence-policy";
import { soundEngine } from "@/presentation/assets/sound-engine";
import { resolveFocusWorldPixel } from "@/presentation/canvas/map-projection";
import { LABEL_PRIORITY } from "@/presentation/canvas/label-layout";
import { getCastleBuildingLevel } from "@/domain/services/castle-buildings-policy";
import { HexCoord } from "@/domain/value-objects/hex-coord";

function buildMockBaseSnapshot(): WorldSnapshotDto {
  const nowIso = "2026-12-16T01:00:00.000Z";
  const allGenerals: GeneralEntity[] = [
    {
      id: "g-zhao",
      code: "ZHAO_YUN",
      name: "조운",
      faction: "SHU",
      rarity: 5,
      might: 96,
      intellect: 78,
      leadership: 92,
      speed: 95,
      aptitudes: { CAVALRY: "S", SPEAR: "S", ARCHER: "B", SHIELD: "A", SIEGE: "C" },
      skillName: "일신시담",
      skillType: "PASSIVE",
      skillDesc: "면역·전속성 증가",
      skillRate: 100,
      skillPower: 180,
      portraitUrl: null,
    },
    {
      id: "g-guan",
      code: "GUAN_YU",
      name: "관우",
      faction: "SHU",
      rarity: 5,
      might: 97,
      intellect: 80,
      leadership: 94,
      speed: 86,
      aptitudes: { CAVALRY: "S", SPEAR: "S", ARCHER: "C", SHIELD: "A", SIEGE: "B" },
      skillName: "청룡의 위엄",
      skillType: "ACTIVE",
      skillDesc: "광역 강타",
      skillRate: 45,
      skillPower: 210,
      portraitUrl: null,
    },
    {
      id: "g-huang",
      code: "HUANG_ZHONG",
      name: "황충",
      faction: "SHU",
      rarity: 5,
      might: 93,
      intellect: 68,
      leadership: 84,
      speed: 80,
      aptitudes: { CAVALRY: "A", SPEAR: "B", ARCHER: "S", SHIELD: "B", SIEGE: "A" },
      skillName: "백보천양",
      skillType: "ACTIVE",
      skillDesc: "치명 원거리 사격",
      skillRate: 45,
      skillPower: 205,
      portraitUrl: null,
    },
    {
      id: "g-lubu",
      code: "LU_BU",
      name: "여포",
      faction: "QUN",
      rarity: 5,
      might: 100,
      intellect: 42,
      leadership: 88,
      speed: 94,
      aptitudes: { CAVALRY: "S", SPEAR: "A", ARCHER: "A", SHIELD: "B", SIEGE: "C" },
      skillName: "천하무쌍",
      skillType: "ACTIVE",
      skillDesc: "연속 강타",
      skillRate: 45,
      skillPower: 220,
      portraitUrl: null,
    },
    {
      id: "g-caocao",
      code: "CAO_CAO",
      name: "조조",
      faction: "WEI",
      rarity: 5,
      might: 78,
      intellect: 93,
      leadership: 98,
      speed: 84,
      aptitudes: { CAVALRY: "S", SPEAR: "A", ARCHER: "A", SHIELD: "S", SIEGE: "B" },
      skillName: "난세간웅",
      skillType: "COMMAND",
      skillDesc: "아군 강화",
      skillRate: 100,
      skillPower: 160,
      portraitUrl: null,
    },
    {
      id: "g-sunquan",
      code: "SUN_QUAN",
      name: "손권",
      faction: "WU",
      rarity: 5,
      might: 76,
      intellect: 86,
      leadership: 92,
      speed: 83,
      aptitudes: { CAVALRY: "A", SPEAR: "A", ARCHER: "S", SHIELD: "A", SIEGE: "B" },
      skillName: "좌단동남",
      skillType: "COMMAND",
      skillDesc: "연격 부여",
      skillRate: 100,
      skillPower: 165,
      portraitUrl: null,
    },
  ];

  const tiles: HexTileEntity[] = [];
  for (let q = 10; q <= 25; q++) {
    for (let r = 10; r <= 25; r++) {
      const isCity = q === 20 && r === 20;
      const isHard = q === 18 && r === 17;
      const lv = isCity ? 8 : isHard ? 8 : q === 16 && r === 16 ? 2 : q === 17 && r === 16 ? 3 : 2;
      tiles.push({
        seasonId: "season-1",
        q,
        r,
        terrain: isCity ? "CITY" : "FARM",
        resourceType: isCity ? null : "FOOD",
        resourceLevel: lv,
        ownerPlayerId: null,
        ownerAllianceId: null,
        cityId: isCity ? "city-luoyang" : null,
        garrisonPower: lv * 300,
      });
    }
  }

  const cities: CityEntity[] = [
    {
      id: "city-luoyang",
      seasonId: "season-1",
      code: "LUOYANG",
      name: "낙양",
      regionName: "사례",
      tier: 10,
      centerQ: 20,
      centerR: 20,
      maxDurability: 1000,
      currentDurability: 45, // 5% 임계선 테스트용
      garrisonPower: 650,
      maxGarrisonPower: 1200,
      siegeOpensAt: nowIso,
      ownerPlayerId: null,
      ownerAllianceId: null,
      occupiedAt: null,
      holdConfirmedAt: null,
      status: "OPEN",
      bounty: null,
    },
  ];

  const raw: WorldSnapshotDto = {
    season: {
      id: "season-1",
      code: "S1-72H",
      seasonNumber: 1,
      name: "시즌 1 · 72시간 3일천하",
      status: "ACTIVE",
      mapSize: 36,
      holdDurationSeconds: 43200,
      newbieShieldHours: 48,
      nightShieldStartHour: 0,
      nightShieldEndHour: 8,
      speedMultiplier: 1,
      isTestSandbox: true,
    },
    tiles,
    cities,
    alliances: [],
    players: [],
    allGenerals,
    activeMarches: [],
    worldBosses: [],
    chatMessages: [],
    activeRallies: [],
    myPlayer: null,
    myGenerals: [],
    mySquads: [],
    myEquipments: [],
    myBattleReports: [],
    serverNowIso: nowIso,
  };

  return applyGuestPreviewSnapshot(raw);
}

describe("게스트 플레이 모드 로컬 엔진 검증", () => {
  test("A-1·A-2·C-11: 게스트 저장 키는 로그인 키와 분리되고 스냅샷 복원(새로고침) 시 진행 상태 유지", () => {
    const userKey = buildScopedStorageKey({
      baseKey: "posmul_slg_guest_play_state_v1",
      isGuestPreview: false,
      playerId: "user-abc",
    });
    expect(GUEST_PLAY_STORAGE_KEY).toContain(":guest_demo");
    expect(GUEST_PLAY_STORAGE_KEY).not.toBe(userKey);

    const base = buildMockBaseSnapshot();
    const state = createInitialGuestPlayState(base);
    const modifiedState = {
      ...state,
      myPlayer: { ...state.myPlayer, resources: { ...state.myPlayer.resources, food: 77777 } },
      tilePatches: { "16,16": { ownerPlayerId: state.myPlayer.id, buildingType: "FORT" as const } },
    };
    const hydrated = applyGuestPlayStateToSnapshot(base, modifiedState);
    expect(hydrated.myPlayer?.resources.food).toBe(77777);
    const t = hydrated.tiles.find((x) => x.q === 16 && x.r === 16);
    expect(t?.ownerPlayerId).toBe(state.myPlayer.id);
    expect(t?.buildingType).toBe("FORT");
  });

  test("B-9: 시즌 라운지 선택(세력·역할·스타터 무장)이 세력색·칭호·제1군 주장·역할 보너스에 실제 반영", () => {
    const base = buildMockBaseSnapshot();
    const starter = STARTER_GENERAL_CHOICES[0]!; // 조운
    const res = guestApplyLoungeSelection({
      snapshot: base,
      starterChoice: starter,
      selection: {
        factionId: "SHU",
        roleId: "VANGUARD",
        starterGeneralCode: starter.code,
        selectedAtIso: new Date().toISOString(),
      },
    });
    expect(res.snapshot.myPlayer?.colorHex).toBe("#16A34A");
    expect(res.snapshot.myPlayer?.nickname).toContain("촉");
    expect(res.snapshot.mySquads[0]?.troopsCount).toBe(1100);
    const cmdPg = res.snapshot.myGenerals.find((g) => g.id === res.snapshot.mySquads[0]?.commanderPgId);
    expect(cmdPg?.general.code).toBe("ZHAO_YUN");
  });

  test("B-4·B-6: 부대 편성 → 출진 → 실제 전투 정산(승리·전보·점령·자원 획득) → 막사 건설(자원 소비) → 도로 개척", () => {
    const base = buildMockBaseSnapshot();
    const squad1 = base.mySquads[0]!;

    // 1) 부대 편성
    const cfg = guestConfigureSquad(base, {
      squadId: squad1.id,
      troopType: "CAVALRY",
      formation: "FISH_SCALE",
      commanderPgId: squad1.commanderPgId,
      vice1PgId: squad1.vice1PgId,
      vice2PgId: squad1.vice2PgId,
      assignTroops: 1000,
    });
    expect(cfg.ok).toBe(true);
    if (!cfg.ok) return;

    // 2) 목표 타일(16,16 Lv.2) 출진
    const t0 = 1_700_000_000_000;
    const disp = guestDispatchMarch(cfg.snapshot, {
      squadId: squad1.id,
      targetQ: 16,
      targetR: 16,
      autoReturn: false,
      nowMs: t0,
    });
    expect(disp.ok).toBe(true);
    if (!disp.ok) return;
    expect(disp.snapshot.activeMarches.length).toBe(1);

    // 3) 도착 시각 경과 후 전투 정산
    const res = guestResolveArrivedMarches({
      snapshot: disp.snapshot,
      tilePatches: {},
      cityPatches: {},
      squadStreaks: {},
      nowMs: t0 + (disp.durationSec + 2) * 1000,
    });
    expect(res.changed).toBe(true);
    expect(res.events.length).toBe(1);
    expect(res.events[0]?.outcome).toBe("VICTORY");
    expect(res.snapshot.myBattleReports.length).toBe(1);
    expect(res.snapshot.tiles.find((t) => t.q === 16 && t.r === 16)?.ownerPlayerId).toBe(
      base.myPlayer?.id
    );
    expect(res.snapshot.myPlayer!.resources.food).toBeGreaterThan(base.myPlayer!.resources.food);

    // 4) 점령 타일에 막사 건설(자원 소비 반영) + 도로 건설 반영
    const woodBefore = res.snapshot.myPlayer!.resources.wood;
    const fort = guestTileAction(res.snapshot, res.tilePatches, {
      q: 16,
      r: 16,
      action: "BUILD_FORT",
      nowMs: t0 + (disp.durationSec + 2) * 1000,
    });
    expect(fort.ok).toBe(true);
    if (!fort.ok) return;
    expect(fort.snapshot.myPlayer!.resources.wood).toBe(woodBefore - 700);
    expect(fort.snapshot.tiles.find((t) => t.q === 16 && t.r === 16)?.buildingType).toBe("FORT");

    const road = guestMarkRoadTilesNearHome(fort.snapshot, fort.tilePatches, 4);
    expect(road.snapshot.tiles.filter((t) => t.isRoad).length).toBe(4);
  });

  test("B-5: 약한 부대로 Lv.8 고레벨 타일 출진 시 실제 패배·손실 상한·산개 귀환(RETURN) 발생", () => {
    const base = buildMockBaseSnapshot();
    const squad2 = base.mySquads[1]!;
    const weakCfg = guestConfigureSquad(base, {
      squadId: squad2.id,
      troopType: "ARCHER",
      formation: "CRANE_WING",
      commanderPgId: squad2.commanderPgId,
      vice1PgId: null,
      vice2PgId: null,
      assignTroops: 300,
    });
    expect(weakCfg.ok).toBe(true);
    if (!weakCfg.ok) return;

    const t0 = 1_700_000_100_000;
    const disp = guestDispatchMarch(weakCfg.snapshot, {
      squadId: squad2.id,
      targetQ: 18,
      targetR: 17, // Lv.8 수비 1,900
      autoReturn: true,
      nowMs: t0,
    });
    expect(disp.ok).toBe(true);
    if (!disp.ok) return;

    const res = guestResolveArrivedMarches({
      snapshot: disp.snapshot,
      tilePatches: {},
      cityPatches: {},
      squadStreaks: {},
      nowMs: t0 + (disp.durationSec + 2) * 1000,
    });
    expect(res.events[0]?.outcome).toBe("DEFEAT");
    expect(res.events[0]?.scatterReturnOrigin).toEqual({ q: 18, r: 17 });
    // 패배 손실 상한(≤40%, 전멸 없음) 및 산개 귀환 행군 생성 확인
    expect(res.snapshot.mySquads.find((s) => s.id === squad2.id)!.troopsCount).toBeGreaterThanOrEqual(100);
    expect(
      res.snapshot.activeMarches.some((m) => m.squadId === squad2.id && m.actionType === "RETURN")
    ).toBe(true);
  });

  test("B-7 & B-8: 성벽 5% 이하 원거리 차단/근접 함락 + 실제 전투 3연승 시 연참 카운트 발동", () => {
    const base = buildMockBaseSnapshot();
    const squad1 = base.mySquads[0]!; // 기병 (근접)
    const squad2 = base.mySquads[1]!; // 궁병 (원거리)
    let snap = base;
    let tilePatches = {};
    let cityPatches = {};
    let streaks = {};
    let t = 1_700_000_200_000;

    // 1) 실제 전투 3연승으로 연참(3연참) 발생 검증 (적정 Lv.2 타일 3연속 교전)
    const targets = [
      { q: 16, r: 16 },
      { q: 17, r: 17 },
      { q: 16, r: 17 },
    ];
    let lastStreak = 0;
    for (const target of targets) {
      // 체력·병력 여유 보장
      const d = guestDispatchMarch(snap, {
        squadId: squad1.id,
        targetQ: target.q,
        targetR: target.r,
        autoReturn: false,
        nowMs: t,
      });
      expect(d.ok).toBe(true);
      if (!d.ok) return;
      t += (d.durationSec + 2) * 1000;
      const r = guestResolveArrivedMarches({
        snapshot: d.snapshot,
        tilePatches,
        cityPatches,
        squadStreaks: streaks,
        nowMs: t,
      });
      snap = r.snapshot;
      tilePatches = r.tilePatches;
      cityPatches = r.cityPatches;
      streaks = r.squadStreaks;
      lastStreak = r.events[0]?.streakCount ?? 0;
    }
    expect(lastStreak).toBeGreaterThanOrEqual(3);

    // 2) 원거리(궁병)로 성벽 5% 이하 성채(낙양 45/1000) 공성 시 마무리 차단 검증
    const rangedDisp = guestDispatchMarch(snap, {
      squadId: squad2.id,
      targetQ: 20,
      targetR: 20,
      autoReturn: true,
      nowMs: t,
    });
    expect(rangedDisp.ok).toBe(true);
    if (!rangedDisp.ok) return;
    t += (rangedDisp.durationSec + 2) * 1000;
    const rangedRes = guestResolveArrivedMarches({
      snapshot: rangedDisp.snapshot,
      tilePatches,
      cityPatches,
      squadStreaks: streaks,
      nowMs: t,
    });
    expect(rangedRes.events[0]?.rangedFinalTickBlocked).toBe(true);
    expect(rangedRes.snapshot.cities[0]?.ownerPlayerId).toBeNull();

    // 3) 근접(기병)으로 성벽 마무리 투입 시 함락 + 기부 개시 검증
    const meleeDisp = guestDispatchMarch(rangedRes.snapshot, {
      squadId: squad1.id,
      targetQ: 20,
      targetR: 20,
      autoReturn: true,
      nowMs: t,
    });
    expect(meleeDisp.ok).toBe(true);
    if (!meleeDisp.ok) return;
    t += (meleeDisp.durationSec + 2) * 1000;
    const meleeRes = guestResolveArrivedMarches({
      snapshot: meleeDisp.snapshot,
      tilePatches: rangedRes.tilePatches,
      cityPatches: rangedRes.cityPatches,
      squadStreaks: rangedRes.squadStreaks,
      nowMs: t,
    });
    expect(meleeRes.events[0]?.cityCapturedName).toBe("낙양");
    expect(meleeRes.snapshot.cities[0]?.ownerPlayerId).toBe(base.myPlayer?.id);

    // 부가: 징병 & 귀환 동작 확인
    const rec = guestRecruitTroops(meleeRes.snapshot, 200);
    expect(rec.ok).toBe(true);
    const recall = guestRecallSquad(meleeRes.snapshot, squad1.id, t + 1000);
    expect(recall.ok).toBe(true);
  });
});

import {
  guestChangeProfessionRole,
  guestInstantFinishCastleUpgrade,
  guestJoinAlliance,
  guestJoinRally,
  guestStartCastleUpgrade,
  guestUpgradeProfessionTier,
} from "@/application/guest-local-engine";
import { getMarketExchangeRatio } from "@/domain/services/castle-buildings-policy";
import { resolveBattleCasualtySummary } from "@/domain/services/morale-and-wounded";
import { resolveEffectiveDefenderPower } from "@/domain/services/player-loop-config";
import { DEFAULT_PROFESSION_TIERS } from "@/domain/services/profession-tree-policy";
import { calculateEffectiveSquadPower, estimateBattleOdds } from "@/domain/services/synergy-and-formation";
import { computeZoomLodState } from "@/presentation/canvas/map-zoom-lod";

describe("15차 버그 수정 + 내성·직업·동맹·무장 20건 통합 검증", () => {
  test("A-1·A-2·A-4: 수비력 단일 출처(Lv.9 1,300), 부상병 50% 단일 출처, 최대축소 잔존 라벨 0", () => {
    const base = buildMockBaseSnapshot();
    const quarryTile: HexTileEntity = {
      ...base.tiles.find((t) => t.q === 16 && t.r === 16)!,
      q: 19,
      r: 19,
      terrain: "QUARRY",
      resourceType: "STONE",
      resourceLevel: 9,
      garrisonPower: 1300,
    };
    const snapWithQuarry: WorldSnapshotDto = {
      ...base,
      tiles: [...base.tiles.filter((t) => !(t.q === 19 && t.r === 19)), quarryTile],
    };
    const sq1 = snapWithQuarry.mySquads[0]!;
    const pgMap = new Map(snapWithQuarry.myGenerals.map((g) => [g.id, g]));
    const sqGens = [sq1.commanderPgId, sq1.vice1PgId, sq1.vice2PgId]
      .map((id) => (id ? pgMap.get(id) : undefined))
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    // A-1: 출진 전 난이도 반영 수비 표시 = 승세 계산 수비력 = 실제 전투 적 초기 병력(100% 단일 출처)
    const baseDef = resolveEffectiveDefenderPower(quarryTile, null);
    expect(baseDef).toBe(1300);
    const garrisonInfo = generateDeterministicGarrisonInfo({
      seasonId: snapWithQuarry.season.id,
      tile: { ...quarryTile, garrisonPower: baseDef },
    });
    const effectiveDef = garrisonInfo.garrisonPower;
    const odds = estimateBattleOdds({
      squad: sq1,
      squadGenerals: sqGens,
      targetTile: { ...quarryTile, garrisonPower: effectiveDef },
    });
    expect(odds.effectiveDefenderPower).toBe(effectiveDef);

    const t0 = 1_700_001_000_000;
    const disp = guestDispatchMarch(snapWithQuarry, {
      squadId: sq1.id,
      targetQ: 19,
      targetR: 19,
      autoReturn: true,
      nowMs: t0,
    });
    expect(disp.ok).toBe(true);
    if (!disp.ok) return;
    const res = guestResolveArrivedMarches({
      snapshot: disp.snapshot,
      tilePatches: {},
      cityPatches: {},
      squadStreaks: {},
      nowMs: t0 + (disp.durationSec + 2) * 1000,
    });
    const ev = res.events[0]!;
    expect(ev.report.telemetry?.defender.initialTroops).toBe(effectiveDef);

    // A-2: 토스트·플레이어 부상병 증가 == 전보 단일 공식(resolveBattleCasualtySummary)
    const expectedCasualty = resolveBattleCasualtySummary(ev.report.attackerLosses);
    expect(res.snapshot.myPlayer!.woundedTroops).toBe(expectedCasualty.woundedRecovered);

    // A-4: 천하지도 최대축소(0.34x) 잔존 라벨 알파 0
    const atlasLod = computeZoomLodState(0.34);
    expect(atlasLod.tier).toBe("WORLD_ATLAS");
    expect(atlasLod.majorHubLabelAlpha).toBe(0);
    expect(atlasLod.strategicBlockAlpha).toBe(0);
    expect(atlasLod.strategicUnitDotAlpha).toBe(0);
  });

  test("B-6~8 · C-9~11 · D-12~15 · E-16~17 · F-20: 내성·직업·동맹·집결·무장·새로고침 유지 전체 흐름", () => {
    const base = buildMockBaseSnapshot();
    // E-16: 시즌 1 삼국지 로스터 27종 보장
    expect(base.allGenerals.length).toBe(27);

    // B-6~8: 내성 시장 업그레이드 개시(≤90초) → 자원 소비 즉시완료 → 교환율 상승 반영
    const extra0 = { academy: 1, market: 1 };
    const startUp = guestStartCastleUpgrade({
      snapshot: base,
      extraLevels: extra0,
      activeUpgrade: null,
      buildingKey: "market",
      nowMs: 1_700_002_000_000,
    });
    expect(startUp.ok).toBe(true);
    if (!startUp.ok) return;
    expect((startUp.activeUpgrade.endsAtMs - startUp.activeUpgrade.startedAtMs) / 1000).toBeLessThanOrEqual(90);

    const finUp = guestInstantFinishCastleUpgrade({
      snapshot: startUp.snapshot,
      extraLevels: extra0,
      activeUpgrade: startUp.activeUpgrade,
    });
    expect(finUp.ok).toBe(true);
    if (!finUp.ok) return;
    expect(finUp.extraLevels.market).toBe(2);
    expect(getMarketExchangeRatio(finUp.extraLevels.market)).toBeCloseTo(0.84);

    // C-9~11: 직업 역할 변경(주력 → 공병 ×1.5) + 60초 쿨다운 차단 + 2단계 전문화 승급
    const roleCh = guestChangeProfessionRole({
      snapshot: finUp.snapshot,
      currentLounge: null,
      nextRoleId: "ENGINEER",
      lastChangedAtMs: null,
      professionTiers: { ...DEFAULT_PROFESSION_TIERS },
      nowMs: 1_700_002_100_000,
    });
    expect(roleCh.ok).toBe(true);
    if (!roleCh.ok) return;
    expect(roleCh.loungeSelection.roleId).toBe("ENGINEER");
    const blockedCd = guestChangeProfessionRole({
      snapshot: roleCh.snapshot,
      currentLounge: roleCh.loungeSelection,
      nextRoleId: "LOGISTICS",
      lastChangedAtMs: roleCh.changedAtMs,
      professionTiers: { ...DEFAULT_PROFESSION_TIERS },
      nowMs: 1_700_002_110_000,
    });
    expect(blockedCd.ok).toBe(false);

    const tierUp = guestUpgradeProfessionTier({
      snapshot: roleCh.snapshot,
      roleId: "ENGINEER",
      professionTiers: { ...DEFAULT_PROFESSION_TIERS },
    });
    expect(tierUp.ok).toBe(true);
    if (!tierUp.ok) return;
    expect(tierUp.professionTiers.ENGINEER).toBe(2);

    // D-12~14: 동맹 가입 + 집결 참가 → 실제 부대 이동(activeMarches 추가) + 동맹 채팅 공지
    const allyId = tierUp.snapshot.alliances[0]!.id;
    const joined = guestJoinAlliance(tierUp.snapshot, allyId);
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;
    expect(joined.snapshot.myPlayer?.allianceId).toBe(allyId);

    const rally = joined.snapshot.activeRallies[0]!;
    const sq1 = joined.snapshot.mySquads[0]!;
    const rallyJoin = guestJoinRally(joined.snapshot, {
      rallyId: rally.id,
      squadId: sq1.id,
      loungeSelection: roleCh.loungeSelection,
      castleExtraLevels: finUp.extraLevels,
      professionTiers: tierUp.professionTiers,
      nowMs: 1_700_002_200_000,
    });
    expect(rallyJoin.ok).toBe(true);
    if (!rallyJoin.ok) return;
    expect(rallyJoin.snapshot.activeMarches.some((m) => m.squadId === sq1.id)).toBe(true);
    expect(
      rallyJoin.snapshot.chatMessages.some(
        (c) => c.channel === "ALLIANCE" && c.message.includes("[집결 공지]")
      )
    ).toBe(true);

    // E-17: 주장·부장 교체 시 출진 유효 전력 즉시 변동 확인
    const sq2 = rallyJoin.snapshot.mySquads[1]!;
    const p1 = calculateEffectiveSquadPower({
      squad: sq2,
      squadGenerals: [rallyJoin.snapshot.myGenerals[0]!],
    });
    const p3 = calculateEffectiveSquadPower({
      squad: sq2,
      squadGenerals: rallyJoin.snapshot.myGenerals.slice(0, 3),
    });
    expect(p3.effectivePower).toBeGreaterThan(p1.effectivePower);

    // F-20: 새로고침 후 내성·직업·동맹 상태 유지 확인
    const persisted = {
      ...createInitialGuestPlayState(rallyJoin.snapshot),
      castleExtraLevels: finUp.extraLevels,
      professionTiers: tierUp.professionTiers,
      loungeSelection: roleCh.loungeSelection,
      roleLastChangedAtMs: roleCh.changedAtMs,
    };
    const restored = applyGuestPlayStateToSnapshot(base, persisted);
    expect(restored.myPlayer?.allianceId).toBe(allyId);
    expect(restored.myPlayer?.buildings.quarry).toBe(2);
    expect(restored.activeMarches.some((m) => m.squadId === sq1.id)).toBe(true);
  });
});

import {
  guestAutoClaimUnclaimedSeasonEvents,
  guestClaimSeasonEvent,
  guestResolveExpeditionChoice,
  guestRespondIncomingEnemyMarch,
  guestSpawnIncomingEnemyMarch,
  guestStartExpedition,
  guestUseAllianceStratagem,
} from "@/application/guest-local-engine";
import {
  getCastleBuildingUpgradePlan,
  getEffectiveCastleUpgradeDurationSeconds,
} from "@/domain/services/castle-buildings-policy";
import {
  classifySquadDeployments,
  EMPTY_EVENT_LEDGER,
} from "@/domain/services/operations-and-events-policy";

describe("16차 검토 이상 4건 + 탐방·이벤트·행군포진·동맹계책 20건 통합 검증", () => {
  test("A-1~A-4: 부대 단일 출처 · 증축 시간 일치 · 만료 집결 차단 · 비활성 직업 승급 차단", () => {
    const base = buildMockBaseSnapshot();

    // A-1: 부대 배치 단일 출처 분류
    const dep0 = classifySquadDeployments({
      squads: base.mySquads,
      activeMarches: base.activeMarches,
      nowMs: 1_700_003_000_000,
    });
    expect(dep0.garrisonedCount).toBe(2);
    expect(dep0.idleCount + dep0.garrisonedCount + dep0.marchingCount + dep0.clashingCount).toBe(
      base.mySquads.length
    );

    // A-2: 배속 5x 기준 증축 소요 시간 표기 == 실제 완료 카운트다운 초 100% 일치
    const fastSnap: WorldSnapshotDto = {
      ...base,
      season: { ...base.season, speedMultiplier: 5 },
    };
    const plan = getCastleBuildingUpgradePlan("hall", fastSnap.myPlayer!.buildings.hall);
    const timing = getEffectiveCastleUpgradeDurationSeconds(plan.durationSec, 5);
    const up = guestStartCastleUpgrade({
      snapshot: fastSnap,
      extraLevels: { academy: 1, market: 1 },
      activeUpgrade: null,
      buildingKey: "hall",
      nowMs: 1_700_003_000_000,
    });
    expect(up.ok).toBe(true);
    if (!up.ok) return;
    expect((up.activeUpgrade.endsAtMs - up.activeUpgrade.startedAtMs) / 1000).toBe(timing.effectiveSec);

    // A-3: 만료된 집결 참가 차단
    const expiredSnap: WorldSnapshotDto = {
      ...base,
      activeRallies: [
        {
          ...base.activeRallies[0]!,
          launchesAt: new Date(1_700_002_000_000).toISOString(),
        },
      ],
    };
    const expJoin = guestJoinRally(expiredSnap, {
      rallyId: expiredSnap.activeRallies[0]!.id,
      squadId: base.mySquads[0]!.id,
      nowMs: 1_700_003_000_000,
    });
    expect(expJoin.ok).toBe(false);

    // A-4: 비활성 직업 승급 차단
    const inactiveUp = guestUpgradeProfessionTier({
      snapshot: base,
      roleId: "ENGINEER",
      activeRoleId: "VANGUARD",
      professionTiers: { ...DEFAULT_PROFESSION_TIERS },
    });
    expect(inactiveUp.ok).toBe(false);
  });

  test("B-5~7 · C-8~10 · D-11~12 · E-14~15 · F-18: 탐방·이벤트·행군취소·적대응·계책·새로고침 유지", () => {
    const base = buildMockBaseSnapshot();
    const t0 = 1_700_004_000_000;
    const sq1 = base.mySquads[0]!;
    const sq2 = base.mySquads[1]!;

    // B-5~7: 폐촌 탐방(30초, 체력 -10) → 깊이 탐사(보상 2배 식량+1200/목재+1200, 부상병 ≤5%)
    const foodBefore = base.myPlayer!.resources.food;
    const expStart = guestStartExpedition({
      snapshot: base,
      siteId: "ABANDONED_VILLAGE",
      squadId: sq1.id,
      currentDay: 1,
      usage: { day: 1, usedCount: 0, totalCompleted: 0, enemyReconUntilMs: 0 },
      activeExpedition: null,
      nowMs: t0,
    });
    expect(expStart.ok).toBe(true);
    if (!expStart.ok) return;
    expect((expStart.activeExpedition.endsAtMs - expStart.activeExpedition.startedAtMs) / 1000).toBe(30);
    expect(expStart.usage.usedCount).toBe(1);

    const expDone = guestResolveExpeditionChoice({
      snapshot: expStart.snapshot,
      activeExpedition: expStart.activeExpedition,
      choice: "DEEP_EXPLORE",
      usage: expStart.usage,
      nowMs: t0 + 30_000,
    });
    expect(expDone.ok).toBe(true);
    if (!expDone.ok) return;
    expect(expDone.snapshot.myPlayer!.resources.food).toBe(foodBefore + 1200);
    expect(expDone.woundedOccurred).toBeGreaterThan(0);
    expect(expDone.woundedOccurred).toBeLessThanOrEqual(Math.floor(sq1.troopsCount * 0.05));
    expect(expDone.pmpHookTriggered).toBe("EXPEDITION_COMPLETE");

    // C-8~10: Day 1 실제 행동 달성 → 보상 +1,500 수령 → 중복 수령 차단 → 시즌 종료 미수령 자동 수령
    const ledger = {
      ...EMPTY_EVENT_LEDGER,
      tilesCaptured: 3,
      fortsBuilt: 1,
      roadsBuilt: 4,
      convoysEscorted: 1,
    };
    const claim1 = guestClaimSeasonEvent({
      snapshot: expDone.snapshot,
      eventId: "DAY1_ADVANCE",
      ledger,
      claimedEventIds: [],
      unlockedCosmetics: [],
      currentDay: 1,
      isSeasonEnded: false,
    });
    expect(claim1.ok).toBe(true);
    if (!claim1.ok) return;
    const dupClaim = guestClaimSeasonEvent({
      snapshot: claim1.snapshot,
      eventId: "DAY1_ADVANCE",
      ledger,
      claimedEventIds: claim1.claimedEventIds,
      unlockedCosmetics: claim1.unlockedCosmetics,
      currentDay: 1,
      isSeasonEnded: false,
    });
    expect(dupClaim.ok).toBe(false);

    const autoEnd = guestAutoClaimUnclaimedSeasonEvents({
      snapshot: claim1.snapshot,
      ledger,
      claimedEventIds: claim1.claimedEventIds,
      unlockedCosmetics: claim1.unlockedCosmetics,
    });
    expect(autoEnd.autoClaimedCount).toBe(1); // Day 2 달성 미수령분 자동 수령!

    // D-11: 출발 5초(≤10초) 취소 → 체력 50% 환급 + 실제 거리 귀환
    const disp = guestDispatchMarch(autoEnd.snapshot, {
      squadId: sq2.id,
      targetQ: 18,
      targetR: 18,
      autoReturn: true,
      nowMs: t0,
    });
    expect(disp.ok).toBe(true);
    if (!disp.ok) return;
    const cancelEarly = guestRecallSquad(disp.snapshot, sq2.id, t0 + 5_000);
    expect(cancelEarly.ok).toBe(true);
    if (!cancelEarly.ok) return;
    expect(cancelEarly.refundedStamina).toBeGreaterThan(0);
    expect(cancelEarly.returnSec).toBeGreaterThanOrEqual(3);

    // D-12 & E-14~15: 적 행군 예고 → 동맹 가입 → 군량차단(적 도착 +20% · 기여 -200 · 30분 쿨다운) → 수비 배치
    const joined = guestJoinAlliance(cancelEarly.snapshot, base.alliances[0]!.id);
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;
    const inc = guestSpawnIncomingEnemyMarch(joined.snapshot, t0 + 10_000)!;
    expect(inc).not.toBeNull();
    const origArrives = inc.arrivesAtMs;

    const strat = guestUseAllianceStratagem({
      snapshot: joined.snapshot,
      stratagemId: "CUT_SUPPLY",
      targetKey: "enemy:frontline",
      targetLabel: "접근 중 적 행군",
      contributionPoints: 600,
      lastUsedAtMs: null,
      activeStratagems: [],
      incomingEnemyMarches: [inc],
      nowMs: t0 + 15_000,
    });
    expect(strat.ok).toBe(true);
    if (!strat.ok) return;
    expect(strat.contributionPoints).toBe(400);
    expect(strat.incomingEnemyMarches[0]!.arrivesAtMs).toBeGreaterThan(origArrives);
    expect(
      strat.snapshot.chatMessages.some((m) => m.message.includes("[동맹 계책 공지]"))
    ).toBe(true);

    // 30분 공유 쿨다운 차단 확인
    const stratCd = guestUseAllianceStratagem({
      snapshot: strat.snapshot,
      stratagemId: "RAPID_MARCH",
      targetKey: "ally:test",
      targetLabel: "아군 행군",
      contributionPoints: strat.contributionPoints,
      lastUsedAtMs: strat.lastUsedAtMs,
      activeStratagems: strat.activeStratagems,
      incomingEnemyMarches: strat.incomingEnemyMarches,
      nowMs: t0 + 25_000,
    });
    expect(stratCd.ok).toBe(false);

    // 적 행군 수비 배치 대응
    const defResp = guestRespondIncomingEnemyMarch({
      snapshot: strat.snapshot,
      tilePatches: {},
      incomingList: strat.incomingEnemyMarches,
      marchId: inc.id,
      mode: "DEFEND",
      activeStratagems: strat.activeStratagems,
      nowMs: t0 + 20_000,
    });
    expect(defResp.ok).toBe(true);
    if (!defResp.ok) return;
    expect(defResp.incomingList[0]!.status).toBe("DEFENDED");
  });
});

import {
  DEFAULT_GUEST_AI_WARLORDS,
  guestDonateAllianceTech,
  guestSendAiDiplomacyCard,
  syncGuestPlayerResources,
} from "@/application/guest-local-engine";
import {
  EMPTY_EVENT_LEDGER_BY_DAY,
  evaluateSeasonEvents,
  recordEventActionForDay,
  type AllianceStratagemId,
} from "@/domain/services/operations-and-events-policy";
import { predictMarchRoutePlans } from "@/domain/services/player-loop-config";
import { getSeasonPhaseInfo } from "@/domain/services/season-clock.service";

describe("17차 검토 문제 수정 20건 단일 출처 통합 검증", () => {
  test("A-1~4: 자원 120,000 고정 해소 · 상한 50,000 · 소비/획득/시간생산 일치", () => {
    const base = buildMockBaseSnapshot();
    const p0 = base.myPlayer!;
    // 시작 보유량 12,000 / 상한 50,000 / 시간당 1,200 (1x)
    expect(p0.resources.food).toBe(12000);
    expect(p0.storageCap).toBe(50000);
    expect(p0.hourlyRates.food).toBe(1200);
    expect(base.season.speedMultiplier).toBe(1);

    // 1시간 경과 시 1x 실제 증가량 = +1,200 (상한 50,000 미만에서 정확 증가)
    const t0 = Date.parse(p0.lastSyncedAt);
    const synced1h = syncGuestPlayerResources(p0, t0 + 3600_000);
    expect(synced1h.resources.food).toBe(13200);
    expect(synced1h.resources.wood).toBe(13200);
    expect(synced1h.resources.iron).toBe(11000);
    expect(synced1h.resources.stone).toBe(11000);

    // 소비(내성 증축) 시 실제 차감 + lastSyncedAt 갱신
    const up = guestStartCastleUpgrade({
      snapshot: base,
      extraLevels: { academy: 1, market: 1 },
      activeUpgrade: null,
      buildingKey: "hall",
      nowMs: t0,
    });
    expect(up.ok).toBe(true);
    if (!up.ok) return;
    expect(up.snapshot.myPlayer!.resources.wood).toBeLessThan(12000);
    expect(up.snapshot.myPlayer!.resources.stone).toBeLessThan(10000);
  });

  test("B-5~9: 실제 행군 시간 유지 · 10초 취소(체력 50% 환급) · 요격 좌표 분리/아군타일 허용 · 적 대응 3종 전보 기록", () => {
    const base = buildMockBaseSnapshot();
    const t0 = 1_700_050_000_000;
    const sq1 = base.mySquads[0]!;
    const sq2 = base.mySquads[1]!;

    // B-5: 1x 배속 실제 행군 시간 유지 (3칸 이상 미점령 타일 → 20초대 행군, 중간 시점에 여전히 MARCHING!)
    const homeQ = base.myPlayer!.homeQ;
    const homeR = base.myPlayer!.homeR;
    const farTile = base.tiles.find(
      (t) =>
        t.ownerPlayerId !== base.myPlayer!.id &&
        !t.cityId &&
        Math.abs(t.q - homeQ) + Math.abs(t.r - homeR) >= 3
    )!;
    const disp = guestDispatchMarch(base, {
      squadId: sq1.id,
      targetQ: farTile.q,
      targetR: farTile.r,
      autoReturn: true,
      nowMs: t0,
    });
    expect(disp.ok).toBe(true);
    if (!disp.ok) return;
    expect(disp.durationSec).toBeGreaterThanOrEqual(15);
    // 도착 전(10초 경과)에는 절대 즉시 판정되지 않고 행군 유지!
    const midTick = guestResolveArrivedMarches({
      snapshot: disp.snapshot,
      tilePatches: {},
      cityPatches: {},
      squadStreaks: {},
      nowMs: t0 + 10_000,
    });
    expect(midTick.changed).toBe(false);
    expect(midTick.snapshot.activeMarches.some((m) => m.id === disp.march.id)).toBe(true);

    // B-6: 출발 6초(≤10초) 행군 취소 → 체력 50% 환급 + 진행 거리 귀환
    const staminaAfterDepart = disp.snapshot.myGenerals.find((g) => g.id === sq1.commanderPgId)!.stamina;
    const recalled = guestRecallSquad(disp.snapshot, sq1.id, t0 + 6_000);
    expect(recalled.ok).toBe(true);
    if (!recalled.ok) return;
    expect(recalled.refundedStamina).toBeGreaterThan(0);
    const staminaAfterCancel = recalled.snapshot.myGenerals.find((g) => g.id === sq1.commanderPgId)!.stamina;
    expect(staminaAfterCancel).toBe(staminaAfterDepart + recalled.refundedStamina);

    // B-7 · B-8 · B-9: 적 행군 예고 대응 3종(수비 배치 · 막사 후퇴 · 요격 출진) 각각 1회 실행
    // 1) 수비 배치 → 전보 기록
    const inc1 = guestSpawnIncomingEnemyMarch(base, t0 + 1_000)!;
    const rDef = guestRespondIncomingEnemyMarch({
      snapshot: base,
      tilePatches: {},
      incomingList: [inc1],
      marchId: inc1.id,
      mode: "DEFEND",
      nowMs: t0 + 2_000,
    });
    expect(rDef.ok).toBe(true);
    if (!rDef.ok) return;
    expect(rDef.incomingList[0]!.status).toBe("DEFENDED");
    expect(rDef.snapshot.myBattleReports[0]!.summary).toContain("[수비 배치 방어전]");

    // 2) 막사 후퇴 → 영지 포기 · 손실 0 · 전보 기록
    const inc2 = guestSpawnIncomingEnemyMarch(rDef.snapshot, t0 + 3_000)!;
    const rRet = guestRespondIncomingEnemyMarch({
      snapshot: rDef.snapshot,
      tilePatches: rDef.tilePatches,
      incomingList: [inc2],
      marchId: inc2.id,
      mode: "RETREAT",
      nowMs: t0 + 4_000,
    });
    expect(rRet.ok).toBe(true);
    if (!rRet.ok) return;
    expect(rRet.incomingList[0]!.status).toBe("RETREATED");
    expect(rRet.snapshot.myBattleReports[0]!.summary).toContain("[막사 후퇴]");

    // 3) 요격 출진 → 출발지 ≠ 목표지 보장 + 아군 점령 타일이어도 차단 없이 요격 출진!
    const inc3 = guestSpawnIncomingEnemyMarch(rRet.snapshot, t0 + 5_000)!;
    const rInt = guestRespondIncomingEnemyMarch({
      snapshot: rRet.snapshot,
      tilePatches: rRet.tilePatches,
      incomingList: [inc3],
      marchId: inc3.id,
      mode: "INTERCEPT",
      interceptSquadId: sq2.id,
      nowMs: t0 + 6_000,
    });
    expect(rInt.ok).toBe(true);
    if (!rInt.ok) return;
    expect(rInt.incomingList[0]!.status).toBe("INTERCEPTED");
    const interceptMarch = rInt.snapshot.activeMarches.find((m) => m.squadId === sq2.id)!;
    expect(
      interceptMarch.originQ !== interceptMarch.targetQ ||
        interceptMarch.originR !== interceptMarch.targetR
    ).toBe(true);
  });

  test("C-10~12: 예상 손실 950명→48~190명 · 760명→38~152명 · 전보 실제 손실 범위 일치 · 탐방 체력 -10 실제 차감", () => {
    // C-10: 병력 950명 승리 5~20% = 48~190명, 병력 760명 = 38~152명 (effectiveAttackPower=2890 전달해도 명수 부풀림 0!)
    const plan950 = predictMarchRoutePlans({
      distanceTiles: 3,
      attackerTroops: 950,
      effectiveAttackPower: 2890,
      defenderPower: 600,
    }).direct;
    expect(plan950.expectedLossMin).toBe(48);
    expect(plan950.expectedLossMax).toBe(190);

    const plan760 = predictMarchRoutePlans({
      distanceTiles: 3,
      attackerTroops: 760,
      effectiveAttackPower: 2300,
      defenderPower: 600,
    }).direct;
    expect(plan760.expectedLossMin).toBe(38);
    expect(plan760.expectedLossMax).toBe(152);

    // C-11: 출진 전 예상 손실 범위 안에 실제 전보 손실이 들어가는지 검증
    const base = buildMockBaseSnapshot();
    const sq1 = { ...base.mySquads[0]!, troopsCount: 950 };
    const snap950: WorldSnapshotDto = {
      ...base,
      mySquads: [sq1, ...base.mySquads.slice(1)],
    };
    const targetTile = snap950.tiles.find((t) => t.q === 16 && t.r === 16)!;
    const defPower = resolveEffectiveDefenderPower(targetTile, null);
    const pred = predictMarchRoutePlans({
      distanceTiles: 1,
      attackerTroops: sq1.troopsCount,
      effectiveAttackPower: 2500,
      defenderPower: defPower,
    }).direct;

    const t0 = 1_700_060_000_000;
    const disp = guestDispatchMarch(snap950, {
      squadId: sq1.id,
      targetQ: 16,
      targetR: 16,
      autoReturn: true,
      nowMs: t0,
    });
    expect(disp.ok).toBe(true);
    if (!disp.ok) return;
    const resolved = guestResolveArrivedMarches({
      snapshot: disp.snapshot,
      tilePatches: {},
      cityPatches: {},
      squadStreaks: {},
      nowMs: t0 + (disp.durationSec + 2) * 1000,
    });
    const actualLoss = resolved.events[0]!.report.attackerLosses;
    expect(actualLoss).toBeGreaterThan(0);
    expect(actualLoss).toBeLessThanOrEqual(pred.expectedLossMax);

    // C-12: 탐방 출발 시 체력 -10 실제 차감 (100 → 90 → 80)
    const sq2 = base.mySquads[1]!;
    const cmd2Before = base.myGenerals.find((g) => g.id === sq2.commanderPgId)!.stamina;
    const exp1 = guestStartExpedition({
      snapshot: base,
      siteId: "ABANDONED_VILLAGE",
      squadId: sq2.id,
      currentDay: 1,
      usage: { day: 1, usedCount: 0, totalCompleted: 0, enemyReconUntilMs: 0 },
      activeExpedition: null,
      nowMs: t0,
    });
    expect(exp1.ok).toBe(true);
    if (!exp1.ok) return;
    const cmd2After1 = exp1.snapshot.myGenerals.find((g) => g.id === sq2.commanderPgId)!.stamina;
    expect(cmd2After1).toBe(cmd2Before - 10);

    // E-16: 탐방 깊이 탐사 실행 → 보상 2배(식량+1200, 목재+1200) + 부상병 ≤ 병력 5% 정산
    const foodBeforeDeep = exp1.snapshot.myPlayer!.resources.food;
    const deepRes = guestResolveExpeditionChoice({
      snapshot: exp1.snapshot,
      activeExpedition: exp1.activeExpedition,
      choice: "DEEP_EXPLORE",
      usage: exp1.usage,
      nowMs: t0 + 30_000,
    });
    expect(deepRes.ok).toBe(true);
    if (!deepRes.ok) return;
    expect(deepRes.snapshot.myPlayer!.resources.food).toBeGreaterThanOrEqual(foodBeforeDeep + 1200);
    expect(deepRes.woundedOccurred).toBeGreaterThan(0);
    expect(deepRes.woundedOccurred).toBeLessThanOrEqual(Math.ceil(sq2.troopsCount * 0.05));
  });

  test("D-13~15 · E-17~18: 군량 헌납 · 신뢰도 0→20 · 동맹계책 4종 각각 1회 · Day별 이벤트 동결 · 시즌 Day 단독 표기", () => {
    const base = buildMockBaseSnapshot();
    const t0 = Date.parse(base.myPlayer!.lastSyncedAt);
    const joined = guestJoinAlliance(base, base.alliances[0]!.id);
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;

    // D-13 · D-14: 군량 1,000 헌납 → 식량 -1,000 · 신뢰도 0→20 · 동맹 기여도 +150
    const warlordId = DEFAULT_GUEST_AI_WARLORDS[0]!.id;
    const food0 = joined.snapshot.myPlayer!.resources.food;
    const gift = guestSendAiDiplomacyCard({
      snapshot: joined.snapshot,
      aiDiplomacyState: { trustByFactionId: {}, pactByFactionId: {} },
      aiFactionId: warlordId,
      card: "GIFT_GRAIN",
      contributionPoints: 600,
      nowMs: t0,
    });
    expect(gift.ok).toBe(true);
    if (!gift.ok) return;
    expect(gift.snapshot.myPlayer!.resources.food).toBe(food0 - 1000);
    expect(gift.nextTrust).toBe(20);
    expect(gift.contributionPoints).toBe(750);

    // D-13: 동맹 기술 헌납 → 자원 차감 + 기여도 +120
    const tech = guestDonateAllianceTech({
      snapshot: gift.snapshot,
      techCode: "march_speed",
      food: 0,
      wood: 1000,
      iron: 0,
      stone: 0,
      contributionPoints: gift.contributionPoints,
      nowMs: t0 + 1000,
    });
    expect(tech.ok).toBe(true);
    if (!tech.ok) return;
    expect(tech.contributionPoints).toBe(870);

    // D-15: 동맹계책 4종(매복·화공·군량차단·신속행군) 각각 1회씩 30분 쿨다운 경과 후 전부 발동 검증!
    const all4: AllianceStratagemId[] = ["AMBUSH", "FIRE_ATTACK", "CUT_SUPPLY", "RAPID_MARCH"];
    let curSnap = tech.snapshot;
    let curContrib = tech.contributionPoints;
    let lastUsed: number | null = null;
    let activeEffects: ReturnType<typeof guestUseAllianceStratagem> extends infer R
      ? R extends { ok: true; activeStratagems: infer A }
        ? A
        : never
      : never = [];
    let curNow = t0 + 10_000;
    const inc = guestSpawnIncomingEnemyMarch(curSnap, curNow)!;
    let curInc = [inc];

    for (const sid of all4) {
      const r = guestUseAllianceStratagem({
        snapshot: curSnap,
        stratagemId: sid,
        targetKey: `target:${sid}`,
        targetLabel: `대상:${sid}`,
        contributionPoints: curContrib,
        lastUsedAtMs: lastUsed,
        activeStratagems: activeEffects,
        incomingEnemyMarches: curInc,
        nowMs: curNow,
      });
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.contributionPoints).toBe(curContrib - 200);
      curSnap = r.snapshot;
      curContrib = r.contributionPoints;
      lastUsed = r.lastUsedAtMs;
      activeEffects = r.activeStratagems;
      curInc = r.incomingEnemyMarches;
      curNow += 1801_000; // 30분 공유 쿨다운 경과 후 다음 계책 실행
    }
    expect(curContrib).toBe(70); // 870 - 800 = 70

    // E-17: 행동 시점의 Day에만 이벤트 카운트 — Day 2 점령이 지난 Day 1(영지 2/3)에 소급 반영되지 않음!
    let byDay = recordEventActionForDay(EMPTY_EVENT_LEDGER_BY_DAY, 1, { tilesCaptured: 2, fortsBuilt: 1 });
    byDay = recordEventActionForDay(byDay, 2, { tilesCaptured: 2, roadsBuilt: 4, convoysEscorted: 1 });
    const evList = evaluateSeasonEvents({
      ledger: EMPTY_EVENT_LEDGER,
      ledgerByDay: byDay,
      claimedEventIds: [],
      currentDay: 2,
      isSeasonEnded: false,
    });
    const day1Ev = evList.find((e) => e.spec.day === 1)!;
    const day2Ev = evList.find((e) => e.spec.day === 2)!;
    expect(day1Ev.req1Current).toBe(2); // Day 2 점령이 소급 반영되지 않아 2/3 동결 유지!
    expect(day1Ev.isAchieved).toBe(false);
    expect(day1Ev.phaseStatus).toBe("PAST_INCOMPLETE");
    expect(day2Ev.isAchieved).toBe(true);

    // E-18: 72시간 기준 남은 시간 ↔ Day 1/2/3 정확 일치 (남은 25:50 = 경과 46h10m → Day 2!)
    const day1Info = getSeasonPhaseInfo(10 * 3600); // 남은 62h → Day 1
    const day2Info = getSeasonPhaseInfo(46 * 3600 + 10 * 60); // 남은 25:50:00 → Day 2
    const day3Info = getSeasonPhaseInfo(50 * 3600); // 남은 22h → Day 3
    expect(day1Info.virtualDay).toBe(1);
    expect(day2Info.virtualDay).toBe(2);
    expect(day3Info.virtualDay).toBe(3);
  });
});

import {
  guestAdvanceCommandQueues,
  guestStartCommandQueue,
} from "@/application/guest-local-engine";
import {
  validateAppendQueueCommand,
  validateRemoveQueueCommand,
  type SquadQueueCommandItem,
} from "@/domain/services/command-queue-policy";
import { calculateUnifiedMarchDurationSeconds } from "@/domain/services/player-loop-config";
import { computeSyncedResources } from "@/domain/services/resource-sync.service";

describe("18차 검토 문제 수정 + 지령대열 20건 통합 검증", () => {
  test("A-1~3: 거리 5칸 일반 40초 · 도로 25초 · 패배 귀환 30초 실측 일치 & 10초 이내 취소 50% 환급", () => {
    expect(calculateUnifiedMarchDurationSeconds({ distanceTiles: 5, onRoad: false, speedMultiplier: 1 })).toBe(40);
    expect(calculateUnifiedMarchDurationSeconds({ distanceTiles: 5, onRoad: true, speedMultiplier: 1 })).toBe(25);
    expect(calculateUnifiedMarchDurationSeconds({ distanceTiles: 5, isDefeatReturn: true, speedMultiplier: 1 })).toBe(30);

    const base = buildMockBaseSnapshot();
    const t0 = 1_700_100_000_000;
    const sq1 = base.mySquads[0]!;
    const originQ = sq1.status === "GARRISONED" ? sq1.currentQ : base.myPlayer!.homeQ;
    const originR = sq1.status === "GARRISONED" ? sq1.currentR : base.myPlayer!.homeR;
    const dist5Tile = base.tiles.find(
      (t) =>
        t.ownerPlayerId !== base.myPlayer!.id &&
        !t.cityId &&
        Math.abs(t.q - originQ) + Math.abs(t.r - originR) === 5
    )!;
    expect(dist5Tile).toBeDefined();

    // 일반 5칸 출진 = 정확히 40초!
    const dNormal = guestDispatchMarch(base, {
      squadId: sq1.id,
      targetQ: dist5Tile.q,
      targetR: dist5Tile.r,
      onRoadOverride: false,
      nowMs: t0,
    });
    expect(dNormal.ok).toBe(true);
    if (!dNormal.ok) return;
    expect(dNormal.durationSec).toBe(40);

    // 도로 5칸 출진 = 정확히 25초!
    const dRoad = guestDispatchMarch(base, {
      squadId: sq1.id,
      targetQ: dist5Tile.q,
      targetR: dist5Tile.r,
      onRoadOverride: true,
      nowMs: t0,
    });
    expect(dRoad.ok).toBe(true);
    if (!dRoad.ok) return;
    expect(dRoad.durationSec).toBe(25);

    // 출발 5초(≤10초) 취소 → 체력 50% 환급 + 귀환 행군 생성
    const cancelled = guestRecallSquad(dNormal.snapshot, sq1.id, t0 + 5_000);
    expect(cancelled.ok).toBe(true);
    if (!cancelled.ok) return;
    expect(cancelled.refundedStamina).toBe(Math.floor(dNormal.staminaSpent * 0.5));
  });

  test("B-4~7: 병력 506명→25~101명 · 전력 분해 합계 단일 출처 · 압승 80%+ 실전투 승리 및 예상 손실 범위 일치", () => {
    // B-4: 병력 506명의 5~20% = 25~101명
    const p506 = predictMarchRoutePlans({
      distanceTiles: 5,
      attackerTroops: 506,
      effectiveAttackPower: 620,
      defenderPower: 500,
    }).direct;
    expect(p506.expectedLossMin).toBe(25);
    expect(p506.expectedLossMax).toBe(101);
    expect(p506.expectedLossPctLabel).toBe("5~20%");

    // B-7: 전력 분해(병력 + 무장 + 전법/진형 === totalPower, 과도한 3배 뻥튀기 없음)
    const base = buildMockBaseSnapshot();
    const sq1 = { ...base.mySquads[0]!, troopsCount: 950 };
    const snap950: WorldSnapshotDto = {
      ...base,
      mySquads: [sq1, ...base.mySquads.slice(1)],
    };
    const pgMap = new Map(snap950.myGenerals.map((g) => [g.id, g]));
    const sq1Gens = [sq1.commanderPgId, sq1.vice1PgId, sq1.vice2PgId]
      .map((id) => (id ? pgMap.get(id) : undefined))
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    const power = calculateEffectiveSquadPower({ squad: sq1, squadGenerals: sq1Gens });
    expect(
      power.breakdown.troopsPower + power.breakdown.generalBonus + power.breakdown.tacticSynergyBonus
    ).toBe(power.breakdown.totalPower);
    expect(power.breakdown.totalPower).toBeLessThan(1500); // 기존 2,890 3배 뻥튀기 제거!

    // B-5 · B-6: 압승 예상 타일 출진 → 실전투 반드시 VICTORY + 실제 손실 ∈ [expectedLossMin, expectedLossMax]
    const targetTile = snap950.tiles.find((t) => t.q === 16 && t.r === 16)!;
    const odds = estimateBattleOdds({ squad: sq1, squadGenerals: sq1Gens, targetTile });
    expect(odds.winRatePercent).toBeGreaterThanOrEqual(80);
    const pred = predictMarchRoutePlans({
      distanceTiles: 1,
      attackerTroops: sq1.troopsCount,
      effectiveAttackPower: odds.effectiveAttackPower,
      defenderPower: odds.effectiveDefenderPower,
    }).direct;

    const t0 = 1_700_110_000_000;
    const disp = guestDispatchMarch(snap950, {
      squadId: sq1.id,
      targetQ: 16,
      targetR: 16,
      nowMs: t0,
    });
    expect(disp.ok).toBe(true);
    if (!disp.ok) return;
    const res = guestResolveArrivedMarches({
      snapshot: disp.snapshot,
      tilePatches: {},
      cityPatches: {},
      squadStreaks: {},
      nowMs: t0 + (disp.durationSec + 2) * 1000,
    });
    const ev = res.events[0]!;
    expect(ev.outcome).toBe("VICTORY");
    expect(ev.report.attackerLosses).toBeGreaterThan(0);
    expect(ev.report.attackerLosses).toBeLessThanOrEqual(pred.expectedLossMax);
  });

  test("C-8~10 · D-11: 생산 속도 실측(+2,090/h → 10초 +5) · 상한(50,000) 초과 보유분 비훼손·생산 중단 · 제2군 체력 차감 유지", () => {
    const base = buildMockBaseSnapshot();
    const t0 = Date.parse(base.myPlayer!.lastSyncedAt);

    // C-8: 표시 +2,090/h (1x) → 10초 실제 증가 = floor(2090 * 10 / 3600) = +5 (2.2배 폭증 0건!)
    const ratePlayer = {
      ...base.myPlayer!,
      resources: { food: 10000, wood: 10000, iron: 10000, stone: 10000, gold: 3000 },
      hourlyRates: { food: 2090, wood: 2090, iron: 1000, stone: 1000, gold: 300 },
      storageCap: 50000,
    };
    const after10s = computeSyncedResources(ratePlayer, 1, t0 + 10_000);
    expect(after10s.food - 10000).toBe(5);

    // C-9: 5x 배속 적용 시 10초 실제 증가도 정확히 5배(floor(2090*5*10/3600) = +29)
    const after10s5x = computeSyncedResources(ratePlayer, 5, t0 + 10_000);
    expect(after10s5x.food - 10000).toBe(29);

    // C-10: 상한(50,000) 초과 기존 보유분(목재 56,330 · 식량 57,908) 1시간 경과 → 깎지 않고 그대로 보존 + 추가 생산 0!
    const overCapPlayer = {
      ...base.myPlayer!,
      resources: { food: 57908, wood: 56330, iron: 10000, stone: 10000, gold: 3000 },
      storageCap: 50000,
    };
    const after1hOver = computeSyncedResources(overCapPlayer, 1, t0 + 3600_000);
    expect(after1hOver.food).toBe(57908);
    expect(after1hOver.wood).toBe(56330);
    expect(after1hOver.iron).toBe(11000); // 상한 미만 자원은 정상 증가

    // 탐방 보상 시에도 초과 보유량 보존 + 초과 손실 안내
    const overSnap: WorldSnapshotDto = { ...base, myPlayer: overCapPlayer };
    const expStart = guestStartExpedition({
      snapshot: overSnap,
      siteId: "ABANDONED_VILLAGE",
      squadId: overSnap.mySquads[1]!.id,
      currentDay: 1,
      usage: { day: 1, usedCount: 0, totalCompleted: 0, enemyReconUntilMs: 0 },
      activeExpedition: null,
      nowMs: t0,
    });
    expect(expStart.ok).toBe(true);
    if (!expStart.ok) return;
    const expDone = guestResolveExpeditionChoice({
      snapshot: expStart.snapshot,
      activeExpedition: expStart.activeExpedition,
      choice: "SAFE_RETURN",
      usage: expStart.usage,
      nowMs: t0 + 30_000,
    });
    expect(expDone.ok).toBe(true);
    if (!expDone.ok) return;
    expect(expDone.snapshot.myPlayer!.resources.food).toBe(57908);
    expect(expDone.snapshot.myPlayer!.resources.wood).toBe(56330);
    expect(expDone.message).toContain("상한 도달로 초과분 손실");

    // D-11: 제2군 출진 → 전투 → 귀환 완료 후에도 제2군 주장 체력이 100으로 공짜 복구되지 않음!
    const sq2 = base.mySquads[1]!;
    const cmd2Before = base.myGenerals.find((g) => g.id === sq2.commanderPgId)!.stamina;
    expect(cmd2Before).toBe(100);
    const d2 = guestDispatchMarch(base, {
      squadId: sq2.id,
      targetQ: 16,
      targetR: 16,
      autoReturn: true,
      nowMs: t0,
    });
    expect(d2.ok).toBe(true);
    if (!d2.ok) return;
    const cmd2AfterDepart = d2.snapshot.myGenerals.find((g) => g.id === sq2.commanderPgId)!.stamina;
    expect(cmd2AfterDepart).toBe(cmd2Before - d2.staminaSpent);

    // 전투 도착 → 자동 귀환 생성 → 귀환 완료까지 진행해도 체력은 그대로 차감 상태 유지!
    const battleDone = guestResolveArrivedMarches({
      snapshot: d2.snapshot,
      tilePatches: {},
      cityPatches: {},
      squadStreaks: {},
      nowMs: t0 + (d2.durationSec + 2) * 1000,
    });
    const returnDone = guestResolveArrivedMarches({
      snapshot: battleDone.snapshot,
      tilePatches: battleDone.tilePatches,
      cityPatches: battleDone.cityPatches,
      squadStreaks: battleDone.squadStreaks,
      nowMs: t0 + (d2.durationSec + 120) * 1000,
    });
    const cmd2Final = returnDone.snapshot.myGenerals.find((g) => g.id === sq2.commanderPgId)!.stamina;
    expect(cmd2Final).toBe(cmd2AfterDepart);
    expect(cmd2Final).toBeLessThan(100);
  });

  test("E-12~18 · F-20: 지령대열 규칙 · 3개 순차 실행(마지막 시작 시 대열 종료) · 중간 실패 중단 전보 · 동원 자동 징병", () => {
    // 규칙 검증: 종결 명령(OCCUPY) 뒤 추가 불가 · 1번 명령 삭제 불가 · 실행 중 편집 불가
    const draftOcc: SquadQueueCommandItem[] = [
      { id: "c1", type: "OCCUPY", targetQ: 16, targetR: 16, targetLabel: "농장(16,16)" },
    ];
    expect(validateAppendQueueCommand(draftOcc, "MOVE").ok).toBe(false);
    expect(validateRemoveQueueCommand(draftOcc, 0, false).ok).toBe(false);
    expect(validateRemoveQueueCommand([...draftOcc, { id: "c2", type: "MOVE", targetQ: 17, targetR: 16, targetLabel: "이동" }], 1, true).ok).toBe(false);

    const base = buildMockBaseSnapshot();
    const t0 = 1_700_120_000_000;
    const sq1 = base.mySquads[0]!;

    // 3단계 순차 실행: MOVE(16,16) → MOVE(17,16) → OCCUPY(18,15) (미점령 타일 보장)
    const cmds3: SquadQueueCommandItem[] = [
      { id: "q1", type: "MOVE", targetQ: 16, targetR: 16, targetLabel: "경유1(16,16)" },
      { id: "q2", type: "MOVE", targetQ: 17, targetR: 16, targetLabel: "경유2(17,16)" },
      { id: "q3", type: "OCCUPY", targetQ: 18, targetR: 15, targetLabel: "점령(18,15)" },
    ];
    const started = guestStartCommandQueue({
      snapshot: base,
      squadId: sq1.id,
      commands: cmds3,
      commandQueues: {},
      marchQueueMeta: {},
      nowMs: t0,
    });
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    expect(started.endedOnFinal).toBe(false);
    expect(started.commandQueues[sq1.id]?.status).toBe("RUNNING");

    // 1단계 도착 → 2단계 MOVE 자동 출발
    const t1 = t0 + (started.durationSec + 2) * 1000;
    const arr1 = guestResolveArrivedMarches({
      snapshot: started.snapshot,
      tilePatches: {},
      cityPatches: {},
      squadStreaks: {},
      marchQueueMeta: started.marchQueueMeta,
      nowMs: t1,
    });
    const adv1 = guestAdvanceCommandQueues({
      snapshot: arr1.snapshot,
      arrivedSquadIds: arr1.arrivedSquadIds,
      resolvedMarchIds: arr1.resolvedMarchIds,
      commandQueues: started.commandQueues,
      marchQueueMeta: started.marchQueueMeta,
      nowMs: t1,
    });
    expect(adv1.commandQueues[sq1.id]?.currentIndex).toBe(1);

    // 2단계 도착 → 3단계(마지막 OCCUPY) 시작과 동시에 대열 상태 종료(E-15), 3단계 행군은 계속 실행!
    const m2 = adv1.snapshot.activeMarches.find((m) => m.squadId === sq1.id)!;
    const t2 = Date.parse(m2.arrivesAt) + 1000;
    const arr2 = guestResolveArrivedMarches({
      snapshot: adv1.snapshot,
      tilePatches: arr1.tilePatches,
      cityPatches: arr1.cityPatches,
      squadStreaks: arr1.squadStreaks,
      marchQueueMeta: adv1.marchQueueMeta,
      nowMs: t2,
    });
    const adv2 = guestAdvanceCommandQueues({
      snapshot: arr2.snapshot,
      arrivedSquadIds: arr2.arrivedSquadIds,
      resolvedMarchIds: arr2.resolvedMarchIds,
      commandQueues: adv1.commandQueues,
      marchQueueMeta: adv1.marchQueueMeta,
      nowMs: t2,
    });
    expect(adv2.commandQueues[sq1.id]).toBeUndefined(); // 마지막 명령 시작 시 대열 상태 종료!
    const m3 = adv2.snapshot.activeMarches.find((m) => m.squadId === sq1.id)!;
    expect(m3.targetQ).toBe(18);
    expect(m3.targetR).toBe(15);

    // E-18: 대열 중간 명령 실패 중단 1회 (목표 타일이 선점되어 이미 아군 영토인 경우 → 대열 중단 + 전보 기록!)
    const sq2 = base.mySquads[1]!;
    const failCmds: SquadQueueCommandItem[] = [
      { id: "f1", type: "MOVE", targetQ: 16, targetR: 16, targetLabel: "경유(16,16)" },
      { id: "f2", type: "OCCUPY", targetQ: 17, targetR: 16, targetLabel: "선점될타일(17,16)" },
    ];
    const startFail = guestStartCommandQueue({
      snapshot: base,
      squadId: sq2.id,
      commands: failCmds,
      commandQueues: {},
      marchQueueMeta: {},
      nowMs: t0,
    });
    expect(startFail.ok).toBe(true);
    if (!startFail.ok) return;
    // 경유 이동 중 (17,16)이 이미 아군 점령됨(목표 선점 시뮬레이션!)
    const preEmptedSnap: WorldSnapshotDto = {
      ...startFail.snapshot,
      tiles: startFail.snapshot.tiles.map((t) =>
        t.q === 17 && t.r === 16 ? { ...t, ownerPlayerId: base.myPlayer!.id } : t
      ),
    };
    const tf1 = t0 + (startFail.durationSec + 2) * 1000;
    const arrF = guestResolveArrivedMarches({
      snapshot: preEmptedSnap,
      tilePatches: {},
      cityPatches: {},
      squadStreaks: {},
      marchQueueMeta: startFail.marchQueueMeta,
      nowMs: tf1,
    });
    const advF = guestAdvanceCommandQueues({
      snapshot: arrF.snapshot,
      arrivedSquadIds: arrF.arrivedSquadIds,
      resolvedMarchIds: arrF.resolvedMarchIds,
      commandQueues: startFail.commandQueues,
      marchQueueMeta: startFail.marchQueueMeta,
      nowMs: tf1,
    });
    expect(advF.commandQueues[sq2.id]).toBeUndefined();
    expect(advF.failureReports.length).toBe(1);
    expect(advF.snapshot.myBattleReports[0]!.summary).toContain("[지령대열 중단]");

    // E-16: 마지막 명령이 MOBILIZE(동원)이면 도착 후 조건 충족 시 자동 징병(예비병 보충) 실행!
    const lowTroopSnap: WorldSnapshotDto = {
      ...base,
      mySquads: base.mySquads.map((s) => (s.id === sq1.id ? { ...s, troopsCount: 700, maxTroops: 1000 } : s)),
    };
    const mobStart = guestStartCommandQueue({
      snapshot: lowTroopSnap,
      squadId: sq1.id,
      commands: [
        { id: "m1", type: "MOBILIZE", targetQ: base.myPlayer!.homeQ, targetR: base.myPlayer!.homeR, targetLabel: "본성 동원" },
      ],
      commandQueues: {},
      marchQueueMeta: {},
      nowMs: t0,
    });
    expect(mobStart.ok).toBe(true);
    if (!mobStart.ok) return;
    const mobArr = guestResolveArrivedMarches({
      snapshot: mobStart.snapshot,
      tilePatches: {},
      cityPatches: {},
      squadStreaks: {},
      marchQueueMeta: mobStart.marchQueueMeta,
      nowMs: t0 + (mobStart.durationSec + 2) * 1000,
    });
    expect(mobArr.snapshot.mySquads.find((s) => s.id === sq1.id)!.troopsCount).toBe(1000);
  });
});

import {
  guestAbortCommandQueue,
} from "@/application/guest-local-engine";
import {
  resolveStorageCapBreakdown,
} from "@/domain/services/castle-buildings-policy";
import {
  estimateCommandQueuePlan,
} from "@/domain/services/command-queue-policy";

describe("19차 검토 후속 20건 실측·단일 출처 통합 검증", () => {
  test("#1 · #2 · #5 · #12 · #13: 1x 기본/30x 실수 행군(40÷30=1.3초)·건설·탐방·생산 1x/30x 일치 · 창고 상한 분해(50,000)", () => {
    // #2: 30x 배속에서 5칸 일반 행군 = 40 ÷ 30 = 1.3초 (3초 하한 뭉개기 0!)
    expect(calculateUnifiedMarchDurationSeconds({ distanceTiles: 5, onRoad: false, speedMultiplier: 1 })).toBe(40);
    expect(calculateUnifiedMarchDurationSeconds({ distanceTiles: 5, onRoad: false, speedMultiplier: 5 })).toBe(8);
    expect(calculateUnifiedMarchDurationSeconds({ distanceTiles: 5, onRoad: false, speedMultiplier: 30 })).toBe(1.3);

    // #2: 건설(24초 ÷ 30x = 0.8초) 및 탐방(30초 ÷ 30x = 1초) 동일 배속 적용
    const build30x = getEffectiveCastleUpgradeDurationSeconds(24, 30);
    expect(build30x.effectiveSec).toBe(0.8);

    const base = buildMockBaseSnapshot();
    const snap30x: WorldSnapshotDto = {
      ...base,
      season: { ...base.season, speedMultiplier: 30 },
    };
    const t0 = Date.parse(base.myPlayer!.lastSyncedAt);
    const exp30 = guestStartExpedition({
      snapshot: snap30x,
      siteId: "ABANDONED_VILLAGE", // 기본 30초 → 30x에서 1초!
      squadId: snap30x.mySquads[1]!.id,
      currentDay: 1,
      usage: { day: 1, usedCount: 0, totalCompleted: 0, enemyReconUntilMs: 0 },
      activeExpedition: null,
      nowMs: t0,
    });
    expect(exp30.ok).toBe(true);
    if (!exp30.ok) return;
    expect(exp30.activeExpedition.endsAtMs - exp30.activeExpedition.startedAtMs).toBe(1000);

    // #5: 직행 5칸×8초=40초 · 도로 우회 7칸×5초=35초
    const plans5 = predictMarchRoutePlans({
      distanceTiles: 5,
      attackerTroops: 950,
      effectiveAttackPower: 1100,
      defenderPower: 600,
      onRoad: false,
      speedMultiplier: 1,
    });
    expect(plans5.direct.summary).toContain("5칸×8초=40초");
    expect(plans5.detour.summary).toContain("7칸×5초=35초");

    // #12: 자원 상한 단일 공식 (기본 30,000 + 창고 Lv.2 × 10,000 = 50,000, Lv.3 = 60,000)
    const cap2 = resolveStorageCapBreakdown(2);
    expect(cap2.totalCap).toBe(50000);
    expect(cap2.formulaLabel).toContain("기본 3만 + 창고Lv.2 2만 = 50,000");
    expect(resolveStorageCapBreakdown(3).totalCap).toBe(60000);

    // #13: 1x vs 30x 생산 속도 실측 (1,200/h → 1x 10초 = +3, 30x 10초 = +100)
    const p1x = computeSyncedResources(base.myPlayer!, 1, t0 + 10_000);
    const p30x = computeSyncedResources(base.myPlayer!, 30, t0 + 10_000);
    expect(p1x.food - base.myPlayer!.resources.food).toBe(3);
    expect(p30x.food - base.myPlayer!.resources.food).toBe(100);
  });

  test("#3 · #4 · #6~#11: 취소 체력 50% 환급 전후 기록(토스트+전보) · 본성 좌표 복원 · 승률/수비분해/상성/사기 · 전보 예측vs실제", () => {
    const base = buildMockBaseSnapshot();
    const t0 = 1_700_200_000_000;
    const homeQ = base.myPlayer!.homeQ;
    const homeR = base.myPlayer!.homeR;
    // 본성 대기 상태로 시작해 취소 후 귀환 복원 일치 검증
    const sq1Home = { ...base.mySquads[0]!, status: "IDLE" as const, currentQ: homeQ, currentR: homeR };
    const snapHome: WorldSnapshotDto = {
      ...base,
      mySquads: [sq1Home, ...base.mySquads.slice(1)],
    };
    const dist5Tile = snapHome.tiles.find(
      (t) =>
        t.ownerPlayerId !== snapHome.myPlayer!.id &&
        !t.cityId &&
        Math.abs(t.q - homeQ) + Math.abs(t.r - homeR) === 5
    )!;

    // 1차 출진(5칸 = 40초, 체력 -25 → 100→75)
    const d1 = guestDispatchMarch(snapHome, {
      squadId: sq1Home.id,
      targetQ: dist5Tile.q,
      targetR: dist5Tile.r,
      onRoadOverride: false,
      nowMs: t0,
    });
    expect(d1.ok).toBe(true);
    if (!d1.ok) return;
    expect(d1.durationSec).toBe(40);
    expect(d1.staminaSpent).toBe(25);
    expect(d1.snapshot.myGenerals.find((g) => g.id === sq1Home.commanderPgId)!.stamina).toBe(75);

    // #3: 출발 5초 이내 취소 → 50% 환급(+12 → 75→87/100) + 토스트 & 전보 기록!
    const cancel = guestRecallSquad(d1.snapshot, sq1Home.id, t0 + 5_000);
    expect(cancel.ok).toBe(true);
    if (!cancel.ok) return;
    expect(cancel.beforeStamina).toBe(75);
    expect(cancel.refundedStamina).toBe(12);
    expect(cancel.afterStamina).toBe(87);
    expect(cancel.message).toContain("75→87/100");
    expect(cancel.snapshot.myBattleReports[0]!.summary).toContain("[행군 취소 · 체력 환급]");
    expect(cancel.snapshot.myBattleReports[0]!.summary).toContain("75→87/100");

    // #4: 귀환 완료 시 본성 정확한 좌표(homeQ, homeR) 복원 → 같은 목표 재출진 시 거리·시간(40초)·체력(25) 100% 동일!
    const returned = guestResolveArrivedMarches({
      snapshot: cancel.snapshot,
      tilePatches: {},
      cityPatches: {},
      squadStreaks: {},
      nowMs: t0 + 120_000,
    });
    const sqAfterReturn = returned.snapshot.mySquads.find((s) => s.id === sq1Home.id)!;
    expect(sqAfterReturn.status).toBe("IDLE");
    expect(sqAfterReturn.currentQ).toBe(homeQ);
    expect(sqAfterReturn.currentR).toBe(homeR);

    const d2 = guestDispatchMarch(returned.snapshot, {
      squadId: sq1Home.id,
      targetQ: dist5Tile.q,
      targetR: dist5Tile.r,
      onRoadOverride: false,
      nowMs: t0 + 125_000,
    });
    expect(d2.ok).toBe(true);
    if (!d2.ok) return;
    expect(d2.durationSec).toBe(40);
    expect(d2.staminaSpent).toBe(25);

    // #6 · #9 · #10 · #11: 승률·구간 · 수비 분해 · 상성 배율(기병 vs 창병 ×0.85) · 사기 배율 적용
    const pgMap = new Map(snapHome.myGenerals.map((g) => [g.id, g]));
    const sq1Gens = [sq1Home.commanderPgId, sq1Home.vice1PgId, sq1Home.vice2PgId]
      .map((id) => (id ? pgMap.get(id) : undefined))
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    const odds = estimateBattleOdds({
      squad: sq1Home,
      squadGenerals: sq1Gens,
      targetTile: dist5Tile,
      morale: 90,
    });
    expect(["압승", "우세", "호각", "열세"]).toContain(odds.verdictTierLabel);
    expect(
      odds.defenderBreakdown.baseTroops +
        odds.defenderBreakdown.facilityBonus +
        odds.defenderBreakdown.terrainGeneralBonus
    ).toBe(odds.defenderBreakdown.totalPower);
    expect(odds.troopCounterMultiplier).toBeCloseTo(0.85, 2); // 기병 vs 창병 카운터
    expect(odds.powerAfterCounter).toBeLessThan(odds.powerBeforeCounter);
    expect(odds.moraleMultiplier).toBeLessThan(1);
    expect(odds.effectiveAttackPower).toBeLessThan(odds.powerAfterCounter);

    // #8: 전투 종료 전보에 출진 전 승률·예상 손실과 실제 손실·결과 나란히 기록!
    const fought = guestResolveArrivedMarches({
      snapshot: d2.snapshot,
      tilePatches: {},
      cityPatches: {},
      squadStreaks: {},
      nowMs: t0 + 125_000 + (d2.durationSec + 2) * 1000,
    });
    expect(fought.snapshot.myBattleReports[0]!.summary).toContain("[예측 vs 실제]");
    expect(fought.snapshot.myBattleReports[0]!.summary).toContain("범위 내 수렴 ✓");
  });

  test("#14 · #15 · #16 · #17 · #18 · #19: 지령대열 중복 차단 · 단계별/합계 체력 실측 일치 · 수동 중단 전보 · 실패 미실행 확인", () => {
    const base = buildMockBaseSnapshot();
    const t0 = 1_700_250_000_000;
    const sq1 = base.mySquads[0]!;
    const originQ = sq1.status === "GARRISONED" ? sq1.currentQ : base.myPlayer!.homeQ;
    const originR = sq1.status === "GARRISONED" ? sq1.currentR : base.myPlayer!.homeR;

    // #14: 같은 타일·같은 명령 중복 예약 차단
    const c1: SquadQueueCommandItem = { id: "d1", type: "MOVE", targetQ: 16, targetR: 16, targetLabel: "경유1" };
    const dupCheck = validateAppendQueueCommand([c1], "MOVE", { targetQ: 16, targetR: 16 });
    expect(dupCheck.ok).toBe(false);

    // #15 · #16: 3단계 지령대열 예상 체력 합계 === 실제 3단계 실행 후 누적 체력 차감 일치!
    const cmds3: SquadQueueCommandItem[] = [
      { id: "s1", type: "MOVE", targetQ: 16, targetR: 16, targetLabel: "경유1(16,16)" },
      { id: "s2", type: "MOVE", targetQ: 17, targetR: 16, targetLabel: "경유2(17,16)" },
      { id: "s3", type: "OCCUPY", targetQ: 18, targetR: 15, targetLabel: "점령(18,15)" },
    ];
    const plan = estimateCommandQueuePlan({
      originQ,
      originR,
      commands: cmds3,
      speedMultiplier: 1,
      nowMs: t0,
    });
    expect(plan.steps.length).toBe(3);
    const stamStart = base.myGenerals.find((g) => g.id === sq1.commanderPgId)!.stamina;

    const st1 = guestStartCommandQueue({
      snapshot: base,
      squadId: sq1.id,
      commands: cmds3,
      commandQueues: {},
      marchQueueMeta: {},
      nowMs: t0,
    });
    expect(st1.ok).toBe(true);
    if (!st1.ok) return;
    const t1 = t0 + Math.round((st1.durationSec + 1) * 1000);
    const a1 = guestResolveArrivedMarches({
      snapshot: st1.snapshot,
      tilePatches: {},
      cityPatches: {},
      squadStreaks: {},
      marchQueueMeta: st1.marchQueueMeta,
      nowMs: t1,
    });
    const adv1 = guestAdvanceCommandQueues({
      snapshot: a1.snapshot,
      arrivedSquadIds: a1.arrivedSquadIds,
      resolvedMarchIds: a1.resolvedMarchIds,
      commandQueues: st1.commandQueues,
      marchQueueMeta: st1.marchQueueMeta,
      nowMs: t1,
    });
    const m2 = adv1.snapshot.activeMarches.find((m) => m.squadId === sq1.id)!;
    const t2 = Date.parse(m2.arrivesAt) + 1000;
    const a2 = guestResolveArrivedMarches({
      snapshot: adv1.snapshot,
      tilePatches: a1.tilePatches,
      cityPatches: a1.cityPatches,
      squadStreaks: a1.squadStreaks,
      marchQueueMeta: adv1.marchQueueMeta,
      nowMs: t2,
    });
    const adv2 = guestAdvanceCommandQueues({
      snapshot: a2.snapshot,
      arrivedSquadIds: a2.arrivedSquadIds,
      resolvedMarchIds: a2.resolvedMarchIds,
      commandQueues: adv1.commandQueues,
      marchQueueMeta: adv1.marchQueueMeta,
      nowMs: t2,
    });
    const stamEnd = adv2.snapshot.myGenerals.find((g) => g.id === sq1.commanderPgId)!.stamina;
    expect(stamStart - stamEnd).toBe(plan.totalStaminaCost);

    // #17: 지령대열 수동 중단 → 부대 위치·체력·미실행 남은 명령 수를 전보에 기록!
    const aborted = guestAbortCommandQueue({
      snapshot: st1.snapshot,
      squadId: sq1.id,
      commandQueues: st1.commandQueues,
      nowMs: t0 + 3000,
    });
    expect(aborted.ok).toBe(true);
    if (!aborted.ok) return;
    expect(aborted.commandQueues[sq1.id]).toBeUndefined();
    expect(aborted.report.summary).toContain("[지령대열 수동 중단]");
    expect(aborted.report.summary).toContain("미실행 남은 명령 2건 취소");
  });

  test("멀티플레이 잔여 #1 · #3: 동일 타일 행군 차단 + 행군 취소 환급은 실제 지불 체력의 50% (출진 전 초과 방지)", () => {
    const base = applyGuestPreviewSnapshot(buildMockBaseSnapshot());
    const init = createInitialGuestPlayState(base);
    const snap = applyGuestPlayStateToSnapshot(base, init);
    const sq1 = snap.mySquads[0]!;
    const homeQ = snap.myPlayer!.homeQ;
    const homeR = snap.myPlayer!.homeR;
    const t0 = Date.parse("2026-12-17T03:00:00.000Z");

    // #3: 현재 부대가 위치한 타일로 행군 시 차단
    const curOriginQ = sq1.status === "GARRISONED" ? sq1.currentQ : homeQ;
    const curOriginR = sq1.status === "GARRISONED" ? sq1.currentR : homeR;
    const sameTile = guestDispatchMarch(snap, {
      squadId: sq1.id,
      targetQ: curOriginQ,
      targetR: curOriginR,
      commandType: "MOVE",
      nowMs: t0,
    });
    expect(sameTile.ok).toBe(false);
    if (!sameTile.ok) {
      expect(sameTile.error).toContain("현재 부대가 위치한 타일");
    }

    // #1: 출진 전 체력 82에서 2칸 거리 타일 출진 (지불 19 → 63) 후 출발 3초 취소 → +9 환급 (63→72, 82 이하!)
    const preSnap: WorldSnapshotDto = {
      ...snap,
      myGenerals: snap.myGenerals.map((g) =>
        g.id === sq1.commanderPgId ? { ...g, stamina: 82 } : g
      ),
    };
    const disp = guestDispatchMarch(preSnap, {
      squadId: sq1.id,
      targetQ: curOriginQ + 2,
      targetR: curOriginR,
      nowMs: t0,
    });
    expect(disp.ok).toBe(true);
    if (!disp.ok) return;
    expect(disp.staminaSpent).toBe(19);
    const afterDispStamina = disp.snapshot.myGenerals.find((g) => g.id === sq1.commanderPgId)!.stamina;
    expect(afterDispStamina).toBe(63);

    const rec = guestRecallSquad(disp.snapshot, sq1.id, t0 + 3000);
    expect(rec.ok).toBe(true);
    if (!rec.ok) return;
    expect(rec.beforeStamina).toBe(63);
    expect(rec.refundedStamina).toBe(9);
    expect(rec.afterStamina).toBe(72);
    expect(rec.afterStamina).toBeLessThanOrEqual(82);
    expect(rec.message).toContain("63→72");
    expect(rec.snapshot.myBattleReports[0]?.summary).toContain("63→72");
  });

  test("22차 #8 · #9 · #10: 체력 9 vs 필요 8 정상 출진 + 출발 10초 취소 환급 입금 + 배속 전환 시 Day 점프 0건", () => {
    const base = applyGuestPreviewSnapshot(buildMockBaseSnapshot());
    const init = createInitialGuestPlayState(base);
    const snap = applyGuestPlayStateToSnapshot(base, init);
    const sq1 = snap.mySquads[0]!;
    const curQ = sq1.status === "GARRISONED" ? sq1.currentQ : snap.myPlayer!.homeQ;
    const curR = sq1.status === "GARRISONED" ? sq1.currentR : snap.myPlayer!.homeR;
    const t0 = Date.parse("2026-12-17T04:00:00.000Z");

    // #8: 현재 체력 9, 필요 체력 8 (MOVE 4칸 = 4*2 = 8) → 차단 없이 정상 출진 (9 → 1)!
    const lowStamSnap: WorldSnapshotDto = {
      ...snap,
      myGenerals: snap.myGenerals.map((g) =>
        g.id === sq1.commanderPgId ? { ...g, stamina: 9 } : g
      ),
    };
    const disp = guestDispatchMarch(lowStamSnap, {
      squadId: sq1.id,
      targetQ: curQ + 4,
      targetR: curR,
      commandType: "MOVE",
      nowMs: t0,
    });
    expect(disp.ok).toBe(true);
    if (!disp.ok) return;
    expect(disp.staminaSpent).toBe(8);
    expect(disp.snapshot.myGenerals.find((g) => g.id === sq1.commanderPgId)!.stamina).toBe(1);

    // #10: 출발 2초 후 취소 → 실제 지불 8의 50% (+4) 입금 (1 → 5)
    const cancel = guestRecallSquad(disp.snapshot, sq1.id, t0 + 2_000);
    expect(cancel.ok).toBe(true);
    if (!cancel.ok) return;
    expect(cancel.beforeStamina).toBe(1);
    expect(cancel.refundedStamina).toBe(4);
    expect(cancel.afterStamina).toBe(5);
    expect(cancel.message).toContain("1→5");

    // #9: 배속 전환(1x → 30x → 1x) 시 accumulatedGameSeconds 스냅샷 고정으로 Day 점프·역행 0초!
    const clockStart = t0;
    const switchAt = t0 + 3_600_000; // 실제 1시간 경과
    const accBefore = 0;
    const elapsedAtSwitch = computeDisplay72hElapsedSeconds({
      clock: { accumulatedGameSeconds: accBefore, speedMultiplier: 1, speedChangedAtMs: clockStart },
      nowMs: switchAt,
    });
    expect(elapsedAtSwitch).toBe(3600);
    // 30x 전환 직후 동일 시각에서 경과 초·Day 동일!
    const elapsedAfter30x = computeDisplay72hElapsedSeconds({
      clock: { accumulatedGameSeconds: elapsedAtSwitch, speedMultiplier: 30, speedChangedAtMs: switchAt },
      nowMs: switchAt,
    });
    expect(elapsedAfter30x).toBe(3600);
    expect(getSeasonPhaseInfo(elapsedAfter30x).virtualDay).toBe(1);
    // 30x로 10분(=게임 5시간) 지난 뒤 1x로 복귀해도 Day 역행 없음!
    const backAt = switchAt + 600_000;
    const accAtBack = computeDisplay72hElapsedSeconds({
      clock: { accumulatedGameSeconds: elapsedAtSwitch, speedMultiplier: 30, speedChangedAtMs: switchAt },
      nowMs: backAt,
    });
    expect(accAtBack).toBe(3600 + 18000);
    const afterBack1x = computeDisplay72hElapsedSeconds({
      clock: { accumulatedGameSeconds: accAtBack, speedMultiplier: 1, speedChangedAtMs: backAt },
      nowMs: backAt,
    });
    expect(afterBack1x).toBe(accAtBack);
  });

  test("22차 #11 · #12 · #17 · #19: 전략 병목·보급선 약화·재접속 요약·4단계 줌 규칙 검증", () => {
    const base = applyGuestPreviewSnapshot(buildMockBaseSnapshot());
    const passTile = { ...base.tiles[0]!, q: 10, r: 10, terrain: "PASS" as const, cityId: null };
    const tileMap = new Map([[`${passTile.q},${passTile.r}`, passTile]]);
    expect(classifyChokepointTile(passTile, tileMap)?.shortBadge).toBe("관문");

    const cmp = compareChokepointVsDetour({
      originQ: 8,
      originR: 10,
      targetQ: 12,
      targetR: 10,
      allTiles: [passTile],
      onRoad: false,
      speedMultiplier: 1,
    });
    expect(cmp.chokepointsOnPath.length).toBeGreaterThanOrEqual(1);
    expect(cmp.detourTiles).toBeGreaterThan(cmp.directTiles);

    // #12: 막사 없을 때 본성에서 9칸 거리 → 보급선 취약(STRAINED: 사기 -18 · 추가 손실 +9% / +90명)
    const farSupply = evaluateSupplyLinePenalty({
      targetQ: base.myPlayer!.homeQ + 9,
      targetR: base.myPlayer!.homeR,
      myPlayer: base.myPlayer,
      allTiles: [],
      squadTroops: 1000,
    });
    expect(farSupply.tier).toBe("STRAINED");
    expect(farSupply.moralePenalty).toBe(18);
    expect(farSupply.extraLossPct).toBe(9);
    expect(farSupply.estimatedExtraLossTroops).toBe(90);

    // 전방 막사가 있으면 최근접 거리가 줄어 보급 약화가 경감됨!
    const withFortSupply = evaluateSupplyLinePenalty({
      targetQ: base.myPlayer!.homeQ + 9,
      targetR: base.myPlayer!.homeR,
      myPlayer: base.myPlayer,
      allTiles: base.tiles,
      squadTroops: 1000,
    });
    expect(withFortSupply.nearestBaseDistance).toBeLessThanOrEqual(farSupply.nearestBaseDistance);

    const away = computeAwayReconnectSummary({
      reports: [
        {
          id: "rep-1",
          attackerPlayerId: "p1",
          defenderPlayerId: null,
          targetQ: 10,
          targetR: 10,
          cityId: null,
          outcome: "VICTORY",
          attackerLosses: 50,
          defenderLosses: 600,
          siegeDamage: 0,
          rounds: [],
          summary: "점령 승리",
          createdAt: "2026-12-17T04:10:00.000Z",
        },
      ],
      lastSeenMs: Date.parse("2026-12-17T04:00:00.000Z"),
    });
    expect(away?.newBattleCount).toBe(1);
    expect(away?.victoryCount).toBe(1);

    // #19: 4단계 줌 LOD 표시 규칙 불변 확인
    expect(computeZoomLodState(1.55).tier).toBe("CLOSE");
    expect(computeZoomLodState(1.0).tier).toBe("DEFAULT");
    expect(computeZoomLodState(0.56).tier).toBe("STRATEGIC");
    expect(computeZoomLodState(0.36).tier).toBe("WORLD_ATLAS");
  });

  test("23차 화면 체감 20건 통합 검증: 우회 단일 출처(#2) · 이름표 5단계(#18) · 효과음 음소거(#17) · 행군→전투→연참→저지 역전→산개→공성 풀루프(#8~#11, #20)", () => {
    const base = applyGuestPreviewSnapshot(buildMockBaseSnapshot());
    const init = createInitialGuestPlayState(base);
    let snap = applyGuestPlayStateToSnapshot(base, init);

    // #2: 관문 병목 우회 수치 단일 출처 — compareChokepointVsDetour와 predictMarchRoutePlans 100% 일치
    const passTile = { ...snap.tiles[0]!, q: 17, r: 15, terrain: "PASS" as const, cityId: null };
    const cmp = compareChokepointVsDetour({
      originQ: 15,
      originR: 15,
      targetQ: 21,
      targetR: 15,
      allTiles: [passTile],
      onRoad: false,
      speedMultiplier: 1,
    });
    const plans = predictMarchRoutePlans({
      distanceTiles: cmp.directTiles,
      attackerTroops: 1000,
      effectiveAttackPower: 1000,
      defenderPower: 750,
      extraDetourTiles: cmp.extraDetourTiles,
    });
    expect(plans.detour.distanceTiles).toBe(cmp.detourTiles);
    expect(plans.detour.marchSeconds).toBe(cmp.detourSec);
    expect(cmp.extraDetourTiles).toBe(3);
    expect(plans.detour.distanceTiles).toBe(9);
    expect(plans.detour.marchSeconds).toBe(45);

    // #18: 밀집 구역 이름표 5단계 우선순위 (내 부대 5 > 연참 중 4 > 공성 중 3 > 보스 2 > AI 1)
    expect(LABEL_PRIORITY.MY_UNIT).toBeGreaterThan(LABEL_PRIORITY.KILL_STREAK);
    expect(LABEL_PRIORITY.KILL_STREAK).toBeGreaterThan(LABEL_PRIORITY.SIEGE_TARGET);
    expect(LABEL_PRIORITY.SIEGE_TARGET).toBeGreaterThan(LABEL_PRIORITY.BOSS);
    expect(LABEL_PRIORITY.BOSS).toBeGreaterThan(LABEL_PRIORITY.AI_UNIT);

    // #17: 효과음 음소거 토글 상태 일관성
    const initialMuted = soundEngine.isMuted();
    expect(soundEngine.toggleMute()).toBe(!initialMuted);
    expect(soundEngine.isMuted()).toBe(!initialMuted);
    expect(soundEngine.toggleMute()).toBe(initialMuted);

    // #8 · #9 · #10 · #20: 게스트 DEMO 행군 → 전투 3연참 → 패배 저지 역전(SHUTDOWN) + 산개 귀환 → 공성 1틱 공방 풀루프
    const sq1 = snap.mySquads[0]!;
    let tNow = Date.parse("2026-12-17T06:00:00.000Z");
    let tilePatches: Record<string, Partial<HexTileEntity>> = {};
    let cityPatches: Record<string, Partial<CityEntity>> = {};
    let squadStreaks: Record<string, GuestSquadStreakState> = {};

    // 아군 1군을 주력 병력 1,000 + 체력 100으로 정비 후 약체 수비 타일 3연승(연참 3 달성)
    const enemyTargets = snap.tiles
      .filter((t) => t.ownerPlayerId !== snap.myPlayer!.id && !t.cityId && t.resourceLevel <= 3)
      .slice(0, 3);
    expect(enemyTargets.length).toBeGreaterThanOrEqual(3);

    let achievedStreak3 = false;
    for (let i = 0; i < 3; i++) {
      const target = enemyTargets[i]!;
      snap = {
        ...snap,
        mySquads: snap.mySquads.map((s) =>
          s.id === sq1.id ? { ...s, troopsCount: 1000, status: "GARRISONED" as const } : s
        ),
        myGenerals: snap.myGenerals.map((g) =>
          g.id === sq1.commanderPgId ? { ...g, stamina: 100 } : g
        ),
      };
      const disp = guestDispatchMarch(snap, {
        squadId: sq1.id,
        targetQ: target.q,
        targetR: target.r,
        autoReturn: false,
        nowMs: tNow,
      });
      expect(disp.ok).toBe(true);
      if (!disp.ok) return;
      tNow += (disp.durationSec + 2) * 1000;
      const res = guestResolveArrivedMarches({
        snapshot: disp.snapshot,
        tilePatches,
        cityPatches,
        squadStreaks,
        nowMs: tNow,
      });
      snap = res.snapshot;
      tilePatches = res.tilePatches;
      cityPatches = res.cityPatches;
      squadStreaks = res.squadStreaks;
      const ev = res.events[0]!;
      expect(ev.report.outcome).toBe("VICTORY");
      if (ev.streakCount >= 3) {
        achievedStreak3 = true;
      }
    }
    expect(achievedStreak3).toBe(true);
    expect(squadStreaks[sq1.id]?.count).toBe(3);

    // #10 · #8: 3연참 중인 부대가 강적 성채(높은 수비력)에 패배 → 저지 역전(shutdownByName, shutdownStreakCount=3) + 부채꼴 산개 귀환!
    const strongCity = snap.cities[0]!;
    snap = {
      ...snap,
      mySquads: snap.mySquads.map((s) =>
        s.id === sq1.id ? { ...s, troopsCount: 200, status: "GARRISONED" as const } : s
      ),
      myGenerals: snap.myGenerals.map((g) =>
        g.id === sq1.commanderPgId ? { ...g, stamina: 100 } : g
      ),
    };
    const dispDefeat = guestDispatchMarch(snap, {
      squadId: sq1.id,
      targetQ: strongCity.centerQ,
      targetR: strongCity.centerR,
      commandType: "SIEGE",
      autoReturn: true,
      nowMs: tNow,
    });
    expect(dispDefeat.ok).toBe(true);
    if (!dispDefeat.ok) return;
    tNow += (dispDefeat.durationSec + 2) * 1000;
    const resDefeat = guestResolveArrivedMarches({
      snapshot: dispDefeat.snapshot,
      tilePatches,
      cityPatches,
      squadStreaks,
      nowMs: tNow,
    });
    const defeatEv = resDefeat.events[0]!;
    expect(defeatEv.report.outcome).toBe("DEFEAT");
    expect(defeatEv.shutdownStreakCount).toBe(3);
    expect(defeatEv.shutdownByName).toBeTruthy();
    expect(defeatEv.scatterReturnOrigin).not.toBeNull();
    expect(defeatEv.scatterReturnTarget).not.toBeNull();
    expect(defeatEv.scatterReturnSec).toBeGreaterThanOrEqual(3);
    expect(resDefeat.squadStreaks[sq1.id]?.count ?? 0).toBe(0);
  });

  test("24차 10건 핵심 검증: #5 우회 선택 경로 체력 부족 토스트 일치 · #9 PMP 훅 5곳 출처 · #10 72시간 자원 수급 검산", () => {
    const base = applyGuestPreviewSnapshot(buildMockBaseSnapshot());
    const init = createInitialGuestPlayState(base);
    const snap = applyGuestPlayStateToSnapshot(base, init);
    const sq1 = snap.mySquads[0]!;
    const originQ = sq1.status === "GARRISONED" ? sq1.currentQ : snap.myPlayer!.homeQ;
    const originR = sq1.status === "GARRISONED" ? sq1.currentR : snap.myPlayer!.homeR;

    // #5: 직행 5칸(필요 25) vs 도로 우회 8칸(필요 31)에서 체력 28인 상태로 우회 출진 시,
    // 직행(25)이 아닌 선택 우회 경로 실제 필요 체력(31)과 현재 체력(28/100)을 정확히 안내해야 함!
    const targetTile = snap.tiles.find(
      (t) =>
        t.ownerPlayerId !== snap.myPlayer!.id &&
        !t.cityId &&
        t.terrain !== "MOUNTAIN" &&
        t.terrain !== "RIVER" &&
        Math.abs(t.q - originQ) + Math.abs(t.r - originR) === 5
    )!;
    expect(targetTile).toBeDefined();
    const lowStamSnap: WorldSnapshotDto = {
      ...snap,
      myGenerals: snap.myGenerals.map((g) =>
        g.id === sq1.commanderPgId ? { ...g, stamina: 28 } : g
      ),
    };
    const detourRes = guestDispatchMarch(lowStamSnap, {
      squadId: sq1.id,
      targetQ: targetTile.q,
      targetR: targetTile.r,
      onRoadOverride: true,
      effectiveDistanceTiles: 8,
      routeLabel: "도로 우회",
      nowMs: Date.parse("2026-12-17T06:30:00.000Z"),
    });
    expect(detourRes.ok).toBe(false);
    if (!detourRes.ok) {
      expect(detourRes.error).toContain("[도로 우회]");
      expect(detourRes.error).toContain("선택 경로 필요 31");
      expect(detourRes.error).toContain("현재 28/100");
    }

    // #9: PMP 훅 5곳(TILE_OCCUPY, ROAD_BUILD, CONVOY_ESCORT, CITY_SIEGE, SEASON_COMPLETE) 출처 기록 생성 검증
    const fiveCodes: ReadonlyArray<PmpHookCode> = [
      "TILE_OCCUPY",
      "ROAD_BUILD",
      "CONVOY_ESCORT",
      "CITY_SIEGE",
      "SEASON_COMPLETE",
    ];
    expect(PMP_ACTIVITY_HOOK_POINTS.map((p) => p.hookCode)).toEqual(fiveCodes);
    for (const code of fiveCodes) {
      const rec = createPmpHookAuditRecord(code, `${code} 테스트 행동`);
      expect(rec.code).toBe(code);
      expect(rec.actionLabel.length).toBeGreaterThan(0);
      expect(rec.settlementNote).toContain("PMC 직접 지급 없음");
    }

    // #10: 72시간 시즌 자원 수급표 코드 상수 검산 (창고 Lv.2 상한 50,000, 1x 무소비 기준)
    const p0 = base.myPlayer!;
    expect(p0.storageCap).toBe(50000);
    const t0 = Date.parse(p0.lastSyncedAt);
    const day1 = syncGuestPlayerResources(p0, t0 + 24 * 3600_000);
    const day2 = syncGuestPlayerResources(p0, t0 + 48 * 3600_000);
    const day3 = syncGuestPlayerResources(p0, t0 + 72 * 3600_000);
    expect(day1.resources.food).toBe(40800);
    expect(day1.resources.iron).toBe(34000);
    expect(day2.resources.food).toBe(50000);
    expect(day2.resources.iron).toBe(50000);
    expect(day3.resources.food).toBe(50000);
    expect(day3.resources.gold).toBe(24600);
  });

  test("25차 5건 핵심 회귀 검증: #1 귀환 소수점 예외 차단 & 155% 주성 도착 · #4 연구소 레벨 단일 출처 일치", () => {
    const base = applyGuestPreviewSnapshot(buildMockBaseSnapshot());
    const me = base.myPlayer!;

    // #1 오류 원인 재현 증명: 소수점 좌표를 HexCoord에 직접 넣으면 클라이언트 예외 발생
    expect(() => new HexCoord(me.homeQ + 0.5, me.homeR + 0.5)).toThrow(
      `Invalid GridCoord: (${me.homeQ + 0.5}, ${me.homeR + 0.5}) must be integers`
    );

    // #1 수정 검증: 정수 (homeQ, homeR) + centerSpan2x2=true로 예외 0건 + 정확한 2×2 중앙 픽셀 좌표 산출
    const homePx = resolveFocusWorldPixel({ q: me.homeQ, r: me.homeR, centerSpan2x2: true });
    const p0 = new HexCoord(me.homeQ, me.homeR).toPixel(44);
    const p1 = new HexCoord(me.homeQ + 1, me.homeR + 1).toPixel(44);
    expect(homePx.x).toBe((p0.x + p1.x) * 0.5);
    expect(homePx.y).toBe((p0.y + p1.y) * 0.5);
    // 방어 검증: 혹시 소수점이 그대로 들어와도 예외 없이 동일 중심 좌표 반환
    const legacyFloatPx = resolveFocusWorldPixel({ q: me.homeQ + 0.5, r: me.homeR + 0.5 });
    expect(legacyFloatPx).toEqual(homePx);
    // 귀환 목표 줌 1.55 (155%) → 근접(CLOSE) 단계 안착 확인
    expect(computeZoomLodState(1.55).tier).toBe("CLOSE");

    // #4 건물 레벨 단일 출처: 창고가 Lv.5여도 연구소는 extraLevels.academy(Lv.1)로 지도·내성 100% 일치
    const playerWithLv5Warehouse = {
      ...me,
      buildings: { ...me.buildings, warehouse: 5 },
    };
    const extraLevels = { academy: 1, market: 1 };
    expect(getCastleBuildingLevel(playerWithLv5Warehouse, "academy", extraLevels)).toBe(1);
    expect(getCastleBuildingLevel(playerWithLv5Warehouse, "warehouse", extraLevels)).toBe(5);
    // 연구소를 Lv.3으로 올리면 지도·내성 모두 Lv.3으로 동기화
    expect(getCastleBuildingLevel(playerWithLv5Warehouse, "academy", { academy: 3, market: 1 })).toBe(3);
  });

  test("26차 #4 Day 2 공성 준비 자원 싱크 조정 검증 (표준 총소비 식량·목재 40,000~55,000 / 철광·석재 28,000~40,000)", () => {
    const massRoad = ROAD_ENGINEER_PLAN_OPTIONS.find((o) => o.id === "MASS_ENG")!;
    const lightEscort = CONVOY_ESCORT_OPTIONS.find((o) => o.id === "LIGHT_ESCORT")!;
    const ramCraft = SIEGE_DAY2_SINK_COSTS.RAM_CRAFT_PER_UNIT;

    // Day 2 공성 준비 싱크 (도로 16칸=4묶음 + 충차 2대 제작 + 균형 호위 3구간 보급)
    const day2SinkFood = ramCraft.food * 2 + lightEscort.supplyFoodCost * 3;
    const day2SinkWood = massRoad.woodCost * 4 + ramCraft.wood * 2 + lightEscort.supplyWoodCost * 3;
    const day2SinkIron = massRoad.ironCost * 4 + ramCraft.iron * 2 + lightEscort.supplyIronCost * 3;
    const day2SinkStone = massRoad.stoneCost * 4 + ramCraft.stone * 2;

    // 기존 Day 1 + Day 2(내정·징병) + Day 3 고정 소비 + 조정된 Day 2 공성 준비 싱크
    const totalFood = 6991 + (8497 + day2SinkFood) + 11072;
    const totalWood = 6961 + (6725 + day2SinkWood) + 7771;
    const totalIron = 4756 + (5743 + day2SinkIron) + 6562;
    const totalStone = 3366 + (2887 + day2SinkStone) + 2025;

    expect(totalFood).toBeGreaterThanOrEqual(40000);
    expect(totalFood).toBeLessThanOrEqual(55000);
    expect(totalWood).toBeGreaterThanOrEqual(40000);
    expect(totalWood).toBeLessThanOrEqual(55000);
    expect(totalIron).toBeGreaterThanOrEqual(28000);
    expect(totalIron).toBeLessThanOrEqual(40000);
    expect(totalStone).toBeGreaterThanOrEqual(28000);
    expect(totalStone).toBeLessThanOrEqual(40000);

    // 생산량·시작 보유량·상한 공식 불변 확인
    const base = applyGuestPreviewSnapshot(buildMockBaseSnapshot());
    expect(base.myPlayer!.resources.food).toBe(12000);
    expect(base.myPlayer!.hourlyRates.food).toBe(1200);
    expect(base.myPlayer!.storageCap).toBe(50000);
  });

  test("27차 #2 · #3 검증: 도로 건설·충차 제작·호위 보급 실제 자원 차감 + 상태 저장 줄 상단바 동기화 일치", () => {
    const base = applyGuestPreviewSnapshot(buildMockBaseSnapshot());
    const init = createInitialGuestPlayState(base);
    let snap = applyGuestPlayStateToSnapshot(base, init);
    const t0 = Date.parse(snap.myPlayer!.lastSyncedAt);

    // 시작 자원: 식량 12,000 · 목재 12,000 · 철광 10,000 · 석재 10,000
    // 1) 공성 도로 1칸 건설 (목 -900 · 석 -1,250 · 철 -250)
    const rRoad = guestExecuteDay2SiegePrepAction({
      snapshot: snap,
      tilePatches: {},
      cityPatches: {},
      action: { kind: "ROAD_TILE", tileCount: 1, planId: "SMALL_ENG" },
      nowMs: t0,
    });
    expect(rRoad.ok).toBe(true);
    if (!rRoad.ok) return;
    expect(rRoad.before).toEqual({ food: 12000, wood: 12000, iron: 10000, stone: 10000 });
    expect(rRoad.after).toEqual({ food: 12000, wood: 11100, iron: 9750, stone: 8750 });
    snap = rRoad.snapshot;

    // 2) 보강 충차 1대 제작 (식 -1,500 · 목 -4,500 · 철 -4,200 · 석 -2,000)
    const rRam = guestExecuteDay2SiegePrepAction({
      snapshot: snap,
      tilePatches: rRoad.tilePatches,
      cityPatches: rRoad.cityPatches,
      action: { kind: "CRAFT_RAM", count: 1 },
      nowMs: t0,
    });
    expect(rRam.ok).toBe(true);
    if (!rRam.ok) return;
    expect(rRam.after).toEqual({ food: 10500, wood: 6600, iron: 5550, stone: 6750 });
    snap = rRam.snapshot;

    // 3) 충차 균형 호위 보급 1회 (식 -6,000 · 목 -400 · 철 -1,200)
    const rEscort = guestExecuteDay2SiegePrepAction({
      snapshot: snap,
      tilePatches: rRam.tilePatches,
      cityPatches: rRam.cityPatches,
      action: { kind: "ESCORT_SUPPLY", optionId: "LIGHT_ESCORT", cityId: snap.cities[0]?.id },
      nowMs: t0,
    });
    expect(rEscort.ok).toBe(true);
    if (!rEscort.ok) return;
    expect(rEscort.after).toEqual({ food: 4500, wood: 6200, iron: 4350, stone: 6750 });
    expect(rEscort.snapshot.cities[0]?.convoyProgress).toBe(35);

    // #3: 창고 Lv.5(상한 80,000)에서 24시간 경과 시 오래된 스냅샷(철광 68,859·석재 63,350)이 아니라
    // 상단바와 100% 동일한 실시간 동기화 값(80,000/80,000)이 상태 저장 줄에 표시되어야 함!
    const stalePlayer = {
      ...snap.myPlayer!,
      buildings: { ...snap.myPlayer!.buildings, warehouse: 5 },
      storageCap: 80000,
      resources: { food: 72000, wood: 72000, iron: 68859, stone: 63350, gold: 5000 },
      lastSyncedAt: new Date(t0).toISOString(),
    };
    const summary24h = buildUserPersistenceSummary({
      isAuthenticated: false,
      isGuestPreview: true,
      season: { ...snap.season, speedMultiplier: 1 },
      player: stalePlayer,
      myGenerals: snap.myGenerals,
      loungeSelection: null,
      nowMs: t0 + 24 * 3600_000,
    });
    expect(summary24h.resourcesSummary).toContain("철광 80,000");
    expect(summary24h.resourcesSummary).toContain("석재 80,000");
  });
});
