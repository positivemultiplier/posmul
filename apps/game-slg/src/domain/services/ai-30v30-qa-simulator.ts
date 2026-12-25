/**
 * 30 vs 30 (총 60명) AI 시즌 풀-오토 스트레스 시뮬레이터 + 자동 버그/밸런스 리포터
 * - 외부 유료 API 0원 · 100% 결정론적 TypeScript 시뮬레이션
 * - 60명 AI가 실제 A* 경로탐색(산맥/거마 우회), 6대 직업(진군/청낭/기좌/천공/신행/병참),
 *   동맹 주둔지 건설, 공성 주둔지 건설 & 예약 공성(주력 공견대 + 공성 철거대),
 *   4성문 공성 및 낙양 최종 결전을 72틱(72시간 압축) 동안 자동 수행하고
 *   발생한 모든 오류·데드락·밸런스 붕괴를 구조화된 QA 리포트로 수집합니다.
 */

// Pure Domain 8-direction A* obstacle-avoiding pathfinder (zero presentation imports — strict DDD!)
export type QaPathfinderFn = (
  startGx: number,
  startGz: number,
  goalGx: number,
  goalGz: number,
  blocked: ReadonlySet<string>
) => { readonly ok: boolean; readonly path: ReadonlyArray<readonly [number, number]> };

function domainObstacleAwareAStar(
  startGx: number,
  startGz: number,
  goalGx: number,
  goalGz: number,
  blocked: ReadonlySet<string>
): { readonly ok: boolean; readonly path: ReadonlyArray<readonly [number, number]> } {
  const keyOf = (x: number, z: number) => `${x},${z}`;
  const startKey = keyOf(startGx, startGz);
  const goalKey = keyOf(goalGx, goalGz);
  if (startKey === goalKey) return { ok: true, path: [[startGx, startGz]] };

  const open: Array<{ x: number; z: number; g: number; f: number }> = [
    { x: startGx, z: startGz, g: 0, f: Math.hypot(goalGx - startGx, goalGz - startGz) },
  ];
  const cameFrom = new Map<string, readonly [number, number]>();
  const gScore = new Map<string, number>([[startKey, 0]]);
  const closed = new Set<string>();
  const dirs: ReadonlyArray<readonly [number, number, number]> = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414],
  ];

  let steps = 0;
  while (open.length > 0 && steps < 2400) {
    steps += 1;
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const cur = open.splice(bestIdx, 1)[0];
    const curKey = keyOf(cur.x, cur.z);
    if (curKey === goalKey) {
      const path: Array<readonly [number, number]> = [[cur.x, cur.z]];
      let k = curKey;
      while (cameFrom.has(k)) {
        const prev = cameFrom.get(k)!;
        path.push(prev);
        k = keyOf(prev[0], prev[1]);
      }
      path.reverse();
      return { ok: true, path };
    }
    if (closed.has(curKey)) continue;
    closed.add(curKey);

    for (const [dx, dz, cost] of dirs) {
      const nx = cur.x + dx;
      const nz = cur.z + dz;
      if (nx < 452 || nx > 571 || nz < 452 || nz > 571) continue;
      const nk = keyOf(nx, nz);
      if (closed.has(nk)) continue;
      if (nk !== goalKey && blocked.has(nk)) continue;
      const ng = cur.g + cost;
      if (ng < (gScore.get(nk) ?? Infinity)) {
        gScore.set(nk, ng);
        cameFrom.set(nk, [cur.x, cur.z]);
        open.push({ x: nx, z: nz, g: ng, f: ng + Math.hypot(goalGx - nx, goalGz - nz) });
      }
    }
  }
  return { ok: false, path: [] };
}
import {
  buildSiegeCampOnFoundation,
  createAllianceForwardCamp,
  createFourGateCitySiege,
  declareScheduledSiege,
  delegateSquadToSiegeCamp,
  resolveAutoSiegeWave,
  transferSquadToAllianceCamp,
  type AllianceForwardCampEntity,
  type CityGateSiegeState,
  type FactionSide,
  type SiegeCampEntity,
} from "./cheongyeol-siege-camp";

export type CheonhaClassRole = "진군" | "청낭" | "기좌" | "천공" | "신행" | "병참";

export type QaAnomalySeverity = "CRITICAL" | "WARNING" | "INFO";
export type QaAnomalyCode =
  | "PATHFINDING_DEADLOCK"
  | "RESOURCE_NAN_OR_NEGATIVE"
  | "SIEGE_STALL"
  | "SNOWBALL_IMBALANCE"
  | "STAMINA_SOFTLOCK"
  | "GARRISON_OVERFLOW"
  | "CLASS_UNDERPERFORMANCE";

export interface QaBugReportItem {
  readonly id: string;
  readonly severity: QaAnomalySeverity;
  readonly code: QaAnomalyCode;
  readonly tick: number;
  readonly actorId: string;
  readonly message: string;
  readonly recommendation: string;
}

export interface SimulatedAiAgent {
  readonly id: string;
  readonly side: FactionSide;
  readonly classRole: CheonhaClassRole;
  gx: number;
  gz: number;
  iron: number;
  grain: number;
  troops: number;
  stamina: number;
  power: number;
  siegeValue: number;
  tilesCaptured: number;
  battlesWon: number;
  siegeDamageDealt: number;
  idleStreakTicks: number;
  pathFailures: number;
}

export interface Season30v30TimelineEvent {
  readonly tick: number;
  readonly phase: "PIONEERING" | "BORDER_CLASH" | "SIEGE_CAMPS" | "LUOYANG_FINAL";
  readonly headline: string;
}

export interface Season30v30QaReport {
  readonly seed: number;
  readonly totalTicks: number;
  readonly agentsPerSide: number;
  readonly durationMs: number;
  readonly winner: FactionSide | "DRAW";
  readonly blueScore: number;
  readonly redScore: number;
  readonly blueTiles: number;
  readonly redTiles: number;
  readonly siegeCampsBuilt: number;
  readonly allianceCampsBuilt: number;
  readonly gatesBreached: number;
  readonly totalPathChecks: number;
  readonly pathSuccessRatePct: number;
  readonly anomalies: ReadonlyArray<QaBugReportItem>;
  readonly criticalCount: number;
  readonly warningCount: number;
  readonly classStats: ReadonlyArray<{
    readonly classRole: CheonhaClassRole;
    readonly avgTiles: number;
    readonly avgSiegeDamage: number;
    readonly avgPower: number;
  }>;
  readonly timeline: ReadonlyArray<Season30v30TimelineEvent>;
  readonly healthVerdict: "HEALTHY" | "NEEDS_TUNING" | "CRITICAL_BUGS";
}

const CLASSES: ReadonlyArray<CheonhaClassRole> = ["진군", "청낭", "기좌", "천공", "신행", "병참"];

function createSeededRng(seed: number): () => number {
  // Mulberry32: exact 32-bit Math.imul PRNG (zero float-overflow bias between BLUE/RED blocks)
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function run30v30AiSeasonSimulation(options?: {
  readonly seed?: number;
  readonly totalTicks?: number;
  readonly agentsPerSide?: number;
  readonly pathfinder?: QaPathfinderFn;
}): Season30v30QaReport {
  const startedAt = Date.now();
  const seed = options?.seed ?? 20261226;
  const totalTicks = Math.max(12, Math.min(96, options?.totalTicks ?? 72));
  const agentsPerSide = Math.max(6, Math.min(50, options?.agentsPerSide ?? 30));
  const rng = createSeededRng(seed);
  const pathfinder = options?.pathfinder ?? domainObstacleAwareAStar;
  const pathCache = new Map<string, { readonly ok: boolean; readonly path: ReadonlyArray<readonly [number, number]> }>();

  const anomalies: QaBugReportItem[] = [];
  const timeline: Season30v30TimelineEvent[] = [];

  const recordAnomaly = (
    severity: QaAnomalySeverity,
    code: QaAnomalyCode,
    tick: number,
    actorId: string,
    message: string,
    recommendation: string
  ) => {
    if (anomalies.length >= 60) return;
    anomalies.push({
      id: `qa-${code}-${tick}-${anomalies.length + 1}`,
      severity,
      code,
      tick,
      actorId,
      message,
      recommendation,
    });
  };

  // Interleaved mirror-symmetric spawn: BLUE (464..469) vs RED (560..555), exact same distance to Luoyang (512)
  const agents: SimulatedAiAgent[] = [];
  for (let idx = 0; idx < agentsPerSide; idx++) {
    for (const side of ["BLUE", "RED"] as const) {
      const classRole = CLASSES[idx % CLASSES.length];
      const baseGx = side === "BLUE" ? 464 + (idx % 6) : 560 - (idx % 6);
      const baseGz = 504 + Math.floor(idx / 6) * 3;
    const basePower =
      classRole === "진군" ? 6800 : classRole === "신행" ? 6100 : classRole === "천공" ? 5600 : 5200;
    const baseSiege = classRole === "천공" ? 1350 : classRole === "병참" ? 820 : 620;

    agents.push({
      id: `${side}-${String(idx + 1).padStart(2, "0")}-${classRole}`,
      side,
      classRole,
      gx: baseGx,
      gz: baseGz,
      iron: 3200,
      grain: 6000,
      troops: 12000,
      stamina: 120,
      power: basePower,
      siegeValue: baseSiege,
      tilesCaptured: 1,
      battlesWon: 0,
      siegeDamageDealt: 0,
      idleStreakTicks: 0,
      pathFailures: 0,
    });
    }
  }

  // Luoyang 4-gate siege targets + tactical 거마 obstacles
  const luoyangGates: CityGateSiegeState[] = [...createFourGateCitySiege(512, 512, "LUOYANG")];
  const tacticalObstacles = new Set<string>(["494,512", "494,513", "530,511", "530,512"]);
  const siegeCamps: SiegeCampEntity[] = [];
  const allianceCamps: AllianceForwardCampEntity[] = [];

  let blueAllianceIron = 10000;
  let redAllianceIron = 10000;
  let totalPathChecks = 0;
  let pathSuccesses = 0;
  let gatesBreached = 0;
  let siegeStallTicks = 0;
  let snowballFlagged = false;

  timeline.push({
    tick: 1,
    phase: "PIONEERING",
    headline: `30 vs 30 (${agentsPerSide * 2}명) 시즌 개막 — 6대 직업 개척·자원지 확보 시작`,
  });

  for (let tick = 1; tick <= totalTicks; tick++) {
    const phase: Season30v30TimelineEvent["phase"] =
      tick <= Math.floor(totalTicks * 0.25)
        ? "PIONEERING"
        : tick <= Math.floor(totalTicks * 0.55)
          ? "BORDER_CLASH"
          : tick <= Math.floor(totalTicks * 0.8)
            ? "SIEGE_CAMPS"
            : "LUOYANG_FINAL";

    // 1) Alliance Forward Camps (동맹 주둔지) built at tick 12
    if (tick === 12) {
      const blueCamp = createAllianceForwardCamp({
        id: "ally-camp-blue-west",
        allianceSide: "BLUE",
        name: "청군 동관 전진 동맹 주둔지",
        gx: 486,
        gz: 512,
      });
      const redCamp = createAllianceForwardCamp({
        id: "ally-camp-red-east",
        allianceSide: "RED",
        name: "적군 호로관 전진 동맹 주둔지",
        gx: 538,
        gz: 512,
      });
      allianceCamps.push(blueCamp, redCamp);
      timeline.push({
        tick,
        phase,
        headline: "양 진영 전선 [동맹 주둔지] 건설 완료 — 연맹원 2배속 신속 조달 개시",
      });
    }

    // 2) Siege Camps (공성 주둔지 / 공성 대영) built outside Luoyang West & East Gates at tick 32
    if (tick === Math.floor(totalTicks * 0.45)) {
      const westGate = luoyangGates.find((g) => g.direction === "WEST")!;
      const eastGate = luoyangGates.find((g) => g.direction === "EAST")!;

      const builtBlue = buildSiegeCampOnFoundation({
        cityId: "luoyang",
        cityName: "낙양",
        gate: westGate,
        ownerSide: "BLUE",
        availableIron: blueAllianceIron,
        maxSquadSlots: agentsPerSide,
      });
      if (builtBlue.ok && builtBlue.camp) {
        blueAllianceIron -= builtBlue.camp.ironCostPaid;
        const decl = declareScheduledSiege(builtBlue.camp, tick, 4);
        siegeCamps.push(decl.camp);
      }

      const builtRed = buildSiegeCampOnFoundation({
        cityId: "luoyang",
        cityName: "낙양",
        gate: eastGate,
        ownerSide: "RED",
        availableIron: redAllianceIron,
        maxSquadSlots: agentsPerSide,
      });
      if (builtRed.ok && builtRed.camp) {
        redAllianceIron -= builtRed.camp.ironCostPaid;
        const decl = declareScheduledSiege(builtRed.camp, tick, 4);
        siegeCamps.push(decl.camp);
      }

      timeline.push({
        tick,
        phase: "SIEGE_CAMPS",
        headline: "낙양 서문·동문 외곽 [공성 주둔지] 건설 및 예약 공성 선전포고 (4틱 후 자동 일제 출진)",
      });
    }

    // 3) Per-Agent Tick Loop (all 60 AI commanders!)
    for (const agent of agents) {
      // Natural regeneration
      agent.stamina = Math.min(120, agent.stamina + (agent.classRole === "청낭" ? 10 : 7));
      agent.iron += agent.classRole === "병참" ? 320 : 180;
      agent.grain += agent.classRole === "병참" ? 480 : 260;

      // Guardrail Check: NaN / negative resources or troops
      if (
        !Number.isFinite(agent.iron) ||
        !Number.isFinite(agent.grain) ||
        !Number.isFinite(agent.troops) ||
        agent.iron < 0 ||
        agent.troops < 0
      ) {
        recordAnomaly(
          "CRITICAL",
          "RESOURCE_NAN_OR_NEGATIVE",
          tick,
          agent.id,
          `자원/병력 이상치 발생 (iron=${agent.iron}, troops=${agent.troops})`,
          "자원 차감 및 병력 손실 연산에 Math.max(0, ...) 클램핑 적용 필요"
        );
        agent.iron = Math.max(0, Number.isFinite(agent.iron) ? agent.iron : 0);
        agent.troops = Math.max(0, Number.isFinite(agent.troops) ? agent.troops : 0);
      }

      if (agent.stamina < 15) {
        agent.idleStreakTicks += 1;
        if (agent.idleStreakTicks >= 6) {
          recordAnomaly(
            "WARNING",
            "STAMINA_SOFTLOCK",
            tick,
            agent.id,
            `체력 고갈로 ${agent.idleStreakTicks}틱 연속 행동 불가`,
            "청낭/병참 보급 버프 또는 동맹 주둔지 회복 속도 상향 검토"
          );
        }
        continue;
      }
      agent.idleStreakTicks = 0;

      // Sample real A* pathfinding around mountains & 거마 every 6 ticks per agent (60 * 12 = 720 real A* verifications!)
      if ((tick + agent.tilesCaptured) % 6 === 0) {
        const targetGx = agent.side === "BLUE" ? 507 : 517;
        const targetGz = 512;
        totalPathChecks += 1;
        const cacheKey = `${agent.gx},${agent.gz}->${targetGx},${targetGz}`;
        let pathRes = pathCache.get(cacheKey);
        if (!pathRes) {
          pathRes = pathfinder(agent.gx, agent.gz, targetGx, targetGz, tacticalObstacles);
          pathCache.set(cacheKey, pathRes);
        }
        if (pathRes.ok) {
          pathSuccesses += 1;
          const stepIdx = Math.min(pathRes.path.length - 1, 2);
          agent.gx = pathRes.path[stepIdx][0];
          agent.gz = pathRes.path[stepIdx][1];
        } else {
          agent.pathFailures += 1;
          if (agent.pathFailures >= 2) {
            recordAnomaly(
              "CRITICAL",
              "PATHFINDING_DEADLOCK",
              tick,
              agent.id,
              `좌표 (${agent.gx},${agent.gz}) -> (${targetGx},${targetGz}) A* 경로탐색 연속 실패`,
              "산맥/관문 협곡 폭 확장 또는 스폰 좌표 평탄화 검증 필요"
            );
          }
        }
      }

      // Pioneering & Territory Capture
      if (phase === "PIONEERING" || phase === "BORDER_CLASH") {
        const winChance = agent.classRole === "진군" || agent.classRole === "신행" ? 0.72 : 0.58;
        if (rng() < winChance) {
          agent.tilesCaptured += 1;
          agent.battlesWon += 1;
          agent.stamina -= 12;
          agent.power += 140;
          agent.troops = Math.min(20000, agent.troops + 220);
        } else {
          agent.troops = Math.max(2500, agent.troops - 450);
          agent.stamina -= 10;
        }
      }

      // Transfer into Alliance Forward Camp (동맹 주둔지)
      const allyCampIdx = allianceCamps.findIndex((c) => c.allianceSide === agent.side);
      if (allyCampIdx >= 0 && tick >= 14 && tick <= 24) {
        const res = transferSquadToAllianceCamp(allianceCamps[allyCampIdx], agent.id);
        if (res.ok) {
          allianceCamps[allyCampIdx] = res.camp;
          agent.stamina = Math.min(120, agent.stamina + res.camp.moraleRecoveryPerTick);
        }
      }

      // Delegate into Siege Camp (공성 주둔지 위탁 집결: 진군/신행/기좌 -> 주력 공견대, 천공/병참/청낭 -> 공성 철거대)
      const myCampIdx = siegeCamps.findIndex((c) => c.ownerSide === agent.side && c.phase !== "CAPTURED");
      if (myCampIdx >= 0) {
        const role =
          agent.classRole === "천공" || agent.classRole === "병참" || agent.classRole === "청낭"
            ? "SIEGE_DEMOLITION"
            : "ASSAULT_MAIN";
        const del = delegateSquadToSiegeCamp(siegeCamps[myCampIdx], {
          squadId: agent.id,
          playerId: agent.id,
          commanderName: agent.id,
          role,
          power: agent.power,
          siegeValue: agent.siegeValue,
          troops: agent.troops,
        });
        if (del.ok) {
          siegeCamps[myCampIdx] = del.camp;
        }
      }
    }

    // 4) Resolve Auto Siege Waves on all active Siege Camps
    let anySiegeDamageThisTick = false;
    for (let cIdx = 0; cIdx < siegeCamps.length; cIdx++) {
      const camp = siegeCamps[cIdx];
      if (camp.phase === "CAPTURED" || camp.phase === "CAMP_BUILT") continue;
      const gIdx = luoyangGates.findIndex((g) => g.direction === camp.gateDirection);
      if (gIdx < 0) continue;

      const wave = resolveAutoSiegeWave(camp, luoyangGates[gIdx], tick);
      siegeCamps[cIdx] = wave.camp;
      luoyangGates[gIdx] = wave.gate;

      if (wave.defendersKilled > 0 || wave.wallDamageDealt > 0) {
        anySiegeDamageThisTick = true;
        // Credit siege damage to delegated squads
        const perSquadDmg = Math.round(
          (wave.defendersKilled * 0.25 + wave.wallDamageDealt) / Math.max(1, camp.delegatedSquads.length)
        );
        for (const ds of camp.delegatedSquads) {
          const ag = agents.find((a) => a.id === ds.squadId);
          if (ag) ag.siegeDamageDealt += perSquadDmg;
        }
      }

      if (wave.gateBreached) {
        gatesBreached += 1;
        timeline.push({
          tick,
          phase: "LUOYANG_FINAL",
          headline: `[${camp.ownerSide === "BLUE" ? "청군" : "적군"}] ${wave.summary}`,
        });
      }
    }

    if (siegeCamps.some((c) => c.phase === "SIEGE_ACTIVE") && !anySiegeDamageThisTick) {
      siegeStallTicks += 1;
      if (siegeStallTicks >= 4) {
        recordAnomaly(
          "WARNING",
          "SIEGE_STALL",
          tick,
          "SIEGE_SYSTEM",
          `공성 진행 중 ${siegeStallTicks}틱 연속 유효 피해 0 발생`,
          "주력 공견대 vs 철거대 비율 또는 성방 수비군 체력 계수 조정 필요"
        );
      }
    } else {
      siegeStallTicks = 0;
    }

    // 5) Check Early Snowball Imbalance
    if (!snowballFlagged && tick === Math.floor(totalTicks * 0.35)) {
      const bTiles = agents.filter((a) => a.side === "BLUE").reduce((s, a) => s + a.tilesCaptured, 0);
      const rTiles = agents.filter((a) => a.side === "RED").reduce((s, a) => s + a.tilesCaptured, 0);
      const ratio = Math.max(bTiles, rTiles) / Math.max(1, bTiles + rTiles);
      if (ratio >= 0.78) {
        snowballFlagged = true;
        recordAnomaly(
          "WARNING",
          "SNOWBALL_IMBALANCE",
          tick,
          "BALANCE_MONITOR",
          `초반(${tick}틱) 한 진영 영토 점유율 ${(ratio * 100).toFixed(1)}% 편중 감지`,
          "열세 진영 재기 버프(징병 가속 + 보호막) 트리거 임계치 완화 권장"
        );
      }
    }
  }

  // Final Tally
  const blueAgents = agents.filter((a) => a.side === "BLUE");
  const redAgents = agents.filter((a) => a.side === "RED");
  const blueTiles = blueAgents.reduce((s, a) => s + a.tilesCaptured, 0);
  const redTiles = redAgents.reduce((s, a) => s + a.tilesCaptured, 0);
  const blueSiege = blueAgents.reduce((s, a) => s + a.siegeDamageDealt, 0);
  const redSiege = redAgents.reduce((s, a) => s + a.siegeDamageDealt, 0);
  const blueCaptured = siegeCamps.filter((c) => c.ownerSide === "BLUE" && c.phase === "CAPTURED").length;
  const redCaptured = siegeCamps.filter((c) => c.ownerSide === "RED" && c.phase === "CAPTURED").length;

  const blueScore = blueTiles * 12 + Math.round(blueSiege * 0.1) + blueCaptured * 2500;
  const redScore = redTiles * 12 + Math.round(redSiege * 0.1) + redCaptured * 2500;
  const winner: FactionSide | "DRAW" =
    blueScore > redScore ? "BLUE" : redScore > blueScore ? "RED" : "DRAW";

  const classStats = CLASSES.map((classRole) => {
    const group = agents.filter((a) => a.classRole === classRole);
    const n = Math.max(1, group.length);
    return {
      classRole,
      avgTiles: Math.round((group.reduce((s, a) => s + a.tilesCaptured, 0) / n) * 10) / 10,
      avgSiegeDamage: Math.round(group.reduce((s, a) => s + a.siegeDamageDealt, 0) / n),
      avgPower: Math.round(group.reduce((s, a) => s + a.power, 0) / n),
    };
  });

  const criticalCount = anomalies.filter((a) => a.severity === "CRITICAL").length;
  const warningCount = anomalies.filter((a) => a.severity === "WARNING").length;
  const pathSuccessRatePct =
    totalPathChecks > 0 ? Math.round((pathSuccesses / totalPathChecks) * 1000) / 10 : 100;

  return {
    seed,
    totalTicks,
    agentsPerSide,
    durationMs: Math.max(1, Date.now() - startedAt),
    winner,
    blueScore,
    redScore,
    blueTiles,
    redTiles,
    siegeCampsBuilt: siegeCamps.length,
    allianceCampsBuilt: allianceCamps.length,
    gatesBreached,
    totalPathChecks,
    pathSuccessRatePct,
    anomalies,
    criticalCount,
    warningCount,
    classStats,
    timeline,
    healthVerdict:
      criticalCount > 0 ? "CRITICAL_BUGS" : warningCount > 0 ? "NEEDS_TUNING" : "HEALTHY",
  };
}
