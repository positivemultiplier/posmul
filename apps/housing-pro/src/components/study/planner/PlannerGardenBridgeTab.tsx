"use client";

import Link from "next/link";
import {
  BookOpen,
  Camera,
  CheckCircle2,
  Clock,
  FileCheck2,
  GitBranch,
  RotateCw,
  Sparkles,
  Sprout,
} from "lucide-react";
import type { DailyField } from "@/domain/garden/types";
import { computeCompletedBingoLines, isCellHarvested } from "@/domain/garden/garden-rules";

interface PlannerGardenBridgeTabProps {
  dailyField: DailyField;
  onHarvestCell: (index: number, exceededGoal?: boolean) => void;
  onSyncFromTodos: () => void;
}

export function PlannerGardenBridgeTab({
  dailyField,
  onHarvestCell,
  onSyncFromTodos,
}: PlannerGardenBridgeTabProps) {
  const bingoStats = computeCompletedBingoLines(dailyField);

  return (
    <div className="space-y-4">
      {/* 3×3 밭 빙고 보드 (플래너 안에서 바로 수확 & 스터디룸 진입) */}
      <section className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-bold flex items-center gap-1.5">
              <Sprout className="w-4 h-4 text-emerald-400" />
              오늘의 3×3 수확 밭 ({bingoStats.harvestedCount}/9 · 빙고 {bingoStats.count}줄)
            </h2>
            <p className="text-[10.5px] text-[var(--hp-text-2)] mt-0.5">
              가로·세로·대각선 1줄 완성 시 물뿌리개 1.5배 보너스 + PMP 채굴
            </p>
          </div>
          <button
            type="button"
            onClick={onSyncFromTodos}
            className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[10.5px] font-semibold shrink-0"
          >
            할 일 동기화
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {dailyField.cells.slice(0, 9).map((cell) => {
            const harvested = isCellHarvested(cell);
            const isGolden = cell.status === "GOLDEN_HARVESTED";
            const isWeed = cell.cellType === "WEED_REVIEW" && cell.status === "PLANTED";

            return (
              <div
                key={cell.index}
                className={`p-2 rounded-xl border min-h-[86px] flex flex-col justify-between gap-1.5 transition ${
                  isGolden
                    ? "bg-amber-400/15 border-amber-300/60"
                    : harvested
                      ? "bg-emerald-500/15 border-emerald-400/45"
                      : isWeed
                        ? "bg-orange-500/12 border-orange-400/45"
                        : "bg-[var(--hp-bg)] border-[var(--hp-border)]"
                }`}
              >
                <div className="flex items-center justify-between text-[9.5px]">
                  <span className="font-bold text-[var(--hp-text-3)]">#{cell.index + 1}</span>
                  {isGolden ? (
                    <Sparkles className="w-3 h-3 text-amber-300" />
                  ) : harvested ? (
                    <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                  ) : isWeed ? (
                    <span className="px-1 rounded bg-orange-500 text-white text-[8.5px] font-bold">
                      잡초
                    </span>
                  ) : null}
                </div>

                <p className="text-[10.5px] font-medium leading-snug line-clamp-2">
                  {cell.status === "EMPTY" ? "비어 있는 흙" : cell.title}
                </p>

                {cell.status !== "EMPTY" && !harvested ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onHarvestCell(cell.index, isWeed)}
                      className="flex-1 py-1 rounded-md bg-emerald-500 text-slate-950 text-[9.5px] font-bold"
                    >
                      수확
                    </button>
                    <Link
                      href={`/study-room?cell=${cell.index}`}
                      className="p-1 rounded-md bg-[var(--hp-surface)] border border-[var(--hp-border)] text-sky-300"
                      title="스터디룸 집중 시작"
                    >
                      <Clock className="w-3 h-3" />
                    </Link>
                  </div>
                ) : (
                  <span className="text-[9.5px] text-[var(--hp-text-3)]">
                    {harvested ? "수확 완료" : "심기 대기"}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 범용 씨앗(독서 · 직장인 스킬업 · 루틴) & 주택관리사 1호 버티컬 도구 허브 */}
      <section className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold">범용 씨앗 & 수험 전문 도구</h2>
          <Link href="/planner" className="text-[11px] text-emerald-300 font-semibold hover:underline">
            범용 씨앗 관리 ↗
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {[
            { href: "/planner", label: "독서·스킬업·루틴 씨앗", icon: Sprout },
            { href: "/study/solve", label: "기출 1,400제 실전풀이", icon: FileCheck2 },
            { href: "/study/ox", label: "3초 O/★/X 스와이프", icon: RotateCw },
            { href: "/scan", label: "종이책 AI 비전 스캔", icon: Camera },
            { href: "/study/books", label: "교재 · 시리얼 인증", icon: BookOpen },
            { href: "/study/graph", label: "기출 지식 그래프", icon: GitBranch },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="p-2.5 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] hover:border-emerald-400/45 flex items-center gap-2 text-xs font-medium transition"
              >
                <Icon className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
