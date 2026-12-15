"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  Castle,
  CheckCircle2,
  Flame,
  Hammer,
  Heart,
  MapPin,
  Shield,
  Swords,
  Trophy,
  X,
} from "lucide-react";
import {
  applyEarlyLoopLossCaps,
  calculateBarracksRecoverySeconds,
  calculateLoopMarchDurationSeconds,
  calculateLoopStaminaCost,
  computeEffectiveReadyDelaySeconds,
  PLAYER_LOOP_NUMBERS,
  STARTER_GENERAL_CHOICES,
  type FirstLoopTargetTile,
  type StarterGeneralChoice,
} from "@/domain/services/player-loop-config";
import { soundEngine } from "../assets/sound-engine";

export type FirstSessionStep =
  | "PICK_STARTER"
  | "FIRST_TARGET"
  | "MARCHING_AND_BATTLE"
  | "VICTORY_REWARD"
  | "BARRACKS_REDEPLOY"
  | "SIEGE_SHOWCASE"
  | "COMPLETED";

export interface FirstSessionBattleSummary {
  readonly targetLabel: string;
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
  readonly currentStamina: number;
  readonly currentTroops: number;
  readonly battleEndsAtMs: number | null;
  readonly barracksBuilt: boolean;
  readonly onPickStarter: (choice: StarterGeneralChoice) => void;
  readonly onFocusFirstTarget: () => void;
  readonly onDispatchFirstBattle: (onRoad: boolean) => void;
  readonly onFinishBattleNow: () => void;
  readonly onProceedToBarracks: () => void;
  readonly onBuildBarracksAndRecover: () => void;
  readonly onRedeployToPatrolOrRival: (kind: "PATROL" | "RIVAL") => void;
  readonly onLaunchSiegeOrStreak: (kind: "SIEGE" | "STREAK") => void;
  readonly onDismissLoop: () => void;
}

/**
 * 첫 15분 플레이어 코어 루프 가이드 (C-11 ~ C-15)
 * 1. 첫 진입 무장 3택 1 지급 (가챠 제외)
 * 2. 가까운 첫 목표 자원지(약 6타일 · 수비 600) 화살표 지목 및 출진
 * 3. 첫 전투 승리 보상(손실 5~20% · 초반 전멸 0%) + 다음 목표 자동 제시
 * 4. 막사 건설 → 징병·회복 동시 대기(긴 쪽만 적용) → 순찰(700~900)/라이벌(1,100~1,300) 재출격
 * 5. 15분 내 공성 시연 또는 연참·천하무쌍 장면 1회 체험 후 루프 완결
 */
export function FirstSessionLoopOverlay({
  step,
  starter,
  firstTarget,
  battleSummary,
  currentStamina,
  currentTroops,
  battleEndsAtMs,
  barracksBuilt,
  onPickStarter,
  onFocusFirstTarget,
  onDispatchFirstBattle,
  onFinishBattleNow,
  onProceedToBarracks,
  onBuildBarracksAndRecover,
  onRedeployToPatrolOrRival,
  onLaunchSiegeOrStreak,
  onDismissLoop,
}: FirstSessionLoopOverlayProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (step !== "MARCHING_AND_BATTLE" && !barracksBuilt) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [step, barracksBuilt]);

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
              title="첫 루프 안내 닫기"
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

  // Step 2~5: 하단 단일 가이드 바 (지도 시야를 가리지 않는 컴팩트 한 줄/카드)
  const dist = firstTarget?.distance ?? PLAYER_LOOP_NUMBERS.FIRST_TARGET_IDEAL_DISTANCE;
  const normalMarchSec = calculateLoopMarchDurationSeconds({ distanceTiles: dist, onRoad: false });
  const roadMarchSec = calculateLoopMarchDurationSeconds({ distanceTiles: dist, onRoad: true });
  const staminaCost = calculateLoopStaminaCost({ distanceTiles: dist, includeBattle: true });
  const remainBattleSec =
    battleEndsAtMs !== null ? Math.max(0, Math.ceil((battleEndsAtMs - nowMs) / 1000)) : 0;

  const staminaRecSec = calculateBarracksRecoverySeconds({ currentStamina });
  const missingTroops = Math.max(0, PLAYER_LOOP_NUMBERS.MAIN_SQUAD_POWER - currentTroops);
  const recruitWaitSec = Math.ceil(missingTroops * 0.45);
  const effectiveDelay = computeEffectiveReadyDelaySeconds({
    recruitWaitSeconds: recruitWaitSec,
    staminaRecoveryWaitSeconds: staminaRecSec,
  });

  // Preview sample loss preview for clarity
  const sampleWinLoss = applyEarlyLoopLossCaps({
    outcome: "VICTORY",
    initialTroops: PLAYER_LOOP_NUMBERS.MAIN_SQUAD_POWER,
    rawLossRatio: 0.12,
    isEarlySession: true,
  });

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[74px] z-[26] flex justify-center px-3">
      <div className="pointer-events-auto w-full max-w-2xl rounded-xl border border-amber-400/65 bg-[#101620]/96 px-3.5 py-2.5 text-xs text-slate-100 shadow-[0_12px_36px_rgba(0,0,0,0.85)] backdrop-blur-md">
        {/* 상단 진행 스텝 + 상태 요약 */}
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
            className="rounded border border-slate-600 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-slate-800"
          >
            닫기
          </button>
        </div>

        {/* Step 2: 첫 목표 자원지 화살표 지목 */}
        {step === "FIRST_TARGET" && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5 text-[11px]">
              <p className="font-bold text-[#FEF08A]">
                <MapPin className="mr-1 inline h-3.5 w-3.5 text-amber-400" />
                ① 화살표가 지목한 첫 목표:{" "}
                <span className="text-white">{firstTarget?.label ?? "가까운 자원지"}</span>{" "}
                (거리 <strong className="font-mono">{dist}타일</strong> · 첫 수비 전력{" "}
                <strong className="font-mono text-emerald-300">
                  {PLAYER_LOOP_NUMBERS.FIRST_DEFENSE_POWER}
                </strong>
                )
              </p>
              <p className="text-[10px] text-slate-300">
                일반 {normalMarchSec}초(8초/타일) · 도로 위 {roadMarchSec}초(5초/타일) · 체력 -{staminaCost} · 전투{" "}
                {PLAYER_LOOP_NUMBERS.BATTLE_DURATION_DEFAULT_SEC}초 · 예상 승리 손실 약{" "}
                {Math.round(sampleWinLoss.lossRatio * 100)}% (초반 전멸 없음)
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onFocusFirstTarget}
                className="rounded border border-amber-400/50 bg-slate-900 px-2.5 py-1.5 text-[10.5px] font-bold text-amber-200 hover:bg-amber-950/60"
              >
                목표 보기
              </button>
              <button
                type="button"
                onClick={() => onDispatchFirstBattle(false)}
                className="tactics-btn-gold flex items-center gap-1 rounded px-3 py-1.5 text-[11px] font-black"
              >
                <Swords className="h-3.5 w-3.5" />첫 출진 시작
              </button>
            </div>
          </div>
        )}

        {/* Step 2.5: 행군 & 24초 전투 진행 중 */}
        {step === "MARCHING_AND_BATTLE" && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5 text-[11px]">
              <p className="font-bold text-amber-200">
                <Flame className="mr-1 inline h-3.5 w-3.5 animate-pulse text-orange-400" />
                첫 목표 교전 진행 중 · 예상 잔여{" "}
                <span className="font-mono text-white">{remainBattleSec}초</span> (전투 20~30초 기준)
              </p>
              <p className="text-[10px] text-slate-300">
                주력 {PLAYER_LOOP_NUMBERS.MAIN_SQUAD_POWER.toLocaleString()} vs 첫 수비{" "}
                {PLAYER_LOOP_NUMBERS.FIRST_DEFENSE_POWER} · 승리 손실 5~20% 상한 / 초반 전멸 방지 적용 중
              </p>
            </div>
            <button
              type="button"
              onClick={onFinishBattleNow}
              className="rounded border border-emerald-400/60 bg-emerald-950/75 px-3 py-1.5 text-[10.5px] font-black text-emerald-200 hover:bg-emerald-900/80"
            >
              전투 결과 바로 보기
            </button>
          </div>
        )}

        {/* Step 3: 첫 전투 승리 보상 & 다음 목표 자동 제시 */}
        {step === "VICTORY_REWARD" && battleSummary && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5 text-[11px]">
              <p className="font-black text-emerald-300">
                <Trophy className="mr-1 inline h-3.5 w-3.5 text-amber-300" />
                ② 첫 전투 승리! ({battleSummary.targetLabel} 점령 · 손실 {battleSummary.losses}명 [
                {Math.round(battleSummary.lossPct * 100)}%])
              </p>
              <p className="text-[10px] text-amber-100">
                보상 획득: 식량 +{battleSummary.rewardFood.toLocaleString()} · 목재 +
                {battleSummary.rewardWood.toLocaleString()} · 전공 +{battleSummary.rewardMerit} →{" "}
                <strong className="text-sky-300">다음 목표: 전방 막사 건설 &amp; 회복 후 재출격</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={onProceedToBarracks}
              className="tactics-btn-gold flex items-center gap-1 rounded px-3 py-1.5 text-[11px] font-black"
            >
              다음 목표: 막사 건설 <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Step 4: 막사 건설 → 징병·회복 동시 대기(긴 쪽만 적용) → 재출격 */}
        {step === "BARRACKS_REDEPLOY" && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5 text-[11px]">
              {!barracksBuilt ? (
                <>
                  <p className="font-bold text-sky-200">
                    <Hammer className="mr-1 inline h-3.5 w-3.5 text-amber-300" />
                    ③ 점령지 인접에 전방 막사를 건설해 체력 회복(분당 10)과 징병을 동시에 진행하세요.
                  </p>
                  <p className="text-[10px] text-slate-300">
                    징병 대기 {recruitWaitSec}초 / 막사 체력 회복 {staminaRecSec}초 → 이중 대기 없음,{" "}
                    <strong className="text-emerald-300">
                      긴 쪽만 적용({effectiveDelay.effectiveWaitSeconds}초, {effectiveDelay.savedOverlapSeconds}초 절감)
                    </strong>
                  </p>
                </>
              ) : (
                <>
                  <p className="font-bold text-emerald-300">
                    <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />
                    막사 건설 및 정비 완료! (징병·회복 병렬 완료 → 전력 1,000 · 체력 100 복구)
                  </p>
                  <p className="text-[10px] text-slate-300">
                    재출격 목표 선택: 순찰 AI(전력 700~900) 또는 라이벌 AI(전력 1,100~1,300)
                  </p>
                </>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {!barracksBuilt ? (
                <button
                  type="button"
                  onClick={onBuildBarracksAndRecover}
                  className="tactics-btn-gold flex items-center gap-1 rounded px-3 py-1.5 text-[11px] font-black"
                >
                  <Hammer className="h-3.5 w-3.5" />
                  막사 건설 · 동시 정비
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onRedeployToPatrolOrRival("PATROL")}
                    className="rounded border border-emerald-400/60 bg-emerald-950/75 px-2.5 py-1.5 text-[10.5px] font-black text-emerald-200 hover:bg-emerald-900/80"
                  >
                    <Shield className="mr-1 inline h-3 w-3" />
                    순찰 재출격 (800)
                  </button>
                  <button
                    type="button"
                    onClick={() => onRedeployToPatrolOrRival("RIVAL")}
                    className="rounded border border-rose-400/60 bg-rose-950/75 px-2.5 py-1.5 text-[10.5px] font-black text-rose-200 hover:bg-rose-900/80"
                  >
                    <Swords className="mr-1 inline h-3 w-3" />
                    라이벌 재출격 (1,200)
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Step 5: 15분 안에 공성 시연 또는 연참·천하무쌍 장면 1회 체험 */}
        {step === "SIEGE_SHOWCASE" && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5 text-[11px]">
              <p className="font-bold text-[#FEF08A]">
                <Castle className="mr-1 inline h-3.5 w-3.5 text-orange-400" />
                ④ 마지막 단계: 중원 대규모 전장(공성전 · 연참 천하무쌍)을 지금 바로 체험하세요!
              </p>
              <p className="text-[10px] text-slate-300">
                15분 핵심 루프 완주 시 전체 메뉴(주점 등용 포함)가 모두 열립니다.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onLaunchSiegeOrStreak("SIEGE")}
                className="rounded border border-orange-400/75 bg-orange-950/80 px-2.5 py-1.5 text-[10.5px] font-black text-orange-200 hover:bg-orange-900/80"
              >
                🏰 낙양 공성 체험
              </button>
              <button
                type="button"
                onClick={() => onLaunchSiegeOrStreak("STREAK")}
                className="tactics-btn-gold rounded px-2.5 py-1.5 text-[10.5px] font-black"
              >
                👑 연참 천하무쌍 체험
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
