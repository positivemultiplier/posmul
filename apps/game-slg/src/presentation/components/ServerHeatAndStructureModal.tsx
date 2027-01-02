"use client";

import { useState } from "react";
import { Flame, Shield, Swords, X } from "lucide-react";
import {
  evaluateServerHeatMilestone,
  SERVER_HEAT_TIERS,
  type TacticalStructureEntity,
} from "@/domain/services/battlefield-structures";
import {
  hydrateClaimedServerHeatTiers,
  SERVER_HEAT_TIER_REWARDS,
} from "@/domain/services/cheonha-server-heat-reward-policy";
import { soundEngine } from "../assets/sound-engine";

interface ServerHeatPillProps {
  readonly heatScore: number;
  readonly claimedTiers?: ReadonlyArray<number> | null;
  readonly claimingTier?: number | null;
  readonly onClaimTier?: (tier: number) => void;
}

/**
 * 「천하의 명성」 서버 열기치 + PosMul PMC 기부 마일스톤 HUD 필 & 모달 (MOD-32 실서버 보상 수령 연동)
 */
export function ServerHeatPill({
  heatScore,
  claimedTiers,
  claimingTier = null,
  onClaimTier,
}: ServerHeatPillProps) {
  const [open, setOpen] = useState(false);
  const evalHeat = evaluateServerHeatMilestone(heatScore);
  const claimedSet = new Set(hydrateClaimedServerHeatTiers(claimedTiers ?? null));

  return (
    <>
      <button
        type="button"
        onClick={() => {
          soundEngine.playClick();
          setOpen(true);
        }}
        className="pointer-events-auto fixed right-14 top-[56px] z-[24] flex items-center gap-1.5 rounded-full border border-orange-400/70 bg-stone-950/88 px-3 py-1 text-[10.5px] font-black text-orange-100 shadow-lg backdrop-blur-sm transition hover:bg-orange-950/85"
        title="천하의 명성 서버 열기치 · PosMul 기부 마일스톤 보기"
      >
        <Flame className="h-3.5 w-3.5 text-orange-400" />
        <span>열기 {(evalHeat.heatScore / 10_000).toLocaleString()}만</span>
        <span className="rounded bg-emerald-900/80 px-1.5 py-0.5 text-[9.5px] text-emerald-200">
          명예 +{evalHeat.allianceHonorBonusPct}%
        </span>
      </button>

      {open && (
        <div className="pointer-events-auto fixed inset-0 z-[70] flex items-center justify-center bg-black/68 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg overflow-hidden rounded-lg border border-orange-400/60 bg-[#141B24]/98 shadow-2xl">
            <div
              className="relative overflow-hidden border-b border-orange-400/35 bg-[#121822] px-4 py-3.5"
              style={{
                backgroundImage: "url('/assets/scenes/server-heat-bg.jpg')",
                backgroundSize: "cover",
                backgroundPosition: "center 48%",
              }}
            >
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B101A]/54 via-[#121926]/16 to-[#1B1510]/46" />
              <div className="relative z-10 flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="flex items-center gap-1.5 text-base font-black text-[#FFF7E2] drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
                      <Flame className="h-4 w-4 shrink-0 text-orange-400" />
                      천하의 명성 · 서버 열기치 &amp; 기부 연동
                    </h2>
                    <span className="rounded border border-emerald-400/55 bg-emerald-950/85 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-200">
                      명예 +{evalHeat.allianceHonorBonusPct}%
                    </span>
                  </div>
                  <p className="mt-1 inline-block rounded bg-black/42 px-2 py-0.5 text-[11px] font-medium text-[#F4F8FC] backdrop-blur-[2px]">
                    개척·교전·요충지 점령·계책 열기가 쌓일수록 동맹 명예와 기부 풀이 증가합니다.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="shrink-0 rounded border border-orange-300/40 bg-black/45 p-1 text-orange-100 backdrop-blur-sm hover:bg-white/15 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="p-4">
            <div className="rounded-md border border-orange-400/35 bg-orange-950/30 p-3">
              <div className="flex items-center justify-between text-xs font-bold text-orange-100">
                <span>현재 서버 열기치: {(evalHeat.heatScore / 10_000).toLocaleString()}만</span>
                <span className="text-emerald-300">
                  누적 기부 풀: {evalHeat.pmcDonationPool.toLocaleString()} PMC
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-gradient-to-r from-orange-500 via-amber-400 to-emerald-400 transition-all"
                  style={{ width: `${evalHeat.progressPct}%` }}
                />
              </div>
              <div className="mt-1 text-right text-[10px] text-slate-300">
                {evalHeat.nextTier
                  ? `다음 목표 ${evalHeat.nextTier.label}까지 ${evalHeat.progressPct}%`
                  : "최종 5단계(1억) 달성 완료!"}
              </div>
            </div>

            <div className="mt-3 space-y-1.5">
              {SERVER_HEAT_TIERS.map((tier) => {
                const reached = evalHeat.heatScore >= tier.threshold;
                const isClaimed = claimedSet.has(tier.tier);
                const rewardSpec = SERVER_HEAT_TIER_REWARDS.find((r) => r.tier === tier.tier);
                return (
                  <div
                    key={tier.tier}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded border px-3 py-1.5 text-xs ${
                      reached
                        ? "border-emerald-400/60 bg-emerald-950/40 text-emerald-100"
                        : "border-white/10 bg-slate-900/70 text-slate-300"
                    }`}
                  >
                    <div className="flex flex-col">
                      <span className="font-bold">
                        {reached ? "✅" : "⬜"} {tier.tier}단계 · {tier.label}
                      </span>
                      <span className="font-mono text-[10px] text-slate-300">
                        동맹 명예 +{tier.allianceHonorBonusPct}% · 기부 {tier.pmcDonationPool.toLocaleString()} PMC
                        {rewardSpec
                          ? ` · 보상 황금+${rewardSpec.goldReward}/전법+${rewardSpec.tacticPointsReward}/전공+${rewardSpec.meritReward}`
                          : ""}
                      </span>
                    </div>
                    {onClaimTier && (
                      <button
                        type="button"
                        disabled={!reached || isClaimed || claimingTier === tier.tier}
                        onClick={() => {
                          soundEngine.playClick();
                          onClaimTier(tier.tier);
                        }}
                        className={`rounded px-2.5 py-1 text-[10.5px] font-black transition ${
                          isClaimed
                            ? "border border-emerald-500/40 bg-emerald-950/60 text-emerald-300"
                            : reached
                              ? "border border-amber-300/80 bg-amber-600/90 text-stone-950 hover:bg-amber-500"
                              : "border border-white/10 bg-slate-800/70 text-slate-500"
                        }`}
                      >
                        {isClaimed
                          ? "수령 완료"
                          : claimingTier === tier.tier
                            ? "수령 중..."
                            : reached
                              ? "보상 수령"
                              : "미달성"}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

interface TacticalStructurePopoverProps {
  readonly structure: TacticalStructureEntity;
  readonly onAction: (structure: TacticalStructureEntity) => void;
  readonly onClose: () => void;
}

/**
 * 2.5D 맵 위 [요충지 / 화살탑 / 거마 / 전진 부지] 클릭 시 전술 작전 카드
 */
export function TacticalStructurePopover({
  structure,
  onAction,
  onClose,
}: TacticalStructurePopoverProps) {
  const isKeypoint = structure.kind === "KEYPOINT";
  const isMine = structure.owner === "MINE";
  const actionLabel = isMine
    ? "보급 거점 활성화 중"
    : isKeypoint
      ? "⚔️ 요충지 즉시 점령"
      : "🔥 전술 구조물 파괴";

  return (
    <div className="pointer-events-auto fixed bottom-[86px] left-1/2 z-[36] w-[92vw] max-w-md -translate-x-1/2 rounded-md border border-[#BDA06E]/80 bg-[#151D27]/96 p-3.5 shadow-2xl backdrop-blur-md">
      <div className="flex items-center justify-between border-b border-white/10 pb-2">
        <div className="flex items-center gap-2">
          <span className="text-base">
            {isKeypoint ? "🏯" : structure.kind === "ARROW_TOWER" ? "🏹" : structure.kind === "CHEVAUX" ? "🚧" : "⛺"}
          </span>
          <div>
            <div className="text-sm font-black text-[#FFF3D1]">
              {structure.name}{" "}
              <span className="font-mono text-[11px] text-amber-300">
                ({structure.q}, {structure.r})
              </span>
            </div>
            <div className="text-[10px] font-bold text-sky-300">
              {isMine ? "내 영지 보급 거점" : isKeypoint ? "중립 요충지 · 선전포고 불필요" : "동탁군 야외 전술 시설"}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <p className="mt-2 text-[11.5px] leading-relaxed text-slate-200">
        {structure.ruleSummary}
      </p>

      <div className="mt-2.5 flex items-center justify-between rounded bg-slate-900/80 px-2.5 py-1.5 text-[11px]">
        <span className="flex items-center gap-1 text-slate-300">
          <Shield className="h-3.5 w-3.5 text-amber-300" />
          내구/수비: {structure.hp.toLocaleString()} / {structure.maxHp.toLocaleString()}
        </span>
        <span className="font-mono font-bold text-emerald-300">
          보상 +{structure.rewardAmount.toLocaleString()}
        </span>
      </div>

      {!isMine && (
        <button
          type="button"
          onClick={() => {
            soundEngine.playWarDrum();
            onAction(structure);
          }}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded border border-amber-300/80 bg-gradient-to-r from-rose-700 to-amber-700 py-2 text-xs font-black text-white shadow-lg transition hover:brightness-110"
        >
          <Swords className="h-3.5 w-3.5" />
          {actionLabel}
        </button>
      )}
    </div>
  );
}
