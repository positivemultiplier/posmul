"use client";

import { useMemo, useState } from "react";
import { CheckSquare, Flame, Square, Zap } from "lucide-react";
import type {
  BattleLogTacticCategory,
  BattleRoundLog,
  GeneralEntity,
} from "@/domain/entities/game-models";
import { extractBestTurnHighlight } from "@/domain/services/battle-report-inbox-policy";
import { resolveGeneralPortraitUrl } from "../assets/portrait-resolver";
import { soundEngine } from "../assets/sound-engine";
import { STATUS_BADGE_STYLES } from "./BattleReplayStage";

interface BattleTwoColumnLogTabProps {
  readonly rounds: ReadonlyArray<BattleRoundLog>;
  readonly generals?: ReadonlyArray<GeneralEntity>;
  readonly highlightStepIdx?: number;
  readonly onSelectStep?: (idx: number) => void;
}

const CAT_CHIP: Record<BattleLogTacticCategory, string> = {
  시너지: "border-[#F0D395]/75 bg-[#362912] text-[#FFF2CF]",
  패시브: "border-sky-400/70 bg-sky-950/80 text-sky-200",
  지휘: "border-amber-400/75 bg-amber-950/80 text-amber-200",
  고유: "border-orange-400/80 bg-orange-950/85 text-orange-200",
  액티브: "border-yellow-400/70 bg-yellow-950/80 text-yellow-200",
  평타: "border-slate-500/70 bg-slate-800/80 text-slate-200",
  추격: "border-rose-400/80 bg-rose-950/85 text-rose-200",
  지속: "border-purple-400/70 bg-purple-950/80 text-purple-200",
};

/**
 * 정통 AAA 삼국지 SLG [전황] 탭 3 — [정보]
 * - 좌측 세로 타임라인 레일(포진 · 1~8회합 · 베스트 점프)
 * - 본문 좌(아군 파랑) vs 우(적군 빨강) 2컬럼 시간순 대칭 전보 + [모두 접기]
 */
export function BattleTwoColumnLogTab({
  rounds,
  generals = [],
  highlightStepIdx = -1,
  onSelectStep,
}: BattleTwoColumnLogTabProps) {
  const [selectedRound, setSelectedRound] = useState<number | "ALL">("ALL");
  const [collapsed, setCollapsed] = useState<boolean>(false);
  const [onlySkills, setOnlySkills] = useState<boolean>(false);

  const availableRounds = useMemo(() => {
    const s = new Set<number>();
    for (const r of rounds) s.add(r.round);
    return Array.from(s).sort((a, b) => a - b);
  }, [rounds]);

  const bestTurn = useMemo(
    () => extractBestTurnHighlight(rounds, highlightStepIdx),
    [rounds, highlightStepIdx]
  );

  const bestTurnPortraitUrl = useMemo(() => {
    if (!bestTurn) return null;
    const matched = generals.find((g) => g.name === bestTurn.generalName);
    return matched ? resolveGeneralPortraitUrl(matched) : null;
  }, [bestTurn, generals]);

  const highlightRound = useMemo(() => {
    if (bestTurn) return bestTurn.round;
    if (highlightStepIdx >= 0 && rounds[highlightStepIdx]) {
      return rounds[highlightStepIdx]!.round;
    }
    return availableRounds.find((r) => r >= 1) ?? 0;
  }, [bestTurn, highlightStepIdx, rounds, availableRounds]);

  const grouped = useMemo(() => {
    const map = new Map<number, Array<{ readonly log: BattleRoundLog; readonly idx: number }>>();
    rounds.forEach((log, idx) => {
      if (selectedRound !== "ALL" && log.round !== selectedRound) return;
      if (onlySkills && !log.skillTriggered && !log.comboLabel && log.round !== 0) return;
      const arr = map.get(log.round) ?? [];
      arr.push({ log, idx });
      map.set(log.round, arr);
    });
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [rounds, selectedRound, onlySkills]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-h-[340px] overflow-hidden rounded-[2px] border border-[#435263]/80 bg-[#121720]">
        {/* 좌측 세로 타임라인 레일 (포진 / 1 / 2 / ... / 베스트>>) */}
        <div className="flex w-20 shrink-0 flex-col border-r border-[#344253] bg-[#161E29] py-2">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setSelectedRound("ALL");
            }}
            className={`px-2 py-1.5 text-center text-[10.5px] font-bold transition ${
              selectedRound === "ALL"
                ? "bg-[#DFC186]/25 text-[#FFF3D1] border-l-2 border-[#F0D395]"
                : "text-[#9EB0C4] hover:text-white"
            }`}
          >
            전체
          </button>

          {availableRounds.map((r) => {
            const active = selectedRound === r;
            return (
              <button
                key={`rail-${r}`}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setSelectedRound(r);
                }}
                className={`px-2 py-1.5 text-center font-mono text-[11px] font-bold transition ${
                  active
                    ? "bg-gradient-to-r from-[#524327] to-[#2A2418] text-[#FFF3D1] border-l-2 border-[#F0D395]"
                    : "text-[#AEB9C6] hover:bg-[#1E2836] hover:text-white"
                }`}
              >
                {r === 0 ? "포진" : `${r}`}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setSelectedRound(highlightRound);
              if (highlightStepIdx >= 0) onSelectStep?.(highlightStepIdx);
            }}
            className="mt-2 mx-1 flex items-center justify-center gap-0.5 rounded-[2px] border border-amber-400/70 bg-gradient-to-r from-[#4A3818] to-[#2B200E] px-1 py-1 text-[9.5px] font-black text-[#FFF2CF] hover:brightness-110"
            title="가장 치열했던 베스트 회합으로 즉시 이동"
          >
            <Zap className="h-2.5 w-2.5 text-amber-300" />
            베스트
          </button>
        </div>

        {/* 우측 좌(아군) vs 우(적군) 2컬럼 본문 */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* 주요 전투 턴 컷인 배너 (레퍼런스 MOD-04) */}
          {bestTurn && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setSelectedRound(bestTurn.round);
                setCollapsed(false);
                onSelectStep?.(bestTurn.stepIdx);
              }}
              className={`flex items-center justify-between gap-2.5 border-b border-[#BDA06E]/45 px-3 py-2 text-left transition hover:brightness-110 ${
                bestTurn.actor === "ATTACKER"
                  ? "bg-gradient-to-r from-[#1A2C44] via-[#272219] to-[#171E28]"
                  : "bg-gradient-to-r from-[#381B22] via-[#272219] to-[#171E28]"
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#F0D395]/80 bg-[#0F141B] text-xs font-black text-[#FFF2CF]">
                  {bestTurnPortraitUrl ? (
                    <img
                      src={bestTurnPortraitUrl}
                      alt={bestTurn.generalName}
                      className="h-full w-full object-cover object-top"
                    />
                  ) : (
                    bestTurn.generalName.slice(0, 1)
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-0.5 rounded-[2px] border border-amber-400/75 bg-amber-950/85 px-1.5 py-0.2 text-[9.5px] font-black text-amber-200">
                      <Zap className="h-2.5 w-2.5 text-amber-300" />
                      주요 전투 턴 · {bestTurn.round === 0 ? "포진" : `제${bestTurn.round}회합`}
                    </span>
                    <span className="text-[11px] font-black text-[#FFF3D1]">
                      [{bestTurn.generalName}] {bestTurn.skillName}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[10px] text-[#CBD7E6]">
                    {bestTurn.note}
                  </p>
                </div>
              </div>
              <div className="shrink-0 text-right font-mono">
                {bestTurn.damage > 0 ? (
                  <div className="rounded border border-rose-400/60 bg-rose-950/75 px-2 py-0.5 text-[10.5px] font-black text-rose-200">
                    막대한 피해 {bestTurn.damage.toLocaleString()}
                  </div>
                ) : bestTurn.healed > 0 ? (
                  <div className="rounded border border-emerald-400/60 bg-emerald-950/75 px-2 py-0.5 text-[10.5px] font-black text-emerald-200">
                    전황 치유 +{bestTurn.healed.toLocaleString()}
                  </div>
                ) : null}
              </div>
            </button>
          )}

          {/* 고정 2컬럼 아군/적군 헤더 */}
          <div className="grid grid-cols-2 border-b border-[#344253] text-center text-xs font-black">
            <div className="bg-gradient-to-r from-[#1A3352] to-[#1A2636] py-1.5 text-sky-300">
              아군
            </div>
            <div className="border-l border-[#344253] bg-gradient-to-r from-[#2D1A20] to-[#4A1F26] py-1.5 text-rose-300">
              적군
            </div>
          </div>

          {/* 회합별 시간순 2컬럼 대칭 리스트 */}
          <div className="max-h-[370px] flex-1 space-y-2 overflow-y-auto p-2.5">
            {grouped.map(([roundNum, items]) => {
              const lastLog = items[items.length - 1]?.log;
              return (
                <div key={`col-round-${roundNum}`} className="space-y-1.5">
                  {/* 회합 디바이더 */}
                  <div className="flex items-center justify-center gap-2 py-0.5 text-[11px] font-black text-[#DFC186]">
                    <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#BDA06E]/45" />
                    <span>
                      ◆ {roundNum === 0 ? "포진 (준비 회합)" : `제${roundNum}회합`} ◆
                    </span>
                    {lastLog && roundNum >= 1 && (
                      <span className="font-mono text-[9.5px] font-semibold text-[#9EB0C4]">
                        ({lastLog.attackerTroopsAfter.toLocaleString()} vs{" "}
                        {lastLog.defenderTroopsAfter.toLocaleString()})
                      </span>
                    )}
                    <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#BDA06E]/45" />
                  </div>

                  {!collapsed && (
                    <div className="space-y-1">
                      {items.map(({ log, idx }) => {
                        const isAtk = log.actor === "ATTACKER";
                        const cat: BattleLogTacticCategory =
                          log.tacticCategory ?? (log.round === 0 ? "지휘" : log.skillTriggered ? "액티브" : "평타");
                        const card = (
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              onSelectStep?.(idx);
                            }}
                            className={`w-full rounded-[2px] border px-2 py-1.5 text-left text-[10.5px] transition ${
                              isAtk
                                ? "border-sky-400/35 bg-[#172332]/90 text-[#DCE7F3] hover:border-sky-300/70"
                                : "border-rose-400/35 bg-[#26181D]/90 text-[#EFE0E3] hover:border-rose-300/70"
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1">
                              <div className="flex flex-wrap items-center gap-1">
                                <span
                                  className={`rounded-[2px] border px-1 py-0.2 text-[9px] font-bold ${CAT_CHIP[cat]}`}
                                >
                                  {cat}
                                </span>
                                <span
                                  className={`font-bold ${isAtk ? "text-[#F0D395]" : "text-rose-200"}`}
                                >
                                  [{log.generalName}]
                                </span>
                                {log.skillTriggered && (
                                  <span className="font-semibold text-amber-200">
                                    {log.skillTriggered}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1 font-mono text-[10px]">
                                {log.damage > 0 && (
                                  <span className="font-bold text-rose-300">
                                    -{log.damage.toLocaleString()}
                                  </span>
                                )}
                                {log.healed > 0 && (
                                  <span className="font-bold text-emerald-300">
                                    +{log.healed.toLocaleString()}
                                  </span>
                                )}
                              </div>
                            </div>

                            <p className="mt-0.5 text-[10px] leading-snug text-[#B9C7D6]">
                              {log.note}
                            </p>

                            {(log.statusApplied || log.comboLabel) && (
                              <div className="mt-1 flex flex-wrap items-center gap-1">
                                {log.statusApplied && (
                                  <span
                                    className={`rounded-[2px] border px-1 py-0.2 text-[8.5px] font-bold ${STATUS_BADGE_STYLES[log.statusApplied].className}`}
                                  >
                                    {log.statusLabel ?? STATUS_BADGE_STYLES[log.statusApplied].label}
                                  </span>
                                )}
                                {log.comboLabel && (
                                  <span className="inline-flex items-center gap-0.5 rounded-[2px] border border-orange-400/70 bg-orange-950/85 px-1.5 py-0.2 text-[8.5px] font-black text-orange-200">
                                    <Flame className="h-2.5 w-2.5 text-orange-300" />
                                    {log.comboLabel}
                                  </span>
                                )}
                              </div>
                            )}
                          </button>
                        );

                        return (
                          <div
                            key={`row-${roundNum}-${idx}`}
                            className="grid grid-cols-2 items-start gap-2"
                          >
                            <div>{isAtk ? card : null}</div>
                            <div>{!isAtk ? card : null}</div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* 하단 컨트롤 바 (전법만 보기 · 모두 접기) */}
          <div className="flex items-center justify-end gap-3 border-t border-[#344253] bg-[#161E29] px-3 py-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setOnlySkills((v) => !v);
              }}
              className="flex items-center gap-1 font-semibold text-[#C4D0DC] hover:text-white"
            >
              {onlySkills ? (
                <CheckSquare className="h-3.5 w-3.5 text-[#F0D395]" />
              ) : (
                <Square className="h-3.5 w-3.5 text-[#708295]" />
              )}
              전법·콤보만 보기
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setCollapsed((v) => !v);
              }}
              className="flex items-center gap-1 font-semibold text-[#C4D0DC] hover:text-white"
            >
              {collapsed ? (
                <CheckSquare className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Square className="h-3.5 w-3.5 text-[#708295]" />
              )}
              모두 접기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
