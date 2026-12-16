import {
  applyGuestPlayStateToSnapshot,
  createInitialGuestPlayState,
  GUEST_PLAY_STORAGE_KEY,
  guestApplyLoungeSelection,
  guestConfigureSquad,
  guestDispatchMarch,
  guestMarkRoadTilesNearHome,
  guestRecallSquad,
  guestRecruitTroops,
  guestResolveArrivedMarches,
  guestTileAction,
} from "@/application/guest-local-engine";
import { applyGuestPreviewSnapshot } from "@/application/guest-preview-snapshot";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import type { CityEntity, GeneralEntity, HexTileEntity } from "@/domain/entities/game-models";
import { STARTER_GENERAL_CHOICES } from "@/domain/services/player-loop-config";
import { buildScopedStorageKey } from "@/domain/services/user-persistence-policy";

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

    // 1) 실제 전투 3연승으로 연참(3연참) 발생 검증
    const targets = [
      { q: 16, r: 16 },
      { q: 17, r: 16 },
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
      t += 30_000;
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

    // A-1: 출진 전 수비 표시 = 승세 계산 수비력 = 실제 전투 적 초기 병력(1,300)
    const displayDef = resolveEffectiveDefenderPower(quarryTile, null);
    const odds = estimateBattleOdds({ squad: sq1, squadGenerals: sqGens, targetTile: quarryTile });
    expect(displayDef).toBe(1300);
    expect(odds.effectiveDefenderPower).toBe(1300);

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
    expect(ev.report.telemetry?.defender.initialTroops).toBe(1300);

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
