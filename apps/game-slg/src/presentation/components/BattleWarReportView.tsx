"use client";

import { useEffect, useMemo, useState } from "react";
import { MapPin, PlayCircle, Star } from "lucide-react";
import type { BattleReportEntity, GeneralEntity } from "@/domain/entities/game-models";
import { analyzeBattleReport } from "@/domain/services/battle-analytics.service";
import { resolveBattleTelemetry } from "@/domain/services/battle-telemetry-fallback";
import { soundEngine } from "../assets/sound-engine";
import { BattleChartsTab } from "./BattleChartsTab";
import { BattleReplayStage } from "./BattleReplayStage";
import { BattleReplayTheaterModal } from "./battle-lab/replay/BattleReplayTheaterModal";
import { BattleResultOverviewTab } from "./BattleResultOverviewTab";
import { BattleStatisticsMatrixTab } from "./BattleStatisticsMatrixTab";
import { BattleTwoColumnLogTab } from "./BattleTwoColumnLogTab";

export type WarReportTab = "RESULT" | "STATS" | "INFO" | "CHARTS" | "REPLAY";

interface BattleWarReportViewProps {
  readonly report: BattleReportEntity;
  readonly generals: ReadonlyArray<GeneralEntity>;
  readonly cityBountyTitle?: string | null;
  readonly defaultTab?: WarReportTab;
  readonly isStarred?: boolean;
  readonly onToggleStar?: () => void;
  readonly onJumpToCoord?: (q: number, r: number) => void;
}

const TABS: ReadonlyArray<{ readonly id: Exclude<WarReportTab, "REPLAY">; readonly label: string }> = [
  { id: "RESULT", label: "전투 결과" },
  { id: "STATS", label: "통계" },
  { id: "INFO", label: "정보" },
  { id: "CHARTS", label: "도표" },
];

/**
 * MOD-04: 《삼국지: 천하결전》 정통 [전황] 4탭 통합 뷰어
 * - 하단 고정 4탭 바: [전투 결과] | [통계] | [정보] | [도표] + 우측 [다시 보기] [좌표(확인 팝업)] [★ 즐겨찾기]
 */
export function BattleWarReportView({
  report,
  generals,
  cityBountyTitle = null,
  defaultTab = "RESULT",
  isStarred = false,
  onToggleStar,
  onJumpToCoord,
}: BattleWarReportViewProps) {
  const [tab, setTab] = useState<WarReportTab>(defaultTab);
  const [v3TheaterOpen, setV3TheaterOpen] = useState<boolean>(false);
  const [coordConfirmOpen, setCoordConfirmOpen] = useState<boolean>(false);
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<1 | 2>(2);

  const telemetry = useMemo(
    () => resolveBattleTelemetry(report, generals),
    [report, generals]
  );
  const analytics = useMemo(() => analyzeBattleReport(report), [report]);
  const rounds = report.rounds ?? [];

  const effectiveIdx = useMemo(() => {
    if (rounds.length === 0) return -1;
    if (stepIdx < 0) return rounds.length - 1;
    return Math.min(stepIdx, rounds.length - 1);
  }, [rounds.length, stepIdx]);

  useEffect(() => {
    if (tab !== "REPLAY" || !playing || rounds.length === 0) return;
    if (effectiveIdx >= rounds.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      const nextIdx = Math.min(rounds.length - 1, effectiveIdx < 0 ? 0 : effectiveIdx + 1);
      setStepIdx(nextIdx);
      const nextStep = rounds[nextIdx];
      if (nextStep?.comboLabel || nextStep?.isKeyTacticCombo) {
        soundEngine.playWallBreach();
      } else if (nextStep?.skillTriggered) {
        soundEngine.playWarDrum();
      } else if ((nextStep?.healed ?? 0) > 0 && (nextStep?.damage ?? 0) === 0) {
        soundEngine.playHealChime();
      } else {
        soundEngine.playSwordClash();
      }
    }, speed === 2 ? 360 : 720);
    return () => window.clearTimeout(timer);
  }, [tab, playing, effectiveIdx, rounds, speed]);

  return (
    <div className="relative flex flex-col rounded-[2px] border border-[#BDA06E]/55 bg-[#121720]">
      {/* 탭 본문 영역 */}
      <div className="p-3">
        {tab === "RESULT" && (
          <BattleResultOverviewTab
            outcome={report.outcome}
            telemetry={telemetry}
            generals={generals}
            siegeDamage={report.siegeDamage}
            cityBountyTitle={cityBountyTitle}
          />
        )}

        {tab === "STATS" && (
          <BattleStatisticsMatrixTab telemetry={telemetry} generals={generals} />
        )}

        {tab === "INFO" && (
          <BattleTwoColumnLogTab
            rounds={rounds}
            generals={generals}
            highlightStepIdx={analytics.highlightStepIdx}
            onSelectStep={(idx) => {
              setStepIdx(idx);
              setPlaying(false);
            }}
          />
        )}

        {tab === "CHARTS" && (
          <BattleChartsTab telemetry={telemetry} generals={generals} />
        )}

        {tab === "REPLAY" && (
          <BattleReplayStage
            report={report}
            telemetry={telemetry}
            rounds={rounds}
            generals={generals}
            effectiveIdx={effectiveIdx}
            activeStep={effectiveIdx >= 0 ? rounds[effectiveIdx] ?? null : null}
            highlightStepIdx={analytics.highlightStepIdx}
            isFinalStep={rounds.length === 0 || effectiveIdx >= rounds.length - 1}
            playing={playing}
            speed={speed}
            onTogglePlay={() => {
              if (playing) {
                setPlaying(false);
                return;
              }
              if (effectiveIdx >= rounds.length - 1) setStepIdx(0);
              setPlaying(true);
            }}
            onToggleSpeed={() => setSpeed((s) => (s === 1 ? 2 : 1))}
            onStepDelta={(d) => {
              setPlaying(false);
              setStepIdx((prev) =>
                Math.max(0, Math.min(rounds.length - 1, (prev < 0 ? rounds.length - 1 : prev) + d))
              );
            }}
            onReset={() => {
              setPlaying(false);
              setStepIdx(0);
            }}
            onJumpToStep={(idx) => {
              setPlaying(false);
              setStepIdx(idx);
            }}
          />
        )}
      </div>

      {/* 하단 고정 정통 4탭 바 (레퍼런스 MOD-04): 좌 4탭 + 우 [다시 보기 | 좌표 | 즐겨찾기] */}
      <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-2 border-t border-[#BDA06E]/45 bg-[#181F29]/95 px-2.5 py-1.5 backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-1">
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setPlaying(false);
                  setTab(t.id);
                }}
                className={`min-w-[74px] rounded-[2px] border px-3 py-1.5 text-xs font-black tracking-wide focus:outline-none ${
                  active
                    ? "tactics-btn-gold border-[#DFC186] shadow"
                    : "border-transparent text-[#B4C2D1] hover:border-[#4E5E70] hover:bg-[#222C38] hover:text-white"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => {
              soundEngine.playWarDrum();
              if (telemetry.v3Replay) {
                setPlaying(false);
                setV3TheaterOpen(true);
              } else {
                setTab("REPLAY");
                setStepIdx(0);
                setPlaying(true);
              }
            }}
            className={`flex items-center gap-1 rounded-[2px] border px-2.5 py-1.5 font-black ${
              tab === "REPLAY" || v3TheaterOpen
                ? "tactics-btn-gold border-[#DFC186] shadow"
                : "border-[#4A5B6E] bg-[#1E2733] text-[#EFE7D6] hover:border-[#DFC186]"
            }`}
          >
            <PlayCircle className="h-3.5 w-3.5 text-[#F0D395]" />
            {telemetry.v3Replay ? "다시 보기 (v3 극장)" : "다시 보기"}
          </button>

          {onJumpToCoord ? (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setCoordConfirmOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-[2px] border border-emerald-400/55 bg-emerald-950/65 px-2.5 py-1.5 font-mono text-[11px] font-bold text-emerald-200 transition hover:bg-emerald-900/80"
              title="해당 전투 좌표로 카메라 이동"
            >
              <MapPin className="h-3.5 w-3.5 text-emerald-300" />
              좌표 ({report.targetQ}, {report.targetR})
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#3B4A5B] bg-[#131922] px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[#C4D0DC]">
              <MapPin className="h-3.5 w-3.5 text-[#DFC186]" />
              좌표 ({report.targetQ}, {report.targetR})
            </span>
          )}

          {onToggleStar && (
            <button
              type="button"
              onClick={onToggleStar}
              aria-label={isStarred ? "즐겨찾기 해제" : "즐겨찾기 추가"}
              className={`inline-flex items-center gap-1 rounded-[2px] border px-2.5 py-1.5 text-[11px] font-black transition ${
                isStarred
                  ? "border-amber-300 bg-amber-900/75 text-amber-100"
                  : "border-[#4A5B6E] bg-[#1E2733] text-[#D7E2EE] hover:border-amber-300/65"
              }`}
            >
              <Star className={`h-3.5 w-3.5 ${isStarred ? "fill-amber-300 text-amber-300" : ""}`} />
              {isStarred ? "즐겨찾기됨" : "즐겨찾기"}
            </button>
          )}
        </div>
      </div>

      {/* 좌표 이동 확인 팝업 (레퍼런스 MOD-04) */}
      {coordConfirmOpen && onJumpToCoord && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-xs rounded-[3px] border border-[#DFC186]/70 bg-[#151C26] p-4 shadow-2xl">
            <div className="flex items-center gap-2 text-sm font-black text-[#FFF3D1]">
              <MapPin className="h-4 w-4 text-emerald-300" />
              좌표 이동 확인
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#D2DFED]">
              좌표로 이동하시겠습니까?{" "}
              <span className="font-mono font-bold text-amber-200">
                ({report.targetQ}, {report.targetR})
              </span>
            </p>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setCoordConfirmOpen(false);
                }}
                className="rounded-[2px] border border-[#4A5B6E] bg-[#1E2733] px-3 py-1.5 text-xs font-bold text-[#C8D4E0] hover:text-white"
              >
                취소
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setCoordConfirmOpen(false);
                  onJumpToCoord(report.targetQ, report.targetR);
                }}
                className="tactics-btn-gold rounded-[2px] border border-[#DFC186] px-3.5 py-1.5 text-xs font-black"
              >
                확인
              </button>
            </div>
          </div>
        </div>
      )}

      {telemetry.v3Replay && (
        <BattleReplayTheaterModal
          open={v3TheaterOpen}
          attackerName={telemetry.attacker.name}
          defenderName={telemetry.defender.name}
          attackerTroopType={telemetry.v3Replay.attackerTroopType}
          defenderTroopType={telemetry.v3Replay.defenderTroopType}
          result={telemetry.v3Replay.result}
          onClose={() => setV3TheaterOpen(false)}
          onSwitchToInfoTab={() => {
            setV3TheaterOpen(false);
            setTab("INFO");
          }}
        />
      )}
    </div>
  );
}
