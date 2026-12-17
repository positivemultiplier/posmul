"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CalendarClock,
  Castle,
  CheckCircle2,
  Flame,
  Gift,
  Hammer,
  Heart,
  MapPin,
  Medal,
  RotateCcw,
  Shield,
  Swords,
  Trophy,
  X,
} from "lucide-react";
import {
  calculateDefeatRecoveryPlan,
  CONVOY_ESCORT_OPTIONS,
  FIRST_VICTORY_RESOURCE_CHOICES,
  PLAYER_LOOP_NUMBERS,
  predictMarchRoutePlans,
  ROAD_ENGINEER_PLAN_OPTIONS,
  SIEGE_DAY2_SINK_COSTS,
  STARTER_GENERAL_CHOICES,
  type ConvoyEscortOption,
  type FirstLoopTargetTile,
  type FirstVictoryInvestmentChoice,
  type MarchRouteMode,
  type RoadEngineerPlanOption,
  type StarterGeneralChoice,
} from "@/domain/services/player-loop-config";
import { SEASON_THREE_DAY_BLUEPRINT } from "@/domain/services/season-clock.service";
import {
  SEASON_FACTION_CHOICES,
  SEASON_ROLE_CHOICES,
  type SeasonFactionId,
  type SeasonLoungeSelection,
  type SeasonRoleId,
} from "@/domain/services/season-macro-policy";
import { evaluateSiegeConvoyMovement } from "@/domain/services/siege-convoy-and-limit.service";
import { soundEngine } from "../assets/sound-engine";

export type FirstSessionStep =
  | "PICK_STARTER"
  | "FIRST_TARGET"
  | "MARCHING_AND_BATTLE"
  | "VICTORY_REWARD"
  | "BARRACKS_REDEPLOY"
  | "REDEPLOY_BATTLE"
  | "PATROL_VICTORY_NEXT"
  | "DEFEAT_RETURN"
  | "DEFEAT_PREP_WAITING"
  | "SECOND_CHAIN_ROAD"
  | "SECOND_CHAIN_ROAD_BUILDING"
  | "SECOND_CHAIN_CONVOY"
  | "SECOND_CHAIN_AMBUSH"
  | "SECOND_CHAIN_ONE_TICK"
  | "SECOND_CHAIN_FINALE"
  | "COMPLETED";

export interface FirstSessionBattleSummary {
  readonly targetLabel: string;
  readonly outcome: "VICTORY" | "DEFEAT";
  readonly distance: number;
  readonly marchSec: number;
  readonly battleSec: number;
  readonly staminaSpent: number;
  readonly remainingStamina: number;
  readonly losses: number;
  readonly lossPct: number;
  readonly remainingTroops: number;
  readonly rewardFood: number;
  readonly rewardWood: number;
  readonly rewardMerit: number;
}

interface FirstSessionLoopOverlayProps {
  readonly step: FirstSessionStep;
  readonly starter: StarterGeneralChoice | null;
  readonly firstTarget: FirstLoopTargetTile | null;
  readonly battleSummary: FirstSessionBattleSummary | null;
  readonly activeBattleLabel: string | null;
  readonly activeMidDecisionNote: string | null;
  readonly lastResourceReceipt: string | null;
  readonly oneTickFeedbackText: string | null;
  readonly redeployBannerMode: "PATROL_WIN" | "POST_PREP" | "POST_IMMEDIATE";
  readonly ambushCleared: boolean;
  readonly prepCompletedReady: boolean;
  readonly currentStamina: number;
  readonly currentTroops: number;
  readonly totalBattlesFought: number;
  readonly totalLosses: number;
  readonly phaseEndsAtMs: number | null;
  readonly defeatReturnEndsAtMs: number | null;
  readonly investmentChoice: FirstVictoryInvestmentChoice | null;
  readonly selectedRoadOption: RoadEngineerPlanOption | null;
  readonly selectedEscortOption: ConvoyEscortOption | null;
  readonly primaryCityName: string;
  readonly primaryDonationItem: string;
  readonly primaryDonationRecipient: string;
  readonly initialLoungeSelection?: SeasonLoungeSelection | null;
  readonly participantSummary?: {
    readonly totalHumans: number;
    readonly weiCount: number;
    readonly shuCount: number;
    readonly wuCount: number;
  } | null;
  readonly seenSiegeShowcase: boolean;
  readonly seenStreakShowcase: boolean;
  readonly onPickStarter: (
    choice: StarterGeneralChoice,
    factionId: SeasonFactionId,
    roleId: SeasonRoleId
  ) => void;
  readonly onOpenSeasonFinale?: () => void;
  readonly onFocusFirstTarget: () => void;
  readonly onDispatchFirstBattle: (mode: MarchRouteMode) => void;
  readonly onMidWaitDecision: (action: "SCOUT" | "DETOUR" | "REINFORCE" | "CANCEL") => void;
  readonly onFinishPhaseNow: () => void;
  readonly onSelectVictoryInvestment: (choice: FirstVictoryInvestmentChoice) => void;
  readonly onRedeployRealBattle: (kind: "PATROL" | "RIVAL") => void;
  readonly onDefeatRedeployChoice: (mode: "IMMEDIATE" | "FULL_PREP") => void;
  readonly onCompletePrepAndProceed: () => void;
  readonly onStartRoadConstruction: (opt: RoadEngineerPlanOption) => void;
  readonly onProceedToConvoy: () => void;
  readonly onStartConvoyAndAmbush: (opt: ConvoyEscortOption) => void;
  readonly onProceedToOneTick: () => void;
  readonly onTryOneTickAttack: (kind: "RANGED_SQUAD" | "FINAL_TICK_ASSAULT") => void;
  readonly onLaunchSiegeOrStreak: (kind: "SIEGE" | "STREAK") => void;
  readonly onDismissLoop: () => void;
}

function formatPct1(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`;
}

/**
 * 첫 15분 플레이어 루프 + 두 번째 목표 사슬 통합 가이드 (9차 피드백 품질 & 정비 시간 통일 반영)
 * - 용어: '병력' 단일 통일 · 손실률 소수 첫째 자리 정확 표기(-304 = 30.4%)
 * - 모든 결정 단계 자동 진행 0건 (DEV 배속과 무관)
 * - 정비 대기 실제 카운트다운 적용(분당 30, 최대 90초, 즉시 적용 금지 · 대기 중 정찰/증원/우회 제시)
 */
export function FirstSessionLoopOverlay({
  step,
  starter,
  firstTarget,
  battleSummary,
  activeBattleLabel,
  activeMidDecisionNote,
  lastResourceReceipt,
  oneTickFeedbackText,
  redeployBannerMode,
  ambushCleared,
  prepCompletedReady,
  currentStamina,
  currentTroops,
  totalBattlesFought,
  totalLosses,
  phaseEndsAtMs,
  defeatReturnEndsAtMs,
  investmentChoice,
  selectedRoadOption,
  selectedEscortOption,
  primaryCityName,
  primaryDonationItem,
  primaryDonationRecipient,
  initialLoungeSelection = null,
  participantSummary = null,
  seenSiegeShowcase,
  seenStreakShowcase,
  onPickStarter,
  onOpenSeasonFinale,
  onFocusFirstTarget,
  onDispatchFirstBattle,
  onMidWaitDecision,
  onFinishPhaseNow,
  onSelectVictoryInvestment,
  onRedeployRealBattle,
  onDefeatRedeployChoice,
  onCompletePrepAndProceed,
  onStartRoadConstruction,
  onProceedToConvoy,
  onStartConvoyAndAmbush,
  onProceedToOneTick,
  onTryOneTickAttack,
  onLaunchSiegeOrStreak,
  onDismissLoop,
}: FirstSessionLoopOverlayProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [routeMode, setRouteMode] = useState<MarchRouteMode>("DIRECT");
  const [selectedFactionId, setSelectedFactionId] = useState<SeasonFactionId>(
    initialLoungeSelection?.factionId ?? "SHU"
  );
  const [selectedRoleId, setSelectedRoleId] = useState<SeasonRoleId>(
    initialLoungeSelection?.roleId ?? "ENGINEER"
  );
  const [draftGeneralCode, setDraftGeneralCode] = useState<string>(
    initialLoungeSelection?.starterGeneralCode ?? STARTER_GENERAL_CHOICES[0]!.code
  );

  useEffect(() => {
    const timedSteps: ReadonlyArray<FirstSessionStep> = [
      "FIRST_TARGET",
      "MARCHING_AND_BATTLE",
      "REDEPLOY_BATTLE",
      "DEFEAT_RETURN",
      "DEFEAT_PREP_WAITING",
      "SECOND_CHAIN_ROAD_BUILDING",
      "SECOND_CHAIN_AMBUSH",
    ];
    if (!timedSteps.includes(step)) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [step]);

  const dist = firstTarget?.distance ?? PLAYER_LOOP_NUMBERS.FIRST_TARGET_IDEAL_DISTANCE;
  const routePlans = useMemo(
    () =>
      predictMarchRoutePlans({
        distanceTiles: dist,
        attackerTroops: currentTroops,
        defenderPower: firstTarget?.defenderPower ?? PLAYER_LOOP_NUMBERS.FIRST_DEFENSE_POWER,
        onRoad: false,
        nowMs,
      }),
    [dist, currentTroops, firstTarget?.defenderPower, nowMs]
  );

  if (step === "COMPLETED") return null;

  // Step 1: 72시간 3일천하 시즌 시작 전 라운지 & 드래프트 (세력 선택 + 역할 선택[무과금 공병·운송 우대] + 무장 3택 드래프트)
  if (step === "PICK_STARTER") {
    const pickedGeneral =
      STARTER_GENERAL_CHOICES.find((g) => g.code === draftGeneralCode) ?? STARTER_GENERAL_CHOICES[0]!;
    const pickedFaction =
      SEASON_FACTION_CHOICES.find((f) => f.id === selectedFactionId) ?? SEASON_FACTION_CHOICES[1]!;
    const pickedRole =
      SEASON_ROLE_CHOICES.find((r) => r.id === selectedRoleId) ?? SEASON_ROLE_CHOICES[1]!;

    return (
      <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 px-3 py-4 backdrop-blur-sm">
        <div className="slg-frame relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-[4px] border-2 border-[#D4AF37] bg-[#121822]/98 text-slate-100 shadow-[0_18px_60px_rgba(0,0,0,0.92)]">
          {/* 라운지 헤더 */}
          <div className="flex items-start justify-between gap-2 border-b border-[#BDA06E]/35 bg-[#17202D] px-4 py-3">
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950">
                  <CalendarClock className="h-3 w-3" />
                  72시간 3일천하 · 시즌 시작 전 라운지 &amp; 드래프트
                </span>
                <span className="rounded border border-emerald-400/55 bg-emerald-950/70 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                  🏅 무과금 공병·운송 역할 랭킹 ×1.5 우대 (구독 비중첩)
                </span>
                <span className="rounded border border-sky-400/50 bg-sky-950/70 px-2 py-0.5 text-[10px] font-bold text-sky-200">
                  시즌 1 삼국지 정통 · 공정 상한(병력 1,000 · Lv.30 · 2★)
                </span>
              </div>
              <h2 className="mt-1 font-serif text-lg font-black text-[#FEF08A]">
                세력 · 역할 · 시작 무장을 선택하고 3일천하에 참전하세요
              </h2>
              <p className="text-[11px] text-slate-300">
                첫 세션은 가챠 없이 확정 무장 1명(병력{" "}
                <strong className="text-amber-300">{PLAYER_LOOP_NUMBERS.MAIN_SQUAD_POWER.toLocaleString()}</strong> ·
                체력 <strong className="text-emerald-300">{PLAYER_LOOP_NUMBERS.MAX_STAMINA}</strong>)으로 바로 출전합니다.
              </p>
            </div>
            <button
              type="button"
              onClick={onDismissLoop}
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              title="건너뛰기"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-3.5 overflow-y-auto p-4">
            {/* 72시간 3일천하 일정 3단 요약 */}
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
              {SEASON_THREE_DAY_BLUEPRINT.map((d) => (
                <div
                  key={d.day}
                  className="rounded border border-slate-700/80 bg-[#182130]/90 px-2.5 py-1.5 text-[10px]"
                >
                  <p className="font-black text-amber-300">
                    {d.title} <span className="font-mono text-slate-400">({d.hourRangeLabel})</span>
                  </p>
                  <p className="mt-0.5 text-slate-200">{d.headline}</p>
                </div>
              ))}
            </div>

            {/* ① 세력 선택 + #5 실제 참가 인원 및 세력 분포 표시 */}
            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
                <p className="text-[11px] font-black text-amber-200">
                  1. 소속 세력 선택
                </p>
                {participantSummary && (
                  <span className="rounded border border-sky-400/40 bg-sky-950/60 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-200">
                    참가 군주 {participantSummary.totalHumans}명 · 위 {participantSummary.weiCount} / 촉 {participantSummary.shuCount} / 오 {participantSummary.wuCount}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {SEASON_FACTION_CHOICES.map((f) => {
                  const active = selectedFactionId === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setSelectedFactionId(f.id);
                      }}
                      className={`rounded-[4px] border p-2.5 text-left transition ${
                        active
                          ? "border-[#FACC15] bg-amber-950/35 shadow-[0_0_16px_rgba(250,204,21,0.18)]"
                          : "border-slate-700/80 bg-[#18202C] hover:border-slate-500"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={f.emblemSrc}
                          alt={f.name}
                          className="h-7 w-7 rounded border border-white/20 object-cover"
                        />
                        <div>
                          <p className="text-xs font-black text-white">{f.name}</p>
                          <p className="text-[10px] text-slate-300">{f.motto}</p>
                        </div>
                      </div>
                      <p className="mt-1.5 text-[10px] font-semibold text-sky-200">{f.specialty}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ② 역할 선택 (무과금 공병·운송 우대 표시) */}
            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
                <p className="text-[11px] font-black text-amber-200">
                  2. 시즌 역할 선택 (주력 / 공병 / 운송 / 수비)
                </p>
                <span className="text-[10px] font-bold text-emerald-300">
                  공병(도로)·운송(충차) 기여도는 랭킹 ×1.5 무과금 우대 반영!
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {SEASON_ROLE_CHOICES.map((role) => {
                  const active = selectedRoleId === role.id;
                  return (
                    <button
                      key={role.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setSelectedRoleId(role.id);
                      }}
                      className={`rounded-[4px] border p-2.5 text-left transition ${
                        active
                          ? role.f2pBoosted
                            ? "border-emerald-300 bg-emerald-950/45 shadow-[0_0_16px_rgba(52,211,153,0.18)]"
                            : "border-[#FACC15] bg-amber-950/35"
                          : "border-slate-700/80 bg-[#18202C] hover:border-slate-500"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-white">{role.name}</span>
                        <span
                          className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9.5px] font-black ${
                            role.f2pBoosted
                              ? "border border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
                              : "bg-slate-800 text-slate-300"
                          }`}
                        >
                          {role.f2pBoosted && <Medal className="h-2.5 w-2.5" />}
                          {role.badgeLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-[10px] leading-snug text-slate-300">{role.summary}</p>
                      <p className="mt-1 text-[9.5px] font-bold text-amber-200/90">{role.dayFocus}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ③ 시즌 시작 무장 드래프트 (3택 1) */}
            <div>
              <p className="mb-1.5 text-[11px] font-black text-amber-200">
                3. 시즌 시작 무장 드래프트 (3택 1 확정 지급)
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {STARTER_GENERAL_CHOICES.map((g) => {
                  const active = draftGeneralCode === g.code;
                  return (
                    <button
                      key={g.code}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setDraftGeneralCode(g.code);
                      }}
                      className={`group flex flex-col justify-between rounded-[4px] border p-2.5 text-left transition ${
                        active
                          ? "border-[#FACC15] bg-[#232D3C] shadow-[0_0_18px_rgba(250,204,21,0.2)]"
                          : "border-[#BDA06E]/45 bg-[#1A222E]/95 hover:border-[#FACC15]/70"
                      }`}
                    >
                      <div>
                        <div className="mb-1.5 flex items-center gap-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={g.portraitUrl}
                            alt={g.name}
                            className="h-11 w-11 rounded-full border-2 border-[#D4AF37] object-cover"
                          />
                          <div>
                            <p className="text-sm font-black text-white group-hover:text-[#FEF08A]">
                              {g.name}
                            </p>
                            <p className="text-[10px] text-amber-300">{g.title}</p>
                            <span className="mt-0.5 inline-block rounded bg-slate-900 px-1.5 py-0.5 text-[9.5px] font-bold text-sky-200">
                              {g.troopLabel} · 병력 {g.startingPower.toLocaleString()}
                            </span>
                          </div>
                        </div>
                        <p className="text-[10px] leading-snug text-slate-300">{g.roleSummary}</p>
                        <p className="mt-1 text-[10px] font-bold text-emerald-300">
                          고유 전법: {g.skillName}
                        </p>
                      </div>
                      <div
                        className={`mt-2 rounded-[3px] py-1 text-center text-[10.5px] font-black ${
                          active
                            ? "bg-amber-400 text-slate-950"
                            : "border border-slate-600 bg-slate-900 text-slate-300"
                        }`}
                      >
                        {active ? "✓ 드래프트 선택됨" : "이 무장 선택"}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 하단 확정 출진 바 */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#BDA06E]/35 bg-[#161E2B] px-4 py-3">
            <div className="text-[11px] text-slate-200">
              확정 구성:{" "}
              <strong className="text-amber-300">{pickedFaction.name}</strong> ·{" "}
              <strong className={pickedRole.f2pBoosted ? "text-emerald-300" : "text-white"}>
                {pickedRole.name} ({pickedRole.badgeLabel})
              </strong>{" "}
              · <strong className="text-[#FEF08A]">{pickedGeneral.name}</strong>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playFanfare(false);
                onPickStarter(pickedGeneral, selectedFactionId, selectedRoleId);
              }}
              className="tactics-btn-gold flex items-center gap-1.5 rounded-[4px] px-5 py-2 text-xs font-black"
            >
              <Swords className="h-4 w-4" />
              72시간 3일천하 참전 시작
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activePlan = routeMode === "FLANK_DETOUR" ? routePlans.detour : routePlans.direct;
  const arrivalStr = new Date(activePlan.arrivalAtIso).toLocaleTimeString("ko-KR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const remainPhaseSec =
    phaseEndsAtMs !== null ? Math.max(0, Math.ceil((phaseEndsAtMs - nowMs) / 1000)) : 0;
  const remainDefeatReturnSec =
    defeatReturnEndsAtMs !== null ? Math.max(0, Math.ceil((defeatReturnEndsAtMs - nowMs) / 1000)) : 0;

  // 통일된 정비 계획 (전방 막사 회복 분당 30, 최대 90초 상한 — 시뮬레이션·UI·막사 100% 동일!)
  const unifiedRecovery = calculateDefeatRecoveryPlan({
    remainingTroops: currentTroops,
    currentStamina,
  });

  const isSecondChain = step.startsWith("SECOND_CHAIN_");

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[82px] z-[26] flex justify-center px-2.5 sm:bottom-[76px] sm:px-3">
      <div className="pointer-events-auto max-h-[44vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-amber-400/65 bg-[#101620]/96 px-3.5 py-2.5 text-xs text-slate-100 shadow-[0_12px_36px_rgba(0,0,0,0.85)] backdrop-blur-md">
        {/* 상단 진행 헤더 (용어: 병력 통일 + 자원 소비/보상 내역 배지) */}
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/70 pb-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded px-2 py-0.5 text-[10px] font-black text-slate-950 ${
                isSecondChain ? "bg-orange-400" : "bg-amber-400"
              }`}
            >
              {isSecondChain ? "두 번째 목표 사슬 (7~15분)" : "첫 15분 루프"}
            </span>
            {starter && (
              <span className="text-[11px] font-bold text-amber-200">
                {starter.name}({starter.troopLabel}) · 병력{" "}
                <strong className="font-mono text-white">{currentTroops.toLocaleString()}</strong> ·{" "}
                <Heart className="inline h-3 w-3 text-emerald-400" /> 체력{" "}
                <strong className="font-mono text-emerald-300">
                  {currentStamina}/{PLAYER_LOOP_NUMBERS.MAX_STAMINA}
                </strong>{" "}
                · 교전 <strong className="font-mono text-sky-300">{totalBattlesFought}회</strong>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onDismissLoop}
            className="rounded border border-slate-600 px-2 py-0.5 text-[10px] font-bold text-slate-300 hover:bg-slate-800"
          >
            건너뛰기 · 종료
          </button>
        </div>

        {/* A-9: 의도된 자원 소비/보상 내역 투명 표시 */}
        {lastResourceReceipt && (
          <div className="mb-1.5 rounded border border-sky-400/35 bg-sky-950/40 px-2 py-1 text-[10px] font-semibold text-sky-200">
            💰 자원 변동 내역: {lastResourceReceipt}
          </div>
        )}

        {/* Step 2: 첫 목표 자원지 화살표 지목 + 직행 vs 우회 선택 (A-8 설명 잘림 수정) */}
        {step === "FIRST_TARGET" && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-bold text-[#FEF08A]">
                <MapPin className="mr-1 inline h-3.5 w-3.5 text-amber-400" />
                ① 첫 목표: <span className="text-white">{firstTarget?.label ?? "가까운 자원지"}</span>{" "}
                (거리 <strong className="font-mono">{dist}타일</strong> · 수비 병력{" "}
                <strong className="font-mono text-emerald-300">{PLAYER_LOOP_NUMBERS.FIRST_DEFENSE_POWER}</strong>)
              </p>
              <button
                type="button"
                onClick={onFocusFirstTarget}
                className="rounded border border-amber-400/60 bg-slate-900 px-2.5 py-1 text-[10.5px] font-bold text-amber-200 hover:bg-amber-950/60"
              >
                🎯 목표 보기 (중심 이동)
              </button>
            </div>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {([routePlans.direct, routePlans.detour] as const).map((plan) => {
                const active = routeMode === plan.mode;
                return (
                  <button
                    key={plan.mode}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setRouteMode(plan.mode);
                    }}
                    className={`rounded border px-2.5 py-1.5 text-left transition ${
                      active
                        ? "border-[#FACC15] bg-amber-950/60 text-[#FEF08A]"
                        : "border-slate-700 bg-slate-900/80 text-slate-300 hover:border-slate-500"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[10.5px] font-black">
                      <span className="whitespace-normal break-keep">{plan.label}</span>
                      <span className="shrink-0 font-mono">{plan.marchSeconds}초</span>
                    </div>
                    <p className="mt-0.5 whitespace-normal break-keep text-[9.5px] leading-snug opacity-90">
                      예상 손실 {plan.expectedLossMin}~{plan.expectedLossMax}명 ({plan.expectedLossPctLabel}) · 체력 -{plan.staminaCost}
                    </p>
                    <p className="mt-0.5 whitespace-normal break-keep text-[9px] leading-snug text-slate-300/90">
                      {plan.mode === "FLANK_DETOUR"
                        ? "도로 5초/타일 측면 우회 · 예상 병력 손실 20% 경감"
                        : "최단 거리 정면 돌파 · 행군 중 취소/우회/증원 가능"}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-300">
              <span>
                도착 예정 <strong className="font-mono text-sky-300">{arrivalStr}</strong> · 전투{" "}
                <strong className="font-mono text-amber-200">{PLAYER_LOOP_NUMBERS.BATTLE_DURATION_DEFAULT_SEC}초</strong> · 초반 전멸 없음
              </span>
              <button
                type="button"
                onClick={() => onDispatchFirstBattle(routeMode)}
                className="tactics-btn-gold flex items-center gap-1 rounded px-3 py-1.5 text-[11px] font-black"
              >
                <Swords className="h-3.5 w-3.5" />
                {activePlan.label} 출진
              </button>
            </div>
          </div>
        )}

        {/* 행군/교전 진행 중: 90초 무결정 대기 금지 — 정찰 · 증원 · 우회 · 취소 상시 제시 */}
        {(step === "MARCHING_AND_BATTLE" || step === "REDEPLOY_BATTLE") && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5 text-[11px]">
                <p className="font-bold text-amber-200">
                  <Flame className="mr-1 inline h-3.5 w-3.5 animate-pulse text-orange-400" />
                  {activeBattleLabel ?? "교전"} 진행 중 · 잔여{" "}
                  <span className="font-mono text-white">{remainPhaseSec}초</span> (무결정 대기 90초 미만)
                </p>
                {activeMidDecisionNote && (
                  <p className="text-[10px] font-bold text-emerald-300">✓ 전술 결정 반영: {activeMidDecisionNote}</p>
                )}
              </div>
              <button
                type="button"
                onClick={onFinishPhaseNow}
                className="rounded border border-emerald-400/60 bg-emerald-950/75 px-2.5 py-1 text-[10px] font-black text-emerald-200 hover:bg-emerald-900/80"
              >
                전투 결과 즉시 확인
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-bold text-slate-400">대기 중 결정:</span>
              <button
                type="button"
                onClick={() => onMidWaitDecision("SCOUT")}
                className="rounded border border-purple-400/65 bg-purple-950/60 px-2 py-1 text-[10px] font-bold text-purple-200 hover:bg-purple-900/70"
              >
                🔍 정찰 (손실 -10%)
              </button>
              <button
                type="button"
                onClick={() => onMidWaitDecision("DETOUR")}
                className="rounded border border-sky-400/65 bg-sky-950/60 px-2 py-1 text-[10px] font-bold text-sky-200 hover:bg-sky-900/70"
              >
                🛣️ 우회 (손실 -20%)
              </button>
              <button
                type="button"
                onClick={() => onMidWaitDecision("REINFORCE")}
                className="rounded border border-emerald-400/65 bg-emerald-950/60 px-2 py-1 text-[10px] font-bold text-emerald-200 hover:bg-emerald-900/70"
              >
                🛡️ 증원 (+150)
              </button>
              <button
                type="button"
                onClick={() => onMidWaitDecision("CANCEL")}
                className="rounded border border-amber-400/65 bg-amber-950/60 px-2 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-900/70"
              >
                ↩ 취소
              </button>
            </div>
          </div>
        )}

        {/* Step 3 (A-4: 결정 단계 자동 진행 0건 — 직접 고르기 전까지 대기) */}
        {step === "VICTORY_REWARD" && battleSummary && (
          <div className="space-y-2">
            <div className="text-[11px]">
              <p className="font-black text-emerald-300">
                <Trophy className="mr-1 inline h-3.5 w-3.5 text-amber-300" />
                ② 첫 전투 승리! ({battleSummary.targetLabel} 점령 · 이번 전투 손실 -{battleSummary.losses}명 [
                {formatPct1(battleSummary.lossPct)}] · 이번 전투 보상 식량+{battleSummary.rewardFood} / 목재+{battleSummary.rewardWood})
              </p>
              <p className="mt-0.5 text-[10px] text-amber-100">
                <strong className="text-[#FEF08A]">직접 선택 필수 (자동 진행 없음):</strong> 아래 두 전략 중 하나를 고르세요.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {FIRST_VICTORY_RESOURCE_CHOICES.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playConscriptDone();
                    onSelectVictoryInvestment(opt.id);
                  }}
                  className="rounded border border-[#BDA06E]/55 bg-[#17202C]/95 p-2.5 text-left transition hover:border-[#FACC15] hover:bg-[#1E2A3A]"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-black text-[#FEF08A]">{opt.title}</span>
                    <span className="shrink-0 font-mono text-[9.5px] text-amber-300">{opt.costLabel}</span>
                  </div>
                  <p className="mt-0.5 text-[10px] font-bold text-emerald-300">{opt.immediateEffect}</p>
                  <ul className="mt-1 space-y-0.5 text-[9.5px] text-slate-300">
                    {opt.next5MinComparison.map((line) => (
                      <li key={line}>• {line}</li>
                    ))}
                  </ul>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Step 4: 막사 정비 완료 → 순찰(800) 또는 라이벌(1,200) 실제 재출격 */}
        {step === "BARRACKS_REDEPLOY" && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5 text-[11px]">
              <p className="font-bold text-emerald-300">
                <Hammer className="mr-1 inline h-3.5 w-3.5 text-amber-300" />
                ③{" "}
                {investmentChoice === "RECRUIT_BOOST"
                  ? "즉시 징병 증강 완료! (병력 보강)"
                  : "전방 막사 건설 완료! (체력 분당 +30 회복 · 전선 2타일 단축)"}
              </p>
              <p className="text-[10px] text-slate-300">
                통일 정비 기준(최대 90초): 징병 {unifiedRecovery.recruitWaitSeconds}초 / 회복 {unifiedRecovery.staminaRecoverySeconds}초 →{" "}
                <strong className="text-sky-300">긴 쪽만 적용({unifiedRecovery.effectiveFullPrepSeconds}초)</strong>
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onRedeployRealBattle("PATROL")}
                className="rounded border border-emerald-400/60 bg-emerald-950/75 px-2.5 py-1.5 text-[10.5px] font-black text-emerald-200 hover:bg-emerald-900/80"
              >
                <Shield className="mr-1 inline h-3 w-3" />
                순찰 실제 교전 (병력 800)
              </button>
              <button
                type="button"
                onClick={() => onRedeployRealBattle("RIVAL")}
                className="rounded border border-rose-400/60 bg-rose-950/75 px-2.5 py-1.5 text-[10.5px] font-black text-rose-200 hover:bg-rose-900/80"
              >
                <Swords className="mr-1 inline h-3 w-3" />
                라이벌 도전 (병력 1,200)
              </button>
            </div>
          </div>
        )}

        {/* A-2 수정: 순찰 승리 / 정비 완료 재출격 / 바로 재출격 3가지 문구 정확 분기! */}
        {step === "PATROL_VICTORY_NEXT" && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5 text-[11px]">
              {redeployBannerMode === "PATROL_WIN" && battleSummary ? (
                <p className="font-black text-emerald-300">
                  <Trophy className="mr-1 inline h-3.5 w-3.5 text-amber-300" />
                  순찰 AI(병력 800) 격파 승리! (병력 -{battleSummary.losses} [{formatPct1(battleSummary.lossPct)}] · 누적 교전 {totalBattlesFought}/3회)
                </p>
              ) : redeployBannerMode === "POST_PREP" ? (
                <p className="font-black text-emerald-300">
                  <CheckCircle2 className="mr-1 inline h-3.5 w-3.5 text-emerald-300" />
                  정비 완료 · 재출격 준비 완료! (병력 {currentTroops.toLocaleString()} · 체력 {currentStamina}/100 · 누적 교전 {totalBattlesFought}/3회)
                </p>
              ) : (
                <p className="font-black text-amber-300">
                  <Swords className="mr-1 inline h-3.5 w-3.5 text-amber-300" />
                  바로 재출격 준비! (잔여 병력 {currentTroops.toLocaleString()} · 체력 {currentStamina}/100 · 누적 교전 {totalBattlesFought}/3회)
                </p>
              )}
              <p className="text-[10px] text-amber-100">
                다음 도전: <strong>정예 라이벌(병력 1,200)</strong>을 격파하거나 3회 교전 달성 시{" "}
                <strong className="text-orange-300">[공성 도로 건설]</strong> 목표가 열립니다!
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onRedeployRealBattle("PATROL")}
                className="rounded border border-emerald-400/55 bg-emerald-950/65 px-2.5 py-1.5 text-[10px] font-bold text-emerald-200 hover:bg-emerald-900/75"
              >
                순찰 교전 (800)
              </button>
              <button
                type="button"
                onClick={() => onRedeployRealBattle("RIVAL")}
                className="tactics-btn-gold flex items-center gap-1 rounded px-3 py-1.5 text-[11px] font-black"
              >
                <Swords className="h-3.5 w-3.5" />
                정예 라이벌 도전 (1,200)
              </button>
            </div>
          </div>
        )}

        {/* A-7 & B-11: 패배 손실 정확한 소수점 표기(-304 = 30.4%) + 통일된 정비 시간(≤90초) + 2택 */}
        {step === "DEFEAT_RETURN" && battleSummary && (
          <div className="space-y-2">
            <div className="text-[11px]">
              <p className="font-black text-orange-300">
                <RotateCcw className="mr-1 inline h-3.5 w-3.5" />
                고전 패배! 손실 상한 적용(병력 -{battleSummary.losses} [{formatPct1(battleSummary.lossPct)}] · 초반 전멸 0% · 막사 파괴 없음)
              </p>
              <p className="mt-0.5 text-[10px] text-slate-300">
                {remainDefeatReturnSec > 0
                  ? `산개 귀환 중(6초/타일 · 막사 도착 ${remainDefeatReturnSec}초 남음)`
                  : "막사 도착 완료!"}{" "}
                · 예비병 {unifiedRecovery.lossesToRefill}명 보충 비용:{" "}
                <strong className="text-amber-200">
                  식량 {unifiedRecovery.refillFoodCost} · 목재 {unifiedRecovery.refillWoodCost} · 철광 {unifiedRecovery.refillIronCost}
                </strong>{" "}
                · 정비 시간{" "}
                <strong className="font-mono text-sky-300">{unifiedRecovery.effectiveFullPrepSeconds}초</strong> (분당 30 회복 · 상한 90초)
              </p>
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => onDefeatRedeployChoice("IMMEDIATE")}
                className="rounded border border-amber-400/65 bg-amber-950/60 px-2.5 py-1.5 text-left transition hover:bg-amber-900/70"
              >
                <p className="text-[10.5px] font-black text-amber-200">⚡ 바로 재출격 (자원 비용 0 · 대기 0초)</p>
                <p className="text-[9.5px] text-slate-300">
                  잔여 병력 {unifiedRecovery.immediateRedeployTroops} · 체력 {unifiedRecovery.immediateRedeployStamina} 그대로 속공 재도전
                </p>
              </button>
              <button
                type="button"
                onClick={() => onDefeatRedeployChoice("FULL_PREP")}
                className="rounded border border-emerald-400/75 bg-emerald-950/65 px-2.5 py-1.5 text-left transition hover:bg-emerald-900/75"
              >
                <p className="text-[10.5px] font-black text-emerald-200">
                  ⛺ 정비 후 재출격 (실제 대기 {unifiedRecovery.effectiveFullPrepSeconds}초)
                </p>
                <p className="text-[9.5px] text-slate-300">
                  보충 비용 지불 후 {unifiedRecovery.effectiveFullPrepSeconds}초 정비 → 병력 {unifiedRecovery.fullPrepTroops + 150} · 체력 100 회복
                </p>
              </button>
            </div>
          </div>
        )}

        {/* B-12: 정비 대기 실제 카운트다운 적용 (즉시 적용 금지! 대기 중 정찰·증원·우회 제시) */}
        {step === "DEFEAT_PREP_WAITING" && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5 text-[11px]">
                {!prepCompletedReady && remainPhaseSec > 0 ? (
                  <p className="font-bold text-amber-200">
                    <Hammer className="mr-1 inline h-3.5 w-3.5 animate-pulse text-emerald-400" />
                    막사 정비 진행 중 (징병 + 체력 분당 30 동시 회복) · 잔여{" "}
                    <span className="font-mono text-white">{remainPhaseSec}초</span> (최대 90초 이내)
                  </p>
                ) : (
                  <p className="font-black text-emerald-300">
                    <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />
                    ✓ 막사 정비 완료! 병력 1,150 · 체력 100/100 복구되었습니다.
                  </p>
                )}
                {activeMidDecisionNote && (
                  <p className="text-[10px] font-bold text-emerald-300">✓ 정비 중 결정 반영: {activeMidDecisionNote}</p>
                )}
              </div>
              {prepCompletedReady || remainPhaseSec === 0 ? (
                <button
                  type="button"
                  onClick={onCompletePrepAndProceed}
                  className="tactics-btn-gold flex items-center gap-1 rounded px-3 py-1.5 text-[11px] font-black"
                >
                  재출격 목표 선택 <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <span className="rounded border border-slate-600 bg-slate-900 px-2.5 py-1 font-mono text-[10px] font-bold text-amber-200">
                  실제 정비 중 {remainPhaseSec}초
                </span>
              )}
            </div>
            {!prepCompletedReady && remainPhaseSec > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold text-slate-400">정비 대기 중 결정:</span>
                <button
                  type="button"
                  onClick={() => onMidWaitDecision("SCOUT")}
                  className="rounded border border-purple-400/65 bg-purple-950/60 px-2 py-1 text-[10px] font-bold text-purple-200"
                >
                  🔍 라이벌 진형 정찰
                </button>
                <button
                  type="button"
                  onClick={() => onMidWaitDecision("REINFORCE")}
                  className="rounded border border-emerald-400/65 bg-emerald-950/60 px-2 py-1 text-[10px] font-bold text-emerald-200"
                >
                  🛡️ 추가 예비병 증원 (+150)
                </button>
                <button
                  type="button"
                  onClick={() => onMidWaitDecision("DETOUR")}
                  className="rounded border border-sky-400/65 bg-sky-950/60 px-2 py-1 text-[10px] font-bold text-sky-200"
                >
                  🛣️ 측면 우회로 사전 확보
                </button>
              </div>
            )}
          </div>
        )}

        {/* B-5: 두 번째 목표 사슬 ① 도로 건설 목표 */}
        {step === "SECOND_CHAIN_ROAD" && (
          <div className="space-y-2">
            <div className="text-[11px]">
              <p className="font-black text-orange-300">
                🛣️ [2차 사슬 ① 도로 건설] 공성 전선 4칸 도로를 부설할 공병 규모를 결정하세요!
              </p>
              <p className="text-[10px] text-slate-300">
                공병 부대 수에 비례해 건설 속도가 빨라집니다 (완공 시 상단 도로 수치가 4/16으로 갱신됩니다).
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ROAD_ENGINEER_PLAN_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playConscriptDone();
                    onStartRoadConstruction(opt);
                  }}
                  className="rounded border border-amber-400/55 bg-[#17202C]/95 p-2 text-left transition hover:border-[#FACC15] hover:bg-[#1E2A3A]"
                >
                  <div className="flex items-center justify-between text-[10.5px] font-black text-[#FEF08A]">
                    <span>{opt.label}</span>
                    <span className="font-mono text-emerald-300">{opt.buildDurationSec}초</span>
                  </div>
                  <p className="mt-0.5 text-[9.5px] text-amber-200">{opt.costLabel}</p>
                  <p className="mt-0.5 text-[9.5px] text-slate-300">{opt.riskNote}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* B-5 진행: 도로 타일 건설 중 → 완성 표시 */}
        {step === "SECOND_CHAIN_ROAD_BUILDING" && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5 text-[11px]">
                {remainPhaseSec > 0 ? (
                  <p className="font-bold text-amber-200">
                    <Hammer className="mr-1 inline h-3.5 w-3.5 animate-bounce text-amber-400" />
                    공병 {selectedRoadOption?.engineerSquads ?? 10}부대가 공성 도로 4칸 건설 중 · 잔여{" "}
                    <span className="font-mono text-white">{remainPhaseSec}초</span>
                  </p>
                ) : (
                  <p className="font-black text-emerald-300">
                    <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />
                    ✓ 공성 도로 4칸 완성! (상단 도로 4/16 갱신 완료 · 이제 충차 운송 가능)
                  </p>
                )}
                {activeMidDecisionNote && (
                  <p className="text-[10px] font-bold text-emerald-300">✓ 결정 반영: {activeMidDecisionNote}</p>
                )}
              </div>
              {remainPhaseSec > 0 ? (
                <button
                  type="button"
                  onClick={onFinishPhaseNow}
                  className="rounded border border-emerald-400/60 bg-emerald-950/75 px-2.5 py-1 text-[10px] font-black text-emerald-200"
                >
                  도로 완공 즉시 확인
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onProceedToConvoy}
                  className="tactics-btn-gold flex items-center gap-1 rounded px-3 py-1.5 text-[11px] font-black"
                >
                  다음: 충차 운송 편성 <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            {remainPhaseSec > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold text-slate-400">건설 대기 중 결정:</span>
                <button
                  type="button"
                  onClick={() => onMidWaitDecision("SCOUT")}
                  className="rounded border border-purple-400/65 bg-purple-950/60 px-2 py-1 text-[10px] font-bold text-purple-200"
                >
                  🔍 전방 병목 정찰
                </button>
                <button
                  type="button"
                  onClick={() => onMidWaitDecision("REINFORCE")}
                  className="rounded border border-emerald-400/65 bg-emerald-950/60 px-2 py-1 text-[10px] font-bold text-emerald-200"
                >
                  🛡️ 호위 예비병 증원 (+150)
                </button>
                <button
                  type="button"
                  onClick={() => onMidWaitDecision("DETOUR")}
                  className="rounded border border-sky-400/65 bg-sky-950/60 px-2 py-1 text-[10px] font-bold text-sky-200"
                >
                  🛣️ 우회 보급로 확보
                </button>
              </div>
            )}
          </div>
        )}

        {/* B-6: 충차 운송 호위 편성 결정 */}
        {step === "SECOND_CHAIN_CONVOY" && (
          <div className="space-y-2">
            <div className="text-[11px]">
              <p className="font-black text-orange-300">
                🚛 [2차 사슬 ② 충차 운송] 완공된 도로 위로 보강 충차를 운송합니다. 호위 부대 편성을 결정하세요!
              </p>
              <p className="text-[10px] text-slate-300">
                충차 1대 제작비(식 {SIEGE_DAY2_SINK_COSTS.RAM_CRAFT_PER_UNIT.food.toLocaleString()} · 목{" "}
                {SIEGE_DAY2_SINK_COSTS.RAM_CRAFT_PER_UNIT.wood.toLocaleString()} · 철{" "}
                {SIEGE_DAY2_SINK_COSTS.RAM_CRAFT_PER_UNIT.iron.toLocaleString()} · 석{" "}
                {SIEGE_DAY2_SINK_COSTS.RAM_CRAFT_PER_UNIT.stone.toLocaleString()}) + 호위 보급비가 소비됩니다.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
              {CONVOY_ESCORT_OPTIONS.map((opt) => {
                const evalRes = evaluateSiegeConvoyMovement({
                  engineType: "SIEGE_RAM",
                  convoySquadCount: opt.convoySquadCount,
                  escortSquadCount: opt.escortSquadCount,
                  targetTile: { terrain: "PLAIN", isRoad: true, ownerPlayerId: "me" },
                });
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playMarchCavalry();
                      onStartConvoyAndAmbush(opt);
                    }}
                    className="rounded border border-[#BDA06E]/55 bg-[#17202C]/95 p-2 text-left transition hover:border-[#FACC15] hover:bg-[#1E2A3A]"
                  >
                    <p className="text-[10.5px] font-black text-[#FEF08A]">{opt.label}</p>
                    <p className="mt-0.5 font-mono text-[9.5px] font-bold text-amber-200">
                      {opt.supplyCostLabel}
                    </p>
                    <p className="mt-0.5 font-mono text-[9.5px] font-bold text-sky-300">
                      속도 배율 ×{evalRes.speedMultiplier.toFixed(2)} · 체력 -{opt.staminaExtraCost}
                    </p>
                    <p className="mt-0.5 whitespace-normal break-keep text-[9.5px] leading-snug text-slate-300">
                      {opt.summary}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* A-6 & B-7: 관문/부두 병목 교전 → 격파 성공 문구 선명히 표시 후 다음 단계 버튼으로 이동! */}
        {step === "SECOND_CHAIN_AMBUSH" && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5 text-[11px]">
                {!ambushCleared ? (
                  <>
                    <p className="font-black text-rose-300">
                      <Flame className="mr-1 inline h-3.5 w-3.5 animate-pulse text-orange-400" />
                      ⚠️ [2차 사슬 ③ 병목 습격 예고] 관문 병목에서 적 기습대(병력 750) 출현! 호위 교전 잔여{" "}
                      <span className="font-mono text-white">{remainPhaseSec}초</span>
                    </p>
                    <p className="text-[10px] text-slate-300">
                      편성: <strong>{selectedEscortOption?.label ?? "균형 호위"}</strong>
                      {activeMidDecisionNote ? ` · ✓ ${activeMidDecisionNote}` : " · 대기 중 정찰·증원·우회로 피해를 줄이세요!"}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-black text-emerald-300">
                      <Trophy className="mr-1 inline h-3.5 w-3.5 text-amber-300" />
                      🏆 관문 병목 AI 습격 격파 성공! (적 기습대 750 격퇴 · 보강 충차 무사 통과)
                    </p>
                    <p className="text-[10px] text-amber-100">
                      충차가 {primaryCityName} 성문 앞에 도착했습니다. 이제 성벽 1틱 공방에 돌입하세요!
                    </p>
                  </>
                )}
              </div>
              {!ambushCleared ? (
                <button
                  type="button"
                  onClick={onFinishPhaseNow}
                  className="rounded border border-emerald-400/60 bg-emerald-950/75 px-2.5 py-1 text-[10px] font-black text-emerald-200"
                >
                  호위 교전 결과 확인
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onProceedToOneTick}
                  className="tactics-btn-gold flex items-center gap-1 rounded px-3 py-1.5 text-[11px] font-black"
                >
                  다음: 성벽 1틱 공방 돌입 <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            {!ambushCleared && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold text-slate-400">습격 대응 결정:</span>
                <button
                  type="button"
                  onClick={() => onMidWaitDecision("SCOUT")}
                  className="rounded border border-purple-400/65 bg-purple-950/60 px-2 py-1 text-[10px] font-bold text-purple-200"
                >
                  🔍 매복 위치 정찰
                </button>
                <button
                  type="button"
                  onClick={() => onMidWaitDecision("REINFORCE")}
                  className="rounded border border-emerald-400/65 bg-emerald-950/60 px-2 py-1 text-[10px] font-bold text-emerald-200"
                >
                  🛡️ 호위대 긴급 증원 (+150)
                </button>
                <button
                  type="button"
                  onClick={() => onMidWaitDecision("DETOUR")}
                  className="rounded border border-sky-400/65 bg-sky-950/60 px-2 py-1 text-[10px] font-bold text-sky-200"
                >
                  🛣️ 측면 교란 우회
                </button>
              </div>
            )}
          </div>
        )}

        {/* A-1 & B-8: 성벽 1틱 공방 실제 플레이 — 원거리 차단 인라인 피드백 + 근접 투입 버튼 */}
        {step === "SECOND_CHAIN_ONE_TICK" && (
          <div className="space-y-2">
            <div className="text-[11px]">
              <p className="font-black text-rose-300">
                🛡️ [2차 사슬 ④ 성벽 1틱 공방] {primaryCityName} 성벽 내구도 5% 임계선 도달!
              </p>
              <p className="mt-0.5 text-[10px] text-amber-100">
                수비군 격파 완료 — 지금 <strong>[⚔ 근접 막타 투입!]</strong> 타이밍 버튼을 눌러 성벽을 직접 함락하세요!
              </p>
              {oneTickFeedbackText && (
                <div className="mt-1.5 rounded border border-rose-400/75 bg-rose-950/80 px-2.5 py-1.5 text-[10.5px] font-black text-rose-200">
                  ⚠️ {oneTickFeedbackText}
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => onTryOneTickAttack("RANGED_SQUAD")}
                className="rounded border border-slate-500 bg-slate-900 px-3 py-1.5 text-[10.5px] font-bold text-slate-200 hover:bg-slate-800"
              >
                🏹 원거리 사격 시도 (차단 확인)
              </button>
              <button
                type="button"
                onClick={() => onTryOneTickAttack("FINAL_TICK_ASSAULT")}
                className="tactics-btn-gold flex animate-pulse items-center gap-1 rounded px-3.5 py-1.5 text-[11.5px] font-black shadow-[0_0_20px_rgba(250,204,21,0.55)]"
              >
                <Swords className="h-4 w-4" />⚔ 근접 막타 투입! (1틱 함락)
              </button>
            </div>
          </div>
        )}

        {/* A-3 & A-10 & B-9: 공성 성공 마무리 — 통일된 기부처/물품 + 루프 완주 한 줄 요약 */}
        {step === "SECOND_CHAIN_FINALE" && (
          <div className="space-y-2">
            <div className="rounded border border-emerald-400/50 bg-emerald-950/50 px-2.5 py-1.5 text-[10.5px] font-black text-emerald-200">
              📊 루프 완주 요약: 누적 교전 {totalBattlesFought}회 · 누적 병력 손실 {totalLosses.toLocaleString()}명 · 기부 확정 [{primaryCityName} · {primaryDonationItem} → {primaryDonationRecipient}]
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5 text-[11px]">
                <p className="font-bold text-emerald-300">
                  <Gift className="mr-1 inline h-3.5 w-3.5 text-amber-300" />
                  기부물품 개시: {primaryDonationItem} (기부처: {primaryDonationRecipient})
                </p>
                <p className="text-[10px] text-amber-100">
                  🚩 <strong>다음 시즌 목표:</strong> 연맹 집결 3성채 동시 공략 · 주성 Lv.10 · 천하 패업 랭킹 진입
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {onOpenSeasonFinale && (
                  <button
                    type="button"
                    onClick={onOpenSeasonFinale}
                    className="rounded border border-emerald-400/75 bg-emerald-950/80 px-2.5 py-1.5 text-[10.5px] font-black text-emerald-200 hover:bg-emerald-900/80"
                  >
                    🏆 72h 시즌 종료 결산 · 사전 등록
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onLaunchSiegeOrStreak("SIEGE")}
                  className="rounded border border-orange-400/75 bg-orange-950/80 px-2.5 py-1.5 text-[10px] font-black text-orange-200"
                >
                  🏰 공성 4단계 다시보기
                </button>
                <button
                  type="button"
                  onClick={() => onLaunchSiegeOrStreak("STREAK")}
                  className="tactics-btn-gold rounded px-2.5 py-1.5 text-[10.5px] font-black"
                >
                  👑 천하무쌍(10연참+) 체험
                </button>
                {seenSiegeShowcase && seenStreakShowcase && (
                  <button
                    type="button"
                    onClick={onDismissLoop}
                    className="flex items-center gap-1 rounded border border-emerald-400 bg-emerald-600 px-2.5 py-1.5 text-[10.5px] font-black text-slate-950"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    루프 완주 완료
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
