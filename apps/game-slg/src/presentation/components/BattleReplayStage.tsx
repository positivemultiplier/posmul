"use client";

import { useMemo } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Flame,
  HeartPulse,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Zap,
} from "lucide-react";
import type {
  BattleReportEntity,
  BattleRoundLog,
  BattleTelemetry,
  GeneralEntity,
  StatusEffectCode,
} from "@/domain/entities/game-models";
import { calculateWoundedRecovery } from "@/domain/services/morale-and-wounded";
import { resolveGeneralPortraitUrl } from "../assets/portrait-resolver";
import { soundEngine } from "../assets/sound-engine";

export interface StatusBadgeStyle {
  readonly label: string;
  readonly className: string;
}

export const STATUS_BADGE_STYLES: Readonly<Record<StatusEffectCode, StatusBadgeStyle>> = {
  BURN: {
    label: "연소",
    className: "border-orange-400/70 bg-orange-950/75 text-orange-200",
  },
  BLEED: {
    label: "출혈",
    className: "border-rose-400/70 bg-rose-950/75 text-rose-200",
  },
  SHIELD: {
    label: "보호막",
    className: "border-sky-400/70 bg-sky-950/75 text-sky-200",
  },
  DISARM: {
    label: "무장해제",
    className: "border-slate-400/70 bg-slate-800/85 text-slate-200",
  },
  SILENCE: {
    label: "침묵",
    className: "border-indigo-400/70 bg-indigo-950/75 text-indigo-200",
  },
  STUN: {
    label: "기절",
    className: "border-yellow-400/70 bg-yellow-950/75 text-yellow-200",
  },
  CONFUSE: {
    label: "혼란",
    className: "border-purple-400/70 bg-purple-950/75 text-purple-200",
  },
  INTIMIDATE: {
    label: "위협",
    className: "border-red-400/70 bg-red-950/75 text-red-200",
  },
  WEAKEN: {
    label: "허약",
    className: "border-lime-400/70 bg-lime-950/75 text-lime-200",
  },
  DOUBLE_STRIKE: {
    label: "연격",
    className: "border-amber-400/70 bg-amber-950/75 text-amber-200",
  },
  PIERCE: {
    label: "파어",
    className: "border-cyan-400/70 bg-cyan-950/75 text-cyan-200",
  },
  CLEANSE: {
    label: "정화",
    className: "border-teal-400/70 bg-teal-950/75 text-teal-200",
  },
  REGEN: {
    label: "재생",
    className: "border-emerald-400/70 bg-emerald-950/75 text-emerald-200",
  },
};

const SELF_BUFF_STATUSES: ReadonlySet<StatusEffectCode> = new Set([
  "SHIELD",
  "REGEN",
  "DOUBLE_STRIKE",
  "PIERCE",
  "CLEANSE",
]);

/** 라운드 로그에서 진영별 최대 3인 참전 무장명 추출 */
function extractSideGenerals(
  rounds: ReadonlyArray<BattleRoundLog>,
  side: "ATTACKER" | "DEFENDER",
  fallbacks: readonly [string, string, string]
): readonly [string, string, string] {
  const seen: string[] = [];
  for (const log of rounds) {
    if (log.actor !== side) continue;
    if (!log.generalName || seen.includes(log.generalName)) continue;
    seen.push(log.generalName);
    if (seen.length >= 3) break;
  }
  return [seen[0] ?? fallbacks[0], seen[1] ?? fallbacks[1], seen[2] ?? fallbacks[2]];
}

/** 현재 시점까지 무장별 누적 피해/치유 계산 (리플레이 중 실시간 딜량 카운트!) */
function computeRunningOutputByUnit(
  rounds: ReadonlyArray<BattleRoundLog>,
  currentIdx: number
): ReadonlyMap<string, { readonly damage: number; readonly healed: number }> {
  const map = new Map<string, { damage: number; healed: number }>();
  if (currentIdx < 0) return map;
  for (let i = 0; i <= currentIdx && i < rounds.length; i++) {
    const log = rounds[i];
    if (!log) continue;
    const key = `${log.actor}:${log.generalName}`;
    const prev = map.get(key) ?? { damage: 0, healed: 0 };
    prev.damage += Math.max(0, log.damage);
    prev.healed += Math.max(0, log.healed);
    map.set(key, prev);
  }
  return map;
}

/** 현재 스텝 시점에 양 진영에 활성화된 상태이상(최근 2라운드 지속) 산출 */
function computeActiveStatuses(
  rounds: ReadonlyArray<BattleRoundLog>,
  currentIdx: number
): {
  readonly attacker: StatusEffectCode[];
  readonly defender: StatusEffectCode[];
} {
  const atkSet = new Set<StatusEffectCode>();
  const defSet = new Set<StatusEffectCode>();
  if (currentIdx < 0 || rounds.length === 0) return { attacker: [], defender: [] };

  const currentRound = rounds[currentIdx]?.round ?? 1;
  for (let i = 0; i <= currentIdx; i++) {
    const log = rounds[i];
    if (!log?.statusApplied) continue;
    if (currentRound - log.round > 1) continue;
    const isBuff = SELF_BUFF_STATUSES.has(log.statusApplied);
    const targetSide = isBuff
      ? log.actor
      : log.actor === "ATTACKER"
        ? "DEFENDER"
        : "ATTACKER";
    if (targetSide === "ATTACKER") atkSet.add(log.statusApplied);
    else defSet.add(log.statusApplied);
  }
  return { attacker: Array.from(atkSet), defender: Array.from(defSet) };
}

interface BattleReplayStageProps {
  readonly report: BattleReportEntity;
  readonly telemetry?: BattleTelemetry | null;
  readonly rounds: ReadonlyArray<BattleRoundLog>;
  readonly generals?: ReadonlyArray<GeneralEntity>;
  readonly effectiveIdx: number;
  readonly activeStep: BattleRoundLog | null;
  readonly highlightStepIdx?: number;
  readonly isFinalStep: boolean;
  readonly playing: boolean;
  readonly speed: 1 | 2;
  readonly onTogglePlay: () => void;
  readonly onToggleSpeed: () => void;
  readonly onStepDelta: (delta: -1 | 1) => void;
  readonly onReset: () => void;
  readonly onJumpToStep: (idx: number) => void;
}

/** 3vs3 시네마틱 전투 리플레이 스테이지 (무장 초상화 · 누적 딜량 · 콤보 폭발 컷인 · 결정적 한 수 점프) */
export function BattleReplayStage({
  report,
  telemetry = null,
  rounds,
  generals = [],
  effectiveIdx,
  activeStep,
  highlightStepIdx = -1,
  isFinalStep,
  playing,
  speed,
  onTogglePlay,
  onToggleSpeed,
  onStepDelta,
  onReset,
  onJumpToStep,
}: BattleReplayStageProps) {
  const last = rounds[rounds.length - 1];
  const estStartAtk = (last?.attackerTroopsAfter ?? 0) + report.attackerLosses;
  const estStartDef = (last?.defenderTroopsAfter ?? 0) + report.defenderLosses;
  const maxAtk = Math.max(
    1,
    telemetry?.attacker.initialTroops ?? Math.max(100, estStartAtk, ...rounds.map((r) => r.attackerTroopsAfter))
  );
  const maxDef = Math.max(
    1,
    telemetry?.defender.initialTroops ?? Math.max(100, estStartDef, ...rounds.map((r) => r.defenderTroopsAfter))
  );

  const rawCurAtk = activeStep ? activeStep.attackerTroopsAfter : maxAtk;
  const rawCurDef = activeStep ? activeStep.defenderTroopsAfter : maxDef;
  const rawFinalAtkLoss = Math.max(0, maxAtk - (last?.attackerTroopsAfter ?? maxAtk));
  const rawFinalDefLoss = Math.max(0, maxDef - (last?.defenderTroopsAfter ?? maxDef));
  const stepRatio = rounds.length > 1 ? Math.max(0, Math.min(1, effectiveIdx / (rounds.length - 1))) : 1;

  const reconcileTroops = (
    maxTroops: number,
    rawCur: number,
    rawFinalLoss: number,
    actualFinalLoss: number
  ): number => {
    if (isFinalStep) return Math.max(0, maxTroops - actualFinalLoss);
    if (!activeStep) return maxTroops;
    const rawStepLoss = Math.max(0, maxTroops - rawCur);
    const scaledLoss =
      rawFinalLoss > 0
        ? Math.round((rawStepLoss / rawFinalLoss) * actualFinalLoss)
        : Math.round(stepRatio * actualFinalLoss);
    return Math.max(0, Math.min(maxTroops, maxTroops - scaledLoss));
  };

  const curAtk = reconcileTroops(maxAtk, rawCurAtk, rawFinalAtkLoss, report.attackerLosses);
  const curDef = reconcileTroops(maxDef, rawCurDef, rawFinalDefLoss, report.defenderLosses);
  const atkPct = Math.max(0, Math.min(100, Math.round((curAtk / maxAtk) * 100)));
  const defPct = Math.max(0, Math.min(100, Math.round((curDef / maxDef) * 100)));

  const { portraitByName, portraitByCode, telemetryPortraitByName } = useMemo(() => {
    const byName = new Map<string, string>();
    const byCode = new Map<string, string>();
    for (const g of generals) {
      const url = resolveGeneralPortraitUrl(g);
      if (url) {
        byName.set(g.name.trim(), url);
        byCode.set(g.code.toUpperCase(), url);
      }
    }
    const byTelemetryName = new Map<string, string>();
    if (telemetry?.units) {
      for (const u of telemetry.units) {
        const resolved =
          (u.portraitUrl?.trim() || null) ??
          byCode.get(u.code.toUpperCase()) ??
          byName.get(u.name.trim()) ??
          null;
        if (resolved) {
          byTelemetryName.set(u.name.trim(), resolved);
          const stripped = u.name.replace(/\s*\([^)]*\)\s*$/, "").trim();
          if (stripped) byTelemetryName.set(stripped, resolved);
        }
      }
    }
    return { portraitByName: byName, portraitByCode: byCode, telemetryPortraitByName: byTelemetryName };
  }, [generals, telemetry]);
  const lookupPortrait = (rawName: string): string | null => {
    const trimmed = rawName.trim();
    const stripped = trimmed.replace(/\s*\([^)]*\)\s*$/, "").trim();
    return (
      telemetryPortraitByName.get(trimmed) ??
      telemetryPortraitByName.get(stripped) ??
      portraitByName.get(trimmed) ??
      portraitByName.get(stripped) ??
      portraitByCode.get(trimmed.toUpperCase()) ??
      null
    );
  };

  const telemetryAtkNames = telemetry?.units
    .filter((u) => u.side === "ATTACKER")
    .map((u) => u.name)
    .slice(0, 3);
  const telemetryDefNames = telemetry?.units
    .filter((u) => u.side === "DEFENDER")
    .map((u) => u.name)
    .slice(0, 3);
  const fallbackAtk = extractSideGenerals(rounds, "ATTACKER", ["주장", "부장 1", "부장 2"]);
  const fallbackDef = extractSideGenerals(rounds, "DEFENDER", ["수비 선봉", "수비 중군", "수비 후위"]);
  const atkUnits: readonly [string, string, string] = [
    telemetryAtkNames?.[0] ?? fallbackAtk[0],
    telemetryAtkNames?.[1] ?? fallbackAtk[1],
    telemetryAtkNames?.[2] ?? fallbackAtk[2],
  ];
  const defUnits: readonly [string, string, string] = [
    telemetryDefNames?.[0] ?? fallbackDef[0],
    telemetryDefNames?.[1] ?? fallbackDef[1],
    telemetryDefNames?.[2] ?? fallbackDef[2],
  ];
  const runningStats = useMemo(
    () => computeRunningOutputByUnit(rounds, effectiveIdx),
    [rounds, effectiveIdx]
  );
  const activeStatuses = computeActiveStatuses(rounds, effectiveIdx);
  const woundedRecovered = calculateWoundedRecovery(report.attackerLosses);
  const isComboStep = Boolean(activeStep?.comboLabel || activeStep?.isKeyTacticCombo);
  const critThreshold = Math.max(140, Math.round(Math.max(maxAtk, maxDef) * 0.09));
  const isCritStep = Boolean(
    activeStep &&
      activeStep.damage > 0 &&
      (isComboStep ||
        activeStep.damage >= critThreshold ||
        (activeStep.skillTriggered && activeStep.damage >= Math.max(95, Math.round(critThreshold * 0.72))))
  );
  const attackerHit = Boolean(activeStep && activeStep.actor === "DEFENDER" && activeStep.damage > 0);
  const defenderHit = Boolean(activeStep && activeStep.actor === "ATTACKER" && activeStep.damage > 0);
  const statusTargetSide: "ATTACKER" | "DEFENDER" | null = activeStep?.statusApplied
    ? SELF_BUFF_STATUSES.has(activeStep.statusApplied)
      ? activeStep.actor
      : activeStep.actor === "ATTACKER"
        ? "DEFENDER"
        : "ATTACKER"
    : null;
  const activeCasterPortrait = activeStep ? lookupPortrait(activeStep.generalName) : null;

  const uniqueRounds = useMemo(() => {
    const firstIdxByRound = new Map<number, number>();
    rounds.forEach((log, idx) => {
      if (!firstIdxByRound.has(log.round)) firstIdxByRound.set(log.round, idx);
    });
    return Array.from(firstIdxByRound.entries()).sort((a, b) => a[0] - b[0]);
  }, [rounds]);
  const totalBattleRounds = useMemo(
    () => rounds.reduce((max, r) => (r.round > max ? r.round : max), 0),
    [rounds]
  );

  return (
    <div className="relative overflow-hidden rounded-[2px] border border-[#BDA06E]/50 bg-gradient-to-b from-[#1E2733] via-[#151C25] to-[#11161E] p-3.5">
      {/* 상단 회합 및 성채 공성 메타 바 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#435263]/55 pb-2">
        <div className="flex items-center gap-2">
          <span className="rounded-[2px] border border-[#DFC186]/65 bg-[#2A2418] px-2 py-0.5 font-mono text-[11px] font-bold text-[#F0D395]">
            {activeStep
              ? activeStep.round === 0
                ? "제0회합 (준비)"
                : `제${activeStep.round}회합 / 총 ${totalBattleRounds}회합`
              : `총 ${totalBattleRounds}회합 결산`}
          </span>
          {activeStep?.tacticCategory && (
            <span className="rounded-[2px] border border-[#536478] bg-[#1A2330] px-1.5 py-0.5 text-[10px] font-bold text-[#DCE6F0]">
              {activeStep.tacticCategory}
            </span>
          )}
          <span className="font-mono text-[11px] text-[#9EB0C4]">
            {rounds.length > 0 ? `${effectiveIdx + 1} / ${rounds.length}` : "결산"}
          </span>
          {isComboStep ? (
            <span className="inline-flex items-center gap-1 rounded-[2px] border border-orange-400/80 bg-orange-950/85 px-1.5 py-0.5 text-[10px] font-black text-orange-200">
              <Flame className="h-3 w-3 text-orange-300" />
              콤보 폭발
            </span>
          ) : isCritStep ? (
            <span className="inline-flex items-center gap-1 rounded-[2px] border border-amber-300/80 bg-amber-950/85 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
              <Zap className="h-3 w-3 text-amber-300" />
              치명타
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-2 text-[11px]">
          {report.siegeDamage > 0 && (
            <span className="rounded-[2px] border border-amber-400/50 bg-amber-950/60 px-2 py-0.5 font-mono font-bold text-amber-200">
              성벽 -{report.siegeDamage.toLocaleString()}
            </span>
          )}
          <span className="font-mono text-[#AEB9C6]">
            ({report.targetQ}, {report.targetR})
          </span>
        </div>
      </div>

      {/* 좌측 아군(골드) vs 중앙 충돌 존 vs 우측 적군(크림슨) */}
      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-11 sm:items-stretch">
        {/* 아군 패널 */}
        <div
          key={`atk-panel-${attackerHit ? effectiveIdx : "idle"}`}
          className={`relative overflow-hidden rounded-[2px] border bg-[#161E28]/90 p-2.5 transition sm:col-span-5 ${
            attackerHit ? "animate-battle-shake border-rose-400/90" : ""
          } ${
            activeStep?.actor === "ATTACKER"
              ? isComboStep
                ? "border-orange-300 shadow-[0_0_20px_rgba(251,146,60,0.42)]"
                : "border-[#F0D395] shadow-[0_0_16px_rgba(223,193,134,0.3)]"
              : !attackerHit
                ? "border-[#BDA06E]/45"
                : ""
          }`}
        >
          {attackerHit && (
            <div
              key={`atk-flash-${effectiveIdx}`}
              className={`animate-flash-burst pointer-events-none absolute inset-0 z-10 ${
                isCritStep ? "bg-rose-500/35" : "bg-rose-400/18"
              }`}
            />
          )}
          {statusTargetSide === "ATTACKER" && activeStep?.statusApplied && (
            <div
              key={`atk-status-pop-${effectiveIdx}`}
              className={`animate-crit-pop pointer-events-none absolute right-2 top-2 z-20 rounded-[2px] border px-1.5 py-0.5 text-[10px] font-black shadow-md ${STATUS_BADGE_STYLES[activeStep.statusApplied].className}`}
            >
              {activeStep.statusLabel ?? STATUS_BADGE_STYLES[activeStep.statusApplied].label}!
            </div>
          )}
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[#F0D395]">아군 주력</span>
            <span className="font-mono text-[11px] font-bold text-[#FFF7E2]">{atkPct}%</span>
          </div>
          <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-[1px] border border-[#BDA06E]/40 bg-[#0F141B]">
            <div
              className="h-full bg-gradient-to-r from-[#B8924C] via-[#DFC186] to-[#F3DCA8] transition-all duration-300"
              style={{ width: `${atkPct}%` }}
            />
          </div>
          <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-[#C8D3DF]">
            <span>{curAtk.toLocaleString()}명</span>
            <span className="text-[#9EB0C4]">/ {maxAtk.toLocaleString()}</span>
          </div>

          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {atkUnits.map((name, idx) => {
              const acting = activeStep?.actor === "ATTACKER" && activeStep.generalName === name;
              const portrait = lookupPortrait(name);
              const unitOut = runningStats.get(`ATTACKER:${name}`);
              return (
                <div
                  key={`atk-${idx}-${name}`}
                  className={`flex flex-col items-center rounded-[2px] border p-1.5 text-center transition ${
                    acting
                      ? "scale-[1.04] border-[#F0D395] bg-[#3A301C] text-[#FFF4D6] shadow-[0_0_14px_rgba(240,211,149,0.48)]"
                      : "border-[#435263]/70 bg-[#1B2430] text-[#B8C5D4]"
                  }`}
                  title={name}
                >
                  <div className="relative h-9 w-9 overflow-hidden rounded-full border border-[#DFC186]/65 bg-[#1B2430]">
                    {portrait ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={portrait}
                        alt={name}
                        loading="eager"
                        decoding="sync"
                        className="h-full w-full object-cover object-[50%_18%]"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#DFC186]/75">
                        <Swords className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                  <span title={name} className="mt-1 line-clamp-2 w-full break-keep text-[10px] font-bold leading-tight">{name}</span>
                  <span className="font-mono text-[9px] text-amber-200/90">
                    {unitOut && unitOut.damage > 0
                      ? `가함 ${unitOut.damage.toLocaleString()}`
                      : unitOut && unitOut.healed > 0
                        ? `치유 +${unitOut.healed.toLocaleString()}`
                        : "대기"}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-2 flex min-h-[20px] flex-wrap gap-1">
            {activeStatuses.attacker.map((code) => (
              <span
                key={`atk-st-${code}`}
                className={`rounded-[2px] border px-1.5 py-0.5 text-[9px] font-bold ${STATUS_BADGE_STYLES[code].className}`}
              >
                {STATUS_BADGE_STYLES[code].label}
              </span>
            ))}
          </div>
        </div>

        {/* 중앙 충돌 존 (대각선 참격 스윕 + 치명타 탄성 팝업 VFX) */}
        <div className="relative flex flex-row items-center justify-center gap-2 py-1 sm:col-span-1 sm:flex-col">
          {activeStep && activeStep.damage > 0 && (
            <div
              key={`slash-${effectiveIdx}`}
              className={`animate-slash-sweep pointer-events-none absolute h-1 w-14 rounded-full blur-[0.5px] ${
                isComboStep
                  ? "bg-gradient-to-r from-transparent via-orange-300 to-transparent shadow-[0_0_12px_#fb923c]"
                  : isCritStep
                    ? "bg-gradient-to-r from-transparent via-[#FEF08A] to-transparent shadow-[0_0_12px_#facc15]"
                    : "bg-gradient-to-r from-transparent via-rose-300/90 to-transparent"
              }`}
            />
          )}
          <div
            className={`relative z-10 flex h-9 w-9 items-center justify-center rounded-full border transition ${
              isComboStep
                ? "scale-110 border-orange-300 bg-gradient-to-br from-orange-600 to-red-900 text-amber-100 shadow-[0_0_20px_rgba(251,146,60,0.75)]"
                : isCritStep
                  ? "scale-105 border-amber-300 bg-gradient-to-br from-amber-600/90 to-amber-950 text-[#FEF08A] shadow-[0_0_16px_rgba(250,204,21,0.6)]"
                  : activeStep?.skillTriggered
                    ? "border-[#F0D395] bg-[#362C19] text-[#F0D395] shadow-[0_0_12px_rgba(240,211,149,0.45)]"
                    : "border-[#536478] bg-[#1B232D] text-[#DFC186]"
            }`}
          >
            {isComboStep ? (
              <Flame className="h-4 w-4 animate-pulse" />
            ) : isCritStep ? (
              <Zap className="h-4 w-4 animate-pulse" />
            ) : (
              <Swords className={`h-4 w-4 ${playing ? "animate-pulse" : ""}`} />
            )}
          </div>
          {activeStep && (
            <div key={`dmg-pop-${effectiveIdx}`} className="animate-crit-pop relative z-10 text-center font-mono">
              <div className="text-[10px] text-[#9EB0C4]">
                {activeStep.actor === "ATTACKER" ? "→" : "←"}
              </div>
              {activeStep.damage > 0 && (
                <div
                  className={`font-black leading-tight drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] ${
                    isComboStep
                      ? "text-[15px] text-orange-300"
                      : isCritStep
                        ? "text-[15px] text-[#FEF08A]"
                        : activeStep.skillTriggered
                          ? "text-sm text-[#F0D395]"
                          : "text-xs text-rose-300"
                  }`}
                >
                  {isCritStep ? "치명 " : ""}-{activeStep.damage.toLocaleString()}
                </div>
              )}
              {activeStep.healed > 0 && (
                <div className="text-[11px] font-black text-emerald-300 drop-shadow">
                  +{activeStep.healed.toLocaleString()}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 적군 패널 */}
        <div
          key={`def-panel-${defenderHit ? effectiveIdx : "idle"}`}
          className={`relative overflow-hidden rounded-[2px] border bg-[#1B161B]/90 p-2.5 transition sm:col-span-5 ${
            defenderHit ? "animate-battle-shake border-amber-300/90" : ""
          } ${
            activeStep?.actor === "DEFENDER"
              ? "border-rose-400 shadow-[0_0_16px_rgba(225,75,75,0.34)]"
              : !defenderHit
                ? "border-[#A3362C]/55"
                : ""
          }`}
        >
          {defenderHit && (
            <div
              key={`def-flash-${effectiveIdx}`}
              className={`animate-flash-burst pointer-events-none absolute inset-0 z-10 ${
                isComboStep
                  ? "bg-orange-400/35"
                  : isCritStep
                    ? "bg-amber-300/30"
                    : "bg-rose-400/18"
              }`}
            />
          )}
          {statusTargetSide === "DEFENDER" && activeStep?.statusApplied && (
            <div
              key={`def-status-pop-${effectiveIdx}`}
              className={`animate-crit-pop pointer-events-none absolute left-2 top-2 z-20 rounded-[2px] border px-1.5 py-0.5 text-[10px] font-black shadow-md ${STATUS_BADGE_STYLES[activeStep.statusApplied].className}`}
            >
              {activeStep.statusLabel ?? STATUS_BADGE_STYLES[activeStep.statusApplied].label}!
            </div>
          )}
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono text-[11px] font-bold text-rose-200">{defPct}%</span>
            <span className="font-bold text-rose-300">적군 · 수비대</span>
          </div>
          <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-[1px] border border-[#A3362C]/50 bg-[#0F141B]">
            <div
              className="ml-auto h-full bg-gradient-to-l from-[#9E2E26] via-[#C9443A] to-[#EB6B5E] transition-all duration-300"
              style={{ width: `${defPct}%` }}
            />
          </div>
          <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-[#D7C4C6]">
            <span>{curDef.toLocaleString()}명</span>
            <span className="text-[#9E8B8E]">/ {maxDef.toLocaleString()}</span>
          </div>

          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {defUnits.map((name, idx) => {
              const acting = activeStep?.actor === "DEFENDER" && activeStep.generalName === name;
              const portrait = lookupPortrait(name);
              const unitOut = runningStats.get(`DEFENDER:${name}`);
              return (
                <div
                  key={`def-${idx}-${name}`}
                  className={`flex flex-col items-center rounded-[2px] border p-1.5 text-center transition ${
                    acting
                      ? "scale-[1.04] border-rose-400 bg-rose-950/85 text-rose-100 shadow-[0_0_14px_rgba(244,63,94,0.42)]"
                      : "border-[#5C3A40]/70 bg-[#231A1F] text-[#C9B3B7]"
                  }`}
                  title={name}
                >
                  <div className="relative h-9 w-9 overflow-hidden rounded-full border border-rose-400/55 bg-[#191014]">
                    {portrait ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={portrait}
                        alt={name}
                        className="h-full w-full object-cover object-[50%_18%]"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-rose-300/75">
                        <Shield className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                  <span title={name} className="mt-1 line-clamp-2 w-full break-keep text-[10px] font-bold leading-tight">{name}</span>
                  <span className="font-mono text-[9px] text-rose-200/90">
                    {unitOut && unitOut.damage > 0
                      ? `가함 ${unitOut.damage.toLocaleString()}`
                      : unitOut && unitOut.healed > 0
                        ? `치유 +${unitOut.healed.toLocaleString()}`
                        : "대기"}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-2 flex min-h-[20px] flex-wrap justify-end gap-1">
            {activeStatuses.defender.map((code) => (
              <span
                key={`def-st-${code}`}
                className={`rounded-[2px] border px-1.5 py-0.5 text-[9px] font-bold ${STATUS_BADGE_STYLES[code].className}`}
              >
                {STATUS_BADGE_STYLES[code].label}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* 《삼국지: 천하결전》식 무장 초상화 전법 발동 시네마틱 컷인 배너 */}
      {activeStep?.skillTriggered && (
        <div
          key={`${report.id}-cutin-${effectiveIdx}`}
          className={`animate-cutin-slide relative mt-2.5 flex flex-wrap items-center justify-between gap-2 overflow-hidden rounded-[3px] border px-3 py-2 text-xs font-bold shadow-[0_6px_24px_rgba(0,0,0,0.65)] ${
            isComboStep
              ? "border-orange-300/95 bg-gradient-to-r from-[#2D0D08] via-[#7C250F] to-[#2D0D08] text-amber-100"
              : isCritStep
                ? "border-[#FACC15]/90 bg-gradient-to-r from-[#281D0B] via-[#5C4315] to-[#281D0B] text-[#FFF7D6]"
                : "border-[#E8CFA0]/80 bg-gradient-to-r from-[#1E1910] via-[#41331A] to-[#1E1910] text-[#FFF2CF]"
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full border-2 border-[#F0D395] bg-[#141820] shadow-[0_0_12px_rgba(240,211,149,0.55)]">
              {activeCasterPortrait ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={activeCasterPortrait}
                  alt={activeStep.generalName}
                  className="h-full w-full object-cover object-[50%_15%]"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[#F0D395]">
                  {isComboStep ? <Flame className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
                </div>
              )}
            </div>
            <div className="flex flex-col">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold text-[#DFC186]">{activeStep.generalName}</span>
                {activeStep.comboLabel && (
                  <span className="rounded-[2px] border border-orange-300/80 bg-orange-950/80 px-1.5 py-px text-[9.5px] font-black text-orange-200">
                    ★ {activeStep.comboLabel}
                  </span>
                )}
              </div>
              <span className="font-serif text-sm font-black tracking-wide text-white drop-shadow">
                {activeStep.skillTriggered}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {activeStep.damage > 0 && (
              <span
                className={`rounded-[2px] border px-2 py-0.5 font-mono text-xs font-black ${
                  isCritStep
                    ? "border-amber-300/80 bg-black/55 text-[#FEF08A]"
                    : "border-[#DFC186]/45 bg-black/45 text-[#F7D78C]"
                }`}
              >
                {isCritStep ? "⚡ 치명 " : ""}-{activeStep.damage.toLocaleString()}
              </span>
            )}
            {activeStep.healed > 0 && (
              <span className="rounded-[2px] border border-emerald-400/60 bg-emerald-950/80 px-2 py-0.5 font-mono text-xs font-black text-emerald-300">
                +{activeStep.healed.toLocaleString()}
              </span>
            )}
            {activeStep.statusApplied && (
              <span
                className={`rounded-[2px] border px-2 py-0.5 text-[10px] font-black ${STATUS_BADGE_STYLES[activeStep.statusApplied].className}`}
              >
                {activeStep.statusLabel ?? STATUS_BADGE_STYLES[activeStep.statusApplied].label}
              </span>
            )}
          </div>
        </div>
      )}

      {/* 전투 종료 시 부상병 50% 의관 회수 안내 */}
      {isFinalStep && report.attackerLosses > 0 && (
        <div className="mt-2.5 flex items-center gap-2 rounded-[2px] border border-emerald-400/45 bg-emerald-950/40 px-3 py-2 text-[11px] text-emerald-100">
          <HeartPulse className="h-4 w-4 shrink-0 text-emerald-300" />
          <span>
            의관 야전 회수: 손실 {report.attackerLosses.toLocaleString()}명 중{" "}
            <strong className="text-emerald-300">50% ({woundedRecovered.toLocaleString()}명)</strong>
            이 부상병으로 회수되었습니다. 주성 [의관]에서 식량으로 즉시 치료할 수 있습니다.
          </span>
        </div>
      )}

      {/* 재생 컨트롤 바 + 결정적 한 수 점프 + 라운드 타임라인 도트 */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#435263]/55 pt-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={rounds.length === 0}
            onClick={onTogglePlay}
            className="tactics-btn-gold flex items-center gap-1 rounded-[2px] px-3 py-1.5 text-xs font-bold disabled:opacity-40"
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing ? "정지" : "자동재생"}
          </button>
          <button
            type="button"
            onClick={onToggleSpeed}
            className="rounded-[2px] border border-[#BDA06E]/55 bg-[#1B232D] px-2.5 py-1.5 font-mono text-xs font-bold text-[#F0D395] hover:border-[#E8CFA0]"
          >
            {speed}x 배속
          </button>
          {highlightStepIdx >= 0 && rounds[highlightStepIdx] && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playSwordClash();
                onJumpToStep(highlightStepIdx);
              }}
              className="flex items-center gap-1 rounded-[2px] border border-orange-400/65 bg-orange-950/70 px-2.5 py-1.5 text-[11px] font-bold text-orange-200 hover:bg-orange-900/75"
              title="전투 중 가장 결정적이었던 전법/콤보 턴으로 즉시 이동"
            >
              <Zap className="h-3.5 w-3.5 text-amber-300" />
              결정적 한 수 ({rounds[highlightStepIdx]!.round === 0 ? "준비" : `${rounds[highlightStepIdx]!.round}회합`})
            </button>
          )}
          <button
            type="button"
            disabled={rounds.length === 0 || effectiveIdx <= 0}
            onClick={() => onStepDelta(-1)}
            className="flex items-center gap-0.5 rounded-[2px] border border-[#4E5E70] bg-[#182029] px-2 py-1.5 text-[11px] font-semibold text-[#D4DEE9] hover:border-[#BDA06E] disabled:opacity-35"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            이전
          </button>
          <button
            type="button"
            disabled={rounds.length === 0 || effectiveIdx >= rounds.length - 1}
            onClick={() => onStepDelta(1)}
            className="flex items-center gap-0.5 rounded-[2px] border border-[#4E5E70] bg-[#182029] px-2 py-1.5 text-[11px] font-semibold text-[#D4DEE9] hover:border-[#BDA06E] disabled:opacity-35"
          >
            다음
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={rounds.length === 0}
            onClick={onReset}
            title="처음 라운드로"
            className="rounded-[2px] border border-[#4E5E70] bg-[#182029] p-1.5 text-[#AEB9C6] hover:border-[#BDA06E] hover:text-white disabled:opacity-35"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {uniqueRounds.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            {uniqueRounds.map(([roundNum, firstIdx]) => {
              const isCurRound = activeStep?.round === roundNum;
              return (
                <button
                  key={`stage-round-jump-${roundNum}`}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onJumpToStep(firstIdx);
                  }}
                  className={`rounded-[2px] border px-1.5 py-0.5 font-mono text-[10px] font-bold transition ${
                    isCurRound
                      ? "border-[#F0D395] bg-[#3C2F16] text-[#FFF4D6] shadow-[0_0_8px_rgba(240,211,149,0.5)]"
                      : roundNum === 0
                        ? "border-sky-400/50 bg-sky-950/60 text-sky-200 hover:border-sky-300"
                        : "border-[#465668] bg-[#182029] text-[#A8B7C7] hover:border-[#BDA06E] hover:text-white"
                  }`}
                >
                  {roundNum === 0 ? "준비" : `${roundNum}회합`}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
