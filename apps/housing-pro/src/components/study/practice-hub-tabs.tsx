"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Camera, GitCompareArrows, LayoutPanelLeft, Zap } from "lucide-react";

/**
 * 하단 '기출·볼트' 탭 통합 상단 네비게이션
 * - 기출 1,400제 (/study/solve): 단원별·회차별 실전 기출 풀이 + 선지별 O/★/X 태깅
 * - 선지 O/X (/study/ox): 취약·빈출 선지 3초 컷 지문 집중 복습
 * - 볼트 그래프 (/study/graph): [[개념]] 내부링크 꼬리물기 · 대조표 · 연관기억
 * - AI 스캔 (/scan): 종이책 기출·오답 즉시 촬영 스캔
 */
export function PracticeHubTabs() {
  const pathname = usePathname();
  const isDesk = pathname.startsWith("/study/desk");
  const isSolve = pathname.startsWith("/study/solve");
  const isOx = pathname.startsWith("/study/ox");
  const isGraph = pathname.startsWith("/study/graph");
  const isScan = pathname.startsWith("/scan");

  return (
    <div className="px-4 pt-3 pb-1 bg-[var(--hp-bg)]">
      <div className="flex items-center gap-1.5">
        <div className="flex-1 grid grid-cols-4 gap-1 p-0.5 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)]">
          <Link
            href="/study/desk"
            className={`min-h-[38px] px-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition ${
              isDesk
                ? "hp-cta-brand"
                : "text-[var(--hp-brand)] bg-[var(--hp-brand-soft)] hover:brightness-95"
            }`}
          >
            <LayoutPanelLeft className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">데스크</span>
          </Link>

          <Link
            href="/study/solve"
            className={`min-h-[38px] px-1.5 rounded-lg text-[11.5px] font-bold flex items-center justify-center gap-1 transition ${
              isSolve
                ? "hp-cta-brand"
                : "text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">기출 풀이</span>
          </Link>

          <Link
            href="/study/ox"
            className={`min-h-[38px] px-1.5 rounded-lg text-[11.5px] font-bold flex items-center justify-center gap-1 transition ${
              isOx
                ? "hp-cta-brand"
                : "text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
            }`}
          >
            <Zap className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">선지 O/X</span>
          </Link>

          <Link
            href="/study/graph"
            className={`min-h-[38px] px-1.5 rounded-lg text-[11.5px] font-bold flex items-center justify-center gap-1 transition ${
              isGraph
                ? "hp-cta-brand"
                : "text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
            }`}
          >
            <GitCompareArrows className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">볼트 그래프</span>
          </Link>
        </div>

        <Link
          href="/scan"
          className={`h-[38px] px-2.5 rounded-xl border flex items-center justify-center gap-1 text-[11px] font-semibold shrink-0 transition ${
            isScan
              ? "bg-[var(--hp-accent)] text-[var(--hp-accent-fg)] border-transparent"
              : "bg-[var(--hp-surface)] border-[var(--hp-border)] text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
          }`}
          title="종이책 AI 문제 스캔"
          aria-label="종이책 AI 스캔"
        >
          <Camera className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">스캔</span>
        </Link>
      </div>
    </div>
  );
}
