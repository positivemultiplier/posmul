"use client";

import { CheckCircle2, Clock, Gift, Lock, ShieldCheck, Sparkles, X } from "lucide-react";
import {
  evaluateSeasonEvents,
  type EventActionLedger,
  type EventActionLedgerByDay,
  type SeasonEventId,
} from "@/domain/services/operations-and-events-policy";
import { soundEngine } from "../assets/sound-engine";

interface SeasonEventsModalProps {
  readonly currentDay: 1 | 2 | 3;
  readonly seasonCountdownLabel: string;
  readonly isSeasonEnded: boolean;
  readonly ledger: EventActionLedger;
  readonly ledgerByDay?: EventActionLedgerByDay;
  readonly claimedEventIds: ReadonlyArray<SeasonEventId>;
  readonly unlockedCosmetics: ReadonlyArray<string>;
  readonly onClaimEvent: (eventId: SeasonEventId) => void;
  readonly onAutoClaimSeasonEnd: () => void;
  readonly onClose: () => void;
}

/**
 * C-8 · C-9 · C-10: 시즌 이벤트 3종 (Day 1 진출 · Day 2 운송 · Day 3 결전)
 * - 진행도는 오직 실제 행동 기록(EventActionLedger)에서만 증가
 * - 보상: 자원 1,500 + 치장 미리보기 해금 + PMP 훅 (PMC 지급 금지 · 중복 수령 차단 · 시즌 종료 자동 수령)
 */
export function SeasonEventsModal({
  currentDay,
  seasonCountdownLabel,
  isSeasonEnded,
  ledger,
  ledgerByDay,
  claimedEventIds,
  unlockedCosmetics,
  onClaimEvent,
  onAutoClaimSeasonEnd,
  onClose,
}: SeasonEventsModalProps) {
  const evaluated = evaluateSeasonEvents({
    ledger,
    ledgerByDay,
    claimedEventIds,
    currentDay,
    isSeasonEnded,
  });

  const hasUnclaimedAchieved = evaluated.some((e) => e.isAchieved && !e.isClaimed);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-2 backdrop-blur-sm">
      <div className="slg-frame slg-modal-shell flex flex-col overflow-hidden rounded-[3px] border border-[#BDA06E]/55">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#BDA06E]/35 bg-[#18202A]/95 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Gift className="h-4 w-4 text-[#F0D395]" />
            <div>
              <h2 className="text-sm font-black text-[#FFF7E2]">
                시즌 이벤트 3종 · 실제 행동 기반 Day 연동 (Day 1 / 2 / 3)
              </h2>
              <p className="text-[11px] text-[#AEB9C6]">
                실제 영지 점령·막사·도로·충차 호위·집결 참가·공성 전투 행동만 카운트됩니다
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#C4A874] hover:bg-[#2B3746] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-3.5 overflow-y-auto p-4 text-xs">
          {/* 기간 · 남은 시간 · 내 실제 행동 요약 */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#DFC186]/45 bg-[#141A24] px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-[#DFC186] px-2 py-0.5 text-[10.5px] font-black text-ink-950">
                {isSeasonEnded ? "시즌 종료" : `현재 Day ${currentDay} 진행 중`}
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-amber-200">
                <Clock className="h-3.5 w-3.5" /> 시즌 남은 시간: {seasonCountdownLabel}
              </span>
            </div>
            {isSeasonEnded && hasUnclaimedAchieved && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playFanfare(true);
                  onAutoClaimSeasonEnd();
                }}
                className="tactics-btn-gold rounded px-3 py-1 text-[11px] font-black"
              >
                시즌 종료 미수령 보상 일괄 수령
              </button>
            )}
          </div>

          {/* 3종 시즌 이벤트 카드 */}
          <div className="space-y-3">
            {evaluated.map((item) => {
              const { spec, req1Current, req2Current, isAchieved, isClaimed, phaseStatus } = item;
              const pct = Math.round(
                ((req1Current / spec.req1Target + req2Current / spec.req2Target) / 2) * 100
              );

              const statusBadge =
                phaseStatus === "ACTIVE"
                  ? { label: `Day ${spec.day} 진행 중`, cls: "border-amber-400/60 bg-amber-950/65 text-amber-200" }
                  : phaseStatus === "PAST_COMPLETED"
                    ? { label: `Day ${spec.day} 종료 · 완료 (동결)`, cls: "border-emerald-400/60 bg-emerald-950/65 text-emerald-200" }
                    : phaseStatus === "PAST_INCOMPLETE"
                      ? { label: `Day ${spec.day} 종료 · 미완료 (동결)`, cls: "border-slate-500/60 bg-slate-900 text-slate-400" }
                      : { label: `Day ${spec.day} 예정 (해당 Day 행동만 카운트)`, cls: "border-sky-400/50 bg-sky-950/55 text-sky-200" };

              return (
                <div
                  key={spec.id}
                  className={`rounded border p-3.5 ${
                    phaseStatus === "ACTIVE"
                      ? "border-[#FACC15]/70 bg-[#1B2230]"
                      : phaseStatus === "PAST_INCOMPLETE"
                        ? "border-slate-700/70 bg-[#11161F] opacity-85"
                        : "border-[#3E4E63]/70 bg-[#141B25]"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-black text-[#FFF7E2]">{spec.title}</h3>
                        <span className={`rounded border px-2 py-0.5 text-[10px] font-black ${statusBadge.cls}`}>
                          {statusBadge.label}
                        </span>
                        {isClaimed && (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-black text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" /> 수령 완료
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-300">{spec.subtitle}</p>
                    </div>

                    <button
                      type="button"
                      disabled={isClaimed || !isAchieved}
                      onClick={() => {
                        soundEngine.playClick();
                        onClaimEvent(spec.id);
                      }}
                      className={`shrink-0 rounded px-3.5 py-2 text-xs font-black transition disabled:opacity-45 ${
                        isClaimed
                          ? "border border-emerald-400/40 bg-emerald-950/50 text-emerald-300"
                          : isAchieved
                            ? "tactics-btn-gold"
                            : "border border-slate-600 bg-slate-900 text-slate-400"
                      }`}
                    >
                      {isClaimed ? (
                        "수령 완료 (중복 불가)"
                      ) : isAchieved ? (
                        "보상 수령 (+1,500)"
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <Lock className="h-3 w-3" /> 조건 미달성
                        </span>
                      )}
                    </button>
                  </div>

                  {/* 실제 행동 진행도 바 */}
                  <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="rounded bg-[#0F141D] px-2.5 py-1.5 text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-slate-300">{spec.req1Label}</span>
                        <span className="font-mono font-bold text-[#FEF08A]">
                          {req1Current} / {spec.req1Target}
                        </span>
                      </div>
                    </div>
                    <div className="rounded bg-[#0F141D] px-2.5 py-1.5 text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-slate-300">{spec.req2Label}</span>
                        <span className="font-mono font-bold text-[#FEF08A]">
                          {req2Current} / {spec.req2Target}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-gradient-to-r from-[#DFC186] to-emerald-400 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  {/* 보상 상세 */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[10.5px] text-slate-300">
                    <span className="rounded border border-emerald-400/40 bg-emerald-950/40 px-2 py-0.5 font-bold text-emerald-200">
                      자원 +{spec.rewardResourceTotal.toLocaleString()}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded border border-purple-400/40 bg-purple-950/40 px-2 py-0.5 font-bold text-purple-200">
                      <Sparkles className="h-3 w-3" /> {spec.cosmeticUnlockLabel}
                    </span>
                    <span className="rounded border border-sky-400/40 bg-sky-950/40 px-2 py-0.5 font-bold text-sky-200">
                      {spec.pmpHookLabel}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {unlockedCosmetics.length > 0 && (
            <div className="rounded border border-purple-400/40 bg-purple-950/25 p-2.5 text-[11px] text-purple-200">
              해금된 이벤트 치장 미리보기: <strong>{unlockedCosmetics.join(" · ")}</strong>
            </div>
          )}

          <div className="flex items-center gap-2 rounded border border-emerald-400/35 bg-emerald-950/20 px-3 py-2 text-[10.5px] text-emerald-200">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" />
            <span>
              달성 후 미수령한 보상은 시즌 종료 시 자동 수령 처리됩니다. 모든 보상은 자원·치장 미리보기·PMP 활동 훅만 연결되며 PMC 직접 지급은 금지됩니다.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
