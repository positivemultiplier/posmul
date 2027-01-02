"use client";

import { useEffect, useState, useTransition } from "react";
import { Award, Clock, Coins, Gavel, ShieldCheck, Swords } from "lucide-react";
import type { PlayerEntity } from "@/domain/entities/game-models";
import {
  attemptMilitaryDrillStageAction,
  bidAllianceAuctionAction,
  claimAllianceAuctionDividendAction,
  claimPioneerQuotaAction,
  reserveSiegeDeploymentAction,
  syncNaturalStaminaRegenAction,
  triggerDueSiegeAutoDepartsAction,
} from "@/app/actions/cheonha-mod47.actions";
import {
  ALLIANCE_MINE_DAILY_LOGISTICS,
  ALLIANCE_MINE_DAILY_OTHER,
  evaluateMainHallLv6Unlock,
  hydrateBasicGuide100State,
  MAX_BANDIT_HUNT_STACK,
  MAX_DAILY_DRILL_FAILURES,
  MAX_INNER_TUNTIAN_STACK,
  type BasicGuide100ServerState,
  type PioneerQuotaKind,
  type SiegeReservationRole,
} from "@/domain/services/cheonha-basic-guide-100-policy";
import { soundEngine } from "../assets/sound-engine";

interface BasicGuideCompletePanelProps {
  readonly player: PlayerEntity;
}

/**
 * MOD-47: 《삼국지: 천하결전》 기초 가이드 100% 완결 6대 마무리 실서버 패널
 */
export function BasicGuideCompletePanel({ player }: BasicGuideCompletePanelProps) {
  const [state, setState] = useState<BasicGuide100ServerState>(() =>
    hydrateBasicGuide100State(player.basicGuide100)
  );
  const [cityName, setCityName] = useState<string>("진류성 (Lv.4)");
  const [siegeRole, setSiegeRole] = useState<SiegeReservationRole>("MAIN_FORCE");
  const [leadMinutes, setLeadMinutes] = useState<number>(90);
  const [jadeBid, setJadeBid] = useState<number>(300);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (player.basicGuide100) {
      setState(hydrateBasicGuide100State(player.basicGuide100));
    }
  }, [player.basicGuide100]);

  const prof = String(player.professionId ?? "").toUpperCase();
  const isLogistics = prof === "SIKONG" || prof === "LOGISTICS" || prof === "QUARTERMASTER";
  const mineLimit = isLogistics ? ALLIANCE_MINE_DAILY_LOGISTICS : ALLIANCE_MINE_DAILY_OTHER;
  const mainHallUnlock = evaluateMainHallLv6Unlock(player.buildings?.hall ?? 1);

  const runAction = (
    fn: () => Promise<
      { readonly ok: true; readonly data: { readonly state: BasicGuide100ServerState; readonly note: string } } |
      { readonly ok: false; readonly error: string }
    >,
    fanfare = false
  ) => {
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) {
        setFeedback(res.error);
        return;
      }
      if (fanfare) soundEngine.playFanfare(false);
      else soundEngine.playClick();
      setState(res.data.state);
      setFeedback(res.data.note);
    });
  };

  return (
    <div className="space-y-3 rounded-xl border border-emerald-400/40 bg-[#101822]/95 p-3 text-[11px]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-400/20 pb-2">
        <span className="flex items-center gap-1.5 text-xs font-black text-emerald-200">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          기초 가이드 100% 작전실 (자연회복 · 공성예약 60분 · 군사훈련 4/9관문 · 개척 누적 · 동맹 경매)
        </span>
        <span className="rounded bg-emerald-950/50 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
          {mainHallUnlock.label}
        </span>
      </div>

      {feedback && (
        <div className="rounded border border-amber-400/40 bg-amber-950/35 px-2.5 py-1.5 text-[10.5px] text-amber-100">
          {feedback}
        </div>
      )}

      {/* 1) 체력 3분 자연회복 & 마이너스 체력 상태 + 개척 누적/일일 한도 */}
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1.5 rounded border border-[#465567]/60 bg-[#151D27] p-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 font-black text-sky-200">
              <Clock className="h-3.5 w-3.5" /> 체력 3분 자연회복 · 마이너스 잠금
            </span>
            <button
              type="button"
              disabled={isPending}
              onClick={() => runAction(() => syncNaturalStaminaRegenAction())}
              className="rounded border border-sky-400/60 bg-sky-950/50 px-2 py-0.5 text-[10px] font-black text-sky-100 hover:bg-sky-900/60 disabled:opacity-40"
            >
              자연회복 정산
            </button>
          </div>
          <p className="text-[9.5px] text-slate-300">
            마이너스 체력 패널티:{" "}
            <strong className={state.negativeStaminaPenalty < 0 ? "text-rose-300" : "text-emerald-300"}>
              {state.negativeStaminaPenalty < 0
                ? `${state.negativeStaminaPenalty} (귀환 외 행동 불가)`
                : "정상 (0)"}
            </strong>{" "}
            · 토지 개발 5분 중 타인 공격 자동 면역
          </p>
          <div className="flex flex-wrap gap-1 border-t border-[#465567]/40 pt-1.5">
            {(
              [
                {
                  id: "BANDIT_HUNT" as PioneerQuotaKind,
                  label: `역도 토벌 (${state.banditHuntCharges}/${MAX_BANDIT_HUNT_STACK})`,
                },
                {
                  id: "INNER_TUNTIAN" as PioneerQuotaKind,
                  label: `내성 둔전 (${state.innerTuntianCharges}/${MAX_INNER_TUNTIAN_STACK})`,
                },
                {
                  id: "ALLIANCE_MINE" as PioneerQuotaKind,
                  label: `군둔 채굴 (${state.dailyAllianceMineUsed}/${mineLimit})`,
                },
              ] as const
            ).map((q) => (
              <button
                key={q.id}
                type="button"
                disabled={isPending}
                onClick={() => runAction(() => claimPioneerQuotaAction({ kind: q.id }))}
                className="rounded border border-emerald-400/45 bg-emerald-950/35 px-2 py-1 text-[9.5px] font-bold text-emerald-100 hover:bg-emerald-900/50 disabled:opacity-40"
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>

        {/* 2) 공성 예약 (집결 60분 초과 · 60분 전 자동 출발 · 주력/철거) */}
        <div className="space-y-1.5 rounded border border-[#465567]/60 bg-[#151D27] p-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 font-black text-amber-200">
              <Swords className="h-3.5 w-3.5" /> 공성 예약 (60분 초과 · 60분 전 자동출발)
            </span>
            <button
              type="button"
              disabled={isPending || state.siegeReservations.length === 0}
              onClick={() => runAction(() => triggerDueSiegeAutoDepartsAction(), true)}
              className="rounded border border-amber-400/50 bg-amber-950/40 px-2 py-0.5 text-[9.5px] font-bold text-amber-200 hover:bg-amber-900/50 disabled:opacity-40"
            >
              자동출발 체크 ({state.siegeReservations.length})
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <input
              type="text"
              value={cityName}
              onChange={(e) => setCityName(e.target.value)}
              className="w-24 rounded border border-[#465567] bg-[#101722] px-1.5 py-0.5 text-[10px] text-white"
            />
            <select
              value={siegeRole}
              onChange={(e) => setSiegeRole(e.target.value as SiegeReservationRole)}
              className="rounded border border-[#465567] bg-[#101722] px-1.5 py-0.5 text-[10px] text-white"
            >
              <option value="MAIN_FORCE">주력(수비군 제거)</option>
              <option value="DEMOLITION">철거(성벽 파괴)</option>
            </select>
            <input
              type="number"
              min={61}
              max={720}
              value={leadMinutes}
              onChange={(e) => setLeadMinutes(Number(e.target.value))}
              className="w-14 rounded border border-[#465567] bg-[#101722] px-1.5 py-0.5 text-[10px] text-white"
            />
            <span className="text-[9.5px] text-slate-400">분 후</span>
            <button
              type="button"
              disabled={isPending}
              onClick={() =>
                runAction(() => reserveSiegeDeploymentAction({ cityName, role: siegeRole, leadMinutes }), true)
              }
              className="tactics-btn-gold rounded-[2px] px-2 py-0.5 text-[10px] font-black disabled:opacity-40"
            >
              예약 등록
            </button>
          </div>
        </div>
      </div>

      {/* 3) 군사훈련 4·9관문 수동 군량 & 동맹 경매 옥석→황금 배당 */}
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1.5 rounded border border-[#465567]/60 bg-[#151D27] p-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 font-black text-lime-200">
              <Award className="h-3.5 w-3.5" /> 군사훈련 4·9관문 수동 군량 (+18,000)
            </span>
            <span className="text-[9.5px] text-slate-300">
              오늘 실패 {state.dailyDrillFailures}/{MAX_DAILY_DRILL_FAILURES}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={isPending}
              onClick={() =>
                runAction(
                  () => attemptMilitaryDrillStageAction({ chapter: 1, stage: 4, isAutoDrill: false, won: true }),
                  true
                )
              }
              className="rounded border border-lime-400/50 bg-lime-950/35 px-2 py-1 text-[10px] font-bold text-lime-100 hover:bg-lime-900/50 disabled:opacity-40"
            >
              1장 4관문 수동 돌파
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() =>
                runAction(
                  () => attemptMilitaryDrillStageAction({ chapter: 1, stage: 9, isAutoDrill: false, won: true }),
                  true
                )
              }
              className="rounded border border-lime-400/50 bg-lime-950/35 px-2 py-1 text-[10px] font-bold text-lime-100 hover:bg-lime-900/50 disabled:opacity-40"
            >
              1장 9관문 수동 돌파
            </button>
          </div>
        </div>

        <div className="space-y-1.5 rounded border border-[#465567]/60 bg-[#151D27] p-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 font-black text-amber-300">
              <Gavel className="h-3.5 w-3.5" /> 반란군 숙청 · 동맹 경매 배당
            </span>
            <span className="text-[9.5px] text-slate-300">
              옥석 풀 {state.auctionJadePool.toLocaleString()} · 책자 {state.auctionBooksWon}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <input
              type="number"
              min={100}
              step={100}
              value={jadeBid}
              onChange={(e) => setJadeBid(Number(e.target.value))}
              className="w-20 rounded border border-[#465567] bg-[#101722] px-1.5 py-0.5 text-[10px] text-white"
            />
            <button
              type="button"
              disabled={isPending}
              onClick={() => runAction(() => bidAllianceAuctionAction({ jadeBid }))}
              className="rounded border border-amber-400/60 bg-amber-950/45 px-2 py-0.5 text-[10px] font-black text-amber-100 hover:bg-amber-900/60 disabled:opacity-40"
            >
              옥석 입찰
            </button>
            <button
              type="button"
              disabled={isPending || state.auctionJadePool <= 0}
              onClick={() => runAction(() => claimAllianceAuctionDividendAction(), true)}
              className="flex items-center gap-0.5 rounded border border-emerald-400/60 bg-emerald-950/45 px-2 py-0.5 text-[10px] font-black text-emerald-100 hover:bg-emerald-900/60 disabled:opacity-40"
            >
              <Coins className="h-3 w-3" /> 황금 배당 수령
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
