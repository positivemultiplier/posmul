/**
 * 본게임 2.5D 월드맵 실시간 30 vs 30 (총 60명) AI 군단 + 실엔진 실시간 버그 감시기
 * - 외부 API 비용 0원 · 100% 결정론적 TypeScript 도메인 서비스
 * - 별도 페이지가 아닌 실제 120×120 2.5D 월드맵 위에서 청군(연합군) 30명 vs 적군(동탁군) 30명이
 *   6대 직업(진군·청낭·기좌·천공·신행·병참) 역할로 영토 확장·행군·교전을 실시간 수행
 * - 동시에 본게임 실제 상태(자원·행군·부대·좌표·진영 편중)의 런타임 이상치를 실시간 수집
 */

import type { TroopType } from "@/domain/value-objects/troop-type";
import { AI_RIVAL_PROFILES, type DongZhuoAiLordState } from "./solo-sparring-ai";

export type LiveWorldClassRole = "진군" | "청낭" | "기좌" | "천공" | "신행" | "병참";

const CLASS_ROLES: ReadonlyArray<LiveWorldClassRole> = [
  "진군",
  "청낭",
  "기좌",
  "천공",
  "신행",
  "병참",
];

const TROOP_CYCLE: ReadonlyArray<TroopType> = ["CAVALRY", "SPEAR", "ARCHER", "SHIELD"];

const ALLIED_BLUE_COMMANDERS: ReadonlyArray<readonly [string, string]> = [
  ["관우", "오호상장"],
  ["장비", "연인 선봉"],
  ["조운", "상산 조자룡"],
  ["제갈량", "와룡 군사"],
  ["황충", "노익장"],
  ["마초", "서량 금마초"],
  ["위연", "진북장군"],
  ["강유", "기린아"],
  ["방통", "봉추 선생"],
  ["법정", "촉한 모사"],
  ["주유", "강동 대도독"],
  ["손책", "소패왕"],
  ["태사자", "동래 명궁"],
  ["감녕", "금범적"],
  ["육손", "이릉 화공"],
  ["여몽", "백의도강"],
  ["노숙", "강동 외교"],
  ["대교", "강동 지원"],
  ["소교", "강동 치유"],
  ["조조", "위무제"],
  ["하후돈", "발시담정"],
  ["장료", "합비 전신"],
  ["하후연", "신속 기습"],
  ["서황", "주아부"],
  ["장합", "하간 정병"],
  ["허저", "호치"],
  ["전위", "고지악래"],
  ["곽가", "귀재 모사"],
  ["사마의", "낭고지상"],
  ["순욱", "왕좌지재"],
];

const EXTRA_RED_COMMANDERS: ReadonlyArray<readonly [string, string]> = [
  ["번조", "서량 철기"],
  ["장수", "완성 창신"],
  ["가후", "독사 모사"],
  ["고순", "함진영"],
  ["진궁", "복양 책사"],
  ["초선", "연환계"],
  ["동탁", "상국 본진"],
  ["동민", "좌장군"],
  ["우보", "중랑장"],
  ["이유", "낭중령"],
  ["단외", "화음 수비"],
  ["호진", "양인 선봉"],
  ["양봉", "백파군"],
  ["한섬", "백파 기병"],
  ["송헌", "하비 장수"],
  ["위속", "하비 기병"],
  ["후성", "군마 감찰"],
  ["조성", "매복 궁수"],
  ["학맹", "야습 장수"],
  ["성렴", "비장 호위"],
  ["위월", "서량 돌격"],
  ["장패", "태산 도적"],
  ["손관", "청주 선봉"],
  ["윤례", "태산 보급"],
];

/**
 * 실제 120×120 2.5D 월드맵에 청군(아군 연합) 30명 + 적군(동탁군) 30명 = 총 60명 실시간 AI 배치
 * - 기존 주성 주변 동탁군 6인(여포·화웅·이각·곽사·서영·장제) 100% 유지
 * - 주성 인근 아군 연합군 4인 + 동관/호로관/낙양 전선 50인 분산 배치로 진입 즉시 전장 체감
 */
export function createLive30v30WorldLords(
  homeQ: number,
  homeR: number,
  mapSize = 120
): ReadonlyArray<DongZhuoAiLordState> {
  const minIdx = 4;
  const maxIdx = Math.max(minIdx + 1, mapSize - 6);
  const clamp = (v: number) => Math.max(minIdx, Math.min(maxIdx, Math.round(v)));
  // ★ 성 중복 건설(2×2 겹침) 원천 차단: 모든 주성 간 체비쇼프 거리 >= 4칸 (사이에 최소 2칸 개활지) 보장
  const MIN_CASTLE_GAP = 4;
  const placedHomes: Array<{ readonly q: number; readonly r: number }> = [{ q: homeQ, r: homeR }];

  const isTooClose = (cq: number, cr: number): boolean =>
    placedHomes.some((h) => Math.max(Math.abs(cq - h.q), Math.abs(cr - h.r)) < MIN_CASTLE_GAP);

  const pickFreeCoord = (targetQ: number, targetR: number): { readonly q: number; readonly r: number } => {
    const baseQ = clamp(targetQ);
    const baseR = clamp(targetR);
    if (!isTooClose(baseQ, baseR)) {
      placedHomes.push({ q: baseQ, r: baseR });
      return { q: baseQ, r: baseR };
    }
    for (let radius = 1; radius <= 44; radius += 1) {
      for (let dq = -radius; dq <= radius; dq += 1) {
        for (let dr = -radius; dr <= radius; dr += 1) {
          if (Math.max(Math.abs(dq), Math.abs(dr)) !== radius) continue;
          const cq = baseQ + dq;
          const cr = baseR + dr;
          if (cq < minIdx || cr < minIdx || cq > maxIdx || cr > maxIdx) continue;
          if (!isTooClose(cq, cr)) {
            placedHomes.push({ q: cq, r: cr });
            return { q: cq, r: cr };
          }
        }
      }
    }
    placedHomes.push({ q: baseQ, r: baseR });
    return { q: baseQ, r: baseR };
  };

  const lords: DongZhuoAiLordState[] = [];

  // 1) 기존 주성 외곽 동탁군 핵심 6인 보존 (하위 호환 + 즉시 교전 체감)
  AI_RIVAL_PROFILES.forEach((profile, idx) => {
    const pt = pickFreeCoord(homeQ + profile.spawnOffsetQ, homeR + profile.spawnOffsetR);
    const classRole = CLASS_ROLES[idx % CLASS_ROLES.length]!;
    lords.push({
      id: profile.id,
      side: "RED",
      classRole,
      factionName: "동탁 진영",
      commanderName: profile.commanderName,
      title: profile.title,
      troopType: profile.troopType,
      baseQ: pt.q,
      baseR: pt.r,
      level: 1,
      troopsCount: profile.baseTroops,
      powerScore: 150 + profile.baseTroops,
      ownedTiles: [{ q: pt.q, r: pt.r }],
      expansionCount: 0,
    });
  });

  // 2) 동탁군 추가 24인 (총 30명 RED): 중원 북부·동부 및 호로관·낙양 동측 전선 배치
  EXTRA_RED_COMMANDERS.forEach(([name, title], idx) => {
    const ring = idx % 3;
    const anchorQ = ring === 0 ? 78 + (idx % 6) * 5 : ring === 1 ? 66 + (idx % 6) * 4 : 58 + (idx % 6) * 5;
    const anchorR = ring === 0 ? 22 + Math.floor(idx / 6) * 8 : ring === 1 ? 48 + Math.floor(idx / 6) * 6 : 64 + Math.floor(idx / 6) * 6;
    const pt = pickFreeCoord(anchorQ, anchorR);
    const classRole = CLASS_ROLES[(idx + 6) % CLASS_ROLES.length]!;
    const troops = 1800 + (idx % 5) * 140;
    lords.push({
      id: `ai-red-${String(idx + 7).padStart(2, "0")}`,
      side: "RED",
      classRole,
      factionName: "동탁 진영",
      commanderName: name,
      title,
      troopType: TROOP_CYCLE[idx % TROOP_CYCLE.length]!,
      baseQ: pt.q,
      baseR: pt.r,
      level: 1 + (idx % 2),
      troopsCount: troops,
      powerScore: 160 + troops,
      ownedTiles: [{ q: pt.q, r: pt.r }],
      expansionCount: 0,
    });
  });

  // 3) 한실 연합군 30명 BLUE: 주성 인근 아군 4인 + 서부·남부·동관·낙양 서측 전선 26인
  const nearBlueOffsets: ReadonlyArray<readonly [number, number]> = [
    [-4, -3],
    [4, -4],
    [-5, 3],
    [5, 5],
  ];
  ALLIED_BLUE_COMMANDERS.forEach(([name, title], idx) => {
    let targetQ: number;
    let targetR: number;
    if (idx < nearBlueOffsets.length) {
      targetQ = homeQ + nearBlueOffsets[idx]![0];
      targetR = homeR + nearBlueOffsets[idx]![1];
    } else {
      const k = idx - nearBlueOffsets.length;
      const lane = k % 3;
      targetQ = lane === 0 ? 18 + (k % 6) * 5 : lane === 1 ? 36 + (k % 6) * 4 : 44 + (k % 6) * 3;
      targetR = lane === 0 ? 78 + Math.floor(k / 6) * 6 : lane === 1 ? 62 + Math.floor(k / 6) * 5 : 46 + Math.floor(k / 6) * 5;
    }
    const pt = pickFreeCoord(targetQ, targetR);
    const classRole = CLASS_ROLES[idx % CLASS_ROLES.length]!;
    const troops = 1850 + (idx % 5) * 140;
    lords.push({
      id: `ai-blue-${String(idx + 1).padStart(2, "0")}`,
      side: "BLUE",
      classRole,
      factionName: "한실 연합군",
      commanderName: name,
      title,
      troopType: TROOP_CYCLE[idx % TROOP_CYCLE.length]!,
      baseQ: pt.q,
      baseR: pt.r,
      level: 1 + (idx % 2),
      troopsCount: troops,
      powerScore: 160 + troops,
      ownedTiles: [{ q: pt.q, r: pt.r }],
      expansionCount: 0,
    });
  });

  const redLords = lords.filter((l) => l.side !== "BLUE");
  const blueLords = lords.filter((l) => l.side === "BLUE");
  const interleaved: DongZhuoAiLordState[] = [];
  const maxLen = Math.max(redLords.length, blueLords.length);
  for (let i = 0; i < maxLen; i += 1) {
    if (i < blueLords.length) interleaved.push(blueLords[i]!);
    if (i < redLords.length) interleaved.push(redLords[i]!);
  }
  return interleaved;
}

export interface LiveEngineBugFinding {
  readonly id: string;
  readonly severity: "CRITICAL" | "WARNING";
  readonly code:
    | "RESOURCE_NEGATIVE_OR_NAN"
    | "MARCH_STUCK_OVERDUE"
    | "COORD_OUT_OF_BOUNDS"
    | "TROOP_NEGATIVE_OR_NAN"
    | "FACTION_IMBALANCE_LIVE";
  readonly message: string;
}

export interface LiveWorldAuditReport {
  readonly status: "HEALTHY" | "WARNING" | "CRITICAL";
  readonly blueLords: number;
  readonly redLords: number;
  readonly blueTiles: number;
  readonly redTiles: number;
  readonly activeBlueMarches: number;
  readonly activeRedMarches: number;
  readonly anomalies: ReadonlyArray<LiveEngineBugFinding>;
  readonly checkedAtMs: number;
}

/**
 * 본게임 실엔진 실시간 버그 감시기
 * - 실제 플레이어 자원·부대·활성 행군·60명 월드맵 AI 상태를 매 틱 검사해 진짜 런타임 오류를 수집
 */
export function auditLiveWorldEngineState(params: {
  readonly resources?: {
    readonly food: number;
    readonly wood: number;
    readonly iron: number;
    readonly stone: number;
  } | null;
  readonly mySquads: ReadonlyArray<{ readonly id: string; readonly name: string; readonly troopsCount: number }>;
  readonly activeMarches: ReadonlyArray<{
    readonly id: string;
    readonly targetQ: number;
    readonly targetR: number;
    readonly arrivesAtMs?: number;
    readonly side?: "BLUE" | "RED";
  }>;
  readonly liveLords: ReadonlyArray<DongZhuoAiLordState>;
  readonly nowMs: number;
  readonly mapSize?: number;
}): LiveWorldAuditReport {
  const { resources, mySquads, activeMarches, liveLords, nowMs, mapSize = 120 } = params;
  const anomalies: LiveEngineBugFinding[] = [];

  if (resources) {
    const entries: ReadonlyArray<readonly [string, number]> = [
      ["식량", resources.food],
      ["목재", resources.wood],
      ["정철", resources.iron],
      ["석재", resources.stone],
    ];
    for (const [label, val] of entries) {
      if (!Number.isFinite(val) || val < 0) {
        anomalies.push({
          id: `res-${label}`,
          severity: "CRITICAL",
          code: "RESOURCE_NEGATIVE_OR_NAN",
          message: `실제 플레이어 ${label} 자원 이상치 감지 (${String(val)})`,
        });
      }
    }
  }

  for (const sq of mySquads) {
    if (!Number.isFinite(sq.troopsCount) || sq.troopsCount < 0) {
      anomalies.push({
        id: `troop-${sq.id}`,
        severity: "CRITICAL",
        code: "TROOP_NEGATIVE_OR_NAN",
        message: `${sq.name} 병력 수치 오류 (${String(sq.troopsCount)})`,
      });
    }
  }

  let activeBlueMarches = 0;
  let activeRedMarches = 0;
  for (const m of activeMarches) {
    if (m.side === "BLUE") activeBlueMarches += 1;
    else activeRedMarches += 1;

    if (m.targetQ < 0 || m.targetQ >= mapSize || m.targetR < 0 || m.targetR >= mapSize) {
      anomalies.push({
        id: `oob-${m.id}`,
        severity: "CRITICAL",
        code: "COORD_OUT_OF_BOUNDS",
        message: `행군 목표 좌표 (${m.targetQ},${m.targetR}) 맵 범위(0..${mapSize - 1}) 이탈`,
      });
    }
    if (typeof m.arrivesAtMs === "number" && nowMs - m.arrivesAtMs > 15_000) {
      anomalies.push({
        id: `stuck-${m.id}`,
        severity: "WARNING",
        code: "MARCH_STUCK_OVERDUE",
        message: `행군 ${m.id} 도착 후 ${Math.round((nowMs - m.arrivesAtMs) / 1000)}초 미정산 지연`,
      });
    }
  }

  let blueLords = 0;
  let redLords = 0;
  let blueTiles = 0;
  let redTiles = 0;
  for (const lord of liveLords) {
    if (lord.side === "BLUE") {
      blueLords += 1;
      blueTiles += lord.ownedTiles.length;
    } else {
      redLords += 1;
      redTiles += lord.ownedTiles.length;
    }
    if (lord.baseQ < 0 || lord.baseQ >= mapSize || lord.baseR < 0 || lord.baseR >= mapSize) {
      anomalies.push({
        id: `lord-oob-${lord.id}`,
        severity: "CRITICAL",
        code: "COORD_OUT_OF_BOUNDS",
        message: `AI 군주 ${lord.commanderName} 거점 좌표 (${lord.baseQ},${lord.baseR}) 범위 이탈`,
      });
    }
  }

  const totalTiles = blueTiles + redTiles;
  if (totalTiles >= 80) {
    const dominantRatio = Math.max(blueTiles, redTiles) / totalTiles;
    if (dominantRatio > 0.78) {
      anomalies.push({
        id: "live-skew",
        severity: "WARNING",
        code: "FACTION_IMBALANCE_LIVE",
        message: `실시간 월드맵 진영 편중 감지 (청 ${blueTiles} vs 적 ${redTiles})`,
      });
    }
  }

  const hasCritical = anomalies.some((a) => a.severity === "CRITICAL");
  const status: LiveWorldAuditReport["status"] = hasCritical
    ? "CRITICAL"
    : anomalies.length > 0
      ? "WARNING"
      : "HEALTHY";

  return {
    status,
    blueLords,
    redLords,
    blueTiles,
    redTiles,
    activeBlueMarches,
    activeRedMarches,
    anomalies,
    checkedAtMs: nowMs,
  };
}
