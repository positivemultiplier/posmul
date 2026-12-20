"use client";

import { AlertTriangle, Award, Shield } from "lucide-react";
import {
  DONATION_STATUS_LABELS,
  PERSONAL_SEASON_PMP_CAP,
  type DonationPledgeRecord,
  type PersonalSeasonReward,
} from "@/domain/services/siege-donation-ledger.service";

interface Season3DayDonationTabProps {
  readonly donationLedger: ReadonlyArray<DonationPledgeRecord>;
  readonly lastPersonalReward: PersonalSeasonReward | null;
}

/** Phase C 탭 3: PosMul 제3자 공익 기부 약정 원장 & 경제 헌법 투명성 뷰 */
export function Season3DayDonationTab({
  donationLedger,
  lastPersonalReward,
}: Season3DayDonationTabProps) {
  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-emerald-400/55 bg-emerald-950/35 p-3 text-xs">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-emerald-300" />
          <div>
            <div className="font-black text-emerald-100">
              PosMul 경제 헌법 준수 — 제3자 공익 기부 약정 원장
            </div>
            <div className="text-[11px] text-emerald-200/90">
              개인 보상: <strong>PMP 전용 (시즌 상한 {PERSONAL_SEASON_PMP_CAP} PMP)</strong> + 명예 칭호/치장 ·{" "}
              <strong>게임 내 PMC 직접 지급 0 PMC (환금 원천 차단)</strong>
            </div>
          </div>
        </div>
        {lastPersonalReward && (
          <span className="inline-flex items-center gap-1 rounded border border-amber-300/70 bg-amber-950/60 px-2.5 py-1 font-mono text-[11px] font-black text-amber-200">
            <Award className="h-3.5 w-3.5" />
            획득 +{lastPersonalReward.pmpReward} PMP · 0 PMC · {lastPersonalReward.honorTitle}
          </span>
        )}
      </div>

      <div className="space-y-2">
        {donationLedger.map((rec) => (
          <div
            key={rec.pledgeId}
            className="rounded border border-[#BDA06E]/50 bg-[#111824] p-3 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono font-black text-[#F0D395]">{rec.pledgeId}</span>
                <span className="rounded bg-sky-950 px-2 py-0.5 text-[10px] font-black text-sky-200">
                  시즌 {rec.seasonNumber} · {rec.winnerSide === "BLUE" ? "청진영" : "홍진영"} 승리
                </span>
              </div>
              <span
                className={`rounded px-2 py-0.5 text-[10.5px] font-black ${
                  rec.executionStatus === "EXECUTED"
                    ? "bg-emerald-900 text-emerald-200"
                    : "bg-amber-900 text-amber-200"
                }`}
              >
                {DONATION_STATUS_LABELS[rec.executionStatus]}
              </span>
            </div>
            <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-3 text-[11px]">
              <div>
                <span className="text-slate-400">약정 공익 예산: </span>
                <strong className="font-mono text-emerald-300">
                  ₩{rec.pledgeBudgetKrw.toLocaleString()}
                </strong>
              </div>
              <div className="sm:col-span-2">
                <span className="text-slate-400">기부 대상: </span>
                <strong className="text-white">{rec.beneficiaryCategory}</strong>
              </div>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-700/70 pt-1.5 text-[10.5px] text-slate-300">
              <span>
                핵심 기여 — 선봉장: <strong className="text-amber-200">{rec.mvpVanguardName}</strong> · 관료:{" "}
                <strong className="text-emerald-200">{rec.mvpOfficerName}</strong>
              </span>
              <span className="font-mono text-slate-400">함락 성채: {rec.targetCityName}</span>
            </div>
          </div>
        ))}
      </div>

      {donationLedger.length <= 1 && (
        <div className="flex items-center gap-2 rounded border border-amber-400/40 bg-amber-950/25 p-2.5 text-xs text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            탭 1에서 Day 3(또는 연장전)으로 시점을 전환해 적 핵심성을 함락시키면 신규 기부 약정이 이 원장에 즉시 확정됩니다.
          </span>
        </div>
      )}
    </div>
  );
}
