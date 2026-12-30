import {
  buildCityWallGarrisonState,
  buildSiegeCampOnOccupiedFoundation,
  buildWorldSiegeFoundations,
  cancelWorldCitySiege,
  declareWorldCitySiege,
  delegateSquadToWorldSiegeCamp,
  deploySiegeEngineAtCamp,
  getSiegeCampEngineBonuses,
  isCoordCitySiegeFoundation,
  occupySiegeFoundation,
  resolveDelegatedSquadStatuses,
  resolveSiegeGateForFoundationCoord,
  resolveWorldSiegeCampWave,
  sweepExpiredSiegeFoundations,
  WORLD_SIEGE_CANCEL_COOLDOWN_MS,
  WORLD_SIEGE_FOUNDATION_EXPIRE_MS,
} from "../services/npc-city-siege-camp.service";
import {
  evaluateCityNightTruce,
  getCityAllianceResourceBonus,
  getCityDefenseForceSpec,
  getCityGarrisonStatus,
  getGateSealStageMeta,
} from "../services/city-siege-policy";

describe("MOD-07 NPC 성 공성 대영 · 선전포고 · 4성문 공성 엔진", () => {
  const sampleCities = [
    {
      id: "city-luoyang",
      name: "낙양",
      tier: 1,
      centerQ: 60,
      centerR: 60,
      status: "OPEN" as const,
      ownerPlayerId: null,
      ownerAllianceId: null,
    },
    {
      id: "city-ji",
      name: "계",
      tier: 3,
      centerQ: 60,
      centerR: 21,
      status: "OPEN" as const,
      ownerPlayerId: null,
      ownerAllianceId: null,
    },
  ];

  const myPlayer = {
    id: "player-1",
    nickname: "유비",
    allianceId: "ally-1",
  };

  it("모든 성채에 대해 4방위 공성 부지 중심을 성채 등급별 반경(낙양 ±5, 주부 ±4)에 결정론적으로 배치한다", () => {
    const camps = buildWorldSiegeFoundations(sampleCities);
    expect(camps).toHaveLength(8);

    const luoyangNorth = camps.find((c) => c.id === "city-luoyang:NORTH");
    expect(luoyangNorth).toBeDefined();
    expect(luoyangNorth?.q).toBe(60);
    expect(luoyangNorth?.r).toBe(55);
    expect(luoyangNorth?.gateQ).toBe(60);
    expect(luoyangNorth?.gateR).toBe(57);

    const jiEast = camps.find((c) => c.id === "city-ji:EAST");
    expect(jiEast).toBeDefined();
    expect(jiEast?.q).toBe(64);
    expect(jiEast?.r).toBe(21);
    expect(jiEast?.gateQ).toBe(62);
    expect(jiEast?.gateR).toBe(21);
  });

  it("부지 점령 -> 공성 대영 축성 -> 선전포고 -> 주력/철거 위탁 -> 일제 공성 -> 성문 함락 6단계를 완주한다", () => {
    const camps = buildWorldSiegeFoundations(sampleCities);
    const jiNorth = camps.find((c) => c.id === "city-ji:NORTH")!;
    const t0 = 1_700_000_000_000;

    // 1. 공성 부지 중심 점령
    const occ = occupySiegeFoundation(jiNorth, myPlayer, t0);
    expect(occ.ok).toBe(true);
    expect(occ.camp.phase).toBe("FOUNDATION_OCCUPIED");

    // 2. 공성 대영 축성 (정철 부족 시 거절 -> 충분 시 성공)
    const builtFail = buildSiegeCampOnOccupiedFoundation({
      camp: occ.camp,
      player: myPlayer,
      availableIron: 1000,
    });
    expect(builtFail.ok).toBe(false);

    const builtOk = buildSiegeCampOnOccupiedFoundation({
      camp: occ.camp,
      player: myPlayer,
      availableIron: 10000,
    });
    expect(builtOk.ok).toBe(true);
    expect(builtOk.camp.phase).toBe("CAMP_BUILT");

    // 3. 선전포고 (10초 예약)
    const dec = declareWorldCitySiege({
      camp: builtOk.camp,
      player: myPlayer,
      countdownSeconds: 10,
      nowMs: t0 + 1000,
    });
    expect(dec.ok).toBe(true);
    expect(dec.camp.phase).toBe("DECLARED_COUNTDOWN");
    expect(dec.camp.launchAtMs).toBe(t0 + 11000);

    // 4. 주력 공견대 + 공성 철거대 위탁 (같은 부대 중복 위탁 시 역할만 교체)
    const d1 = delegateSquadToWorldSiegeCamp({
      camp: dec.camp,
      squad: { id: "sq-1", playerId: "player-1", name: "제1군", troopsCount: 15000, troopType: "CAVALRY" },
      commanderName: "여포",
      role: "ASSAULT_MAIN",
    });
    expect(d1.ok).toBe(true);
    const d2 = delegateSquadToWorldSiegeCamp({
      camp: d1.camp,
      squad: { id: "sq-2", playerId: "player-1", name: "제2군", troopsCount: 12000, troopType: "SIEGE" },
      commanderName: "관우",
      role: "SIEGE_DEMOLITION",
    });
    expect(d2.ok).toBe(true);
    expect(d2.camp.delegatedSquads).toHaveLength(2);

    // 5. 카운트다운 도달 전 조기 결산 차단 -> 도달 후 함락!
    const tooEarly = resolveWorldSiegeCampWave({ camp: d2.camp, nowMs: t0 + 5000 });
    expect(tooEarly.ok).toBe(false);

    const wave = resolveWorldSiegeCampWave({ camp: d2.camp, nowMs: t0 + 12000 });
    expect(wave.ok).toBe(true);
    expect(wave.captured).toBe(true);
    expect(wave.camp.phase).toBe("CAPTURED");
    expect(wave.camp.gateGarrisonTroops).toBe(0);
    expect(wave.camp.gateCurrentDurability).toBe(0);
  });

  it("레드팀 방어: 선전포고 취소 시 5분 재선포 쿨다운을 강제한다", () => {
    const camps = buildWorldSiegeFoundations(sampleCities);
    const jiNorth = camps.find((c) => c.id === "city-ji:NORTH")!;
    const t0 = 1_700_000_000_000;

    const occ = occupySiegeFoundation(jiNorth, myPlayer, t0);
    const built = buildSiegeCampOnOccupiedFoundation({
      camp: occ.camp,
      player: myPlayer,
      availableIron: 5000,
    });
    const dec = declareWorldCitySiege({
      camp: built.camp,
      player: myPlayer,
      countdownSeconds: 300,
      nowMs: t0,
    });
    const canceled = cancelWorldCitySiege({
      camp: dec.camp,
      player: myPlayer,
      nowMs: t0 + 5000,
    });
    expect(canceled.ok).toBe(true);
    expect(canceled.camp.phase).toBe("CAMP_BUILT");

    const redeclareBlocked = declareWorldCitySiege({
      camp: canceled.camp,
      player: myPlayer,
      countdownSeconds: 10,
      nowMs: t0 + 60_000,
    });
    expect(redeclareBlocked.ok).toBe(false);

    const redeclareAllowed = declareWorldCitySiege({
      camp: canceled.camp,
      player: myPlayer,
      countdownSeconds: 10,
      nowMs: t0 + 5000 + WORLD_SIEGE_CANCEL_COOLDOWN_MS + 1000,
    });
    expect(redeclareAllowed.ok).toBe(true);
  });

  it("레드팀 방어: 부지 점령 후 1시간 내 대영 미건설 시 자동 중립화한다", () => {
    const camps = buildWorldSiegeFoundations(sampleCities);
    const jiNorth = camps.find((c) => c.id === "city-ji:NORTH")!;
    const t0 = 1_700_000_000_000;

    const occ = occupySiegeFoundation(jiNorth, myPlayer, t0);
    const beforeExpire = sweepExpiredSiegeFoundations({ [jiNorth.id]: occ.camp }, t0 + 1000);
    expect(beforeExpire.expiredCount).toBe(0);
    expect(beforeExpire.next[jiNorth.id]).toBeDefined();

    const afterExpire = sweepExpiredSiegeFoundations(
      { [jiNorth.id]: occ.camp },
      t0 + WORLD_SIEGE_FOUNDATION_EXPIRE_MS + 1
    );
    expect(afterExpire.expiredCount).toBe(1);
    expect(afterExpire.next[jiNorth.id]).toBeUndefined();
  });

  it("공성 부지는 실제 타일 소유권(tilesByKey)을 단일 출처로 동기화한다", () => {
    const jiCity = sampleCities[1]!;
    // 계(60,21) 북쪽 공성 부지는 (60,17)
    expect(isCoordCitySiegeFoundation(60, 17, jiCity)).toBe(true);
    expect(isCoordCitySiegeFoundation(60, 18, jiCity)).toBe(false);

    const emptyTiles = new Map<string, { ownerPlayerId: string | null; ownerAllianceId: string | null }>();
    const playersById = new Map([
      ["player-1", { id: "player-1", nickname: "유비", allianceId: "ally-1" }],
      ["player-2", { id: "player-2", nickname: "조조", allianceId: "ally-2" }],
    ]);

    // 1) 타일이 중립이면 구 오버라이드가 있어도 반드시 FOUNDATION_NEUTRAL
    const baseCamps = buildWorldSiegeFoundations([jiCity]);
    const staleOccupied = occupySiegeFoundation(baseCamps[0]!, myPlayer, 1000).camp;
    const syncedNeutral = buildWorldSiegeFoundations([jiCity], { [staleOccupied.id]: staleOccupied }, 120, {
      tilesByKey: emptyTiles,
      playersById,
    });
    expect(syncedNeutral[0]?.phase).toBe("FOUNDATION_NEUTRAL");

    // 2) 실제 타일을 점령(ownerPlayerId=player-1)하면 자동으로 FOUNDATION_OCCUPIED
    const ownedTiles = new Map([["60,17", { ownerPlayerId: "player-1", ownerAllianceId: "ally-1" }]]);
    const syncedOwned = buildWorldSiegeFoundations([jiCity], {}, 120, {
      tilesByKey: ownedTiles,
      playersById,
    });
    const jiNorthOwned = syncedOwned.find((c) => c.id === "city-ji:NORTH")!;
    expect(jiNorthOwned.phase).toBe("FOUNDATION_OCCUPIED");
    expect(jiNorthOwned.ownerNickname).toBe("유비");

    // 3) 적군(player-2)이 타일을 탈취하면 기존 아군 대영은 초기화되고 적군 FOUNDATION_OCCUPIED로 전환
    const built = buildSiegeCampOnOccupiedFoundation({
      camp: jiNorthOwned,
      player: myPlayer,
      availableIron: 5000,
    }).camp;
    const enemyTiles = new Map([["60,17", { ownerPlayerId: "player-2", ownerAllianceId: "ally-2" }]]);
    const syncedStolen = buildWorldSiegeFoundations([jiCity], { [built.id]: built }, 120, {
      tilesByKey: enemyTiles,
      playersById,
    });
    const stolenNorth = syncedStolen.find((c) => c.id === "city-ji:NORTH")!;
    expect(stolenNorth.phase).toBe("FOUNDATION_OCCUPIED");
    expect(stolenNorth.ownerPlayerId).toBe("player-2");
    expect(stolenNorth.ownerNickname).toBe("조조");
  });

  it("집결 위탁 부대의 실제 물리 상태(이동 중 EN_ROUTE vs 주둔 도착 ARRIVED vs 공성 출진 ATTACKING)를 정확히 판정한다", () => {
    const camp = {
      q: 60,
      r: 17,
      delegatedSquads: [
        { squadId: "sq-1", playerId: "p1", commanderName: "여포", role: "ASSAULT_MAIN" as const, power: 10000, siegeValue: 2000, troops: 10000 },
        { squadId: "sq-2", playerId: "p1", commanderName: "관우", role: "SIEGE_DEMOLITION" as const, power: 8000, siegeValue: 4000, troops: 8000 },
        { squadId: "sq-3", playerId: "p1", commanderName: "장비", role: "ASSAULT_MAIN" as const, power: 9000, siegeValue: 1800, troops: 9000 },
      ],
    };
    const squads = [
      { id: "sq-1", status: "GARRISONED" as const, currentQ: 60, currentR: 17 },
      { id: "sq-2", status: "MARCHING" as const, currentQ: 60, currentR: 25 },
      { id: "sq-3", status: "MARCHING" as const, currentQ: 60, currentR: 17 },
    ];
    const activeMarches = [
      { squadId: "sq-2", status: "MARCHING" as const, targetQ: 60, targetR: 17, arrivesAt: "2026-12-30T12:00:10Z", actionType: "REINFORCE" as const },
      { squadId: "sq-3", status: "MARCHING" as const, targetQ: 60, targetR: 21, arrivesAt: "2026-12-30T12:00:15Z", actionType: "SIEGE" as const },
    ];

    const summary = resolveDelegatedSquadStatuses(camp, squads, activeMarches);
    expect(summary.arrivedCount).toBe(1);
    expect(summary.enRouteCount).toBe(1);
    expect(summary.attackingCount).toBe(1);
    expect(summary.arrivedMainSquadIds).toEqual(["sq-1"]);
    expect(summary.arrivedDemoSquadIds).toEqual([]);
  });

  it("공성 시작 시 성벽 주둔 전개(1단계 수비군 생존 -> 2단계 수비군 전멸 내구도 파괴 -> 3단계 돌파)와 성문 좌표 매핑을 계산한다", () => {
    const jiCity = sampleCities[1]!;
    const northGate = resolveSiegeGateForFoundationCoord(60, 17, jiCity);
    expect(northGate).toEqual({ direction: "NORTH", gateLabel: "북성문", gateQ: 60, gateR: 19 });
    expect(resolveSiegeGateForFoundationCoord(60, 18, jiCity)).toBeNull();

    const stage1 = buildCityWallGarrisonState({
      camp: {
        cityId: jiCity.id,
        cityName: jiCity.name,
        cityTier: jiCity.tier,
        gateQ: 60,
        gateR: 19,
        gateLabel: "북성문",
        gateGarrisonTroops: 8000,
        gateCurrentDurability: 3000,
      },
      playerWallSquads: [{ id: "def-1", name: "조조 수성군", troopsCount: 5000 }],
    });
    expect(stage1.stage).toBe("WALL_GARRISON_ACTIVE");
    expect(stage1.totalWallTroops).toBe(13000);
    expect(stage1.wallSquadCount).toBe(2);

    const stage2 = buildCityWallGarrisonState({
      camp: {
        cityId: jiCity.id,
        cityName: jiCity.name,
        cityTier: jiCity.tier,
        gateQ: 60,
        gateR: 19,
        gateLabel: "북성문",
        gateGarrisonTroops: 0,
        gateCurrentDurability: 1800,
      },
    });
    expect(stage2.stage).toBe("WALL_GARRISON_CLEARED");

    const stage3 = buildCityWallGarrisonState({
      camp: {
        cityId: jiCity.id,
        cityName: jiCity.name,
        cityTier: jiCity.tier,
        gateQ: 60,
        gateR: 19,
        gateLabel: "북성문",
        gateGarrisonTroops: 0,
        gateCurrentDurability: 0,
      },
    });
    expect(stage3.stage).toBe("WALL_BREACHED");
  });

  it("성채 등급별 2중 방어선(① 성지 주둔부대 24/12/8부대 + ② 성방군 3,000/1,800/1,000명)을 정확히 계산한다", () => {
    const t1 = getCityDefenseForceSpec(1);
    expect(t1.wallGarrisonWaveCount).toBe(24);
    expect(t1.troopsPerWave).toBe(1500);
    expect(t1.wallDefenseCorpsTroops).toBe(3000);

    const t2 = getCityDefenseForceSpec(2);
    expect(t2.wallGarrisonWaveCount).toBe(12);
    expect(t2.troopsPerWave).toBe(1500);
    expect(t2.wallDefenseCorpsTroops).toBe(1800);

    const t3 = getCityDefenseForceSpec(3);
    expect(t3.wallGarrisonWaveCount).toBe(8);
    expect(t3.troopsPerWave).toBe(1000);
    expect(t3.wallDefenseCorpsTroops).toBe(1000);

    const luoyangGarrison = getCityGarrisonStatus({
      city: {
        id: "city-luoyang",
        seasonId: "s1",
        code: "LUOYANG",
        name: "낙양",
        regionName: "사예",
        tier: 1,
        centerQ: 60,
        centerR: 60,
        maxDurability: 10000,
        currentDurability: 10000,
        garrisonPower: 36000,
        maxGarrisonPower: 36000,
        ownerAllianceId: null,
        ownerPlayerId: null,
        status: "OPEN",
        siegeOpensAt: "2026-12-10T00:00:00Z",
        occupiedAt: null,
        holdConfirmedAt: null,
        bounty: null,
      },
      centerTile: { garrisonPower: 36000 },
    });
    expect(luoyangGarrison.wallGarrisonWaveCount).toBe(24);
    expect(luoyangGarrison.aliveWallGarrisonWaves).toBe(24);
    expect(luoyangGarrison.wallDefenseCorpsTroops).toBe(3000);

    const clearedGarrison = getCityGarrisonStatus({
      city: {
        id: "city-ji",
        seasonId: "s1",
        code: "JI",
        name: "계",
        regionName: "유주",
        tier: 3,
        centerQ: 60,
        centerR: 21,
        maxDurability: 3000,
        currentDurability: 1500,
        garrisonPower: 0,
        maxGarrisonPower: 8000,
        ownerAllianceId: null,
        ownerPlayerId: null,
        status: "OPEN",
        siegeOpensAt: "2026-12-10T00:00:00Z",
        occupiedAt: null,
        holdConfirmedAt: null,
        bounty: null,
      },
      centerTile: { garrisonPower: 0 },
    });
    expect(clearedGarrison.aliveWallGarrisonWaves).toBe(0);
    expect(clearedGarrison.wallDefenseCorpsTroops).toBe(1000);
  });

  it("관문 4단계 봉인 해제 메타(+450/+750/+1000/+1500/h), 야간 휴전(01~09시 KST) 및 공성 병기(투석차·충차 최대 2기)를 검증한다", () => {
    expect(getGateSealStageMeta(9)).toMatchObject({ stage: 1, unlockDayLabel: "4일 차", allianceResourcePerHour: 450 });
    expect(getGateSealStageMeta(11)).toMatchObject({ stage: 2, unlockDayLabel: "6일 차", allianceResourcePerHour: 750 });
    expect(getGateSealStageMeta(16)).toMatchObject({ stage: 3, unlockDayLabel: "8일 차", allianceResourcePerHour: 1000 });
    expect(getGateSealStageMeta(18)).toMatchObject({ stage: 4, unlockDayLabel: "10일 차", allianceResourcePerHour: 1500 });
    expect(getCityAllianceResourceBonus(1)).toBe(1500);

    // 2026-12-30 03:00 KST (= 2026-12-29 18:00 UTC) -> 야간 휴전 차단 / DEV 우회 허용
    const kst03Ms = Date.UTC(2026, 11, 29, 18, 0, 0);
    const kst14Ms = Date.UTC(2026, 11, 30, 5, 0, 0);
    expect(evaluateCityNightTruce(kst03Ms).isBlocked).toBe(true);
    expect(evaluateCityNightTruce(kst03Ms, { bypassForDev: true }).isBlocked).toBe(false);
    expect(evaluateCityNightTruce(kst14Ms).isBlocked).toBe(false);

    const camps = buildWorldSiegeFoundations(sampleCities);
    const jiNorth = camps.find((c) => c.id === "city-ji:NORTH")!;
    const occ = occupySiegeFoundation(jiNorth, myPlayer, kst14Ms);
    const built = buildSiegeCampOnOccupiedFoundation({
      camp: occ.camp,
      player: myPlayer,
      availableIron: 10000,
    });

    // 야간 휴전 중 선전포고 차단 확인
    const blockedNight = declareWorldCitySiege({
      camp: built.camp,
      player: myPlayer,
      countdownSeconds: 10,
      nowMs: kst03Ms,
      enforceNightTruce: true,
    });
    expect(blockedNight.ok).toBe(false);

    // 공성 병기: 투석차 + 충차 최대 2기 배치, 3기째 레드팀 차단
    const e1 = deploySiegeEngineAtCamp({
      camp: built.camp,
      player: myPlayer,
      kind: "CATAPULT",
      availableIron: 5000,
      nowMs: kst14Ms,
    });
    expect(e1.ok).toBe(true);
    const e2 = deploySiegeEngineAtCamp({
      camp: e1.camp,
      player: myPlayer,
      kind: "BATTERING_RAM",
      availableIron: 5000,
      nowMs: kst14Ms,
    });
    expect(e2.ok).toBe(true);
    const e3 = deploySiegeEngineAtCamp({
      camp: e2.camp,
      player: myPlayer,
      kind: "CATAPULT",
      availableIron: 5000,
      nowMs: kst14Ms,
    });
    expect(e3.ok).toBe(false);

    const bonuses = getSiegeCampEngineBonuses(e2.camp);
    expect(bonuses.catapultCount).toBe(1);
    expect(bonuses.ramCount).toBe(1);
    expect(bonuses.wallDamageMultiplier).toBe(1.95);
    expect(bonuses.wallDefenseCorpsReductionRatio).toBe(0.25);
  });
});
