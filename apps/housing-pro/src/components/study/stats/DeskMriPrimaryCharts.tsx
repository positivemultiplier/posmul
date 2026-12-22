"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Brain, Flame, Sparkles, Target, Zap } from "lucide-react";
import type { DeskDiagnosis } from "@/domain/desk/desk-types";
import { DIAGNOSIS_META } from "@/domain/desk/telemetry-policy";
import { formatStudyDurationKo } from "@/domain/desk/study-time-policy";
import type { DeskMriReport, MriScatterPoint } from "@/domain/stats/desk-mri-policy";

interface DeskMriPrimaryChartsProps {
  report: DeskMriReport;
}

const DIAG_DOT_COLOR: Record<DeskDiagnosis, string> = {
  REAL_SKILL: "#10B981",
  SLOW_CORRECT: "#3B82F6",
  DISGUISED_CORRECT: "#F59E0B",
  DANGEROUS_ILLUSION: "#EF4444",
  UNLEARNED: "#94A3B8",
};

/**
 * 상단 성장 단계·학습 DNA 히어로 +
 * ① 두뇌 MRI 4사분면 산점도 (풀이 시간 × 확신·정오) +
 * ② 점수 거품 해부 워터폴 & +N점 점프 시뮬레이터
 */
export function DeskMriPrimaryCharts({ report }: DeskMriPrimaryChartsProps) {
  const [selectedPoint, setSelectedPoint] = useState<MriScatterPoint | null>(
    () =>
      report.scatterPoints.find((p) => p.diagnosis === "DANGEROUS_ILLUSION") ??
      report.scatterPoints.find((p) => p.diagnosis === "DISGUISED_CORRECT") ??
      report.scatterPoints[0] ??
      null
  );

  const { growthStage, dna, scatterPoints, waterfall, timeBalance } = report;
  const totalDiag = Math.max(
    1,
    waterfall.counts.realSkill +
      waterfall.counts.slowCorrect +
      waterfall.counts.disguised +
      waterfall.counts.illusion +
      waterfall.counts.unlearned
  );

  const segRealPct = ((waterfall.counts.realSkill + waterfall.counts.slowCorrect) / totalDiag) * 100;
  const segDisguisedPct = (waterfall.counts.disguised / totalDiag) * 100;
  const segIllusionPct = (waterfall.counts.illusion / totalDiag) * 100;
  const segUnlearnedPct = Math.max(0, 100 - segRealPct - segDisguisedPct - segIllusionPct);

  return (
    <div className="space-y-4">
      {/* 0. 성장 단계 & 학습 DNA 히어로 카드 */}
      <section className="rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-brand-border)] p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full bg-[var(--hp-brand-soft)] text-[var(--hp-brand)] text-[11px] font-bold inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                <span>{growthStage.label}</span>
              </span>
              <span className="px-2 py-0.5 rounded-md bg-[var(--hp-surface-2)] text-[var(--hp-text-2)] text-[11px] font-semibold hp-tabular">
                {growthStage.badge}
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg sm:text-xl font-bold text-[var(--hp-text)] tracking-tight">
                {dna.title}
              </h2>
              <span className="text-[10.5px] font-mono px-1.5 py-0.5 rounded border border-[var(--hp-border-strong)] text-[var(--hp-text-3)]">
                DNA · {dna.tag}
              </span>
            </div>

            <p className="text-xs text-[var(--hp-text-2)] leading-relaxed">{dna.summary}</p>
          </div>

          <Link
            href="/study/desk"
            className="min-h-[42px] px-4 rounded-xl hp-cta-brand text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
          >
            <span>태블릿 데스크 이어 풀기</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {dna.strengths.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {dna.strengths.map((st) => (
              <span
                key={st}
                className="px-2.5 py-1 rounded-lg bg-[var(--hp-success-soft)] text-[var(--hp-success)] text-[11px] font-semibold"
              >
                ✓ {st}
              </span>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-3">
            <div className="text-[10.5px] text-[var(--hp-text-3)]">완료 · 진행 단원</div>
            <div className="text-base font-bold hp-tabular text-[var(--hp-text)] mt-0.5">
              {report.completedChapterCount}
              <span className="text-xs font-normal text-[var(--hp-text-3)]">
                /{report.totalChapterCount}단원
              </span>
            </div>
          </div>
          <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-3">
            <div className="text-[10.5px] text-[var(--hp-text-3)]">누적 분석 문항</div>
            <div className="text-base font-bold hp-tabular text-[var(--hp-text)] mt-0.5">
              {report.uniqueSolvedCount}
              <span className="text-xs font-normal text-[var(--hp-text-3)]">제</span>
            </div>
          </div>
          <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-3">
            <div className="text-[10.5px] text-[var(--hp-text-3)]">유효 순공 (방치제외)</div>
            <div className="text-base font-bold hp-tabular text-[var(--hp-text)] mt-0.5">
              {formatStudyDurationKo(timeBalance.totalMs)}
            </div>
          </div>
          <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-brand-border)] p-3">
            <div className="text-[10.5px] text-[var(--hp-brand)] font-semibold">거품 제거 순수 실력</div>
            <div className="text-base font-bold hp-tabular text-[var(--hp-brand)] mt-0.5">
              {waterfall.trueSkillScore !== null ? `${waterfall.trueSkillScore}점` : "-"}
              {waterfall.rawAccuracyPct !== null && (
                <span className="text-[11px] font-normal text-[var(--hp-text-3)] ml-1">
                  (표면 {waterfall.rawAccuracyPct}%)
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="text-[11px] text-[var(--hp-text-3)] flex items-center gap-1.5 pt-0.5">
          <Zap className="w-3.5 h-3.5 text-[var(--hp-warn)] shrink-0" />
          <span>다음 진화: {growthStage.nextUnlockText}</span>
        </div>
      </section>

      {/* ① 두뇌 MRI 4사분면 산점도 + ② 점수 거품 해부 & +N점 시뮬레이터 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* ① 두뇌 MRI 4사분면 산점도 */}
        <section className="rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[var(--hp-text)] flex items-center gap-1.5">
                <Brain className="w-4 h-4 text-[var(--hp-brand)]" />
                <span>내 풀이 두뇌 MRI (시간 × 확신)</span>
              </h3>
              <p className="text-[11px] text-[var(--hp-text-3)]">
                점 1개 = 내가 푼 문항 1개 · 점을 탭해 바로 부검하세요
              </p>
            </div>
            <span className="text-[11px] hp-tabular text-[var(--hp-text-3)]">
              최근 {scatterPoints.length}제
            </span>
          </div>

          <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-2.5">
            <svg viewBox="0 0 420 210" className="w-full h-auto select-none">
              {/* 4사분면 은은한 배경 영역 */}
              <rect x="34" y="12" width="184" height="86" fill="#10B981" fillOpacity="0.06" rx="4" />
              <rect x="218" y="12" width="184" height="86" fill="#EF4444" fillOpacity="0.05" rx="4" />
              <rect x="34" y="98" width="184" height="86" fill="#F59E0B" fillOpacity="0.05" rx="4" />
              <rect x="218" y="98" width="184" height="86" fill="#64748B" fillOpacity="0.06" rx="4" />

              {/* 기준선 (권장 75초 세로선, 확신/애매 가로선) */}
              <line x1="218" y1="12" x2="218" y2="184" stroke="var(--hp-border-strong)" strokeDasharray="4 3" strokeWidth="1" />
              <line x1="34" y1="98" x2="402" y2="98" stroke="var(--hp-border-strong)" strokeWidth="1" />
              <rect x="34" y="12" width="368" height="172" fill="none" stroke="var(--hp-border)" strokeWidth="1" rx="4" />

              {/* 사분면 라벨 */}
              <text x="42" y="26" fontSize="9.5" fill="#10B981" fontWeight="700">초고속 진짜실력</text>
              <text x="394" y="26" fontSize="9.5" fill="#EF4444" fontWeight="700" textAnchor="end">확신·시간초과/착각</text>
              <text x="42" y="177" fontSize="9.5" fill="#D97706" fontWeight="600">빠른 찍기·위장정답</text>
              <text x="394" y="177" fontSize="9.5" fill="var(--hp-text-3)" fontWeight="600" textAnchor="end">장고·미학습</text>

              {/* Y축 라벨 */}
              <text x="28" y="54" fontSize="9" fill="var(--hp-text-2)" textAnchor="end" fontWeight="600">확실</text>
              <text x="28" y="144" fontSize="9" fill="var(--hp-text-3)" textAnchor="end">애매</text>

              {/* X축 눈금 */}
              {[0, 30, 75, 120, 150].map((sec) => {
                const x = 34 + (sec / 150) * 368;
                return (
                  <text key={sec} x={x} y="200" fontSize="9" fill="var(--hp-text-3)" textAnchor="middle">
                    {sec === 75 ? "권장75s" : `${sec}s`}
                  </text>
                );
              })}

              {/* 문항 점 플롯 */}
              {scatterPoints.map((pt) => {
                const cx = 34 + (Math.min(150, pt.solveSec) / 150) * 368;
                const cy = 184 - pt.yPlot * 172;
                const isSelected = selectedPoint?.eventId === pt.eventId;
                const fill = DIAG_DOT_COLOR[pt.diagnosis];
                return (
                  <g
                    key={pt.eventId}
                    onClick={() => setSelectedPoint(pt)}
                    className="cursor-pointer"
                  >
                    {isSelected && (
                      <circle cx={cx} cy={cy} r="10" fill={fill} fillOpacity="0.22" />
                    )}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSelected ? 6 : 4.6}
                      fill={fill}
                      stroke={isSelected ? "var(--hp-text)" : "var(--hp-surface)"}
                      strokeWidth={isSelected ? 1.8 : 1.1}
                    />
                  </g>
                );
              })}
            </svg>

            {/* 범례 */}
            <div className="flex items-center justify-center gap-3 flex-wrap pt-1.5 text-[10.5px] text-[var(--hp-text-2)]">
              {(
                [
                  ["REAL_SKILL", "진짜실력"],
                  ["DANGEROUS_ILLUSION", "위험한착각"],
                  ["DISGUISED_CORRECT", "위장정답"],
                  ["UNLEARNED", "미학습"],
                ] as const
              ).map(([code, label]) => (
                <span key={code} className="inline-flex items-center gap-1">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: DIAG_DOT_COLOR[code] }}
                  />
                  <span>{label}</span>
                </span>
              ))}
            </div>
          </div>

          {selectedPoint && (
            <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border-strong)] p-3 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-bold text-[var(--hp-text)]">
                  {selectedPoint.examLabel} · {selectedPoint.chapterTitle}
                </span>
                <span
                  className="px-2 py-0.5 rounded text-[10.5px] font-bold text-white"
                  style={{ backgroundColor: DIAG_DOT_COLOR[selectedPoint.diagnosis] }}
                >
                  {DIAGNOSIS_META[selectedPoint.diagnosis].label}
                </span>
              </div>
              <p className="text-[11.5px] text-[var(--hp-text-2)] line-clamp-2">
                {selectedPoint.questionPreview}
              </p>
              <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] hp-tabular text-[var(--hp-text-3)]">
                <span>
                  풀이 {selectedPoint.solveSec}초 · 복기 {selectedPoint.reviewSec}초 ·{" "}
                  {selectedPoint.confidence === "SURE" ? "확실해 제출" : "애매·찍음 제출"}
                </span>
                {selectedPoint.detailCode && (
                  <Link
                    href={`/study/desk?chapter=${selectedPoint.detailCode}&stage=${encodeURIComponent(report.stage)}`}
                    className="text-[var(--hp-brand)] font-bold hover:underline shrink-0"
                  >
                    이 단원 복습 →
                  </Link>
                )}
              </div>
            </div>
          )}
        </section>

        {/* ② 점수 거품 해부 워터폴 + +N점 점프 시뮬레이터 */}
        <section className="rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border)] p-4 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[var(--hp-text)] flex items-center gap-1.5">
                  <Target className="w-4 h-4 text-[var(--hp-warn)]" />
                  <span>점수 거품 해부 &amp; +N점 점프 시뮬레이터</span>
                </h3>
                <p className="text-[11px] text-[var(--hp-text-3)]">
                  단순 점수 대신 &ldquo;어디를 고치면 몇 점 오르는지&rdquo; 보여줍니다
                </p>
              </div>
            </div>

            {/* 표면 vs 순수 실력 버블 비교 */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border)] p-2.5">
                <div className="text-[10.5px] text-[var(--hp-text-3)]">표면 정답률</div>
                <div className="text-lg font-bold hp-tabular text-[var(--hp-text)]">
                  {waterfall.rawAccuracyPct !== null ? `${waterfall.rawAccuracyPct}%` : "-"}
                </div>
              </div>
              <div className="rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-brand-border)] p-2.5">
                <div className="text-[10.5px] text-[var(--hp-brand)] font-semibold">순수 실력</div>
                <div className="text-lg font-bold hp-tabular text-[var(--hp-brand)]">
                  {waterfall.trueSkillScore !== null ? `${waterfall.trueSkillScore}점` : "-"}
                </div>
              </div>
              <div className="rounded-xl bg-[var(--hp-warn-soft)] border border-[var(--hp-warn)]/40 p-2.5">
                <div className="text-[10.5px] text-[var(--hp-warn)] font-semibold">찍기 거품 갭</div>
                <div className="text-lg font-bold hp-tabular text-[var(--hp-warn)]">
                  -{waterfall.bubbleGap}점
                </div>
              </div>
            </div>

            {/* 4색 가로 스택 워터폴 바 */}
            <div className="space-y-2">
              <div className="h-5 rounded-full overflow-hidden flex bg-[var(--hp-surface-2)]">
                {segRealPct > 0 && (
                  <div style={{ width: `${segRealPct}%` }} className="bg-emerald-500 h-full" />
                )}
                {segDisguisedPct > 0 && (
                  <div style={{ width: `${segDisguisedPct}%` }} className="bg-amber-400 h-full" />
                )}
                {segIllusionPct > 0 && (
                  <div style={{ width: `${segIllusionPct}%` }} className="bg-rose-500 h-full" />
                )}
                {segUnlearnedPct > 0 && (
                  <div style={{ width: `${segUnlearnedPct}%` }} className="bg-slate-400/70 h-full" />
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px] hp-tabular">
                <div className="rounded-lg bg-[var(--hp-bg)] px-2.5 py-1.5 flex items-center justify-between">
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">진짜실력</span>
                  <span className="font-bold">{waterfall.counts.realSkill + waterfall.counts.slowCorrect}제</span>
                </div>
                <div className="rounded-lg bg-[var(--hp-bg)] px-2.5 py-1.5 flex items-center justify-between">
                  <span className="text-amber-600 dark:text-amber-400 font-semibold">위장정답</span>
                  <span className="font-bold">{waterfall.counts.disguised}제</span>
                </div>
                <div className="rounded-lg bg-[var(--hp-bg)] px-2.5 py-1.5 flex items-center justify-between">
                  <span className="text-rose-600 dark:text-rose-400 font-semibold">위험착각</span>
                  <span className="font-bold">{waterfall.counts.illusion}제</span>
                </div>
                <div className="rounded-lg bg-[var(--hp-bg)] px-2.5 py-1.5 flex items-center justify-between">
                  <span className="text-[var(--hp-text-3)] font-semibold">미학습</span>
                  <span className="font-bold">{waterfall.counts.unlearned}제</span>
                </div>
              </div>
            </div>
          </div>

          {/* What-If 시뮬레이터 CTA */}
          <div className="rounded-xl bg-[var(--hp-brand-soft)] border border-[var(--hp-brand-border)] p-3.5 space-y-2.5">
            <div className="text-xs text-[var(--hp-text)] leading-relaxed">
              {waterfall.leverageCount > 0 ? (
                <>
                  지금 끝낸 범위에서{" "}
                  <strong className="text-[var(--hp-danger)]">
                    위험한 착각 {waterfall.counts.illusion}제 + 위장정답 {waterfall.counts.disguised}제
                  </strong>
                  만 다시 잡으면 순수 실력이{" "}
                  <strong className="text-[var(--hp-brand)] hp-tabular">
                    {waterfall.trueSkillScore ?? 0}점 → {waterfall.simulatedScoreAfterFix ?? 0}점 (+
                    {waterfall.scoreJumpDelta}점)
                  </strong>
                  으로 즉시 점프합니다!
                </>
              ) : (
                <span>위험한 착각과 위장정답이 0건입니다! 다음 단원 정복으로 진도를 넓혀보세요.</span>
              )}
            </div>

            {waterfall.leverageCount > 0 && (
              <Link
                href={`/study/desk?mode=WEAK_DRILL&stage=${encodeURIComponent(report.stage)}`}
                className="w-full min-h-[44px] px-4 rounded-xl hp-cta-brand text-xs font-bold flex items-center justify-between gap-2"
              >
                <span className="flex items-center gap-1.5">
                  <Flame className="w-4 h-4" />
                  <span>
                    +{waterfall.scoreJumpDelta}점 점프할 {waterfall.leverageCount}제 바로 털기
                  </span>
                </span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
