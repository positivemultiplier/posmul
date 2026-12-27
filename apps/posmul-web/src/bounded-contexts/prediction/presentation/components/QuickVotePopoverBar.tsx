"use client";

import React, { useMemo, useRef, useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { CheckCircle2, Sparkles, X, ArrowRight, LogIn } from "lucide-react";

import { placeBet } from "@/app/prediction/sports/soccer/[slug]/actions";
import { recordDecisionTelemetryAction } from "@/app/prediction/components/prediction-telemetry.actions";
import {
  buildMicroMirrorFeedback,
  calculateStakeConvictionRatio,
  clampDeliberationSec,
  computeRevealedConfidence,
  resolveConvictionAmounts,
  type MicroMirrorFeedback,
} from "../../domain/value-objects/decision-telemetry.types";

export interface QuickVoteOption {
  readonly id: string;
  readonly text: string;
  readonly currentOdds: number;
}

interface QuickVotePopoverBarProps {
  readonly gameId: string;
  readonly options: readonly QuickVoteOption[];
  readonly initialOptionId: string;
  readonly minimumStake: number;
  readonly maximumStake: number;
  readonly onClose: () => void;
  readonly onSuccess?: (result: {
    optionId: string;
    stakeAmount: number;
    predictionId?: string;
  }) => void;
}

const MIRROR_TONE_STYLES: Record<MicroMirrorFeedback["tone"], string> = {
  emerald: "border-emerald-400/40 bg-emerald-950/75 text-emerald-200",
  sky: "border-sky-400/40 bg-sky-950/75 text-sky-200",
  amber: "border-amber-400/40 bg-amber-950/75 text-amber-200",
  purple: "border-purple-400/40 bg-purple-950/75 text-purple-200",
};

const CHIP_TONE_ACTIVE: Record<"sky" | "emerald" | "amber", string> = {
  sky: "border-sky-400 bg-sky-500/20 text-sky-200 shadow-sm",
  emerald: "border-emerald-400 bg-emerald-500/20 text-emerald-200 shadow-sm",
  amber: "border-amber-400 bg-amber-500/20 text-amber-200 shadow-sm",
};

/**
 * 메인 피드 예측 카드 내부에서 열리는 3초 원탭 쾌속 참여 & DNA 마이크로 거울 오버레이
 * (주의: 카드 바깥이 <Link>로 감싸질 수 있으므로 내부에는 <a>/<Link>를 쓰지 않고 button + router.push만 사용)
 */
export function QuickVotePopoverBar({
  gameId,
  options,
  initialOptionId,
  minimumStake,
  maximumStake,
  onClose,
  onSuccess,
}: QuickVotePopoverBarProps) {
  const router = useRouter();
  const openedAtRef = useRef<number>(Date.now());
  const [selectedOptionId, setSelectedOptionId] = useState<string>(initialOptionId);
  const presets = useMemo(
    () => resolveConvictionAmounts(minimumStake, maximumStake),
    [minimumStake, maximumStake]
  );
  const [stakeAmount, setStakeAmount] = useState<number>(presets[0]?.amount ?? 100);
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needLogin, setNeedLogin] = useState<boolean>(false);
  const [mirrorResult, setMirrorResult] = useState<MicroMirrorFeedback | null>(null);

  const selectedOption =
    options.find((opt) => opt.id === selectedOptionId) ?? options[0];

  const stopLinkBubble = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleSubmitQuickVote = (e: React.MouseEvent) => {
    stopLinkBubble(e);
    if (!selectedOption || isPending) return;

    setErrorMsg(null);
    setNeedLogin(false);

    const deliberationSec = clampDeliberationSec(Date.now() - openedAtRef.current);
    const estimatedBalanceBefore = Math.max(stakeAmount * 4, 1000);
    const convictionRatio = calculateStakeConvictionRatio(
      stakeAmount,
      estimatedBalanceBefore
    );
    const revealedConfidence = computeRevealedConfidence({
      stakeConvictionRatio: convictionRatio,
      deliberationSec,
      viewedBriefing: false,
      viewedAiForecasts: false,
    });

    startTransition(async () => {
      try {
        const res = await placeBet({
          gameId,
          optionId: selectedOption.id,
          stakeAmount,
          confidence: revealedConfidence,
        });

        if (res.success) {
          const mirror = buildMicroMirrorFeedback({
            optionProb: selectedOption.currentOdds,
            stakeAmount,
            minimumStake,
            viewedBriefing: false,
            viewedAiForecasts: false,
            deliberationSec,
            isQuickVote: true,
          });
          setMirrorResult(mirror);

          const balanceBefore =
            typeof res.newBalance === "number"
              ? res.newBalance + stakeAmount
              : estimatedBalanceBefore;

          void recordDecisionTelemetryAction({
            gameId,
            predictionId: res.predictionId,
            selectedOptionId: selectedOption.id,
            stakeAmount,
            balanceBefore,
            optionProbAtTime: selectedOption.currentOdds,
            deliberationSec,
            viewedBriefing: false,
            viewedAiForecasts: false,
            chartTabSwitches: 0,
            deviceType:
              typeof window !== "undefined" && window.innerWidth < 768
                ? "mobile"
                : "desktop",
          }).catch(() => undefined);

          onSuccess?.({
            optionId: selectedOption.id,
            stakeAmount,
            predictionId: res.predictionId,
          });
          return;
        }

        if (res.error === "UNAUTHORIZED" || res.message.includes("로그인")) {
          setNeedLogin(true);
          setErrorMsg("로그인 후 3초 원탭 예측과 Decision DNA 분석을 받을 수 있습니다.");
        } else {
          setErrorMsg(res.message || "예측 참여에 실패했습니다.");
        }
      } catch (err) {
        void err;
        setErrorMsg("일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
      }
    });
  };

  return (
    <div
      onClick={stopLinkBubble}
      className="absolute inset-0 z-30 rounded-2xl bg-[#0b101d]/95 backdrop-blur-xl border border-sky-400/35 p-3.5 flex flex-col justify-between shadow-2xl"
    >
      {/* 상단 바: 선택 옵션 요약 + 닫기 */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="text-[11px] font-black text-sky-300 shrink-0">
            3초 원탭 예측
          </span>
          {selectedOption && (
            <span className="text-[11px] font-bold text-white truncate">
              · {selectedOption.text} ({Math.round((selectedOption.currentOdds || 0.5) * 100)}%)
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={(e) => {
            stopLinkBubble(e);
            onClose();
          }}
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition"
          aria-label="원탭 참여 닫기"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 성공 직후: 별눈 프레디 축하 + 의사결정 DNA 마이크로 거울 피드백 화면 */}
      {mirrorResult ? (
        <div className="my-auto space-y-2.5">
          <div
            className={`rounded-xl border p-3 flex items-center gap-2.5 ${MIRROR_TONE_STYLES[mirrorResult.tone]}`}
          >
            <Image
              src="/images/characters/sprites/ollie/expr-2.png"
              alt="별눈 프레디 축하"
              width={44}
              height={44}
              unoptimized
              className="w-11 h-11 object-contain shrink-0"
              style={{ filter: "drop-shadow(0 3px 10px rgba(250,204,21,0.5))" }}
            />
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-black">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{mirrorResult.badge} 포착!</span>
              </div>
              <p className="text-[11px] leading-snug text-slate-100 font-medium">
                {mirrorResult.message}
              </p>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={(e) => {
                stopLinkBubble(e);
                router.push("/dashboard");
              }}
              className="flex-1 py-2 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[11px] font-black inline-flex items-center justify-center gap-1 transition"
            >
              <span>내 Decision DNA 확인</span>
              <ArrowRight className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                stopLinkBubble(e);
                onClose();
              }}
              className="py-2 px-3 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-300 text-[11px] font-bold transition"
            >
              닫기
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5 my-auto">
          {/* 옵션 빠른 전환 탭 (최대 3개) */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {options.slice(0, 3).map((opt) => {
              const active = opt.id === selectedOption?.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={(e) => {
                    stopLinkBubble(e);
                    setSelectedOptionId(opt.id);
                  }}
                  className={`px-2 py-1 rounded-lg text-[10.5px] font-bold truncate max-w-[115px] border transition ${
                    active
                      ? "bg-white/15 border-white/30 text-white"
                      : "bg-slate-900/70 border-white/[0.06] text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {opt.text}
                </button>
              );
            })}
          </div>

          {/* 3단 확신 칩 */}
          <div className="grid grid-cols-3 gap-1.5">
            {presets.map((preset) => {
              const isSelected = stakeAmount === preset.amount;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={(e) => {
                    stopLinkBubble(e);
                    setStakeAmount(preset.amount);
                  }}
                  className={`py-1.5 px-1.5 rounded-xl border text-center transition ${
                    isSelected
                      ? CHIP_TONE_ACTIVE[preset.tone]
                      : "border-white/[0.08] bg-slate-900/80 text-slate-300 hover:border-white/20"
                  }`}
                >
                  <div className="text-[10px] font-extrabold leading-tight truncate">
                    {preset.label}
                  </div>
                  <div className="text-[11px] font-black font-mono text-white mt-0.5">
                    {preset.amount.toLocaleString()}
                  </div>
                </button>
              );
            })}
          </div>

          {/* 에러 / 비로그인 안내 */}
          {errorMsg && (
            <div className="text-[10.5px] font-semibold text-rose-300 bg-rose-950/60 border border-rose-500/35 rounded-lg px-2.5 py-1.5 leading-snug">
              {errorMsg}
            </div>
          )}

          {/* 하단 액션 버튼 */}
          {needLogin ? (
            <button
              type="button"
              onClick={(e) => {
                stopLinkBubble(e);
                router.push("/auth/login");
              }}
              className="w-full py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs inline-flex items-center justify-center gap-1.5 transition"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>로그인하러 가기</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isPending}
              onClick={handleSubmitQuickVote}
              className="w-full py-2 rounded-xl bg-gradient-to-r from-sky-500 to-emerald-500 hover:from-sky-400 hover:to-emerald-400 disabled:opacity-50 text-slate-950 font-black text-xs transition shadow-md shadow-sky-500/20"
            >
              {isPending
                ? "예측 참여 처리 중..."
                : `${stakeAmount.toLocaleString()} PMP로 즉시 예측 참여`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
