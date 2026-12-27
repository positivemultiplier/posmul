/* eslint-disable no-restricted-imports */
import {
  BATTLE_CLASH_BASE_SECONDS,
  buildFriendlyFrontierKeySet,
  guestDispatchMarch,
  guestQuickChangeSquadTroop,
  guestQuickRefillSquad,
  guestRescaleTimersForSpeedChange,
  guestResolveArrivedMarches,
  guestResolveIncomingBorderInvasion,
  guestTickAiFrontlineWar,
  guestTickCapturingTiles,
  TILE_CAPTURE_BASE_SECONDS,
} from "@/application/guest-local-engine";
import { applyGuestPreviewSnapshot } from "@/application/guest-preview-snapshot";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import type {
  CityEntity,
  GeneralEntity,
  HexTileEntity,
  TileCaptureProgressEntity,
} from "@/domain/entities/game-models";
import type { IncomingEnemyMarch } from "@/domain/services/operations-and-events-policy";
import { generateDeterministicGarrisonInfo } from "@/domain/services/slg-depth-systems";

function createTestWorldSnapshot(): WorldSnapshotDto {
  const nowIso = "2026-12-21T00:00:00.000Z";
  const tiles: HexTileEntity[] = [];
  for (let q = 1; q <= 36; q++) {
    for (let r = 1; r <= 36; r++) {
      const isRiver = q === 26;
      const isPass = q === 26 && r === 16;
      const lv = ((q * 3 + r * 5) % 6) + 1;
      tiles.push({
        seasonId: "season-s1",
        q,
        r,
        terrain: isPass ? "PASS" : isRiver ? "RIVER" : lv % 4 === 0 ? "IRON" : lv % 3 === 0 ? "FOREST" : "FARM",
        resourceType: lv % 4 === 0 ? "IRON" : lv % 3 === 0 ? "WOOD" : "FOOD",
        resourceLevel: lv,
        ownerPlayerId: null,
        ownerAllianceId: null,
        cityId: null,
        garrisonPower: 400 + lv * 150,
        buildingType: "NONE",
        isRoad: false,
      });
    }
  }

  const cities: CityEntity[] = [
    {
      id: "city-luoyang",
      seasonId: "season-s1",
      code: "LUOYANG",
      name: "낙양",
      regionName: "사예",
      tier: 1,
      centerQ: 20,
      centerR: 20,
      maxDurability: 5000,
      currentDurability: 5000,
      garrisonPower: 2200,
      maxGarrisonPower: 2200,
      ownerPlayerId: null,
      ownerAllianceId: null,
      occupiedAt: null,
      siegeOpensAt: nowIso,
      holdConfirmedAt: null,
      status: "OPEN",
      bounty: null,
    },
  ];

  const baseGenerals: GeneralEntity[] = [
    {
      id: "g-guanyu",
      code: "GUAN_YU",
      name: "관우",
      faction: "SHU",
      rarity: 5,
      might: 97,
      intellect: 80,
      leadership: 94,
      speed: 86,
      aptitudes: { CAVALRY: "S", SPEAR: "S", ARCHER: "A", SHIELD: "A", SIEGE: "B" },
      skillName: "청룡언월도",
      skillType: "ACTIVE",
      skillDesc: "강력한 일격",
      skillRate: 45,
      skillPower: 200,
      portraitUrl: null,
    },
  ];

  const raw: WorldSnapshotDto = {
    season: {
      id: "season-s1",
      code: "S1",
      name: "시즌 1 · 삼국정립",
      status: "ACTIVE",
      mapSize: 40,
      speedMultiplier: 1,
      holdDurationSeconds: 180,
      nightShieldStartHour: 0,
      nightShieldEndHour: 0,
      newbieShieldHours: 0,
      accumulatedGameSeconds: 0,
      speedChangedAt: nowIso,
      isTestSandbox: true,
    },
    tiles,
    cities,
    alliances: [],
    players: [],
    activeMarches: [],
    chatMessages: [],
    allGenerals: baseGenerals,
    worldBosses: [],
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

describe("정통 SLG 3단계 재귀 개선(연지·정찰/상성/축성·교전/3분점령/난입·배속·AI 국경전)", () => {
  test("시나리오 1: 본성 2×2 연지 인접 즉시 출진 · 2~3칸 무주지 디딤돌 자동 개척 · 강 너머 도달 불가 원거리 차단", () => {
    const snap = createTestWorldSnapshot();
    const me = snap.myPlayer!;
    const sq1 = snap.mySquads[0]!;
    const t0 = 1_750_000_000_000;

    // 본성 2×2 4칸 소유권 + AI 3세력 전선 클러스터 시딩 확인
    const friendlyKeys = buildFriendlyFrontierKeySet(snap);
    expect(friendlyKeys.has(`${me.homeQ},${me.homeR}`)).toBe(true);
    expect(friendlyKeys.has(`${me.homeQ + 1},${me.homeR + 1}`)).toBe(true);
    const aiPlayers = snap.players.filter((p) => p.factionType === "AI");
    expect(aiPlayers.length).toBeGreaterThanOrEqual(3);
    const aiOwnedCount = snap.tiles.filter(
      (t) => t.ownerPlayerId && aiPlayers.some((a) => a.id === t.ownerPlayerId)
    ).length;
    expect(aiOwnedCount).toBeGreaterThanOrEqual(9);

    // (a) 본성 바로 인접 타일 즉시 출진 성공 (디딤돌 비용 0)
    const adjTarget = { q: me.homeQ - 1, r: me.homeR };
    const adjRes = guestDispatchMarch(snap, {
      squadId: sq1.id,
      targetQ: adjTarget.q,
      targetR: adjTarget.r,
      enforceAdjacencyRule: true,
      nowMs: t0,
    });
    expect(adjRes.ok).toBe(true);
    if (adjRes.ok) {
      expect(adjRes.steppingRoadCount ?? 0).toBe(0);
    }

    // (b) 강(q=26) 너머 도달 불가 원거리(q=32, r=16) 출진 시 연지 규칙으로 차단!
    const farBlocked = guestDispatchMarch(snap, {
      squadId: sq1.id,
      targetQ: 32,
      targetR: 16,
      enforceAdjacencyRule: true,
      nowMs: t0,
    });
    expect(farBlocked.ok).toBe(false);
    if (!farBlocked.ok) {
      expect(farBlocked.error).toContain("연지 규칙");
    }

    // (c) 비인접 3칸 무주지 타일 → 디딤돌 도로 자동 연결 + 목재(150/칸)·석재(100/칸) 차감
    const stepTarget = { q: me.homeQ - 3, r: me.homeR };
    const stepRes = guestDispatchMarch(snap, {
      squadId: sq1.id,
      targetQ: stepTarget.q,
      targetR: stepTarget.r,
      enforceAdjacencyRule: true,
      nowMs: t0,
    });
    expect(stepRes.ok).toBe(true);
    if (stepRes.ok) {
      const steps = stepRes.steppingRoadCount ?? 0;
      expect(steps).toBeGreaterThanOrEqual(1);
      expect(steps).toBeLessThanOrEqual(4);
      expect(stepRes.snapshot.myPlayer!.resources.wood).toBe(me.resources.wood - steps * 150);
      expect(stepRes.snapshot.myPlayer!.resources.stone).toBe(me.resources.stone - steps * 100);
      expect(Object.keys(stepRes.steppingRoadPatches ?? {}).length).toBe(steps);
    }
  });

  test("시나리오 2: Lv.5 수비군 대상 미정찰+역상성 vs 정찰+카운터 병종 전환+인접 화살탑 전술 격차 & 야전 주둔 정비 제한", () => {
    const base = createTestWorldSnapshot();
    const me = base.myPlayer!;
    const t0 = 1_750_010_000_000;

    // 본성 대기(IDLE) 상태 제1군 준비
    const idleSnap: WorldSnapshotDto = {
      ...base,
      mySquads: base.mySquads.map((s, idx) =>
        idx === 0 ? { ...s, status: "IDLE" as const, troopsCount: 850, currentQ: me.homeQ, currentR: me.homeR } : s
      ),
    };
    const sq1 = idleSnap.mySquads[0]!;

    // 본성 대기 상태에서 원클릭 병력 만충 동작 확인 (무장·병영 공식 maxTroops 및 예비병 한도까지 보충)
    const expectedAdd = Math.min(sq1.maxTroops - sq1.troopsCount, me.reserveTroops);
    const refilled = guestQuickRefillSquad(idleSnap, sq1.id);
    expect(refilled.ok).toBe(true);
    if (!refilled.ok) return;
    expect(refilled.added).toBe(expectedAdd);
    expect(refilled.snapshot.mySquads[0]!.troopsCount).toBe(sq1.troopsCount + expectedAdd);

    // 야전 맨땅 주둔 부대는 원클릭 병종 전환 차단(전진 막사 건설 동기)
    const fieldSnap: WorldSnapshotDto = {
      ...refilled.snapshot,
      mySquads: refilled.snapshot.mySquads.map((s, idx) =>
        idx === 0 ? { ...s, status: "GARRISONED" as const, currentQ: 5, currentR: 5 } : s
      ),
    };
    const blockedTroopSwitch = guestQuickChangeSquadTroop(fieldSnap, sq1.id, "ARCHER");
    expect(blockedTroopSwitch.ok).toBe(false);

    // Lv.9 정예 요새 타일(본성 인접 (homeQ-1, homeR)) + 병력 650명 부대로 팽팽한 전술 승부 검증!
    const targetQ = me.homeQ - 1;
    const targetR = me.homeR;
    const challengeSnap: WorldSnapshotDto = {
      ...refilled.snapshot,
      mySquads: refilled.snapshot.mySquads.map((s, idx) =>
        idx === 0 ? { ...s, troopsCount: 650 } : s
      ),
    };
    const lv5Tiles = challengeSnap.tiles.map((t) =>
      t.q === targetQ && t.r === targetR
        ? { ...t, resourceLevel: 5, garrisonPower: 1300, ownerPlayerId: null }
        : t
    );
    const targetTile = lv5Tiles.find((t) => t.q === targetQ && t.r === targetR)!;
    const garrisonInfo = generateDeterministicGarrisonInfo({
      seasonId: base.season.id,
      tile: targetTile,
      nowIso: new Date(t0).toISOString(),
    });

    // 역상성 병종 선택 (수비군 카운터의 반대)
    const weakTroop =
      garrisonInfo.troopType === "SPEAR"
        ? "CAVALRY"
        : garrisonInfo.troopType === "CAVALRY"
          ? "SHIELD"
          : garrisonInfo.troopType === "SHIELD"
            ? "ARCHER"
            : "SPEAR";

    // (A) 미정찰 + 역상성 돌격 (화살탑 없음)
    const snapA0 = guestQuickChangeSquadTroop(
      { ...challengeSnap, tiles: lv5Tiles },
      sq1.id,
      weakTroop
    );
    expect(snapA0.ok).toBe(true);
    if (!snapA0.ok) return;
    const dA = guestDispatchMarch(snapA0.snapshot, {
      squadId: sq1.id,
      targetQ,
      targetR,
      nowMs: t0,
    });
    expect(dA.ok).toBe(true);
    if (!dA.ok) return;
    const tArriveA = t0 + (dA.durationSec + 1) * 1000;
    const clashA = guestResolveArrivedMarches({
      snapshot: dA.snapshot,
      tilePatches: {},
      cityPatches: {},
      squadStreaks: {},
      enableClashAndCapturePhases: true,
      nowMs: tArriveA,
    });
    const endA = guestResolveArrivedMarches({
      snapshot: clashA.snapshot,
      tilePatches: clashA.tilePatches,
      cityPatches: clashA.cityPatches,
      squadStreaks: clashA.squadStreaks,
      capturingTiles: clashA.capturingTiles,
      enableClashAndCapturePhases: true,
      nowMs: tArriveA + (BATTLE_CLASH_BASE_SECONDS + 2) * 1000,
    });
    const lossA = endA.events[0]!.report.attackerLosses;

    // (B) 척후 정찰 완료 + 추천 카운터 병종 전환 + 인접 아군 화살탑 지원!
    const tilesWithWatchtower = lv5Tiles.map((t) =>
      t.q === me.homeQ && t.r === me.homeR
        ? { ...t, ownerPlayerId: me.id, buildingType: "WATCHTOWER" as const }
        : t
    );
    const scoutedSnap: WorldSnapshotDto = {
      ...challengeSnap,
      tiles: tilesWithWatchtower,
      myPlayer: {
        ...challengeSnap.myPlayer!,
        scoutedTiles: { [`${targetQ},${targetR}`]: garrisonInfo },
      },
    };
    const snapB0 = guestQuickChangeSquadTroop(scoutedSnap, sq1.id, garrisonInfo.counterTroop);
    expect(snapB0.ok).toBe(true);
    if (!snapB0.ok) return;
    const dB = guestDispatchMarch(snapB0.snapshot, {
      squadId: sq1.id,
      targetQ,
      targetR,
      nowMs: t0,
    });
    expect(dB.ok).toBe(true);
    if (!dB.ok) return;
    const tArriveB = t0 + (dB.durationSec + 1) * 1000;
    const clashB = guestResolveArrivedMarches({
      snapshot: dB.snapshot,
      tilePatches: {},
      cityPatches: {},
      squadStreaks: {},
      enableClashAndCapturePhases: true,
      nowMs: tArriveB,
    });
    const endB = guestResolveArrivedMarches({
      snapshot: clashB.snapshot,
      tilePatches: clashB.tilePatches,
      cityPatches: clashB.cityPatches,
      squadStreaks: clashB.squadStreaks,
      capturingTiles: clashB.capturingTiles,
      enableClashAndCapturePhases: true,
      nowMs: tArriveB + (BATTLE_CLASH_BASE_SECONDS + 2) * 1000,
    });
    const evB = endB.events[0]!;
    expect(evB.outcome).toBe("VICTORY");
    expect(evB.report.attackerLosses).toBeLessThan(lossA);
  });

  test("시나리오 3: 10초 교전 모션 → 3분 점령 진입 → 적 난입 방어전 승리(연참·가속) → 점령 확정 → 본성 귀환 시 예비병 자동 만충", () => {
    const base = createTestWorldSnapshot();
    const me = base.myPlayer!;
    const t0 = 1_750_020_000_000;
    const targetQ = me.homeQ - 1;
    const targetR = me.homeR;

    // Lv.2 토지 세팅 (안정적 승리 + 적 난입 테스트)
    const snap0: WorldSnapshotDto = {
      ...base,
      mySquads: base.mySquads.map((s, idx) =>
        idx === 0 ? { ...s, status: "IDLE" as const, troopsCount: 1000, autoReturn: true, autoRefill: true } : s
      ),
      tiles: base.tiles.map((t) =>
        t.q === targetQ && t.r === targetR
          ? { ...t, resourceLevel: 2, garrisonPower: 520, ownerPlayerId: null }
          : t
      ),
    };
    const sq1 = snap0.mySquads[0]!;
    const disp = guestDispatchMarch(snap0, {
      squadId: sq1.id,
      targetQ,
      targetR,
      autoReturn: true,
      enforceAdjacencyRule: true,
      nowMs: t0,
    });
    expect(disp.ok).toBe(true);
    if (!disp.ok) return;

    // (1) 도착 시 0초 정산 금지 → 교전 모션(battleEndsAt + battlePreview) 개시!
    const tArrive = t0 + (disp.durationSec + 1) * 1000;
    const stepClash = guestResolveArrivedMarches({
      snapshot: disp.snapshot,
      tilePatches: {},
      cityPatches: {},
      squadStreaks: {},
      enableClashAndCapturePhases: true,
      nowMs: tArrive,
    });
    expect(stepClash.events.length).toBe(0);
    expect(stepClash.battleStartedAlerts.length).toBe(1);
    const engagingMarch = stepClash.snapshot.activeMarches.find((m) => m.id === disp.march.id)!;
    expect(engagingMarch.battleEndsAt).toBeTruthy();
    expect(engagingMarch.battlePreview).toBeTruthy();

    // (2) 10초 교전 종료 → 일반 토지는 즉시 점령 X, 3분(180초) capturingTiles 진입!
    const tClashEnd = Date.parse(engagingMarch.battleEndsAt!) + 100;
    const stepStartCap = guestResolveArrivedMarches({
      snapshot: stepClash.snapshot,
      tilePatches: stepClash.tilePatches,
      cityPatches: stepClash.cityPatches,
      squadStreaks: stepClash.squadStreaks,
      capturingTiles: stepClash.capturingTiles,
      enableClashAndCapturePhases: true,
      nowMs: tClashEnd,
    });
    const capKey = `${targetQ},${targetR}`;
    const capEntry = stepStartCap.capturingTiles[capKey]!;
    expect(capEntry).toBeTruthy();
    expect(Math.round(capEntry.totalDurationMs / 1000)).toBe(TILE_CAPTURE_BASE_SECONDS);
    // 아직 점령 완료 전이므로 ownerPlayerId는 여전히 null!
    const tileDuringCap = stepStartCap.snapshot.tiles.find((t) => t.q === targetQ && t.r === targetR)!;
    expect(tileDuringCap.ownerPlayerId).toBeNull();

    // (3) 적 난입 강제 주입 → 방어 교전 개시 → 방어 승리(연참 + 점령 20% 가속)
    const capWithRaider: Record<string, TileCaptureProgressEntity> = {
      [capKey]: {
        ...capEntry,
        interceptor: {
          id: "test-raider-1",
          attackerName: "조조 선봉기병",
          factionColor: "#2563EB",
          originQ: targetQ - 3,
          originR: targetR,
          power: 450,
          departedAtMs: tClashEnd,
          arrivesAtMs: tClashEnd + 30_000,
          battleEndsAtMs: null,
          resolved: false,
        },
      },
    };
    const intStart = guestTickCapturingTiles({
      snapshot: stepStartCap.snapshot,
      tilePatches: stepStartCap.tilePatches,
      squadStreaks: stepStartCap.squadStreaks,
      capturingTiles: capWithRaider,
      nowMs: tClashEnd + 31_000,
    });
    expect(intStart.clashStarted).toBe(true);
    const intBattleEndMs = intStart.capturingTiles[capKey]!.interceptor!.battleEndsAtMs!;
    const intEnd = guestTickCapturingTiles({
      snapshot: intStart.snapshot,
      tilePatches: intStart.tilePatches,
      squadStreaks: intStart.squadStreaks,
      capturingTiles: intStart.capturingTiles,
      nowMs: intBattleEndMs + 100,
    });
    expect(intEnd.capturingTiles[capKey]!.interceptor!.resolved).toBe(true);
    expect(intEnd.capturingTiles[capKey]!.completesAtMs).toBeLessThan(capEntry.completesAtMs);

    // (4) 점령 완료 → 영토 소유권 확정 + 본성 귀환(RETURN) 행군 생성
    const tCapDone = intEnd.capturingTiles[capKey]!.completesAtMs + 100;
    const capDone = guestTickCapturingTiles({
      snapshot: intEnd.snapshot,
      tilePatches: intEnd.tilePatches,
      squadStreaks: intEnd.squadStreaks,
      capturingTiles: intEnd.capturingTiles,
      nowMs: tCapDone,
    });
    expect(capDone.captureCompletedCount).toBe(1);
    const tileAfterCap = capDone.snapshot.tiles.find((t) => t.q === targetQ && t.r === targetR)!;
    expect(tileAfterCap.ownerPlayerId).toBe(me.id);
    const returnMarch = capDone.snapshot.activeMarches.find((m) => m.actionType === "RETURN")!;
    expect(returnMarch).toBeTruthy();

    // (5) 본성 귀환 완료 → 예비병 자동 만충(1,000명 복구)!
    const tRetDone = Date.parse(returnMarch.arrivesAt) + 100;
    const retDone = guestResolveArrivedMarches({
      snapshot: capDone.snapshot,
      tilePatches: capDone.tilePatches,
      cityPatches: {},
      squadStreaks: capDone.squadStreaks,
      capturingTiles: capDone.capturingTiles,
      enableClashAndCapturePhases: true,
      nowMs: tRetDone,
    });
    const beforeRetSq = capDone.snapshot.mySquads.find((s) => s.id === sq1.id)!;
    const returnedSq = retDone.snapshot.mySquads.find((s) => s.id === sq1.id)!;
    expect(returnedSq.status).toBe("IDLE");
    expect(returnedSq.troopsCount).toBeGreaterThan(beforeRetSq.troopsCount);
    expect(returnedSq.troopsCount).toBeLessThanOrEqual(returnedSq.maxTroops);
  });

  test("시나리오 4: 1x → 3x → 30x 배속 변경 시 진행 중 행군·점령·침공군 타이머 즉시 비례 가속", () => {
    const t0 = 1_750_030_000_000;
    const marches = [
      {
        id: "m-1",
        seasonId: "season-s1",
        playerId: "p-1",
        squadId: "sq-1",
        actionType: "OCCUPY" as const,
        originQ: 15,
        originR: 15,
        targetQ: 10,
        targetR: 15,
        departedAt: new Date(t0 - 10_000).toISOString(),
        battleEndsAt: null,
        arrivesAt: new Date(t0 + 30_000).toISOString(), // 남은 30초
        status: "MARCHING" as const,
      },
    ];
    const caps: Record<string, TileCaptureProgressEntity> = {
      "14,15": {
        tileKey: "14,15",
        q: 14,
        r: 15,
        squadId: "sq-2",
        squadName: "제2군",
        commanderName: "관우",
        commanderPortraitUrl: null,
        troopType: "SPEAR",
        startedAtMs: t0 - 30_000,
        completesAtMs: t0 + 150_000, // 남은 150초
        totalDurationMs: 180_000,
        autoReturnAfterCapture: true,
        pendingRewards: { food: 500, wood: 500, iron: 300, stone: 300, hourlyFood: 60, hourlyWood: 20, hourlyIron: 15, hourlyStone: 15 },
        interceptor: null,
      },
    };
    const incomings: IncomingEnemyMarch[] = [
      {
        id: "inc-1",
        attackerName: "조조 위군",
        attackerTroops: 750,
        originQ: 22,
        originR: 15,
        targetQ: 15,
        targetR: 15,
        targetLabel: "외곽 철광",
        startedAtMs: t0,
        arrivesAtMs: t0 + 36_000,
        status: "INCOMING",
        defenseBonusTroops: 0,
      },
    ];

    // 1x → 3x: 남은 시간 1/3 단축 (30s→10s, 150s→50s, 36s→12s)
    const x3 = guestRescaleTimersForSpeedChange({
      activeMarches: marches,
      capturingTiles: caps,
      incomingEnemyMarches: incomings,
      prevSpeed: 1,
      nextSpeed: 3,
      nowMs: t0,
    });
    expect(Math.round((Date.parse(x3.activeMarches[0]!.arrivesAt) - t0) / 1000)).toBe(10);
    expect(Math.round((x3.capturingTiles["14,15"]!.completesAtMs - t0) / 1000)).toBe(50);
    expect(Math.round((x3.incomingEnemyMarches[0]!.arrivesAtMs - t0) / 1000)).toBe(12);

    // 3x → 30x: 남은 시간 추가 1/10 단축 (최소 가시 시간 준수)
    const x30 = guestRescaleTimersForSpeedChange({
      activeMarches: x3.activeMarches,
      capturingTiles: x3.capturingTiles,
      incomingEnemyMarches: x3.incomingEnemyMarches,
      prevSpeed: 3,
      nextSpeed: 30,
      nowMs: t0,
    });
    expect(Date.parse(x30.activeMarches[0]!.arrivesAt) - t0).toBeLessThanOrEqual(1200);
    expect(Math.round((x30.capturingTiles["14,15"]!.completesAtMs - t0) / 1000)).toBe(5);
  });

  test("시나리오 5: AI 국경 확장·침공 발진 및 거마책/주둔 방어 성공 vs 무방비 외곽 영토 피탈", () => {
    const base = createTestWorldSnapshot();
    const me = base.myPlayer!;
    const t0 = 1_750_040_000_000;

    // 플레이어에게 외곽 일반 타일 5칸 부여 (본성 2×2 외)
    const outerCoords = [
      { q: me.homeQ - 1, r: me.homeR },
      { q: me.homeQ - 2, r: me.homeR },
      { q: me.homeQ - 3, r: me.homeR },
      { q: me.homeQ - 4, r: me.homeR },
      { q: me.homeQ - 5, r: me.homeR },
    ];
    const outerSet = new Set(outerCoords.map((c) => `${c.q},${c.r}`));
    const snapWithOuter: WorldSnapshotDto = {
      ...base,
      tiles: base.tiles.map((t) =>
        outerSet.has(`${t.q},${t.r}`)
          ? { ...t, ownerPlayerId: me.id, buildingType: "NONE" as const, isRoad: false }
          : t
      ),
    };

    // AI 국경 전쟁 틱 실행 → AI 영토 확장 + 외곽 침공군 발진!
    const aiTick = guestTickAiFrontlineWar({
      snapshot: snapWithOuter,
      tilePatches: {},
      incomingEnemyMarches: [],
      nowMs: t0,
    });
    expect(aiTick.changed).toBe(true);
    expect(aiTick.incomingEnemyMarches.length).toBe(1);
    const inc = aiTick.incomingEnemyMarches[0]!;

    // (A) 무방비 상태 그대로 침공군 도착 → 외곽 영토 실제 피탈!
    const undefended = guestResolveIncomingBorderInvasion({
      snapshot: aiTick.snapshot,
      tilePatches: aiTick.tilePatches,
      incomingEnemyMarches: aiTick.incomingEnemyMarches,
      nowMs: inc.arrivesAtMs + 500,
    });
    expect(undefended.lostTileCount).toBe(1);
    const lostTile = undefended.snapshot.tiles.find((t) => t.q === inc.targetQ && t.r === inc.targetR)!;
    expect(lostTile.ownerPlayerId).not.toBe(me.id);

    // (B) 동일 침공 목표에 거마책(BARRICADE) + 인접 화살탑 구축 시 방어 성공 & 금화 보상!
    const fortifiedTiles = aiTick.snapshot.tiles.map((t) =>
      t.q === inc.targetQ && t.r === inc.targetR
        ? { ...t, buildingType: "BARRICADE" as const }
        : t.q === inc.targetQ + 1 && t.r === inc.targetR
          ? { ...t, ownerPlayerId: me.id, buildingType: "WATCHTOWER" as const }
          : t
    );
    const goldBefore = aiTick.snapshot.myPlayer!.resources.gold;
    const defended = guestResolveIncomingBorderInvasion({
      snapshot: { ...aiTick.snapshot, tiles: fortifiedTiles },
      tilePatches: aiTick.tilePatches,
      incomingEnemyMarches: aiTick.incomingEnemyMarches,
      nowMs: inc.arrivesAtMs + 500,
    });
    expect(defended.defendedCount).toBe(1);
    expect(defended.lostTileCount).toBe(0);
    expect(defended.snapshot.myPlayer!.resources.gold).toBeGreaterThan(goldBefore);
    const savedTile = defended.snapshot.tiles.find((t) => t.q === inc.targetQ && t.r === inc.targetR)!;
    expect(savedTile.ownerPlayerId).toBe(me.id);
  });
});
