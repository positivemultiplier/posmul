"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Castle,
  CheckCircle2,
  Flame,
  Hammer,
  Heart,
  MapPin,
  RotateCcw,
  Shield,
  Swords,
  Trophy,
  X,
} from "lucide-react";
import {
  calculateBarracksRecoverySeconds,
  computeEffectiveReadyDelaySeconds,
  FIRST_VICTORY_RESOURCE_CHOICES,
  PLAYER_LOOP_NUMBERS,
  predictMarchRoutePlans,
  STARTER_GENERAL_CHOICES,
  type FirstLoopTargetTile,
  type FirstVictoryInvestmentChoice,
  type MarchRouteMode,
  type StarterGeneralChoice,
} from "@/domain/services/player-loop-config";
import { soundEngine } from "../assets/sound-engine";

export type FirstSessionStep =
  | "PICK_STARTER"
  | "FIRST_TARGET"
  | "MARCHING_AND_BATTLE"
  | "VICTORY_REWARD"
  | "BARRACKS_REDEPLOY"
  | "REDEPLOY_BATTLE"
  | "DEFEAT_RETURN"
  | "SIEGE_SHOWCASE"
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
  readonly currentStamina: number;
  readonly currentTroops: number;
  readonly battleEndsAtMs: number | null;
  readonly defeatReturnEndsAtMs: number | null;
  readonly investmentChoice: FirstVictoryInvestmentChoice | null;
  readonly seenSiegeShowcase: boolean;
  readonly seenStreakShowcase: boolean;
  readonly onPickStarter: (choice: StarterGeneralChoice) => void;
  readonly onFocusFirstTarget: () => void;
  readonly onDispatchFirstBattle: (mode: MarchRouteMode) => void;
  readonly onMidMarchDecision: (action: "CANCEL" | "DETOUR" | "REINFORCE") => void;
  readonly onFinishBattleNow: () => void;
  readonly onSelectVictoryInvestment: (choice: FirstVictoryInvestmentChoice) => void;
  readonly onRedeployRealBattle: (kind: "PATROL" | "RIVAL") => void;
  readonly onInstantRedeployAfterDefeat: () => void;
  readonly onLaunchSiegeOrStreak: (kind: "SIEGE" | "STREAK") => void;
  readonly onDismissLoop: () => void;
}

/**
 * 첫 15분 플레이어 코어 루프 가이드 (6차 검토 피드백 & 행군 중 결정 전면 반영)
 * - 3택 1 무장 지급(가챠 제외) → 직행/우회 출진(예상 손실·도착 시각) → 행군 중 취소/우회/증원
 * - 첫 전투 승리 시 [징병 vs 막사 전진] 다음 5분 효과 비교 선택
 * - 순찰(800)/정예 라이벌(1,200) 실제 전투(스킵 제거!) + 패배 시 산개 귀환 → 막사 도착 → 바로 재출격
 * - 공성 시연 + 연참 천하무쌍(DEV 동일 연출) 둘 다 이어서 체험 가능 (둘 다 본 뒤 또는 건너뛰기로 종료)
 */
export function FirstSessionLoopOverlay({
  step,
  starter,
  firstTarget,
  battleSummary,
  activeBattleLabel,
  activeMidDecisionNote,
  currentStamina,
  currentTroops,
  battleEndsAtMs,
  defeatReturnEndsAtMs,
  investmentChoice,
  seenSiegeShowcase,
  seenStreakShowcase,
  onPickStarter,
  onFocusFirstTarget,
  onDispatchFirstBattle,
  onMidMarchDecision,
  onFinishBattleNow,
  onSelectVictoryInvestment,
  onRedeployRealBattle,
  onInstantRedeployAfterDefeat,
  onLaunchSiegeOrStreak,
  onDismissLoop,
}: FirstSessionLoopOverlayProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [routeMode, setRouteMode] = useState<MarchRouteMode>("DIRECT");

  useEffect(() => {
    if (
      step !== "MARCHING_AND_BATTLE" &&
      step !== "REDEPLOY_BATTLE" &&
      step !== "DEFEAT_RETURN" &&
      step !== "FIRST_TARGET"
    ) {
      return;
    }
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

  // Step 1: 첫 진입 무장 3택 1 지급 모달 (가챠는 첫 세션에서 제외)
  if (step === "PICK_STARTER") {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-3 backdrop-blur-sm">
        <div className="slg-frame relative w-full max-w-2xl overflow-hidden rounded-[4px] border-2 border-[#D4AF37] bg-[#121822]/98 p-4 text-slate-100 shadow-[0_18px_60px_rgba(0,0,0,0.9)]">
          <div className="mb-3 flex items-start justify-between gap-2 border-b border-[#BDA06E]/35 pb-2.5">
            <div>
              <span className="inline-block rounded bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950">
                첫 진입 · 무장 3택 1 확정 지급
              </span>
              <h2 className="mt-1 font-serif text-lg font-black text-[#FEF08A]">
                첫 출진을 이끌 주력 무장을 선택하세요
              </h2>
              <p className="text-[11px] text-slate-300">
                첫 세션은 가챠 없이 확정 무장 1명(전력{" "}
                <strong className="text-amber-300">{PLAYER_LOOP_NUMBERS.MAIN_SQUAD_POWER.toLocaleString()}</strong> ·
                체력 <strong className="text-emerald-300">{PLAYER_LOOP_NUMBERS.MAX_STAMINA}</strong>)으로 바로 시작합니다.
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

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {STARTER_GENERAL_CHOICES.map((g) => (
              <button
                key={g.code}
                type="button"
                onClick={() => {
                  soundEngine.playFanfare(false);
                  onPickStarter(g);
                }}
                className="group flex flex-col justify-between rounded-[4px] border border-[#BDA06E]/50 bg-[#1A222E]/95 p-3 text-left transition hover:border-[#FACC15] hover:bg-[#232D3C]"
              >
                <div>
                  <div className="mb-2 flex items-center gap-2.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={g.portraitUrl}
                      alt={g.name}
                      className="h-12 w-12 rounded-full border-2 border-[#D4AF37] object-cover"
                    />
                    <div>
                      <p className="text-sm font-black text-white group-hover:text-[#FEF08A]">
                        {g.name}
                      </p>
                      <p className="text-[10px] text-amber-300">{g.title}</p>
                      <span className="mt-0.5 inline-block rounded bg-slate-900 px-1.5 py-0.5 text-[9.5px] font-bold text-sky-200">
                        {g.troopLabel} · 전력 {g.startingPower.toLocaleString()}
                      </span>
                    </div>
                  </div>
                  <p className="text-[10.5px] leading-relaxed text-slate-300">{g.roleSummary}</p>
                  <p className="mt-1.5 text-[10px] font-bold text-emerald-300">
                    고유 전법: {g.skillName}
                  </p>
                </div>
                <div className="tactics-btn-gold mt-3 rounded-[3px] py-1.5 text-center text-[11px] font-black">
                  {g.name} 선택하고 시작
                </div>
              </button>
            ))}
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

  const remainBattleSec =
    battleEndsAtMs !== null ? Math.max(0, Math.ceil((battleEndsAtMs - nowMs) / 1000)) : 0;
  const remainDefeatReturnSec =
    defeatReturnEndsAtMs !== null ? Math.max(0, Math.ceil((defeatReturnEndsAtMs - nowMs) / 1000)) : 0;

  const staminaRecSec = calculateBarracksRecoverySeconds({ currentStamina });
  const missingTroops = Math.max(0, PLAYER_LOOP_NUMBERS.MAIN_SQUAD_POWER - currentTroops);
  const recruitWaitSec = Math.ceil(missingTroops * 0.45);
  const effectiveDelay = computeEffectiveReadyDelaySeconds({
    recruitWaitSeconds: recruitWaitSec,
    staminaRecoveryWaitSeconds: staminaRecSec,
  });

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[74px] z-[26] flex justify-center px-3">
      <div className="pointer-events-auto w-full max-w-2xl rounded-xl border border-amber-400/65 bg-[#101620]/96 px-3.5 py-2.5 text-xs text-slate-100 shadow-[0_12px_36px_rgba(0,0,0,0.85)] backdrop-blur-md">
        {/* 상단 진행 헤더 */}
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/70 pb-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950">
              첫 15분 루프
            </span>
            {starter && (
              <span className="text-[11px] font-bold text-amber-200">
                {starter.name}({starter.troopLabel}) · 전력{" "}
                <strong className="font-mono text-white">{currentTroops.toLocaleString()}</strong> ·{" "}
                <Heart className="inline h-3 w-3 text-emerald-400" /> 체력{" "}
                <strong className="font-mono text-emerald-300">
                  {currentStamina}/{PLAYER_LOOP_NUMBERS.MAX_STAMINA}
                </strong>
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

        {/* Step 2: 첫 목표 자원지 화살표 지목 + 직행 vs 우회 선택 + 예상 손실·도착 시각 (C-13) */}
        {step === "FIRST_TARGET" && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-bold text-[#FEF08A]">
                <MapPin className="mr-1 inline h-3.5 w-3.5 text-amber-400" />
                ① 첫 목표: <span className="text-white">{firstTarget?.label ?? "가까운 자원지"}</span>{" "}
                (거리 <strong className="font-mono">{dist}타일</strong> · 수비{" "}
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
                    <div className="flex items-center justify-between text-[10.5px] font-black">
                      <span>{plan.label}</span>
                      <span className="font-mono">{plan.marchSeconds}초</span>
                    </div>
                    <p className="mt-0.5 text-[9.5px] opacity-90">
                      예상 손실 {plan.expectedLossMin}~{plan.expectedLossMax}명 ({plan.expectedLossPctLabel}) · 체력 -{plan.staminaCost}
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

        {/* Step 2.5 / Step 4.5: 행군 & 실제 전투 진행 중 + 행군 중 결정 3종(취소·우회·증원) (B-7, C-14) */}
        {(step === "MARCHING_AND_BATTLE" || step === "REDEPLOY_BATTLE") && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5 text-[11px]">
                <p className="font-bold text-amber-200">
                  <Flame className="mr-1 inline h-3.5 w-3.5 animate-pulse text-orange-400" />
                  {activeBattleLabel ?? "첫 목표 교전"} 진행 중 · 잔여{" "}
                  <span className="font-mono text-white">{remainBattleSec}초</span> (20~30초 교전 · 무결정 대기 90초 미만)
                </p>
                {activeMidDecisionNote && (
                  <p className="text-[10px] font-bold text-emerald-300">✓ 전술 결정 반영: {activeMidDecisionNote}</p>
                )}
              </div>
              <button
                type="button"
                onClick={onFinishBattleNow}
                className="rounded border border-emerald-400/60 bg-emerald-950/75 px-2.5 py-1 text-[10px] font-black text-emerald-200 hover:bg-emerald-900/80"
              >
                전투 결과 즉시 확인
              </button>
            </div>
            {/* 행군 중 결정 3종 (취소 / 우회 / 증원) */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-bold text-slate-400">행군 중 결정:</span>
              <button
                type="button"
                onClick={() => onMidMarchDecision("CANCEL")}
                className="rounded border border-amber-400/65 bg-amber-950/60 px-2.5 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-900/70"
              >
                ↩ 취소 (회군)
              </button>
              <button
                type="button"
                onClick={() => onMidMarchDecision("DETOUR")}
                className="rounded border border-sky-400/65 bg-sky-950/60 px-2.5 py-1 text-[10px] font-bold text-sky-200 hover:bg-sky-900/70"
              >
                🛣️ 측면 우회 (손실 경감)
              </button>
              <button
                type="button"
                onClick={() => onMidMarchDecision("REINFORCE")}
                className="rounded border border-emerald-400/65 bg-emerald-950/60 px-2.5 py-1 text-[10px] font-bold text-emerald-200 hover:bg-emerald-900/70"
              >
                🛡️ 증원 투입 (+150)
              </button>
            </div>
          </div>
        )}

        {/* Step 3: 첫 전투 승리 보상 + 자원 선택 [징병 vs 막사 전진] 다음 5분 효과 비교 (C-16) */}
        {step === "VICTORY_REWARD" && battleSummary && (
          <div className="space-y-2">
            <div className="text-[11px]">
              <p className="font-black text-emerald-300">
                <Trophy className="mr-1 inline h-3.5 w-3.5 text-amber-300" />
                ② 첫 전투 승리! ({battleSummary.targetLabel} 점령 · 손실 {battleSummary.losses}명 [
                {Math.round(battleSummary.lossPct * 100)}%] · 보상 식량+{battleSummary.rewardFood} / 목재+{battleSummary.rewardWood})
              </p>
              <p className="mt-0.5 text-[10px] text-amber-100">
                획득 자원을 어디에 쓰시겠습니까? 아래 <strong>다음 5분 효과</strong>를 비교해 선택하세요.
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
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black text-[#FEF08A]">{opt.title}</span>
                    <span className="font-mono text-[9.5px] text-amber-300">{opt.costLabel}</span>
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

        {/* Step 4: 막사 정비 완료 → 순찰(800) / 정예 라이벌(1,200) 실제 재출격 선택 (B-7, B-10) */}
        {step === "BARRACKS_REDEPLOY" && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5 text-[11px]">
              <p className="font-bold text-emerald-300">
                <Hammer className="mr-1 inline h-3.5 w-3.5 text-amber-300" />
                ③{" "}
                {investmentChoice === "RECRUIT_BOOST"
                  ? "즉시 징병 증강 완료! (화력 보강)"
                  : "전방 막사 건설 완료! (체력 분당 +10 회복 · 전선 2타일 단축)"}
              </p>
              <p className="text-[10px] text-slate-300">
                징병 {recruitWaitSec}초 / 회복 {staminaRecSec}초 동시 진행 →{" "}
                <strong className="text-sky-300">
                  긴 쪽만 적용({effectiveDelay.effectiveWaitSeconds}초, {effectiveDelay.savedOverlapSeconds}초 절감)
                </strong>
                · 이제 실제 재출격 대상을 고르세요!
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onRedeployRealBattle("PATROL")}
                className="rounded border border-emerald-400/60 bg-emerald-950/75 px-2.5 py-1.5 text-[10.5px] font-black text-emerald-200 hover:bg-emerald-900/80"
              >
                <Shield className="mr-1 inline h-3 w-3" />
                순찰 실제 교전 (800)
              </button>
              <button
                type="button"
                onClick={() => onRedeployRealBattle("RIVAL")}
                className="rounded border border-rose-400/60 bg-rose-950/75 px-2.5 py-1.5 text-[10.5px] font-black text-rose-200 hover:bg-rose-900/80"
              >
                <Swords className="mr-1 inline h-3 w-3" />
                정예 라이벌 교전 (1,200)
              </button>
            </div>
          </div>
        )}

        {/* Step 4.8: 패배 시 산개 귀환 → 막사 도착 → 재출격 타이머 → 바로 재출격 (C-15) */}
        {step === "DEFEAT_RETURN" && battleSummary && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5 text-[11px]">
              <p className="font-black text-orange-300">
                <RotateCcw className="mr-1 inline h-3.5 w-3.5" />
                고전 패배! 손실 상한 적용(-{battleSummary.losses}명 [{Math.round(battleSummary.lossPct * 100)}%] · 초반 전멸 0% · 막사 파괴 없음)
              </p>
              <p className="text-[10px] text-slate-300">
                {remainDefeatReturnSec > 0
                  ? `산개 귀환 중(6초/타일 · 막사 도착까지 ${remainDefeatReturnSec}초) → 도착 즉시 재출격 가능`
                  : "막사 도착 완료! 재출격 타이머 확인 후 바로 재출격할 수 있습니다."}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onInstantRedeployAfterDefeat}
                className="tactics-btn-gold flex items-center gap-1 rounded px-3 py-1.5 text-[11px] font-black"
              >
                <Swords className="h-3.5 w-3.5" />
                막사 바로 재출격
              </button>
            </div>
          </div>
        )}

        {/* Step 5: 공성 & 연참 둘 다 이어서 체험 가능 (둘 다 완료 또는 건너뛰기로 종료 — B-8, B-9) */}
        {step === "SIEGE_SHOWCASE" && (
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5 text-[11px]">
                <p className="font-bold text-[#FEF08A]">
                  <Castle className="mr-1 inline h-3.5 w-3.5 text-orange-400" />
                  ④ 공성전 &amp; 연참 천하무쌍 체험 (하나 체험 후 다른 하나도 이어서 가능!)
                </p>
                <p className="text-[10px] text-slate-300">
                  진행 현황:{" "}
                  <span className={seenSiegeShowcase ? "font-bold text-emerald-300" : "text-slate-400"}>
                    {seenSiegeShowcase ? "✓ 공성 시연 완료" : "○ 공성 시연 대기"}
                  </span>{" "}
                  ·{" "}
                  <span className={seenStreakShowcase ? "font-bold text-emerald-300" : "text-slate-400"}>
                    {seenStreakShowcase ? "✓ 연참·천하무쌍 완료" : "○ 연참·천하무쌍 대기"}
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onLaunchSiegeOrStreak("SIEGE")}
                  className="rounded border border-orange-400/75 bg-orange-950/80 px-2.5 py-1.5 text-[10.5px] font-black text-orange-200 hover:bg-orange-900/80"
                >
                  {seenSiegeShowcase ? "✓ 낙양 공성 다시보기" : "🏰 낙양 공성 체험"}
                </button>
                <button
                  type="button"
                  onClick={() => onLaunchSiegeOrStreak("STREAK")}
                  className="tactics-btn-gold rounded px-2.5 py-1.5 text-[10.5px] font-black"
                >
                  {seenStreakShowcase ? "✓ 연참 다시보기" : "👑 연참 천하무쌍 체험"}
                </button>
                {seenSiegeShowcase && seenStreakShowcase && (
                  <button
                    type="button"
                    onClick={onDismissLoop}
                    className="flex items-center gap-1 rounded border border-emerald-400 bg-emerald-600 px-2.5 py-1.5 text-[10.5px] font-black text-slate-950"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    루프 완주 완료 <ArrowRight className="h-3 w-3" />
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
