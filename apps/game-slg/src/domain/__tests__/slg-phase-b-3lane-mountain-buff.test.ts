import {
  assignFlexAllianceLane,
  BUFF_CITY_LOCK_MS,
  captureBuffCity,
  createInitialBuffCityStates,
  createInitialFactionDeployments,
  getVisibleDeploymentsForViewer,
  scoutEnemyLaneDeployments,
  selectBuffCityOption,
  summarizeActiveFactionBuffs,
} from "../services/faction-lane-buff.service";
import {
  canMoveOnMountain3Lane,
  computeMountain3LaneStats,
  createMountain3LaneCities,
  DEFAULT_3LANE_CONFIG,
  getAoiChunkCoord,
  getVisibleAoiChunks,
  resolveMountain3LaneTile,
} from "../services/mountain-3lane-map.service";

describe("Phase B: 120×120 3라인 산맥 맵 & Sparse Grid & 32×32 AOI 청크", () => {
  it("총 17개 성채(라인당 5성×3 + 핵심 본진 2성)와 각 라인 3번째 버프성 3개를 생성한다", () => {
    const cities = createMountain3LaneCities(DEFAULT_3LANE_CONFIG);
    expect(cities).toHaveLength(17);

    const cores = cities.filter((c) => c.kind === "CORE");
    const buffCities = cities.filter((c) => c.isBuffCity);
    expect(cores).toHaveLength(2);
    expect(buffCities).toHaveLength(3);
    expect(buffCities.every((c) => c.orderInLane === 3)).toBe(true);
    expect(buffCities.map((c) => c.lane).sort()).toEqual(["BOT", "MID", "TOP"]);
  });

  it("거대 산맥(MOUNTAIN)으로 3개 라인을 분리하며 산맥 좌표·횡단 이동을 차단한다", () => {
    const stats = computeMountain3LaneStats(DEFAULT_3LANE_CONFIG);
    expect(stats.totalTiles).toBe(120 * 120);
    // 산맥이 맵의 상당 부분(60~85%)을 차지해 라인 간 우회 차단
    expect(stats.mountainRatioPct).toBeGreaterThanOrEqual(60);
    expect(stats.mountainRatioPct).toBeLessThanOrEqual(85);
    expect(stats.roamPassTiles).toBeGreaterThan(0);

    // 탑 회랑과 미드 회랑 사이의 거대 산맥 구간 (35, 35)는 이동 불가
    const mountainTile = resolveMountain3LaneTile(35, 35, DEFAULT_3LANE_CONFIG);
    expect(mountainTile.terrain).toBe("MOUNTAIN");
    expect(mountainTile.passable).toBe(false);

    // 탑 회랑 (12, 50)에서 산맥 (35, 35)으로 이동 차단
    const moveToMountain = canMoveOnMountain3Lane(
      { q: 12, r: 50 },
      { q: 35, r: 35 },
      DEFAULT_3LANE_CONFIG
    );
    expect(moveToMountain.ok).toBe(false);

    // 탑 회랑에서 미드 회랑으로 산맥을 가로지르는 직선 우회 이동 차단
    const crossMountain = canMoveOnMountain3Lane(
      { q: 12, r: 20 },
      { q: 60, r: 60 },
      DEFAULT_3LANE_CONFIG
    );
    expect(crossMountain.ok).toBe(false);

    // 같은 회랑(미드 중앙) 내부 이동은 허용
    const validMidMove = canMoveOnMountain3Lane(
      { q: 58, r: 60 },
      { q: 60, r: 58 },
      DEFAULT_3LANE_CONFIG
    );
    expect(validMidMove.ok).toBe(true);
  });

  it("32×32 AOI 청크 좌표와 카메라 주변 3×3(최대 9개) 구독 청크를 계산한다", () => {
    expect(getAoiChunkCoord(60, 60)).toEqual({ chunkX: 1, chunkY: 1, key: "1:1" });
    const chunks = getVisibleAoiChunks(60, 60, 120);
    expect(chunks.length).toBe(9);
    const cornerChunks = getVisibleAoiChunks(5, 5, 120);
    expect(cornerChunks.length).toBe(4);
  });
});

describe("Phase B: 3번째 버프성 점령 · 4시간 쿨다운 · 탈취 즉시 해제", () => {
  it("점령 → 버프 활성화 → 4시간 쿨다운 차단 → 상대 탈취 시 즉시 해제(OFF) → 재탈환 시 재선택 가능", () => {
    const cities = createMountain3LaneCities(DEFAULT_3LANE_CONFIG);
    let states = createInitialBuffCityStates(cities);
    const midBuffId = "mid-c3";
    const t0 = new Date("2026-12-21T00:00:00Z").toISOString();

    // 중립 상태에서는 버프 선택 불가
    const neutralTry = selectBuffCityOption({
      states,
      cityId: midBuffId,
      actorSide: "BLUE",
      option: "ATTACK",
      nowIso: t0,
    });
    expect(neutralTry.ok).toBe(false);

    // 청진영 점령 → 공격 +12% 활성화
    states = captureBuffCity({ states, cityId: midBuffId, newOwnerSide: "BLUE" }).states;
    const pickAttack = selectBuffCityOption({
      states,
      cityId: midBuffId,
      actorSide: "BLUE",
      option: "ATTACK",
      nowIso: t0,
    });
    expect(pickAttack.ok).toBe(true);
    states = pickAttack.states;
    expect(summarizeActiveFactionBuffs(states, "BLUE").attackBonusPct).toBe(12);

    // 4시간 쿨다운 중(1시간 뒤) 다른 버프 전환 차단
    const t1h = new Date(new Date(t0).getTime() + 3600 * 1000).toISOString();
    const swapTooEarly = selectBuffCityOption({
      states,
      cityId: midBuffId,
      actorSide: "BLUE",
      option: "DEFENSE",
      nowIso: t1h,
    });
    expect(swapTooEarly.ok).toBe(false);

    // 4시간 경과 후 전환 허용
    const t5h = new Date(new Date(t0).getTime() + BUFF_CITY_LOCK_MS + 60_000).toISOString();
    const swapAfterLock = selectBuffCityOption({
      states,
      cityId: midBuffId,
      actorSide: "BLUE",
      option: "DEFENSE",
      nowIso: t5h,
    });
    expect(swapAfterLock.ok).toBe(true);
    states = swapAfterLock.states;
    expect(summarizeActiveFactionBuffs(states, "BLUE").defenseBonusPct).toBe(12);

    // 상대(홍진영)에게 탈취당하면 즉시 버프 해제(OFF)
    states = captureBuffCity({ states, cityId: midBuffId, newOwnerSide: "RED" }).states;
    expect(summarizeActiveFactionBuffs(states, "BLUE").defenseBonusPct).toBe(0);
    expect(states.find((s) => s.cityId === midBuffId)?.activeBuff).toBeNull();

    // 청진영 재탈환 시 즉시 새 버프(MARCH_SPEED +20%) 활성화 가능
    states = captureBuffCity({ states, cityId: midBuffId, newOwnerSide: "BLUE" }).states;
    const rePick = selectBuffCityOption({
      states,
      cityId: midBuffId,
      actorSide: "BLUE",
      option: "MARCH_SPEED",
      nowIso: t5h,
    });
    expect(rePick.ok).toBe(true);
    expect(summarizeActiveFactionBuffs(rePick.states, "BLUE").marchSpeedBonusPct).toBe(20);
  });
});

describe("Phase B: 5연맹 진영 배치(3고정 + 2숨김) & 관료 정찰(Fog of War)", () => {
  it("고정 연맹 이동은 차단하고, 아군 자유 연맹 2개만 비공개 재배치 가능하며, 상대 자유 연맹은 관료 정찰로만 공개된다", () => {
    let deployments = createInitialFactionDeployments();

    // 청/홍 각 5연맹 (고정 3 + 자유 2)
    expect(deployments.filter((d) => d.side === "BLUE")).toHaveLength(5);
    expect(deployments.filter((d) => d.side === "RED")).toHaveLength(5);

    // 고정 연맹 이동 차단
    const fixedMove = assignFlexAllianceLane({
      deployments,
      allianceId: "blue-fixed-top",
      actorSide: "BLUE",
      targetLane: "BOT",
    });
    expect(fixedMove.ok).toBe(false);

    // 자유 연맹 비공개 이동 허용
    const flexMove = assignFlexAllianceLane({
      deployments,
      allianceId: "blue-flex-1",
      actorSide: "BLUE",
      targetLane: "BOT",
    });
    expect(flexMove.ok).toBe(true);
    deployments = flexMove.deployments;
    expect(deployments.find((d) => d.allianceId === "blue-flex-1")?.assignedLane).toBe("BOT");

    // 초기 시야: 홍진영 자유 2연맹은 안개(Fog of War) 마스킹
    const initialVisible = getVisibleDeploymentsForViewer(deployments, "BLUE");
    const hiddenEnemies = initialVisible.filter((d) => d.side === "RED" && d.isFogHidden);
    expect(hiddenEnemies).toHaveLength(2);
    expect(hiddenEnemies.every((d) => d.assignedLane === null)).toBe(true);

    // 선봉장 역할은 정찰 권한 거부
    const deniedScout = scoutEnemyLaneDeployments({
      deployments,
      scoutSide: "BLUE",
      targetLane: "BOT",
      actorRole: "VANGUARD_CAPTAIN",
    });
    expect(deniedScout.ok).toBe(false);

    // 관료(OFFICER)가 BOT 라인 정찰 시 홍진영 BOT 숨김 연맹(red-flex-1)만 공개!
    const botScout = scoutEnemyLaneDeployments({
      deployments,
      scoutSide: "BLUE",
      targetLane: "BOT",
      actorRole: "OFFICER",
    });
    expect(botScout.ok).toBe(true);
    expect(botScout.revealedAlliances).toHaveLength(1);
    expect(botScout.revealedAlliances[0]?.allianceId).toBe("red-flex-1");

    const afterBotScout = getVisibleDeploymentsForViewer(botScout.deployments, "BLUE");
    expect(afterBotScout.filter((d) => d.side === "RED" && d.isFogHidden)).toHaveLength(1);
    expect(
      afterBotScout.find((d) => d.allianceId === "red-flex-1")?.assignedLane
    ).toBe("BOT");
  });
});
