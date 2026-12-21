"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronRight,
  Coins,
  FileCheck2,
  ShieldCheck,
  Sparkles,
  Target,
} from "lucide-react";
import { MobileAppShell } from "@/components/mobile/mobile-app-shell";
import { useStudyAuth } from "@/components/auth/study-auth-provider";
import { useStudyCurriculum } from "@/lib/study-curriculum-store";
import { diffDaysISO } from "@/data/study-textbooks";
import {
  getLoungeHomeSummaryAction,
  type LoungeHomeSummary,
} from "@/app/actions/lounge.actions";
import { LOUNGE_LEAGUE_SPECS } from "@/domain/lounge/ranking-policy";
import {
  MetricTile,
  SectionHeader,
  StatusPill,
  SurfaceCard,
} from "@/components/ui/primitives";

interface ReviewPriorityItem {
  topicId: string;
  subjectId: string;
  subjectName: string;
  title: string;
  rounds: number;
}

export default function TodayCoachingHomePage() {
  const { isLoggedIn, pmpBalance } = useStudyAuth();
  const { todayISO, examDate, subjects, roundsByTopic, studySessions } =
    useStudyCurriculum();
  const [loungeSummary, setLoungeSummary] = useState<LoungeHomeSummary | null>(null);

  useEffect(() => {
    let active = true;
    void getLoungeHomeSummaryAction().then((res) => {
      if (active) setLoungeSummary(res);
    });
    return () => {
      active = false;
    };
  }, [isLoggedIn]);

  const dDayInfo = useMemo(() => {
    if (!examDate) return { label: "D-Day", dateText: "시험일 설정 필요" };
    const diff = diffDaysISO(todayISO, examDate);
    const label = diff === 0 ? "D-DAY" : diff > 0 ? `D-${diff}` : `D+${Math.abs(diff)}`;
    return { label, dateText: examDate };
  }, [todayISO, examDate]);

  const metrics = useMemo(() => {
    let totalTopics = 0;
    let reviewedTopics = 0;
    let totalRounds = 0;
    const queue: ReviewPriorityItem[] = [];

    for (const subject of subjects) {
      for (const unit of subject.units) {
        for (const topic of unit.topics) {
          totalTopics += 1;
          const r = (roundsByTopic[topic.id] ?? []).length;
          totalRounds += r;
          if (r > 0) reviewedTopics += 1;
          if (queue.length < 3 && r === 0) {
            queue.push({
              topicId: topic.id,
              subjectId: subject.id,
              subjectName: subject.shortTitle || subject.title,
              title: topic.title,
              rounds: r,
            });
          }
        }
      }
    }

    const progressPct =
      totalTopics > 0 ? Math.round((reviewedTopics / totalTopics) * 100) : 0;

    const todaySessionsCount = studySessions.filter(
      (s) => s.dateISO === todayISO
    ).length;

    return {
      totalTopics,
      reviewedTopics,
      totalRounds,
      progressPct,
      todaySessionsCount,
      queue,
    };
  }, [subjects, roundsByTopic, studySessions, todayISO]);

  return (
    <MobileAppShell>
      <div className="px-4 py-4 space-y-5">
        {/* 0. '함께 달리기' 페이스메이커 라운지 슬림 라이브 바 */}
        <Link
          href="/lounge"
          className="h-10 px-3.5 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] flex items-center justify-between gap-2 transition"
        >
          <span className="flex items-center gap-2 min-w-0 text-[12.5px] font-medium text-[var(--hp-text)]">
            <span className="w-2 h-2 rounded-full bg-[var(--hp-success)] shrink-0" />
            <span className="truncate hp-tabular">
              이번 주 {loungeSummary?.activeCount ?? 0}명 함께 회독 중
              {loungeSummary?.isAuthenticated && loungeSummary.myLeague
                ? loungeSummary.myRank !== null
                  ? ` · ${LOUNGE_LEAGUE_SPECS[loungeSummary.myLeague].label} 내 순위 #${loungeSummary.myRank}`
                  : ` · ${LOUNGE_LEAGUE_SPECS[loungeSummary.myLeague].label} 합류`
                : " · 리그 보기"}
            </span>
          </span>
          <ChevronRight className="w-4 h-4 stroke-[1.75] text-[var(--hp-text-3)] shrink-0" />
        </Link>

        {/* 1. 히어로: AI 라이브 회독 코치 & 종이책 빠른 스캔 */}
        <section className="hp-hero-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <StatusPill tone="brand">
              <Target className="w-3 h-3 stroke-[2]" />
              <span>주택관리사(보) · {dDayInfo.label}</span>
            </StatusPill>
            <span className="text-[11px] hp-tabular text-[var(--hp-text-3)]">
              시험일 {dDayInfo.dateText}
            </span>
          </div>

          <div className="space-y-1.5">
            <h1 className="text-[20px] font-bold tracking-tight text-[var(--hp-text)] leading-snug">
              태블릿으로 바로 풀고,
              <br />
              위장 정답까지 합격으로 연결하세요.
            </h1>
            <p className="text-[13px] text-[var(--hp-text-2)] leading-relaxed">
              손가락 어절 형광펜 · 풀이시간/찍기 판별 텔레메트리 · 2차 30단원 자동 보완 스트림이
              합격선까지 계속 유도합니다.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2 pt-1">
            <Link
              href="/study/desk"
              className="h-12 px-4 rounded-xl hp-cta-brand text-[14px] font-semibold flex items-center justify-between transition"
            >
              <span className="flex items-center gap-2.5">
                <Sparkles className="w-4.5 h-4.5 stroke-[2]" />
                <span>태블릿 합격 스터디 데스크 시작</span>
              </span>
              <ArrowRight className="w-4 h-4 stroke-[2]" />
            </Link>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { href: "/study/desk?mode=AUTOPILOT", label: "자동 합격 스트림" },
                { href: "/study/desk?mode=WEAK_DRILL", label: "위장·착각 폭격" },
                { href: "/study/desk?mode=SUBJECTIVE", label: "2차 주관식 집중" },
              ].map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="min-h-[38px] px-2 rounded-xl bg-[var(--hp-bg)] border border-[var(--hp-border-strong)] hover:border-[var(--hp-brand)] text-[11px] font-semibold text-[var(--hp-text)] flex items-center justify-center text-center transition"
                >
                  {item.label}
                </Link>
              ))}
            </div>
            <Link
              href="/scan?mode=live"
              className="h-11 px-4 rounded-xl bg-[var(--hp-surface-2)] hover:bg-[var(--hp-border)] text-[var(--hp-text)] border border-[var(--hp-border)] text-[13.5px] font-medium flex items-center justify-between transition"
            >
              <span className="flex items-center gap-2.5">
                <Camera className="w-4 h-4 stroke-[1.8] text-[var(--hp-text-2)]" />
                <span>종이책 AI 라이브 회독 코치 · 스캔</span>
              </span>
              <ArrowRight className="w-4 h-4 stroke-[1.6] text-[var(--hp-text-3)]" />
            </Link>
          </div>
        </section>

        {/* 2. 실시간 학습 지표 (가짜 데모 수치 배제) */}
        <section className="grid grid-cols-3 gap-2.5">
          <MetricTile
            label="회독 진행률"
            value={`${metrics.progressPct}%`}
            hint={`${metrics.reviewedTopics}/${metrics.totalTopics}단원`}
            icon={BookOpen}
            tone="brand"
          />
          <MetricTile
            label="누적 회독"
            value={`${metrics.totalRounds}R`}
            hint={`오늘 기록 ${metrics.todaySessionsCount}건`}
            icon={CheckCircle2}
          />
          <MetricTile
            label="보유 PMP"
            value={isLoggedIn ? pmpBalance.toLocaleString() : "0"}
            hint="일일 최대 300"
            icon={Coins}
            tone="success"
          />
        </section>

        {/* 3. 오늘의 복습 우선순위 Top 3 */}
        <section className="space-y-2.5">
          <SectionHeader
            title="오늘의 회독 우선순위"
            subtitle="아직 1회독이 비어 있는 단원부터 빠르게 점검하세요."
            action={
              <Link
                href="/study/planner"
                className="text-[12px] font-medium text-[var(--hp-brand)] hover:underline flex items-center gap-0.5"
              >
                <span>전체 69단원</span>
                <ArrowRight className="w-3.5 h-3.5 stroke-[1.8]" />
              </Link>
            }
          />

          <SurfaceCard className="divide-y divide-[var(--hp-border)]">
            {metrics.queue.length === 0 ? (
              <div className="p-4 text-[13px] text-[var(--hp-text-2)] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[var(--hp-success)] shrink-0" />
                <span>모든 단원의 1회독이 완료되었습니다. 약점 O/X로 마무리하세요.</span>
              </div>
            ) : (
              metrics.queue.map((item) => (
                <div
                  key={item.topicId}
                  className="p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-[var(--hp-text-3)] truncate">
                      {item.subjectName}
                    </div>
                    <div className="text-[13.5px] font-medium text-[var(--hp-text)] truncate mt-0.5">
                      {item.title}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Link
                      href={`/study/solve?chapter=${encodeURIComponent(item.topicId)}`}
                      className="h-8 px-2.5 rounded-lg bg-[var(--hp-surface-2)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] text-[11.5px] font-medium text-[var(--hp-text)] flex items-center"
                    >
                      기출
                    </Link>
                    <Link
                      href="/scan?mode=live"
                      className="h-8 px-2.5 rounded-lg bg-[var(--hp-brand-soft)] border border-[var(--hp-brand-border)] text-[11.5px] font-semibold text-[var(--hp-brand)] flex items-center"
                    >
                      코치
                    </Link>
                  </div>
                </div>
              ))
            )}
          </SurfaceCard>
        </section>

        {/* 4. 핵심 학습 도구 (2×2 그리드) */}
        <section className="space-y-2.5">
          <SectionHeader title="핵심 학습 도구" />
          <div className="grid grid-cols-2 gap-2.5">
            <Link
              href="/study/planner"
              className="rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] p-4 space-y-2 transition"
            >
              <BookOpen className="w-5 h-5 stroke-[1.7] text-[var(--hp-brand)]" />
              <div>
                <div className="text-[13.5px] font-semibold text-[var(--hp-text)]">
                  69단원 회독표
                </div>
                <p className="text-[11.5px] text-[var(--hp-text-3)] mt-0.5">
                  1R~5R 회독 체크 · 목차 스캔
                </p>
              </div>
            </Link>

            <Link
              href="/study/solve"
              className="rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] p-4 space-y-2 transition"
            >
              <FileCheck2 className="w-5 h-5 stroke-[1.7] text-[var(--hp-text)]" />
              <div>
                <div className="text-[13.5px] font-semibold text-[var(--hp-text)]">
                  기출 20제 실전
                </div>
                <p className="text-[11.5px] text-[var(--hp-text-3)] mt-0.5">
                  1,400+ 문항 · 선지별 O/★/X
                </p>
              </div>
            </Link>

            <Link
              href="/study/ox"
              className="rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] p-4 space-y-2 transition"
            >
              <CheckCircle2 className="w-5 h-5 stroke-[1.7] text-[var(--hp-success)]" />
              <div>
                <div className="text-[13.5px] font-semibold text-[var(--hp-text)]">
                  약점 O/X 드릴
                </div>
                <p className="text-[11.5px] text-[var(--hp-text-3)] mt-0.5">
                  위장 정답 · 3회 연속 승격
                </p>
              </div>
            </Link>

            <Link
              href="/study/stats"
              className="rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] p-4 space-y-2 transition"
            >
              <BarChart3 className="w-5 h-5 stroke-[1.7] text-[var(--hp-warn)]" />
              <div>
                <div className="text-[13.5px] font-semibold text-[var(--hp-text)]">
                  분석 · AI 연동
                </div>
                <p className="text-[11.5px] text-[var(--hp-text-3)] mt-0.5">
                  취약 ROI · 지식그래프 · Export
                </p>
              </div>
            </Link>
          </div>
        </section>

        {/* 5. 합격 후 현직 소장 전환 브릿지 */}
        <Link
          href="/pro"
          className="rounded-2xl bg-[var(--hp-surface)] border border-[var(--hp-border)] hover:border-[var(--hp-border-strong)] p-4 flex items-center justify-between gap-3 transition"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--hp-surface-2)] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4.5 h-4.5 stroke-[1.75] text-[var(--hp-text)]" />
            </div>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-[var(--hp-text)]">
                소장Pro 실무 모드
              </div>
              <div className="text-[11.5px] text-[var(--hp-text-3)] truncate">
                과태료 방어 법정일정 · 입대의 · 개정 브리핑
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 stroke-[1.75] text-[var(--hp-text-3)] shrink-0" />
        </Link>

        {/* 비로그인 클라우드 동기화 안내 (게스트가 혼란 없도록 간결히) */}
        {!isLoggedIn && (
          <div className="rounded-xl bg-[var(--hp-surface-2)] border border-[var(--hp-border)] px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12px]">
            <span className="flex items-center gap-1.5 text-[var(--hp-text-2)] min-w-0">
              <Sparkles className="w-3.5 h-3.5 stroke-[1.75] text-[var(--hp-brand)] shrink-0" />
              <span className="truncate">로그인하면 회독·약점과 일일 300 PMP가 동기화됩니다.</span>
            </span>
            <Link
              href="/auth/login?next=/"
              className="font-semibold text-[var(--hp-brand)] shrink-0 hover:underline"
            >
              로그인
            </Link>
          </div>
        )}
      </div>
    </MobileAppShell>
  );
}
