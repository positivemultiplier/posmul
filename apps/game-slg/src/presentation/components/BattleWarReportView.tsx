"use client";

import { useEffect, useMemo, useState } from "react";
import { MapPin, PlayCircle } from "lucide-react";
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
}

const TABS: ReadonlyArray<{ readonly id: Exclude<WarReportTab, "REPLAY">; readonly label: string }> = [
  { id: "RESULT", label: "전투 결과" },
  { id: "STATS", label: "통계" },
  { id: "INFO", label: "정보" },
  { id: "CHARTS", label: "도표" },
];

/**
 * 정통 AAA 삼국지 SLG [전황] 4탭 통합 뷰어
 * - 하단 고정 4탭: [전투 결과] | [통계] | [정보] | [도표] + 우측 [다시 보기] [좌표]
 */
export function BattleWarReportView({
  report,
  generals,
  cityBountyTitle = null,
  defaultTab = "RESULT",
}: BattleWarReportViewProps) {
  const [tab, setTab] = useState<WarReportTab>(defaultTab);
  const [v3TheaterOpen, setV3TheaterOpen] = useState<boolean>(false);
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
    <div className="flex flex-col rounded-[2px] border border-[#BDA06E]/55 bg-[#121720]">
      {/* 상단 고정 정통 4탭 바: 스크롤이 긴 통계·도표 탭에서도 언제든 즉시 탭 전환 */}
      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-[#BDA06E]/45 bg-[#181F29]/95 px-2 py-1.5 backdrop-blur-sm">
        <div className="flex items-center gap-1">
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
                className={`min-w-[78px] rounded-[2px] border px-3.5 py-1.5 text-xs font-black tracking-wide focus:outline-none ${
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

        <div className="flex items-center gap-2 text-xs">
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
          <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#3B4A5B] bg-[#131922] px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[#C4D0DC]">
            <MapPin className="h-3.5 w-3.5 text-[#DFC186]" />
            좌표 ({report.targetQ}, {report.targetR})
          </span>
        </div>
      </div>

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
