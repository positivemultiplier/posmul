"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Film, BarChart3, Sparkles } from "lucide-react";
import { DraftACinemaViews } from "./components/DraftACinemaViews";
import { DraftBPredictiveSurvey } from "./components/DraftBPredictiveSurvey";

function SponsorLabContent() {
  const searchParams = useSearchParams();
  const initialDraft = searchParams?.get("draft") === "b" ? "B" : "A";
  const [activeDraft, setActiveDraft] = useState<"A" | "B">(initialDraft);

  return (
    <div className="min-h-screen bg-[#07090e] text-slate-100 py-6 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* 상단 비교 스위처 헤더 */}
        <div className="rounded-3xl bg-gradient-to-r from-[#101626] via-[#13192b] to-[#0f1722] border border-white/[0.1] p-5 sm:p-6 space-y-4 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/consume/major-league"
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Major League로 돌아가기</span>
            </Link>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-300 text-[11px] font-black">
              <Sparkles className="w-3.5 h-3.5" />
              <span>TimeConsume 스폰서 예측 상세페이지 초안 비교실</span>
            </span>
          </div>

          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              YouTube 광고 연계 스폰서 예측 게임 — 초안 A vs 초안 B 직접 체험
            </h1>
            <p className="text-xs sm:text-sm text-slate-400">
              두 초안 모두 실제 YouTube 영상을 재생(또는 URL 변경)하고 시청 완료 후 직접 예측에 참여해 보며 비교하실 수 있습니다.
            </p>
          </div>

          {/* A안 vs B안 1클릭 전환 카드 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => setActiveDraft("A")}
              className={`p-4 rounded-2xl border text-left transition-all flex items-start gap-3.5 ${
                activeDraft === "A"
                  ? "bg-sky-500/15 border-sky-400 shadow-lg shadow-sky-500/10"
                  : "bg-slate-950/60 border-white/[0.08] hover:border-white/20"
              }`}
            >
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  activeDraft === "A"
                    ? "bg-sky-500 text-slate-950"
                    : "bg-slate-800 text-slate-400"
                }`}
              >
                <Film className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-black text-white">
                    초안 A · 시네마 조회수 흥행 예측형
                  </span>
                  {activeDraft === "A" && (
                    <span className="px-2 py-0.5 rounded-full bg-sky-500 text-slate-950 text-[10px] font-black">
                      체험 중
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  YouTube 광고 30초 시청(+PMP) → 실시간 조회수 오라클 보며 &apos;100만 돌파 여부&apos; 1클릭 예측 + 광고 한줄평 토론
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveDraft("B")}
              className={`p-4 rounded-2xl border text-left transition-all flex items-start gap-3.5 ${
                activeDraft === "B"
                  ? "bg-purple-500/15 border-purple-400 shadow-lg shadow-purple-500/10"
                  : "bg-slate-950/60 border-white/[0.08] hover:border-white/20"
              }`}
            >
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  activeDraft === "B"
                    ? "bg-purple-500 text-white"
                    : "bg-slate-800 text-slate-400"
                }`}
              >
                <BarChart3 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-black text-white">
                    초안 B · 2-Step 예측형 설문 시네마 (3-in-1)
                  </span>
                  {activeDraft === "B" && (
                    <span className="px-2 py-0.5 rounded-full bg-purple-500 text-white text-[10px] font-black">
                      체험 중
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  광고 30초 시청(+PMP) → Step 1 내 제품 평가(설문) → Step 2 대중 1위 예측(PMC) + 기업 납품 익명 리포트
                </p>
              </div>
            </button>
          </div>
        </div>

        {/* 선택된 초안 렌더링 */}
        {activeDraft === "A" ? <DraftACinemaViews /> : <DraftBPredictiveSurvey />}
      </div>
    </div>
  );
}

export default function SponsorLabPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#07090e] text-slate-400 flex items-center justify-center text-xs">
          스폰서 예측 초안 비교실을 불러오는 중...
        </div>
      }
    >
      <SponsorLabContent />
    </Suspense>
  );
}
