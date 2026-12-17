"use client";

import { Crown, Gift, Swords, Trophy, X } from "lucide-react";

export interface SiegeVictorySummary {
  readonly cityName: string;
  readonly allianceName: string;
  readonly elapsedLabel: string;
  readonly killTop3: ReadonlyArray<{ readonly nickname: string; readonly score: number }>;
  readonly siegeTop3: ReadonlyArray<{ readonly nickname: string; readonly score: number }>;
  readonly lastHitNickname: string;
  readonly donationItemLabel: string;
  readonly donationRecipient?: string;
  readonly nextSeasonGoalLabel?: string;
}

interface SiegeVictoryBannerOverlayProps {
  readonly summary: SiegeVictorySummary;
  readonly onOpenSeasonFinale?: () => void;
  readonly onClose: () => void;
}

/**
 * 천하결전 오마주 금빛 [점령 성공] 공성 결산 팝업
 * - 좌우 2단 랭킹(적군 처치 TOP 3 / 공성 TOP 3) + 하단 [마지막 일격] + PosMul 기부 수성 연동 배지
 */
function getKoreanObjectParticle(word: string): "을" | "를" {
  const lastChar = word.trim().slice(-1);
  const code = lastChar.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) {
    return (code - 0xac00) % 28 !== 0 ? "을" : "를";
  }
  return "을";
}

export function SiegeVictoryBannerOverlay({
  summary,
  onOpenSeasonFinale,
  onClose,
}: SiegeVictoryBannerOverlayProps) {
  const objParticle = getKoreanObjectParticle(summary.cityName);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 px-3 pb-16 pt-12 backdrop-blur-[2px] sm:py-4">
      <div className="animate-cutin relative max-h-[82vh] w-full max-w-lg overflow-y-auto rounded-[4px] border-2 border-[#D4AF37] bg-gradient-to-b from-[#231911]/98 via-[#161B24]/98 to-[#12161E]/98 p-4 text-slate-100 shadow-[0_0_72px_rgba(250,204,21,0.48)]">
        {/* 삼국지 금장 모서리 장식 4방 */}
        <span className="pointer-events-none absolute left-1.5 top-1.5 h-3.5 w-3.5 border-l-2 border-t-2 border-[#FEF08A]" />
        <span className="pointer-events-none absolute right-1.5 top-1.5 h-3.5 w-3.5 border-r-2 border-t-2 border-[#FEF08A]" />
        <span className="pointer-events-none absolute bottom-1.5 left-1.5 h-3.5 w-3.5 border-b-2 border-l-2 border-[#FEF08A]" />
        <span className="pointer-events-none absolute bottom-1.5 right-1.5 h-3.5 w-3.5 border-b-2 border-r-2 border-[#FEF08A]" />

        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 rounded p-1 text-amber-200/80 hover:bg-amber-950/70 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        {/* 상단 금빛 점령 성공 타이틀 + 방사형 후광 */}
        <div className="relative mb-3 text-center">
          <div className="pointer-events-none absolute left-1/2 top-2 -z-0 h-20 w-56 -translate-x-1/2 rounded-full bg-amber-400/20 blur-2xl" />
          <div className="relative mx-auto mb-1 inline-flex items-center gap-1.5 rounded-full border border-amber-400/60 bg-amber-950/60 px-3 py-0.5 text-[10px] font-black text-amber-200">
            <Crown className="h-3.5 w-3.5 text-[#FEF08A]" />
            1틱 공방 결전 돌파 · 소요 {summary.elapsedLabel}
          </div>
          <h2 className="relative font-serif text-3xl font-black tracking-[0.18em] text-[#FEF08A] drop-shadow-[0_3px_18px_rgba(250,204,21,0.75)]">
            점령 성공
          </h2>
          <p className="relative mt-1 text-xs font-bold text-amber-100/90">
            <span className="text-[#FDE047]">[{summary.allianceName}]</span> 동맹원이 힘을 모아{" "}
            <span className="text-white">[{summary.cityName}]</span>
            {objParticle} 점령했습니다!
          </p>
        </div>

        {/* 좌우 2단 랭킹 (적군 처치 TOP 3 / 공성 TOP 3) */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-[3px] border border-amber-500/35 bg-[#111722]/90 p-2.5">
            <p className="mb-1.5 flex items-center justify-center gap-1 border-b border-amber-500/25 pb-1 text-[11px] font-black text-rose-300">
              <Swords className="h-3.5 w-3.5" /> 적군 처치 랭킹
            </p>
            <ul className="space-y-1 text-[11px]">
              {summary.killTop3.map((r, i) => (
                <li key={r.nickname} className="flex items-center justify-between">
                  <span className="font-bold text-slate-100">
                    <span className="mr-1 font-mono text-amber-300">{i + 1}위</span>
                    {r.nickname}
                  </span>
                  <span className="font-mono font-black text-rose-300">
                    {r.score.toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-[3px] border border-amber-500/35 bg-[#111722]/90 p-2.5">
            <p className="mb-1.5 flex items-center justify-center gap-1 border-b border-amber-500/25 pb-1 text-[11px] font-black text-emerald-300">
              <Trophy className="h-3.5 w-3.5" /> 공성 랭킹
            </p>
            <ul className="space-y-1 text-[11px]">
              {summary.siegeTop3.map((r, i) => (
                <li key={r.nickname} className="flex items-center justify-between">
                  <span className="font-bold text-slate-100">
                    <span className="mr-1 font-mono text-amber-300">{i + 1}위</span>
                    {r.nickname}
                  </span>
                  <span className="font-mono font-black text-emerald-300">
                    {r.score.toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* 하단 마지막 일격 + PosMul 기부물품 개시 배너 & 기부처 표시 (D-19) */}
        <div className="mt-2.5 space-y-1.5 rounded-[3px] border border-[#FACC15]/60 bg-gradient-to-r from-[#3B2108]/90 via-[#251A10]/90 to-[#3B2108]/90 px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-black text-[#FEF08A]">
              <Crown className="h-4 w-4 text-[#FACC15]" />
              마지막 일격: <span className="text-white">{summary.lastHitNickname}</span>
            </div>
            <span className="rounded border border-emerald-400/60 bg-emerald-950/80 px-2 py-0.5 text-[10px] font-black text-emerald-200">
              🎁 기부물품 개시
            </span>
          </div>
          <div className="rounded border border-emerald-400/35 bg-emerald-950/45 px-2.5 py-1.5 text-[10.5px]">
            <div className="flex items-center gap-1.5 font-bold text-emerald-200">
              <Gift className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
              <span>개시 물품: {summary.donationItemLabel}</span>
            </div>
            <p className="mt-0.5 text-[10px] text-emerald-100/85">
              기부처: <strong className="text-white">{summary.donationRecipient ?? "지역아동센터 연합회 (PosMul K-물품기부)"}</strong> · 수성 완료 시 승리 동맹 명의로 실제 전달
            </p>
            <p className="mt-1 border-t border-emerald-400/25 pt-1 text-[10px] font-bold text-amber-200">
              🚩 다음 시즌 목표:{" "}
              <span className="text-white">
                {summary.nextSeasonGoalLabel ?? "연맹 집결 3성채 동시 공략 · 주성 Lv.10 · 천하 패업 명예의 전당 진입"}
              </span>
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {onOpenSeasonFinale && (
            <button
              type="button"
              onClick={onOpenSeasonFinale}
              className="flex-1 rounded-[3px] border border-emerald-400/75 bg-emerald-950/85 py-2 text-xs font-black text-emerald-200 hover:bg-emerald-900/90"
            >
              🏆 72시간 시즌 종료 결산 · 사전 등록
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="tactics-btn-gold flex-1 rounded-[3px] py-2 text-xs font-black"
          >
            전장으로 복귀
          </button>
        </div>
      </div>
    </div>
  );
}
