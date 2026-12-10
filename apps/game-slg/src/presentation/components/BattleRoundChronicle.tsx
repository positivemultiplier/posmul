"use client";

import { useMemo, useState } from "react";
import { Flame, ScrollText, Shield, Sparkles, Swords } from "lucide-react";
import type {
  BattleLogTacticCategory,
  BattleRoundLog,
} from "@/domain/entities/game-models";
import { soundEngine } from "../assets/sound-engine";
import { STATUS_BADGE_STYLES } from "./BattleReplayStage";

interface BattleRoundChronicleProps {
  readonly rounds: ReadonlyArray<BattleRoundLog>;
  readonly activeStepIdx?: number;
  readonly onSelectStep?: (idx: number) => void;
  readonly maxHeightClass?: string;
}

const CATEGORY_BADGE: Record<BattleLogTacticCategory, string> = {
  시너지: "border-[#F0D395]/75 bg-[#362912] text-[#FFF2CF]",
  패시브: "border-sky-400/70 bg-sky-950/80 text-sky-200",
  지휘: "border-amber-400/75 bg-amber-950/80 text-amber-200",
  고유: "border-orange-400/80 bg-orange-950/85 text-orange-200",
  액티브: "border-yellow-400/70 bg-yellow-950/80 text-yellow-200",
  평타: "border-slate-500/70 bg-slate-800/80 text-slate-200",
  추격: "border-rose-400/80 bg-rose-950/85 text-rose-200",
  지속: "border-purple-400/70 bg-purple-950/80 text-purple-200",
};

function inferCategory(log: BattleRoundLog): BattleLogTacticCategory {
  if (log.tacticCategory) return log.tacticCategory;
  if (log.round === 0) return "지휘";
  if (log.skillTriggered) return "액티브";
  return "평타";
}

export function formatRoundLabel(round: number): string {
  return round === 0 ? "제0회합 (준비)" : `제${round}회합`;
}

/**
 * 정통 삼국지 SLG 제0회합(준비) ~ 제8회합 상세 전투 전보 뷰어
 * - 회합별 그룹화 + [시너지/패시브/지휘/고유/액티브/평타/추격/지속] 전법 유형 배지
 * - 회합 퀵 필터 + [전법·콤보만] 필터 + 클릭 시 상단 리플레이 즉시 동기화
 */
export function BattleRoundChronicle({
  rounds,
  activeStepIdx = -1,
  onSelectStep,
  maxHeightClass = "max-h-72",
}: BattleRoundChronicleProps) {
  const [selectedRound, setSelectedRound] = useState<number | "ALL">("ALL");
  const [onlySkills, setOnlySkills] = useState<boolean>(false);

  const availableRounds = useMemo(() => {
    const set = new Set<number>();
    for (const r of rounds) set.add(r.round);
    return Array.from(set).sort((a, b) => a - b);
  }, [rounds]);

  const grouped = useMemo(() => {
    const map = new Map<number, Array<{ readonly log: BattleRoundLog; readonly idx: number }>>();
    rounds.forEach((log, idx) => {
      if (selectedRound !== "ALL" && log.round !== selectedRound) return;
      if (onlySkills && !log.skillTriggered && !log.comboLabel && !log.statusApplied && log.round !== 0) {
        return;
      }
      const list = map.get(log.round) ?? [];
      list.push({ log, idx });
      map.set(log.round, list);
    });
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [rounds, selectedRound, onlySkills]);

  if (rounds.length === 0) {
    return (
      <div className="rounded-[2px] border border-[#435263]/60 bg-[#131922] p-3 text-center text-xs text-[#9EB0C4]">
        기록된 회합 전투 로그가 없습니다.
      </div>
    );
  }

  const maxRoundNumber = availableRounds[availableRounds.length - 1] ?? 0;

  return (
    <div className="rounded-[2px] border border-[#BDA06E]/50 bg-[#121821] p-2.5">
      {/* 상단 회합 필터 바 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#344253] pb-2">
        <div className="flex items-center gap-1.5">
          <ScrollText className="h-3.5 w-3.5 text-[#F0D395]" />
          <span className="text-xs font-black text-[#FFF3D1]">
            정통 회합 전투 기록 (총 {maxRoundNumber}회합 교전 · {rounds.length}건)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setOnlySkills(false);
            }}
            className={`rounded-[2px] border px-2 py-0.5 text-[10px] font-bold ${
              !onlySkills
                ? "border-[#DFC186] bg-[#2D2415] text-[#FFF2CF]"
                : "border-[#3B4A5B] bg-[#18202B] text-[#9EB0C4]"
            }`}
          >
            전체 행동
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setOnlySkills(true);
            }}
            className={`rounded-[2px] border px-2 py-0.5 text-[10px] font-bold ${
              onlySkills
                ? "border-orange-400/80 bg-orange-950/75 text-orange-200"
                : "border-[#3B4A5B] bg-[#18202B] text-[#9EB0C4]"
            }`}
          >
            전법·콤보만
          </button>
        </div>
      </div>

      {/* 회합 퀵 점프 탭 ([전체] [준비] [1회합] ... [8회합]) */}
      <div className="mt-2 flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setSelectedRound("ALL");
          }}
          className={`rounded-[2px] border px-2 py-0.5 text-[10px] font-bold transition ${
            selectedRound === "ALL"
              ? "border-[#F0D395] bg-[#362B16] text-[#FFF3D1]"
              : "border-[#3C4B5C] bg-[#171E27] text-[#A8B6C6] hover:border-[#BDA06E]"
          }`}
        >
          전체 회합
        </button>
        {availableRounds.map((r) => (
          <button
            key={`round-tab-${r}`}
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setSelectedRound(r);
            }}
            className={`rounded-[2px] border px-2 py-0.5 font-mono text-[10px] font-bold transition ${
              selectedRound === r
                ? r === 0
                  ? "border-sky-300 bg-sky-950/85 text-sky-100"
                  : "border-[#F0D395] bg-[#362B16] text-[#FFF3D1]"
                : "border-[#3C4B5C] bg-[#171E27] text-[#A8B6C6] hover:border-[#BDA06E]"
            }`}
          >
            {r === 0 ? "준비(0)" : `${r}회합`}
          </button>
        ))}
      </div>

      {/* 회합별 상세 타임라인 */}
      <div className={`mt-2 space-y-2.5 overflow-y-auto pr-1 ${maxHeightClass}`}>
        {grouped.map(([roundNum, items]) => {
          const lastItem = items[items.length - 1]?.log;
          return (
            <div
              key={`round-group-${roundNum}`}
              className="overflow-hidden rounded-[2px] border border-[#3B4A5B]/75 bg-[#161D27]"
            >
              {/* 회합 헤더 바 */}
              <div
                className={`flex flex-wrap items-center justify-between gap-2 border-b px-2.5 py-1.5 text-[11px] font-black ${
                  roundNum === 0
                    ? "border-sky-400/35 bg-gradient-to-r from-sky-950/70 to-[#1A2330] text-sky-200"
                    : "border-[#BDA06E]/35 bg-gradient-to-r from-[#2D2415] to-[#1A222D] text-[#F0D395]"
                }`}
              >
                <span className="flex items-center gap-1.5">
                  {roundNum === 0 ? (
                    <Sparkles className="h-3.5 w-3.5 text-sky-300" />
                  ) : (
                    <Swords className="h-3.5 w-3.5 text-[#F0D395]" />
                  )}
                  {roundNum === 0
                    ? "제0회합 · 준비 회합 (진형 · 시너지 · 패시브 · 지휘 전개)"
                    : `제${roundNum}회합`}
                </span>
                {lastItem && (
                  <span className="font-mono text-[10px] font-semibold text-[#C4D0DC]">
                    아군 {lastItem.attackerTroopsAfter.toLocaleString()}명 vs 적군{" "}
                    {lastItem.defenderTroopsAfter.toLocaleString()}명
                  </span>
                )}
              </div>

              {/* 해당 회합 행동 리스트 */}
              <div className="divide-y divide-[#283340]/75">
                {items.map(({ log, idx }) => {
                  const isCur = idx === activeStepIdx;
                  const cat = inferCategory(log);
                  const isAtk = log.actor === "ATTACKER";
                  const isCombo = Boolean(log.comboLabel || log.isKeyTacticCombo);

                  return (
                    <button
                      key={`chron-${roundNum}-${idx}`}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onSelectStep?.(idx);
                      }}
                      className={`flex w-full flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 text-left text-[10.5px] transition ${
                        isCur
                          ? "bg-[#302818] text-[#FFF6DE]"
                          : isCombo
                            ? "bg-[#231915]/80 text-[#F2DFC6] hover:bg-[#2E2119]"
                            : "bg-transparent text-[#CBD6E2] hover:bg-[#1E2733]"
                      }`}
                    >
                      <div className="flex flex-1 flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-[2px] px-1 py-0.2 text-[9px] font-black ${
                            isAtk
                              ? "bg-[#DFC186]/20 text-[#F0D395]"
                              : "bg-rose-950/90 text-rose-300"
                          }`}
                        >
                          {isAtk ? "아군" : "적군"}
                        </span>
                        <span
                          className={`rounded-[2px] border px-1.5 py-0.2 text-[9px] font-bold ${CATEGORY_BADGE[cat]}`}
                        >
                          {cat}
                        </span>
                        <span className="leading-snug">{log.note}</span>
                        {log.statusApplied && (
                          <span
                            className={`rounded-[2px] border px-1 py-0.2 text-[9px] font-bold ${STATUS_BADGE_STYLES[log.statusApplied].className}`}
                          >
                            {log.statusLabel ?? STATUS_BADGE_STYLES[log.statusApplied].label}
                          </span>
                        )}
                        {log.comboLabel && (
                          <span className="inline-flex items-center gap-0.5 rounded-[2px] border border-orange-400/75 bg-orange-950/85 px-1.5 py-0.2 text-[9px] font-black text-orange-200">
                            <Flame className="h-2.5 w-2.5 text-orange-300" />
                            {log.comboLabel}
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5 font-mono text-[10px]">
                        {log.damage > 0 && (
                          <span className="font-bold text-rose-300">-{log.damage.toLocaleString()}</span>
                        )}
                        {log.healed > 0 && (
                          <span className="font-bold text-emerald-300">
                            +{log.healed.toLocaleString()}
                          </span>
                        )}
                        {log.damage === 0 && log.healed === 0 && (
                          <span className="text-[#7F91A4]">
                            <Shield className="inline h-2.5 w-2.5" />
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
