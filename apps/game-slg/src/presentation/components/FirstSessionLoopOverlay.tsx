"use client";

import { useMemo, useState } from "react";
import { useSharedNowMs } from "../hooks/useSharedClock";
import {
  ArrowRight,
  CalendarClock,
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
  GUEST_START_PRESETS,
  type GuestStartPresetId,
} from "@/application/guest-local-engine";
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
  readonly isGuestPreview?: boolean;
  readonly seenSiegeShowcase: boolean;
  readonly seenStreakShowcase: boolean;
  readonly onPickStarter: (
    choice: StarterGeneralChoice,
    factionId: SeasonFactionId,
    roleId: SeasonRoleId,
    startPresetId?: GuestStartPresetId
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
  selectedRoadOption: _selectedRoadOption,
  selectedEscortOption: _selectedEscortOption,
  primaryCityName,
  primaryDonationItem,
  primaryDonationRecipient,
  initialLoungeSelection = null,
  participantSummary = null,
  isGuestPreview = false,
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
  const timedSteps: ReadonlyArray<FirstSessionStep> = [
    "FIRST_TARGET",
    "MARCHING_AND_BATTLE",
    "REDEPLOY_BATTLE",
    "DEFEAT_RETURN",
    "DEFEAT_PREP_WAITING",
    "SECOND_CHAIN_ROAD_BUILDING",
    "SECOND_CHAIN_AMBUSH",
  ];
  const nowMs = useSharedNowMs(500, timedSteps.includes(step));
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
  const [selectedStartPreset, setSelectedStartPreset] = useState<GuestStartPresetId>("DAY1_START");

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
          <div className="flex items-start justify-between gap-2 border-b border-[#BDA06E]/35 bg-[#17202D] px-4 py-2.5">
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950">
                  <CalendarClock className="h-3 w-3" /> 72h 3일천하
                </span>
                <span className="rounded border border-emerald-400/55 bg-emerald-950/70 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-200">
                  공병·운송 ×1.5
                </span>
                <span className="rounded border border-sky-400/50 bg-sky-950/70 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-200">
                  상한 1,000 · Lv.30 · 2★
                </span>
              </div>
              <h2 className="mt-1 font-serif text-base font-black text-[#FEF08A]">
                세력 · 역할 · 무장 선택
              </h2>
            </div>
            <button
              type="button"
              onClick={onDismissLoop}
              aria-label="닫기"
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              title="닫기"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-3 overflow-y-auto p-3.5">
            {/* 게스트 DEMO 전용: 테스트 시작 지점 선택 (Day 1 / Day 2 공성 준비 / Day 3 최종 공성 직전) */}
            {isGuestPreview && (
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-1">
                  <p className="text-[11px] font-black text-sky-300">🎯 테스트 시작 지점 (게스트 전용)</p>
                  <span className="font-mono text-[9.5px] text-slate-400">플레이 중 언제든 리셋 가능</span>
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                  {GUEST_START_PRESETS.map((preset) => {
                    const active = selectedStartPreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setSelectedStartPreset(preset.id);
                        }}
                        className={`rounded-[4px] border p-2 text-left transition ${
                          active
                            ? "border-sky-300 bg-sky-950/55 shadow-[0_0_14px_rgba(56,189,248,0.2)]"
                            : "border-slate-700/80 bg-[#18202C] hover:border-slate-500"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-black text-white">{preset.title}</span>
                          {active && <span className="text-[10px] font-black text-sky-300">✓</span>}
                        </div>
                        <p className="mt-0.5 font-mono text-[9.5px] text-sky-200/90">{preset.summary}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ① 세력 선택 */}
            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
                <p className="text-[11px] font-black text-amber-200">1. 세력</p>
                {participantSummary && (
                  <span className="rounded border border-sky-400/40 bg-sky-950/60 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-200">
                    {participantSummary.totalHumans}명 · 위{participantSummary.weiCount}/촉{participantSummary.shuCount}/오{participantSummary.wuCount}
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
                          <p className="text-[10px] text-sky-200">{f.specialty}</p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ② 역할 선택 */}
            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
                <p className="text-[11px] font-black text-amber-200">2. 역할</p>
                <span className="font-mono text-[10px] font-bold text-emerald-300">공병·운송 ×1.5</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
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
                      className={`rounded-[4px] border p-2 text-left transition ${
                        active
                          ? role.f2pBoosted
                            ? "border-emerald-300 bg-emerald-950/45"
                            : "border-[#FACC15] bg-amber-950/35"
                          : "border-slate-700/80 bg-[#18202C] hover:border-slate-500"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-black text-white">{role.name}</span>
                        <span
                          className={`inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[9px] font-black ${
                            role.f2pBoosted
                              ? "border border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
                              : "bg-slate-800 text-slate-300"
                          }`}
                        >
                          {role.f2pBoosted && <Medal className="h-2.5 w-2.5" />}
                          ×{role.rankingMultiplier.toFixed(1)}
                        </span>
                      </div>
                      <p className="mt-0.5 break-keep text-[9.5px] leading-snug text-amber-200/90">{role.dayFocus}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ③ 무장 3택 1 */}
            <div>
              <p className="mb-1.5 text-[11px] font-black text-amber-200">3. 무장 (3택 1)</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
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
                      className={`group flex flex-col justify-between rounded-[4px] border p-2 text-left transition ${
                        active
                          ? "border-[#FACC15] bg-[#232D3C]"
                          : "border-[#BDA06E]/45 bg-[#1A222E]/95 hover:border-[#FACC15]/70"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={g.portraitUrl}
                          alt={g.name}
                          className="h-10 w-10 rounded-full border-2 border-[#D4AF37] object-cover"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-black text-white">{g.name}</p>
                          <p className="font-mono text-[10px] text-sky-200">
                            {g.troopLabel} · ⚔️{g.startingPower.toLocaleString()}
                          </p>
                          <p className="truncate text-[10px] font-bold text-emerald-300">{g.skillName}</p>
                        </div>
                      </div>
                      <div
                        className={`mt-1.5 rounded-[3px] py-0.5 text-center text-[10px] font-black ${
                          active
                            ? "bg-amber-400 text-slate-950"
                            : "border border-slate-600 bg-slate-900 text-slate-300"
                        }`}
                      >
                        {active ? "✓" : "선택"}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#BDA06E]/35 bg-[#161E2B] px-4 py-2.5">
            <div className="text-[11px] text-slate-200">
              <strong className="text-amber-300">{pickedFaction.shortName}</strong> ·{" "}
              <strong className={pickedRole.f2pBoosted ? "text-emerald-300" : "text-white"}>
                {pickedRole.name}
              </strong>{" "}
              · <strong className="text-[#FEF08A]">{pickedGeneral.name}</strong>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playFanfare(false);
                onPickStarter(
                  pickedGeneral,
                  selectedFactionId,
                  selectedRoleId,
                  isGuestPreview ? selectedStartPreset : undefined
                );
              }}
              className="tactics-btn-gold flex items-center gap-1.5 rounded-[4px] px-5 py-1.5 text-xs font-black"
            >
              <Swords className="h-4 w-4" /> 참전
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
    <div className="pointer-events-none fixed inset-x-0 bottom-[82px] z-[26] flex justify-center px-2.5 sm:bottom-[76px] sm:px-3 md:pl-[260px] md:pr-[240px]">
      <div className="pointer-events-auto max-h-[44vh] w-full max-w-lg overflow-y-auto rounded-xl border border-amber-400/65 bg-[#101620]/96 px-3.5 py-2.5 text-xs text-slate-100 shadow-[0_12px_36px_rgba(0,0,0,0.85)] backdrop-blur-md">
        {/* 상단 진행 헤더 (용어: 병력 통일 + 자원 소비/보상 내역 배지) */}
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/70 pb-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded px-2 py-0.5 text-[10px] font-black text-slate-950 ${
                isSecondChain ? "bg-orange-400" : "bg-amber-400"
              }`}
            >
              {isSecondChain ? "공성 사슬" : "입문"}
            </span>
            {starter && (
              <span className="font-mono text-[11px] font-bold text-amber-200">
                {starter.name} · ⚔️<strong className="text-white">{currentTroops.toLocaleString()}</strong> ·{" "}
                <Heart className="inline h-3 w-3 text-emerald-400" />
                <strong className="text-emerald-300">{currentStamina}</strong> · {totalBattlesFought}전
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onDismissLoop}
            className="rounded border border-slate-600 px-2 py-0.5 text-[10px] font-bold text-slate-300 hover:bg-slate-800"
          >
            닫기
          </button>
        </div>

        {lastResourceReceipt && (
          <div className="mb-1.5 rounded border border-sky-400/35 bg-sky-950/40 px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-200">
            💰 {lastResourceReceipt}
          </div>
        )}

        {/* Step 2: 첫 목표 */}
        {step === "FIRST_TARGET" && (
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-bold text-[#FEF08A]">
                <MapPin className="mr-1 inline h-3.5 w-3.5 text-amber-400" />
                {firstTarget?.label ?? "자원지"} · <span className="font-mono">{dist}칸 · 수비 {PLAYER_LOOP_NUMBERS.FIRST_DEFENSE_POWER}</span>
              </p>
              <button
                type="button"
                onClick={onFocusFirstTarget}
                className="rounded border border-amber-400/60 bg-slate-900 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-200 hover:bg-amber-950/60"
              >
                🎯 이동
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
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
                      <span>{plan.label}</span>
                      <span className="font-mono">{plan.marchSeconds}초</span>
                    </div>
                    <p className="mt-0.5 font-mono text-[9.5px] opacity-90">
                      💀{plan.expectedLossMin}~{plan.expectedLossMax} ({plan.expectedLossPctLabel}) · ⚡-{plan.staminaCost}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-slate-300">
              <span>⏱ {arrivalStr} · 교전 {PLAYER_LOOP_NUMBERS.BATTLE_DURATION_DEFAULT_SEC}초</span>
              <button
                type="button"
                onClick={() => onDispatchFirstBattle(routeMode)}
                className="tactics-btn-gold flex items-center gap-1 rounded px-3.5 py-1 text-[11px] font-black"
              >
                <Swords className="h-3.5 w-3.5" /> 출진
              </button>
            </div>
          </div>
        )}

        {/* 행군/교전 진행 중 */}
        {(step === "MARCHING_AND_BATTLE" || step === "REDEPLOY_BATTLE") && (
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px]">
                <p className="font-bold text-amber-200">
                  <Flame className="mr-1 inline h-3.5 w-3.5 animate-pulse text-orange-400" />
                  {activeBattleLabel ?? "교전"} · <span className="font-mono text-white">{remainPhaseSec}초</span>
                </p>
                {activeMidDecisionNote && (
                  <p className="text-[10px] font-bold text-emerald-300">✓ {activeMidDecisionNote}</p>
                )}
              </div>
              <button
                type="button"
                onClick={onFinishPhaseNow}
                className="rounded border border-emerald-400/60 bg-emerald-950/75 px-2.5 py-1 text-[10px] font-black text-emerald-200 hover:bg-emerald-900/80"
              >
                확인
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onMidWaitDecision("SCOUT")}
                className="rounded border border-purple-400/65 bg-purple-950/60 px-2 py-1 text-[10px] font-bold text-purple-200"
              >
                🔍 정찰 (-10%)
              </button>
              <button
                type="button"
                onClick={() => onMidWaitDecision("DETOUR")}
                className="rounded border border-sky-400/65 bg-sky-950/60 px-2 py-1 text-[10px] font-bold text-sky-200"
              >
                🛣️ 우회 (-20%)
              </button>
              <button
                type="button"
                onClick={() => onMidWaitDecision("REINFORCE")}
                className="rounded border border-emerald-400/65 bg-emerald-950/60 px-2 py-1 text-[10px] font-bold text-emerald-200"
              >
                🛡️ 증원 (+150)
              </button>
              <button
                type="button"
                onClick={() => onMidWaitDecision("CANCEL")}
                className="rounded border border-amber-400/65 bg-amber-950/60 px-2 py-1 text-[10px] font-bold text-amber-200"
              >
                ↩ 취소
              </button>
            </div>
          </div>
        )}

        {/* Step 3: 첫 전투 승리 보상 선택 */}
        {step === "VICTORY_REWARD" && battleSummary && (
          <div className="space-y-1.5">
            <p className="font-mono text-[11px] font-black text-emerald-300">
              <Trophy className="mr-1 inline h-3.5 w-3.5 text-amber-300" />
              승리! 💀-{battleSummary.losses} ({formatPct1(battleSummary.lossPct)}) · 🌾+{battleSummary.rewardFood} 🪵+{battleSummary.rewardWood}
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {FIRST_VICTORY_RESOURCE_CHOICES.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playConscriptDone();
                    onSelectVictoryInvestment(opt.id);
                  }}
                  className="rounded border border-[#BDA06E]/55 bg-[#17202C]/95 p-2 text-left transition hover:border-[#FACC15]"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-black text-[#FEF08A]">{opt.title}</span>
                    <span className="font-mono text-[9.5px] text-amber-300">{opt.costLabel}</span>
                  </div>
                  <p className="mt-0.5 text-[10px] font-bold text-emerald-300">{opt.immediateEffect}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Step 4: 정비 완료 → 순찰 / 라이벌 */}
        {step === "BARRACKS_REDEPLOY" && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-bold text-emerald-300">
              <Hammer className="mr-1 inline h-3.5 w-3.5 text-amber-300" />
              {investmentChoice === "RECRUIT_BOOST" ? "징병 완료" : "막사 완공 (+30/분)"} · 정비 {unifiedRecovery.effectiveFullPrepSeconds}초
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onRedeployRealBattle("PATROL")}
                className="rounded border border-emerald-400/60 bg-emerald-950/75 px-2.5 py-1 text-[10.5px] font-black text-emerald-200"
              >
                <Shield className="mr-1 inline h-3 w-3" /> 순찰 (800)
              </button>
              <button
                type="button"
                onClick={() => onRedeployRealBattle("RIVAL")}
                className="rounded border border-rose-400/60 bg-rose-950/75 px-2.5 py-1 text-[10.5px] font-black text-rose-200"
              >
                <Swords className="mr-1 inline h-3 w-3" /> 라이벌 (1,200)
              </button>
            </div>
          </div>
        )}

        {/* 순찰 승리 / 재출격 */}
        {step === "PATROL_VICTORY_NEXT" && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-[11px] font-black text-emerald-300">
              {redeployBannerMode === "PATROL_WIN" && battleSummary
                ? `🏆 순찰 승리 · 💀-${battleSummary.losses}(${formatPct1(battleSummary.lossPct)}) · ${totalBattlesFought}/3전`
                : redeployBannerMode === "POST_PREP"
                  ? `✓ 정비 완료 · ⚔️${currentTroops.toLocaleString()} · ⚡${currentStamina} · ${totalBattlesFought}/3전`
                  : `⚔️ 재출격 준비 · ⚔️${currentTroops.toLocaleString()} · ⚡${currentStamina} · ${totalBattlesFought}/3전`}
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onRedeployRealBattle("PATROL")}
                className="rounded border border-emerald-400/55 bg-emerald-950/65 px-2.5 py-1 text-[10.5px] font-bold text-emerald-200"
              >
                순찰 (800)
              </button>
              <button
                type="button"
                onClick={() => onRedeployRealBattle("RIVAL")}
                className="tactics-btn-gold flex items-center gap-1 rounded px-3 py-1 text-[11px] font-black"
              >
                <Swords className="h-3.5 w-3.5" /> 라이벌 (1,200)
              </button>
            </div>
          </div>
        )}

        {/* 패배 복구 2택 */}
        {step === "DEFEAT_RETURN" && battleSummary && (
          <div className="space-y-1.5">
            <p className="font-mono text-[11px] font-black text-orange-300">
              <RotateCcw className="mr-1 inline h-3.5 w-3.5" />
              패배 💀-{battleSummary.losses}({formatPct1(battleSummary.lossPct)}) ·{" "}
              {remainDefeatReturnSec > 0 ? `귀환 ${remainDefeatReturnSec}초` : "도착"} · 보충 🌾{unifiedRecovery.refillFoodCost} 🪵{unifiedRecovery.refillWoodCost} ⛏{unifiedRecovery.refillIronCost}
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onDefeatRedeployChoice("IMMEDIATE")}
                className="rounded border border-amber-400/65 bg-amber-950/60 px-2.5 py-1.5 text-left hover:bg-amber-900/70"
              >
                <p className="text-[10.5px] font-black text-amber-200">⚡ 재출격 (0초)</p>
                <p className="font-mono text-[9.5px] text-slate-300">
                  ⚔️{unifiedRecovery.immediateRedeployTroops} · ⚡{unifiedRecovery.immediateRedeployStamina}
                </p>
              </button>
              <button
                type="button"
                onClick={() => onDefeatRedeployChoice("FULL_PREP")}
                className="rounded border border-emerald-400/75 bg-emerald-950/65 px-2.5 py-1.5 text-left hover:bg-emerald-900/75"
              >
                <p className="text-[10.5px] font-black text-emerald-200">
                  ⛺ 정비 ({unifiedRecovery.effectiveFullPrepSeconds}초)
                </p>
                <p className="font-mono text-[9.5px] text-slate-300">
                  ⚔️{unifiedRecovery.fullPrepTroops + 150} · ⚡100
                </p>
              </button>
            </div>
          </div>
        )}

        {/* 정비 대기 */}
        {step === "DEFEAT_PREP_WAITING" && (
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-bold text-amber-200">
                {!prepCompletedReady && remainPhaseSec > 0
                  ? `⛺ 정비 중 · ${remainPhaseSec}초`
                  : "✓ 정비 완료 · ⚔️1,150 · ⚡100"}
                {activeMidDecisionNote ? ` · ✓ ${activeMidDecisionNote}` : ""}
              </p>
              {prepCompletedReady || remainPhaseSec === 0 ? (
                <button
                  type="button"
                  onClick={onCompletePrepAndProceed}
                  className="tactics-btn-gold flex items-center gap-1 rounded px-3 py-1 text-[11px] font-black"
                >
                  재출격 <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <span className="rounded border border-slate-600 bg-slate-900 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                  ⏱ {remainPhaseSec}초
                </span>
              )}
            </div>
            {!prepCompletedReady && remainPhaseSec > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onMidWaitDecision("SCOUT")}
                  className="rounded border border-purple-400/65 bg-purple-950/60 px-2 py-1 text-[10px] font-bold text-purple-200"
                >
                  🔍 정찰
                </button>
                <button
                  type="button"
                  onClick={() => onMidWaitDecision("REINFORCE")}
                  className="rounded border border-emerald-400/65 bg-emerald-950/60 px-2 py-1 text-[10px] font-bold text-emerald-200"
                >
                  🛡️ 증원 (+150)
                </button>
                <button
                  type="button"
                  onClick={() => onMidWaitDecision("DETOUR")}
                  className="rounded border border-sky-400/65 bg-sky-950/60 px-2 py-1 text-[10px] font-bold text-sky-200"
                >
                  🛣️ 우회
                </button>
              </div>
            )}
          </div>
        )}

        {/* 2차 사슬 ① 도로 건설 */}
        {step === "SECOND_CHAIN_ROAD" && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-black text-orange-300">🛣️ ① 공성 도로 4칸 건설</p>
            <div className="grid grid-cols-2 gap-1.5">
              {ROAD_ENGINEER_PLAN_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playConscriptDone();
                    onStartRoadConstruction(opt);
                  }}
                  className="rounded border border-amber-400/55 bg-[#17202C]/95 p-2 text-left hover:border-[#FACC15]"
                >
                  <div className="flex items-center justify-between text-[10.5px] font-black text-[#FEF08A]">
                    <span>{opt.label}</span>
                    <span className="font-mono text-emerald-300">{opt.buildDurationSec}초</span>
                  </div>
                  <p className="mt-0.5 font-mono text-[9.5px] text-amber-200">{opt.costLabel}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 도로 건설 중 */}
        {step === "SECOND_CHAIN_ROAD_BUILDING" && (
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-bold text-amber-200">
                {remainPhaseSec > 0 ? `🛣️ 도로 건설 중 · ${remainPhaseSec}초` : "✓ 도로 4/16 완공"}
                {activeMidDecisionNote ? ` · ✓ ${activeMidDecisionNote}` : ""}
              </p>
              {remainPhaseSec > 0 ? (
                <button
                  type="button"
                  onClick={onFinishPhaseNow}
                  className="rounded border border-emerald-400/60 bg-emerald-950/75 px-2.5 py-1 text-[10px] font-black text-emerald-200"
                >
                  확인
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onProceedToConvoy}
                  className="tactics-btn-gold flex items-center gap-1 rounded px-3 py-1 text-[11px] font-black"
                >
                  충차 <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            {remainPhaseSec > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onMidWaitDecision("SCOUT")}
                  className="rounded border border-purple-400/65 bg-purple-950/60 px-2 py-1 text-[10px] font-bold text-purple-200"
                >
                  🔍 정찰
                </button>
                <button
                  type="button"
                  onClick={() => onMidWaitDecision("REINFORCE")}
                  className="rounded border border-emerald-400/65 bg-emerald-950/60 px-2 py-1 text-[10px] font-bold text-emerald-200"
                >
                  🛡️ 증원 (+150)
                </button>
                <button
                  type="button"
                  onClick={() => onMidWaitDecision("DETOUR")}
                  className="rounded border border-sky-400/65 bg-sky-950/60 px-2 py-1 text-[10px] font-bold text-sky-200"
                >
                  🛣️ 우회
                </button>
              </div>
            )}
          </div>
        )}

        {/* ② 충차 운송 */}
        {step === "SECOND_CHAIN_CONVOY" && (
          <div className="space-y-1.5">
            <p className="font-mono text-[11px] font-black text-orange-300">
              🚛 ② 충차 운송 (제작 🌾{SIEGE_DAY2_SINK_COSTS.RAM_CRAFT_PER_UNIT.food.toLocaleString()} 🪵
              {SIEGE_DAY2_SINK_COSTS.RAM_CRAFT_PER_UNIT.wood.toLocaleString()} ⛏
              {SIEGE_DAY2_SINK_COSTS.RAM_CRAFT_PER_UNIT.iron.toLocaleString()} 🪨
              {SIEGE_DAY2_SINK_COSTS.RAM_CRAFT_PER_UNIT.stone.toLocaleString()})
            </p>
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
                    className="rounded border border-[#BDA06E]/55 bg-[#17202C]/95 p-2 text-left hover:border-[#FACC15]"
                  >
                    <p className="text-[10.5px] font-black text-[#FEF08A]">{opt.label}</p>
                    <p className="mt-0.5 font-mono text-[9.5px] text-amber-200">{opt.supplyCostLabel}</p>
                    <p className="font-mono text-[9.5px] text-sky-300">
                      ×{evalRes.speedMultiplier.toFixed(2)} · ⚡-{opt.staminaExtraCost}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ③ 병목 습격 */}
        {step === "SECOND_CHAIN_AMBUSH" && (
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-black text-rose-300">
                {!ambushCleared
                  ? `⚠️ ③ 병목 습격 (적 750) · ${remainPhaseSec}초`
                  : `🏆 습격 격파 · ${primaryCityName} 도착`}
                {activeMidDecisionNote ? ` · ✓ ${activeMidDecisionNote}` : ""}
              </p>
              {!ambushCleared ? (
                <button
                  type="button"
                  onClick={onFinishPhaseNow}
                  className="rounded border border-emerald-400/60 bg-emerald-950/75 px-2.5 py-1 text-[10px] font-black text-emerald-200"
                >
                  확인
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onProceedToOneTick}
                  className="tactics-btn-gold flex items-center gap-1 rounded px-3 py-1 text-[11px] font-black"
                >
                  1틱 공방 <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            {!ambushCleared && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onMidWaitDecision("SCOUT")}
                  className="rounded border border-purple-400/65 bg-purple-950/60 px-2 py-1 text-[10px] font-bold text-purple-200"
                >
                  🔍 정찰
                </button>
                <button
                  type="button"
                  onClick={() => onMidWaitDecision("REINFORCE")}
                  className="rounded border border-emerald-400/65 bg-emerald-950/60 px-2 py-1 text-[10px] font-bold text-emerald-200"
                >
                  🛡️ 증원 (+150)
                </button>
                <button
                  type="button"
                  onClick={() => onMidWaitDecision("DETOUR")}
                  className="rounded border border-sky-400/65 bg-sky-950/60 px-2 py-1 text-[10px] font-bold text-sky-200"
                >
                  🛣️ 우회
                </button>
              </div>
            )}
          </div>
        )}

        {/* A-1 & B-8: 성벽 1틱 공방 실제 플레이 — 원거리 차단 인라인 피드백 + 근접 투입 버튼 */}
        {step === "SECOND_CHAIN_ONE_TICK" && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-black text-rose-300">
              🛡️ ④ {primaryCityName} 성벽 5% 임계 · 근접 막타 필수
            </p>
            {oneTickFeedbackText && (
              <div className="rounded border border-rose-400/75 bg-rose-950/80 px-2.5 py-1 text-[10.5px] font-black text-rose-200">
                ⚠️ {oneTickFeedbackText}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => onTryOneTickAttack("RANGED_SQUAD")}
                className="rounded border border-slate-500 bg-slate-900 px-3 py-1 text-[10.5px] font-bold text-slate-200 hover:bg-slate-800"
              >
                🏹 사격
              </button>
              <button
                type="button"
                onClick={() => onTryOneTickAttack("FINAL_TICK_ASSAULT")}
                className="tactics-btn-gold flex animate-pulse items-center gap-1 rounded px-3.5 py-1 text-[11px] font-black"
              >
                <Swords className="h-3.5 w-3.5" /> 막타
              </button>
            </div>
          </div>
        )}

        {/* A-3 & A-10 & B-9: 공성 성공 마무리 — 통일된 기부처/물품 + 루프 완주 한 줄 요약 */}
        {step === "SECOND_CHAIN_FINALE" && (
          <div className="space-y-2">
            <div className="rounded border border-emerald-400/50 bg-emerald-950/50 px-2.5 py-1 font-mono text-[10.5px] font-black text-emerald-200">
              📊 {totalBattlesFought}전 · 💀{totalLosses.toLocaleString()} · 🎁 {primaryCityName} {primaryDonationItem} ({primaryDonationRecipient})
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-bold text-emerald-300">
                <Gift className="mr-1 inline h-3.5 w-3.5 text-amber-300" />
                {primaryDonationItem} · {primaryDonationRecipient}
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {onOpenSeasonFinale && (
                  <button
                    type="button"
                    onClick={onOpenSeasonFinale}
                    className="rounded border border-emerald-400/75 bg-emerald-950/80 px-2.5 py-1.5 text-[10.5px] font-black text-emerald-200 hover:bg-emerald-900/80"
                  >
                    🏆 결산
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onLaunchSiegeOrStreak("SIEGE")}
                  className="rounded border border-orange-400/75 bg-orange-950/80 px-2.5 py-1.5 text-[10px] font-black text-orange-200"
                >
                  🏰 공성
                </button>
                <button
                  type="button"
                  onClick={() => onLaunchSiegeOrStreak("STREAK")}
                  className="tactics-btn-gold rounded px-2.5 py-1.5 text-[10.5px] font-black"
                >
                  👑 연참
                </button>
                {seenSiegeShowcase && seenStreakShowcase && (
                  <button
                    type="button"
                    onClick={onDismissLoop}
                    className="flex items-center gap-1 rounded border border-emerald-400 bg-emerald-600 px-2.5 py-1.5 text-[10.5px] font-black text-slate-950"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    완료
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
