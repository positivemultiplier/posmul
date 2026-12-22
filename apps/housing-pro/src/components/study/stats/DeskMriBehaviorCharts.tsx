"use client";

import Link from "next/link";
import { AlertTriangle, Clock, ShieldAlert } from "lucide-react";
import { formatStudyDurationKo } from "@/domain/desk/study-time-policy";
import type { DeskMriReport } from "@/domain/stats/desk-mri-policy";

interface DeskMriBehaviorChartsProps {
  report: DeskMriReport;
}

/**
 * ③ 선지 O · △ · X 함정 편향 레이더 + 내가 가장 크게 낚인 함정 지문 TOP 4 +
 * ④ 풀이 vs 복기 황금비율 게이지 & 진단별 반응 속도 & 단원별 2색 학습시간 막대
 */
export function DeskMriBehaviorCharts({ report }: DeskMriBehaviorChartsProps) {
  const { verdictRadar, timeBalance } = report;
  const va = verdictRadar.analytics;

  // 원형 정밀도 링 계산 (r=34, 둘레=213.6)
  const ringR = 34;
  const ringCirc = 2 * Math.PI * ringR;
  const accPct = va.verdictAccuracyPct ?? 0;
  const ringOffset = ringCirc * (1 - accPct / 100);

  // 편향 게이지 핀 위치 (-100..+100 -> 6%..94%)
  const biasPinLeftPct = Math.max(6, Math.min(94, 50 + verdictRadar.biasScore * 0.44));
  // 복기 비율 핀 위치 (0..100 -> 4%..96%)
  const reviewPinLeftPct = Math.max(4, Math.min(96, timeBalance.reviewSharePct));

  const diagBars = [
    { label: "진짜 실력", sec: timeBalance.avgSolveByDiagnosis.realSkillSec, color: "bg-emerald-500" },
    { label: "위험한 착각", sec: timeBalance.avgSolveByDiagnosis.illusionSec, color: "bg-rose-500" },
    { label: "위장 정답", sec: timeBalance.avgSolveByDiagnosis.disguisedSec, color: "bg-amber-400" },
    { label: "미학습", sec: timeBalance.avgSolveByDiagnosis.unlearnedSec, color: "bg-slate-400" },
  ].filter((d) => d.sec !== null);
  const maxDiagSec = Math.max(60, ...diagBars.map((d) => d.sec ?? 0));
  const maxChapterMs = Math.max(60_000, ...timeBalance.chapterBars.map((b) => b.totalMs));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* ③ 선지 O·△·X 함정 편향 레이더 */}
      <section className="rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border)] p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[var(--hp-text)] flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-[var(--hp-danger)]" />
              <span>선지 O · △ · X 함정 편향 레이더</span>
            </h3>
            <p className="text-[11px] text-[var(--hp-text-3)]">
              함정에 속았는지 vs 맞는 지문을 과잉의심했는지 정밀 해부
            </p>
          </div>
          <span className="text-[11px] hp-tabular text-[var(--hp-text-3)]">
            누적 {va.totalJudged}선지
          </span>
        </div>

        {va.totalJudged === 0 ? (
          <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-5 text-center text-xs text-[var(--hp-text-2)] space-y-1.5">
            <p className="font-semibold text-[var(--hp-text)]">아직 O · △ · X 선지 판정 기록이 없습니다</p>
            <p className="text-[11px] text-[var(--hp-text-3)]">
              태블릿 데스크에서 보기 옆 O · △ · X 버튼을 누르며 풀면 함정 편향 레이더가 활성화됩니다.
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-4">
              {/* 정밀도 도넛 링 */}
              <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 88 88" className="w-24 h-24 -rotate-90">
                  <circle
                    cx="44"
                    cy="44"
                    r={ringR}
                    fill="none"
                    stroke="var(--hp-surface-2)"
                    strokeWidth="8"
                  />
                  <circle
                    cx="44"
                    cy="44"
                    r={ringR}
                    fill="none"
                    stroke="var(--hp-brand)"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={ringOffset}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-base font-bold hp-tabular text-[var(--hp-text)]">
                    {va.verdictAccuracyPct !== null ? `${va.verdictAccuracyPct}%` : "-"}
                  </span>
                  <span className="text-[9.5px] text-[var(--hp-text-3)]">판독 정밀도</span>
                </div>
              </div>

              {/* 4지표 미니 그리드 */}
              <div className="flex-1 grid grid-cols-2 gap-2 text-xs hp-tabular">
                <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-2">
                  <div className="text-[10px] text-[var(--hp-text-3)]">함정 속음 (O→X)</div>
                  <div className="text-sm font-bold text-rose-500">{va.trapFooledCount}회</div>
                </div>
                <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-2">
                  <div className="text-[10px] text-[var(--hp-text-3)]">과잉 의심 (X→O)</div>
                  <div className="text-sm font-bold text-sky-500">{va.overDoubtCount}회</div>
                </div>
                <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-2">
                  <div className="text-[10px] text-[var(--hp-text-3)]">세모 (△) 비중</div>
                  <div className="text-sm font-bold text-amber-500">
                    {va.triangleCount}회 ({va.triangleRatePct}%)
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-2">
                  <div className="text-[10px] text-[var(--hp-text-3)]">선지 완전정복</div>
                  <div className="text-sm font-bold text-emerald-500">{va.cleanSweepCount}문항</div>
                </div>
              </div>
            </div>

            {/* 좌우 대칭 편향 게이지 */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10.5px] font-semibold">
                <span className="text-rose-500">← 함정 속음 편향</span>
                <span className="text-[var(--hp-text-3)]">균형</span>
                <span className="text-sky-500">과잉 의심 편향 →</span>
              </div>
              <div className="relative h-3 rounded-full bg-gradient-to-r from-rose-500/30 via-[var(--hp-surface-2)] to-sky-500/30 border border-[var(--hp-border)]">
                <div className="absolute left-1/2 top-0 bottom-0 w-px bg-[var(--hp-border-strong)]" />
                <div
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-[var(--hp-text)] border-2 border-[var(--hp-surface)] shadow"
                  style={{ left: `${biasPinLeftPct}%` }}
                />
              </div>
              <p className="text-[11.5px] text-[var(--hp-text-2)] leading-relaxed pt-0.5">
                {va.biasAdvice}
              </p>
            </div>

            {/* 가장 크게 낚인 함정 지문 TOP 4 */}
            {verdictRadar.topTraps.length > 0 && (
              <div className="space-y-2 pt-1 border-t border-[var(--hp-border)]">
                <div className="text-xs font-bold text-[var(--hp-text)] flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
                  <span>내가 크게 낚인 함정 지문 TOP {verdictRadar.topTraps.length}</span>
                </div>
                <ul className="space-y-1.5">
                  {verdictRadar.topTraps.map((trap) => (
                    <li
                      key={trap.optionId}
                      className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-2.5 space-y-1 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10.5px]">
                        <span
                          className={`px-1.5 py-0.5 rounded font-bold ${
                            trap.userVerdict === "O"
                              ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                              : "bg-sky-500/15 text-sky-600 dark:text-sky-400"
                          }`}
                        >
                          내 판정 {trap.userVerdict} → 실제 {trap.actualIsCorrect ? "O" : "X"}
                        </span>
                        <span className="text-[var(--hp-text-3)] truncate">
                          {trap.examLabel} · {trap.chapterTitle}
                        </span>
                      </div>
                      <p className="text-[11.5px] text-[var(--hp-text)] leading-snug line-clamp-2">
                        {trap.optionText}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </section>

      {/* ④ 풀이 vs 복기 황금비율 게이지 & 반응속도 & 단원별 2색 학습시간 */}
      <section className="rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border)] p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[var(--hp-text)] flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-emerald-500" />
              <span>풀이 vs 복기 황금비율 · 순공 품질</span>
            </h3>
            <p className="text-[11px] text-[var(--hp-text-3)]">
              자리비움·절전 자동 제외 · 순수 풀이+해설 복기 2구간 분석
            </p>
          </div>
          <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold hp-tabular">
            복기 {timeBalance.reviewSharePct}%
          </span>
        </div>

        {/* 황금비율(35~55%) 게이지 */}
        <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[var(--hp-text)]">{timeBalance.coachTitle}</span>
            <span className="hp-tabular text-[11px] text-[var(--hp-text-2)]">
              풀이 {formatStudyDurationKo(timeBalance.totalSolveMs)} · 복기{" "}
              {formatStudyDurationKo(timeBalance.totalReviewMs)}
            </span>
          </div>

          <div className="relative h-4 rounded-full bg-[var(--hp-surface-2)] overflow-hidden">
            {/* 합격 황금구간 35%~55% 녹색 밴드 */}
            <div
              className="absolute top-0 bottom-0 bg-emerald-500/35 border-x border-emerald-500/70"
              style={{ left: "35%", width: "20%" }}
            />
            {timeBalance.totalMs > 0 && (
              <div
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-[var(--hp-brand)] border-2 border-white shadow"
                style={{ left: `${reviewPinLeftPct}%` }}
              />
            )}
          </div>
          <div className="flex items-center justify-between text-[10px] text-[var(--hp-text-3)] hp-tabular">
            <span>양치기 주의 0%</span>
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
              황금구간 35~55%
            </span>
            <span>초정밀 정독 100%</span>
          </div>
          <p className="text-[11.5px] text-[var(--hp-text-2)] leading-relaxed">
            {timeBalance.coachComment}
          </p>
        </div>

        {/* 진단별 평균 반응 속도 (뇌파 페이스) */}
        {diagBars.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-bold text-[var(--hp-text)]">
              메타인지 유형별 평균 풀이 속도
            </div>
            <div className="space-y-1.5">
              {diagBars.map((d) => {
                const wPct = Math.max(10, Math.min(100, ((d.sec ?? 0) / maxDiagSec) * 100));
                return (
                  <div key={d.label} className="flex items-center gap-2 text-[11px]">
                    <span className="w-20 text-[var(--hp-text-2)] shrink-0">{d.label}</span>
                    <div className="flex-1 h-2.5 rounded-full bg-[var(--hp-surface-2)] overflow-hidden">
                      <div className={`h-full rounded-full ${d.color}`} style={{ width: `${wPct}%` }} />
                    </div>
                    <span className="w-12 text-right font-bold hp-tabular text-[var(--hp-text)]">
                      {d.sec}초
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 단원별 풀이/복기 2색 막대 */}
        {timeBalance.chapterBars.length > 0 && (
          <div className="space-y-2 pt-1 border-t border-[var(--hp-border)]">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[var(--hp-text)]">단원별 누적 학습시간 (풀이 · 복기)</span>
              <span className="text-[10.5px] text-[var(--hp-text-3)] flex items-center gap-2">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-indigo-500" />
                  풀이
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  복기
                </span>
              </span>
            </div>
            <div className="space-y-2">
              {timeBalance.chapterBars.map((bar) => {
                const solvePct = (bar.solveMs / maxChapterMs) * 100;
                const revPct = (bar.reviewMs / maxChapterMs) * 100;
                return (
                  <Link
                    key={bar.detailCode}
                    href={`/study/desk?chapter=${bar.detailCode}&stage=${encodeURIComponent(report.stage)}`}
                    className="block space-y-1 group"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-[var(--hp-text)] font-medium truncate group-hover:text-[var(--hp-brand)]">
                        [{bar.subjectShort}] {bar.title}
                      </span>
                      <span className="hp-tabular text-[var(--hp-text-2)] shrink-0">
                        {formatStudyDurationKo(bar.totalMs)}
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[var(--hp-surface-2)] overflow-hidden flex">
                      <div className="bg-indigo-500 h-full" style={{ width: `${solvePct}%` }} />
                      <div className="bg-emerald-500 h-full" style={{ width: `${revPct}%` }} />
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
