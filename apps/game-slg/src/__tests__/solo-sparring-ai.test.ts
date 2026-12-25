import {
  buildSoloRaidBattleReport,
  createAiRaidMarch,
  createInitialDongZhuoLords,
  dispatchDongZhuoExpansionMarches,
  pickBorderClashFromDongZhuoLords,
  pickNextAiRaidTargetAndOrigin,
  reclaimDongZhuoTiles,
  resolveAiRaidBattle,
  stepDongZhuoLordsGrowth,
} from "@/domain/services/solo-sparring-ai";

describe("solo-sparring-ai (0원 순수 룰 기반 실전형 동탁 진영 AI)", () => {
  it("spawns 6 independent Dong Zhuo faction AI lords that autonomously expand and grow", () => {
    const initial = createInitialDongZhuoLords(60, 60, 120);
    expect(initial).toHaveLength(6);
    expect(initial.every((l) => l.factionName === "동탁 진영")).toBe(true);

    const playerOwned = new Set<string>(["60,60", "61,60", "60,61"]);
    let lords = initial;
    let totalEvents = 0;

    for (let tick = 0; tick < 6; tick += 1) {
      const res = stepDongZhuoLordsGrowth({
        lords,
        homeQ: 60,
        homeR: 60,
        playerOwnedKeys: playerOwned,
        lordsToGrowCount: 3,
        tickSeq: tick,
        mapSize: 120,
      });
      lords = res.nextLords;
      totalEvents += res.events.length;
      for (const ev of res.events) {
        expect(playerOwned.has(`${ev.q},${ev.r}`)).toBe(false);
      }
    }

    expect(totalEvents).toBe(18);
    expect(lords.every((l) => l.ownedTiles.length >= 4)).toBe(true);
    expect(lords.every((l) => l.level >= 2)).toBe(true);
    expect(lords.every((l) => l.troopsCount > 2200)).toBe(true);

    // 플레이어가 동탁군(여포) 영토 1칸을 직접 탈환하면 AI 영토와 병력이 차감됨
    const lubu = lords[0]!;
    const targetTile = lubu.ownedTiles[lubu.ownedTiles.length - 1]!;
    const reclaimed = reclaimDongZhuoTiles({
      lords,
      capturedKeys: new Set([`${targetTile.q},${targetTile.r}`]),
    });
    expect(reclaimed.reclaimedEvents).toHaveLength(1);
    expect(reclaimed.nextLords[0]!.ownedTiles.length).toBe(lubu.ownedTiles.length - 1);
    expect(reclaimed.nextLords[0]!.troopsCount).toBeLessThan(lubu.troopsCount);
  });

  it("triggers automatic border clash only when a Dong Zhuo lord is within border proximity", () => {
    const initial = createInitialDongZhuoLords(60, 60, 120);
    // 초기 거점은 주성에서 7~12칸 떨어져 있으므로 자동 국경 충돌(5칸 이내)은 발생하지 않음
    const farClash = pickBorderClashFromDongZhuoLords({
      lords: initial,
      targetQ: 60,
      targetR: 60,
      requireBorderProximity: true,
      maxBorderDistance: 5,
    });
    expect(farClash).toBeNull();

    // 국경이 맞닿은 목표(65, 57)에서는 가장 가까운 동탁군(여포)이 선택됨
    const nearClash = pickBorderClashFromDongZhuoLords({
      lords: initial,
      targetQ: 65,
      targetR: 57,
      requireBorderProximity: true,
      maxBorderDistance: 5,
    });
    expect(nearClash).not.toBeNull();
    expect(nearClash!.lord.commanderName).toBe("여포");
    expect(nearClash!.distance).toBeLessThanOrEqual(5);
  });

  it("dispatches real march-duration expansion marches without duplicate lord deployments", () => {
    const initial = createInitialDongZhuoLords(60, 60, 120);
    const now = 1_700_000_000_000;
    const firstWave = dispatchDongZhuoExpansionMarches({
      lords: initial,
      homeQ: 60,
      homeR: 60,
      playerOwnedKeys: new Set<string>(["60,60", "61,60"]),
      activeExpansionMarches: [],
      lordsToDispatchCount: 3,
      tickSeq: 0,
      nowMs: now,
      speedMultiplier: 1,
      mapSize: 120,
    });
    expect(firstWave).toHaveLength(3);
    for (const m of firstWave) {
      expect(m.arrivesAtMs - m.startedAtMs).toBeGreaterThanOrEqual(6_000);
    }
    const secondWave = dispatchDongZhuoExpansionMarches({
      lords: initial,
      homeQ: 60,
      homeR: 60,
      playerOwnedKeys: new Set<string>(["60,60", "61,60"]),
      activeExpansionMarches: firstWave,
      lordsToDispatchCount: 3,
      tickSeq: 0,
      nowMs: now + 1000,
      speedMultiplier: 1,
      mapSize: 120,
    });
    expect(secondWave).toHaveLength(3);
    const firstIds = new Set(firstWave.map((m) => m.lordId));
    expect(secondWave.every((m) => !firstIds.has(m.lordId))).toBe(true);
  });

  it("rotates raid targets and origins across multiple coordinates instead of hitting the same tile", () => {
    const recent: string[] = [];
    const hitKeys = new Set<string>();
    const originKeys = new Set<string>();

    for (let seq = 0; seq < 4; seq += 1) {
      const { target, origin } = pickNextAiRaidTargetAndOrigin({
        homeQ: 60,
        homeR: 60,
        ownedKeypoints: [{ id: "kp-1", name: "동로 요충지", q: 63, r: 60 }],
        ownedTiles: [
          { q: 61, r: 60 },
          { q: 60, r: 61 },
          { q: 59, r: 60 },
        ],
        enemyCoords: [
          { q: 65, r: 58 },
          { q: 65, r: 62 },
          { q: 55, r: 58 },
        ],
        activeTargetKeys: new Set<string>(),
        recentTargetKeys: recent,
        raidSeq: seq,
      });
      const tk = `${target.q},${target.r}`;
      hitKeys.add(tk);
      originKeys.add(`${origin.q},${origin.r}`);
      recent.unshift(tk);
    }

    expect(hitKeys.size).toBe(4);
    expect(originKeys.size).toBeGreaterThanOrEqual(2);
  });

  it("scales AI raid march arrival duration by test speed multiplier", () => {
    const now = 1_700_000_000_000;
    const m1 = createAiRaidMarch({
      rivalIndex: 0,
      originQ: 66,
      originR: 58,
      targetQ: 60,
      targetR: 60,
      targetLabel: "동로 요충지",
      nowMs: now,
      speedMultiplier: 1,
    });
    const m5 = createAiRaidMarch({
      rivalIndex: 0,
      originQ: 66,
      originR: 58,
      targetQ: 60,
      targetR: 60,
      targetLabel: "동로 요충지",
      nowMs: now,
      speedMultiplier: 5,
    });
    expect(m1.arrivesAtMs - m1.startedAtMs).toBe(15_000);
    expect(m5.arrivesAtMs - m5.startedAtMs).toBe(3_000);
  });

  it("resolves defense battle with counter, supply, and intercept ambush bonuses", () => {
    const win = resolveAiRaidBattle({
      defenderTroops: 2200,
      defenderTroopType: "SPEAR",
      attackerTroops: 2400,
      attackerTroopType: "CAVALRY",
      inSupplyRange: true,
      isKeypoint: true,
      isInterceptAmbush: true,
    });
    expect(win.defenderWon).toBe(true);
    expect(win.heatGain).toBe(800_000);
    expect(win.counterNote).toContain("상성 유리");
    expect(win.counterNote).toContain("요격매복+12%");

    const lose = resolveAiRaidBattle({
      defenderTroops: 900,
      defenderTroopType: "ARCHER",
      attackerTroops: 2600,
      attackerTroopType: "CAVALRY",
      inSupplyRange: false,
      isKeypoint: false,
    });
    expect(lose.defenderWon).toBe(false);
  });

  it("builds a complete BattleReportEntity for both defense victory and territory raid defeat", () => {
    const now = 1_700_000_000_000;
    const raid = createAiRaidMarch({
      rivalIndex: 0,
      originQ: 65,
      originR: 58,
      targetQ: 61,
      targetR: 60,
      targetLabel: "내 전선 영토",
      nowMs: now,
      speedMultiplier: 3,
    });
    const outcome = resolveAiRaidBattle({
      defenderTroops: 900,
      defenderTroopType: "ARCHER",
      attackerTroops: raid.troopsCount,
      attackerTroopType: raid.troopType,
      inSupplyRange: false,
      isKeypoint: false,
    });
    const report = buildSoloRaidBattleReport({
      raid,
      outcome,
      myPlayerId: "player-1",
      myPlayerName: "주공",
      defenderSquadName: "제1군단",
      defenderTroopsBefore: 900,
      defenderTroopType: "ARCHER",
      isInterceptAmbush: false,
      nowMs: now + 5_000,
    });

    expect(report.outcome).toBe("DEFEAT");
    expect(report.defenderPlayerId).toBe("player-1");
    expect(report.targetQ).toBe(61);
    expect(report.targetR).toBe(60);
    expect(report.rounds.length).toBeGreaterThanOrEqual(1);
    expect(report.summary).toContain("[영토 피습 · v3]");
    expect(report.telemetry?.v3Replay).toBeTruthy();
    expect(report.telemetry?.defender.name).toContain("여포");
    expect(report.telemetry?.attacker.name).toContain("제1군단");
  });
});
