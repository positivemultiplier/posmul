"use client";

import Link from "next/link";
import { ArrowRight, Brain, Loader2, LogIn } from "lucide-react";
import type { DeskStageFilter } from "@/domain/desk/desk-types";
import type { DeskMriReport } from "@/domain/stats/desk-mri-policy";
import { DeskMriPrimaryCharts } from "./DeskMriPrimaryCharts";
import { DeskMriBehaviorCharts } from "./DeskMriBehaviorCharts";
import { DeskMriTerritoryCharts } from "./DeskMriTerritoryCharts";

interface DeskMriStatsViewProps {
  report: DeskMriReport | null;
  loading: boolean;
  stage: DeskStageFilter;
  onChangeStage: (stage: DeskStageFilter) => void;
}

/**
 * 초기 1~3단원 유저가 단 1단원만 끝내도 압도적인 자기발견을 경험하는
 * 「내 학습 MRI」 6대 시각화 통합 뷰
 */
export function DeskMriStatsView({
  report,
  loading,
  stage,
  onChangeStage,
}: DeskMriStatsViewProps) {
  return (
    <div className="space-y-4">
      {/* 트랙 필터 바 */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="text-xs text-[var(--hp-text-2)] font-medium">
          태블릿 데스크 정밀 기록 기반 · 1단원만 끝내도 6대 MRI가 즉시 가동됩니다
        </div>
        <div className="flex items-center p-0.5 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)]">
          {(["2차", "1차", "ALL"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => onChangeStage(st)}
              className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold transition ${
                stage === st
                  ? "hp-cta-brand"
                  : "text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
              }`}
            >
              {st === "ALL" ? "전체" : st}
            </button>
          ))}
        </div>
      </div>

      {loading && !report ? (
        <div className="py-16 flex flex-col items-center justify-center gap-2.5 text-xs text-[var(--hp-text-2)]">
          <Loader2 className="w-5 h-5 animate-spin text-[var(--hp-brand)]" />
          <span>태블릿 데스크 학습 MRI를 정밀 스캔하는 중...</span>
        </div>
      ) : !report || !report.isAuthenticated ? (
        <div className="rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border)] p-6 text-center space-y-3">
          <Brain className="w-8 h-8 text-[var(--hp-brand)] mx-auto" />
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-[var(--hp-text)]">
              로그인하면 내 두뇌 MRI 6대 분석이 열립니다
            </h3>
            <p className="text-xs text-[var(--hp-text-2)]">
              풀이 시간×확신 산점도, 점수 거품 시뮬레이터, O·△·X 함정 편향, 복기 황금비율을 자동 측정합니다.
            </p>
          </div>
          <Link
            href="/auth/login?next=/study/stats"
            className="min-h-[44px] px-5 rounded-xl hp-cta-brand text-xs font-bold inline-flex items-center gap-1.5"
          >
            <LogIn className="w-4 h-4" />
            <span>로그인하고 내 MRI 보기</span>
          </Link>
        </div>
      ) : report.uniqueSolvedCount === 0 ? (
        <div className="rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-brand-border)] p-6 text-center space-y-3">
          <Brain className="w-8 h-8 text-[var(--hp-brand)] mx-auto" />
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-[var(--hp-text)]">
              아직 {stage === "ALL" ? "전범위" : stage} 데스크 풀이 기록이 없습니다
            </h3>
            <p className="text-xs text-[var(--hp-text-2)]">
              1단계에서 가장 짧은 단원(7~10문제)만 딱 한 번 끝내면 6대 학습 MRI 차트가 전부 열립니다!
            </p>
          </div>
          <Link
            href={`/study/desk?stage=${encodeURIComponent(stage)}`}
            className="min-h-[46px] px-5 rounded-xl hp-cta-brand text-xs font-bold inline-flex items-center gap-1.5"
          >
            <span>1단계 첫 단원 시작하기</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          <DeskMriPrimaryCharts report={report} />
          <DeskMriBehaviorCharts report={report} />
          <DeskMriTerritoryCharts report={report} />
        </div>
      )}
    </div>
  );
}
