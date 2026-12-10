"use client";

import { useEffect, useMemo, useState } from "react";
import { Crown, Flame, Lightbulb, RotateCcw, Sparkles, Swords, Trophy } from "lucide-react";
import type { GeneralEntity, PlayerGeneralEntity } from "@/domain/entities/game-models";
import type { FormationType } from "@/domain/services/synergy-and-formation";
import {
  META_SPAR_OPPONENTS,
  runTacticalSparBattle,
  type MetaSparOpponent,
  type TacticalSparResult,
} from "@/domain/services/tactical-spar.service";
import { TROOP_LABELS, type TroopType } from "@/domain/value-objects/troop-type";
import { soundEngine } from "../assets/sound-engine";
import { BattleReplayStage } from "./BattleReplayStage";
import { BattleRoundChronicle } from "./BattleRoundChronicle";

interface TacticalSparPanelProps {
  readonly squadName: string;
  readonly troopType: TroopType;
  readonly formation: FormationType;
  readonly troops: number;
  readonly myMembers: ReadonlyArray<PlayerGeneralEntity>;
  readonly allGenerals: ReadonlyArray<GeneralEntity>;
  readonly onOpenTraining: () => void;
  readonly onBack: () => void;
}

/**
 * 병력 손실 0 · 대기시간 0초 4대 메타 강적 전술 모의전(덱 시뮬레이터)
 * - 내 현재 3장수 + 전법 조합을 4대 가위바위보 메타 덱과 즉시 맞붙여 10회 승률·콤보 폭발·MVP를 실시간 검증!
 */
export function TacticalSparPanel({
  squadName,
  troopType,
  formation,
  troops,
  myMembers,
  allGenerals,
  onOpenTraining,
  onBack,
}: TacticalSparPanelProps) {
  const [selectedOppId, setSelectedOppId] = useState<string>(META_SPAR_OPPONENTS[0]!.id);
  const [result, setResult] = useState<TacticalSparResult | null>(null);
  const [stepIdx, setStepIdx] = useState<number>(-1);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 2>(2);

  const opponent: MetaSparOpponent =
    META_SPAR_OPPONENTS.find((o) => o.id === selectedOppId) ?? META_SPAR_OPPONENTS[0]!;

  const rounds = useMemo(() => result?.report.rounds ?? [], [result]);
  const effectiveIdx = useMemo(() => {
    if (rounds.length === 0) return -1;
    if (stepIdx < 0) return rounds.length - 1;
    return Math.min(stepIdx, rounds.length - 1);
  }, [rounds.length, stepIdx]);

  useEffect(() => {
    if (!playing || rounds.length === 0) return;
    if (effectiveIdx >= rounds.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setStepIdx((prev) => Math.min(rounds.length - 1, prev < 0 ? 0 : prev + 1));
      soundEngine.playSwordClash();
    }, speed === 2 ? 320 : 680);
    return () => window.clearTimeout(timer);
  }, [playing, effectiveIdx, rounds.length, speed]);

  const handleRunSpar = (targetOpp: MetaSparOpponent = opponent) => {
    if (myMembers.length === 0) return;
    soundEngine.playWarDrum();
    const sparRes = runTacticalSparBattle({
      squadName,
      troopType,
      formation,
      troops: Math.max(3000, troops),
      myMembers,
      opponent: targetOpp,
    });
    setResult(sparRes);
    setStepIdx(0);
    setPlaying(true);
  };

  return (
    <div className="space-y-3">
      {/* 상단 바 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#BDA06E]/35 pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <Swords className="h-4 w-4 text-amber-300" />
          <span className="text-xs font-black text-[#FFF3D1]">
            전술 모의전 · 4대 메타 덱 실험장 (병력 손실 0 · 대기 0초)
          </span>
          <span className="rounded-[2px] border border-emerald-400/45 bg-emerald-950/60 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
            내 부대: {squadName} ({TROOP_LABELS[troopType]} · {myMembers.map((m) => m.general.name).join("·") || "미배치"})
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onOpenTraining();
            }}
            className="rounded-[2px] border border-amber-400/60 bg-amber-950/60 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-900/70"
          >
            전법·장비 갈아끼우기
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onBack();
            }}
            className="flex items-center gap-1 rounded-[2px] border border-[#536478] bg-[#1A222C] px-2.5 py-1 text-[11px] text-[#EFE7D6] hover:border-[#DFC186]"
          >
            <RotateCcw className="h-3 w-3 text-[#DFC186]" />
            편성으로
          </button>
        </div>
      </div>

      {/* 4대 메타 강적 선택 카드 */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {META_SPAR_OPPONENTS.map((opp) => {
          const active = opp.id === opponent.id;
          return (
            <button
              key={opp.id}
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setSelectedOppId(opp.id);
              }}
              className={`rounded-[3px] border p-2.5 text-left transition ${
                active
                  ? "border-[#F0D395] bg-gradient-to-b from-[#332717] to-[#1A1F28] shadow-[0_0_14px_rgba(240,211,149,0.28)]"
                  : "border-[#435263]/70 bg-[#151C25] hover:border-[#BDA06E]/70"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-black text-[#FFF3D1]">{opp.title}</span>
                <span className="rounded bg-black/50 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-200">
                  {TROOP_LABELS[opp.troopType]}
                </span>
              </div>
              <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-[#BAC7D4]">{opp.summary}</p>
              <p className="mt-1.5 text-[9.5px] font-semibold text-sky-300">
                💡 {opp.counterHint}
              </p>
            </button>
          );
        })}
      </div>

      {/* 즉시 모의전 실행 CTA */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[3px] border border-[#BDA06E]/45 bg-[#19212C] px-3 py-2.5">
        <div className="text-[11px] text-[#D7E2EE]">
          <strong className="text-[#F0D395]">{opponent.title}</strong> ({opponent.members.map((m) => m.general.name).join(" · ")})와 동등 병력(
          {Math.max(3000, troops).toLocaleString()}명)으로 10회 시뮬레이션 승률 &amp; 실시간 리플레이를 검증합니다.
        </div>
        <button
          type="button"
          disabled={myMembers.length === 0}
          onClick={() => handleRunSpar(opponent)}
          className="tactics-btn-gold flex items-center gap-1.5 rounded-[2px] px-4 py-2 text-xs font-black disabled:opacity-40"
        >
          <Flame className="h-4 w-4" />
          {result ? "다시 모의전 실행 (10회 승률)" : "즉시 모의전 시작!"}
        </button>
      </div>

      {/* 모의전 결과: 10회 승률 요약 + 3vs3 리플레이 + MVP & 1줄 전술 코칭 */}
      {result && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-[2px] border border-[#DFC186]/50 bg-[#1B222C] p-2 text-center">
              <p className="text-[10px] text-[#AEB9C6]">10회 시뮬 승률</p>
              <p
                className={`mt-0.5 font-mono text-lg font-black ${
                  result.winRate10 >= 60
                    ? "text-emerald-300"
                    : result.winRate10 >= 40
                      ? "text-amber-300"
                      : "text-rose-300"
                }`}
              >
                {result.winRate10}%
              </p>
              <p className="font-mono text-[9.5px] text-[#9EB0C4]">
                {result.wins10}승 {result.draws10}무 {result.losses10}패
              </p>
            </div>
            <div className="rounded-[2px] border border-orange-400/50 bg-[#23191A] p-2 text-center">
              <p className="text-[10px] text-orange-200/80">평균 콤보 폭발</p>
              <p className="mt-0.5 flex items-center justify-center gap-1 font-mono text-lg font-black text-orange-300">
                <Flame className="h-4 w-4" />
                {result.avgComboCount}회
              </p>
              <p className="text-[9.5px] text-orange-200/70">키전법·상태 연쇄</p>
            </div>
            <div className="rounded-[2px] border border-amber-400/45 bg-[#211E16] p-2 text-center">
              <p className="text-[10px] text-amber-200/80">전투 MVP</p>
              <p className="mt-0.5 flex items-center justify-center gap-1 text-sm font-black text-[#FFF3D1]">
                <Crown className="h-4 w-4 text-amber-300" />
                {result.analytics.mvpName ?? "—"}
              </p>
              <p className="font-mono text-[9.5px] text-amber-200/75">
                총 피해 {result.analytics.totalAttackerDamage.toLocaleString()}
              </p>
            </div>
            <div className="rounded-[2px] border border-sky-400/45 bg-[#15202B] p-2 text-center">
              <p className="text-[10px] text-sky-200/80">교환비 평가</p>
              <p className="mt-0.5 flex items-center justify-center gap-1 text-xs font-black text-sky-200">
                <Trophy className="h-3.5 w-3.5 text-amber-300" />
                {result.report.outcome === "VICTORY" ? "대승" : result.report.outcome === "DRAW" ? "무승부" : "패퇴"}
              </p>
              <p className="text-[9.5px] text-sky-200/75">{result.analytics.efficiencyLabel}</p>
            </div>
          </div>

          <BattleReplayStage
            report={result.report}
            rounds={rounds}
            generals={allGenerals}
            effectiveIdx={effectiveIdx}
            activeStep={effectiveIdx >= 0 ? rounds[effectiveIdx] ?? null : null}
            highlightStepIdx={result.analytics.highlightStepIdx}
            isFinalStep={rounds.length === 0 || effectiveIdx >= rounds.length - 1}
            playing={playing}
            speed={speed}
            onTogglePlay={() => {
              if (playing) {
                setPlaying(false);
                return;
              }
              if (stepIdx < 0 || stepIdx >= rounds.length - 1) setStepIdx(0);
              setPlaying(true);
            }}
            onToggleSpeed={() => setSpeed((s) => (s === 1 ? 2 : 1))}
            onStepDelta={(d) => {
              setPlaying(false);
              setStepIdx((prev) => Math.max(0, Math.min(rounds.length - 1, (prev < 0 ? rounds.length - 1 : prev) + d)));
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

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-sky-400/40 bg-sky-950/35 px-3 py-2 text-[11px] text-sky-100">
            <span className="flex items-center gap-1.5">
              <Lightbulb className="h-4 w-4 shrink-0 text-amber-300" />
              <strong>전술 코칭:</strong> {result.analytics.coachingTip}
            </span>
            {result.analytics.combos.length > 0 && (
              <span className="flex items-center gap-1 text-[10px] font-bold text-amber-200">
                <Sparkles className="h-3 w-3" />
                {result.analytics.combos.map((c) => `${c.label}×${c.count}`).join(" · ")}
              </span>
            )}
          </div>

          {/* 정통 삼국지 SLG 제0회합(준비) ~ 제8회합 상세 전투 기록표 */}
          <BattleRoundChronicle
            rounds={rounds}
            activeStepIdx={effectiveIdx}
            onSelectStep={(idx) => {
              setPlaying(false);
              setStepIdx(idx);
            }}
            maxHeightClass="max-h-72"
          />
        </div>
      )}
    </div>
  );
}
