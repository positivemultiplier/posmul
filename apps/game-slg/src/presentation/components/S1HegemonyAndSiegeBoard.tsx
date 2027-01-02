"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, ChevronDown, ChevronUp, Crown, Gift, Loader2, Shield, Swords } from "lucide-react";
import { claimS1CityFirstCaptureRewardAction } from "@/app/actions/cheonha-mod26.actions";
import type { CityEntity, PlayerEntity } from "@/domain/entities/game-models";
import {
  checkS1CityRewardUnlock,
  hydrateS1CityFirstCaptureClaimed,
} from "@/domain/services/cheonha-s1-hegemony-rewards-policy";
import {
  evaluateSeasonHegemonyOutcome,
  OFFICIAL_S1_CITY_REWARDS,
  OFFICIAL_SIEGE_RULES,
} from "@/domain/services/cheongyeol-siege-hegemony";
import { summarizeEndgameHegemonyProgress } from "@/domain/services/hegemony-milestone-policy";
import { soundEngine } from "../assets/sound-engine";

interface S1HegemonyAndSiegeBoardProps {
  readonly myPlayer?: PlayerEntity | null;
  readonly cities?: ReadonlyArray<CityEntity>;
  readonly ownedTileCount?: number;
  readonly allianceServerRank?: number;
  readonly capturedCapitalQuota?: number;
  readonly playerRankInAlliance?: number;
}

/**
 * MOD-26: 《삼국지: 천하결전》 공식 S1 성지 15종 패업표 실서버 결산 · 첫 점령 보상 수령 보드
 */
export function S1HegemonyAndSiegeBoard({
  myPlayer = null,
  cities = [],
  ownedTileCount = 0,
  allianceServerRank,
  capturedCapitalQuota,
  playerRankInAlliance = 1,
}: S1HegemonyAndSiegeBoardProps) {
  const [showTable, setShowTable] = useState(true);
  const [claimedIds, setClaimedIds] = useState<ReadonlyArray<string>>(() =>
    hydrateS1CityFirstCaptureClaimed(myPlayer?.s1CityFirstCaptureClaimed ?? null)
  );
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const summary = summarizeEndgameHegemonyProgress({
    playerId: myPlayer?.id ?? "",
    playerAllianceId: myPlayer?.allianceId ?? null,
    cities,
    ownedTileCount,
  });

  const effectiveAllianceRank =
    allianceServerRank ?? (summary.capitalOwned ? 1 : summary.alliedCityCount >= 1 ? 2 : 3);
  const effectiveQuota =
    capturedCapitalQuota ?? Math.max(1, summary.alliedCityCount * 5 + (summary.capitalOwned ? 20 : 0));

  const settlement = evaluateSeasonHegemonyOutcome({
    allianceServerRank: effectiveAllianceRank,
    capturedCapitalQuota: effectiveQuota,
    playerRankInAlliance,
  });

  const claimedSet = new Set(claimedIds);

  const handleClaim = (citySpecId: string) => {
    soundEngine.playClick();
    setFeedback(null);
    startTransition(async () => {
      const res = await claimS1CityFirstCaptureRewardAction({ citySpecId });
      if (!res.ok) {
        setFeedback({ ok: false, text: res.error });
        return;
      }
      setClaimedIds(res.data.claimedIds);
      setFeedback({ ok: true, text: res.data.note });
      soundEngine.playFanfare(false);
    });
  };

  return (
    <div className="space-y-2 rounded-[3px] border border-[#BDA06E]/55 bg-[#141B24]/95 p-3 text-[11px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Crown className="h-4 w-4 text-amber-300" />
          <span className="font-black text-[#FFF2CF]">
            실시간 시즌 결산: {settlement.tierLabel}
          </span>
          <span className="rounded border border-sky-400/45 bg-sky-950/70 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-sky-200">
            {summary.badgeLabel}
          </span>
          <span className="rounded bg-amber-950/85 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-amber-200">
            팩 {settlement.freePackPulls}회 · 명망 {settlement.fameReward.toLocaleString()} · 황금{" "}
            {settlement.goldReward.toLocaleString()}
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setShowTable((v) => !v);
          }}
          className="flex items-center gap-1 rounded border border-[#BDA06E]/55 bg-[#231D13] px-2 py-0.5 text-[10px] font-bold text-[#F3D89A] hover:bg-[#312819]"
        >
          <span>S1 성지 15종 보상 ({claimedIds.length}/{OFFICIAL_S1_CITY_REWARDS.length})</span>
          {showTable ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>
      </div>

      <p className="text-[10.5px] text-slate-300">
        {settlement.reason} · 다음 목표: <strong className="text-amber-200">{summary.nextGoalLabel}</strong>
      </p>

      {/* 공식 동맹 공성 2단계 핵심 규칙 요약 */}
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        <div className="flex items-start gap-1.5 rounded border border-sky-400/35 bg-sky-950/35 px-2 py-1.5 text-[10px] text-sky-100">
          <Swords className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-300" />
          <span>
            <strong>주력 → 철거 2단계 공성:</strong> 주력 부대가 수비군 소멸 후 철거 부대·천공(내구 +
            {OFFICIAL_SIEGE_RULES.engineerSiegeDurabilityBonusPct}%) 일제 타격
          </span>
        </div>
        <div className="flex items-start gap-1.5 rounded border border-amber-400/35 bg-amber-950/35 px-2 py-1.5 text-[10px] text-amber-100">
          <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
          <span>
            <strong>공성 주둔지 최대 {OFFICIAL_SIEGE_RULES.maxActiveSiegeCampsPerAlliance}개:</strong> 예약
            공성 ≥{OFFICIAL_SIEGE_RULES.minScheduledSiegeCountdownMinutes}분 · 실패 시{" "}
            {OFFICIAL_SIEGE_RULES.failedSiegeDurabilityRecoveryMinutes}분 후 내구도 복구
          </span>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded border px-2.5 py-1.5 text-[10.5px] font-bold ${
            feedback.ok
              ? "border-emerald-400/50 bg-emerald-950/60 text-emerald-200"
              : "border-rose-400/50 bg-rose-950/60 text-rose-200"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {showTable && (
        <div className="max-h-64 overflow-y-auto rounded border border-white/10 bg-[#0F141B]">
          <table className="w-full text-left text-[10px]">
            <thead className="sticky top-0 bg-[#1B2430] text-[#E8CFA0]">
              <tr>
                <th className="px-2 py-1">단계</th>
                <th className="px-2 py-1">성지</th>
                <th className="px-2 py-1 text-right">패업점수</th>
                <th className="px-2 py-1 text-right">첫 점령 동전/책자</th>
                <th className="px-2 py-1 text-right">실서버 수령</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-slate-200">
              {OFFICIAL_S1_CITY_REWARDS.map((c) => {
                const isClaimed = claimedSet.has(c.id);
                const unlock = checkS1CityRewardUnlock({
                  spec: c,
                  alliedCityCount: summary.alliedCityCount,
                  ownedTileCount: summary.ownedTileCount,
                  capitalOwned: summary.capitalOwned,
                });
                return (
                  <tr key={c.id} className={c.level === 20 ? "bg-amber-950/40 font-bold text-amber-200" : ""}>
                    <td className="px-2 py-1 text-slate-400">{c.stageLabel}</td>
                    <td className="px-2 py-1">
                      {c.cityType} Lv.{c.level}
                    </td>
                    <td className="px-2 py-1 text-right font-mono">
                      {c.hegemonyScore > 0 ? `+${c.hegemonyScore}` : "-"}
                    </td>
                    <td className="px-2 py-1 text-right font-mono">
                      {(c.firstCaptureCopper / 10_000).toFixed(1)}만 / {c.firstCaptureBooks}권
                    </td>
                    <td className="px-2 py-1 text-right">
                      {isClaimed ? (
                        <span className="inline-flex items-center gap-0.5 text-[9.5px] font-bold text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" /> 수령완료
                        </span>
                      ) : unlock.unlocked ? (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleClaim(c.id)}
                          className="inline-flex items-center gap-1 rounded border border-amber-400/70 bg-amber-900/70 px-1.5 py-0.5 text-[9.5px] font-black text-amber-100 hover:bg-amber-800/80 disabled:opacity-50"
                        >
                          {isPending ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <Gift className="h-2.5 w-2.5" />}
                          보상 수령
                        </button>
                      ) : (
                        <span className="text-[9px] text-slate-500">{unlock.requirementLabel}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
