"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Camera,
  CheckCircle2,
  Flame,
  Heart,
  Send,
} from "lucide-react";
import type {
  LoungeFeedItem,
  LoungePledgeItem,
} from "@/app/actions/lounge.actions";
import {
  LOUNGE_LEAGUE_SPECS,
  PLEDGE_MAX_LENGTH,
  type LoungeActivityType,
} from "@/domain/lounge/ranking-policy";
import {
  PrimaryButton,
  SectionHeader,
  StatusPill,
  SurfaceCard,
} from "@/components/ui/primitives";

interface LoungePledgeFeedProps {
  isAuthenticated: boolean;
  logicalDate: string;
  myTodayPledge: string | null;
  pledges: LoungePledgeItem[];
  activityFeed: LoungeFeedItem[];
  onSubmitPledge: (message: string) => Promise<{ success: boolean; message: string }>;
  onToggleCheer: (targetType: "PLEDGE" | "FEED", targetId: string) => Promise<void>;
}

function formatRelativeKst(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (diffSec < 60) return "방금 전";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}분 전`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}시간 전`;
  return `${Math.floor(hours / 24)}일 전`;
}

function ActivityIcon({ type }: { type: LoungeActivityType }) {
  if (type === "OX_GRADUATED") {
    return <CheckCircle2 className="w-4 h-4 stroke-[1.8] text-[var(--hp-success)] shrink-0" />;
  }
  if (type === "ROUND_DONE") {
    return <BookOpen className="w-4 h-4 stroke-[1.8] text-[var(--hp-brand)] shrink-0" />;
  }
  if (type === "PAGE_SCAN") {
    return <Camera className="w-4 h-4 stroke-[1.8] text-[var(--hp-text-2)] shrink-0" />;
  }
  return <Flame className="w-4 h-4 stroke-[1.8] text-[var(--hp-warn)] shrink-0" />;
}

export function LoungePledgeFeed({
  isAuthenticated,
  logicalDate,
  myTodayPledge,
  pledges,
  activityFeed,
  onSubmitPledge,
  onToggleCheer,
}: LoungePledgeFeedProps) {
  const [draft, setDraft] = useState(myTodayPledge ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [cheeringId, setCheeringId] = useState<string | null>(null);

  const handlePledgeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated || submitting) return;
    setSubmitting(true);
    setFeedback(null);
    const res = await onSubmitPledge(draft);
    setFeedback({ ok: res.success, text: res.message });
    setSubmitting(false);
  };

  const handleCheerClick = async (targetType: "PLEDGE" | "FEED", id: string) => {
    if (!isAuthenticated || cheeringId) return;
    setCheeringId(id);
    await onToggleCheer(targetType, id);
    setCheeringId(null);
  };

  return (
    <div className="space-y-5">
      {/* 블록 C: 오늘의 한 줄 다짐 (새벽 04:00 KST 초기화) */}
      <section className="space-y-2.5">
        <SectionHeader
          title="오늘의 한 줄 다짐"
          subtitle={`매일 새벽 04:00 초기화 (${logicalDate}) · 첫 작성 시 +2점 · +10 PMP`}
        />

        <SurfaceCard className="p-4 space-y-3.5">
          {isAuthenticated ? (
            <form onSubmit={handlePledgeSubmit} className="space-y-2.5">
              <div className="relative">
                <input
                  type="text"
                  value={draft}
                  maxLength={PLEDGE_MAX_LENGTH}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="예: 퇴근 후 시설개론 약점 O/X 5개만 끝내고 잡니다"
                  className="w-full h-11 pl-3.5 pr-12 rounded-xl bg-[var(--hp-surface-2)] border border-[var(--hp-border)] focus:border-[var(--hp-brand)] text-[13px] text-[var(--hp-text)] placeholder:text-[var(--hp-text-3)] outline-none transition"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] hp-tabular text-[var(--hp-text-3)]">
                  {draft.trim().length}/{PLEDGE_MAX_LENGTH}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[var(--hp-text-3)]">
                  일일 300 PMP 상한 공유 · 외부 링크 금지
                </span>
                <PrimaryButton
                  type="submit"
                  disabled={submitting || draft.trim().length < 2}
                  className="h-9 px-3.5 text-[12.5px]"
                >
                  <Send className="w-3.5 h-3.5 stroke-[2]" />
                  <span>{myTodayPledge ? "다짐 수정" : "다짐 등록"}</span>
                </PrimaryButton>
              </div>

              {feedback && (
                <div
                  className={`text-[12px] px-3 py-2 rounded-lg ${
                    feedback.ok
                      ? "bg-[var(--hp-success-soft)] text-[var(--hp-success)]"
                      : "bg-[var(--hp-danger-soft)] text-[var(--hp-danger)]"
                  }`}
                >
                  {feedback.text}
                </div>
              )}
            </form>
          ) : (
            <div className="rounded-xl bg-[var(--hp-surface-2)] px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12px]">
              <span className="text-[var(--hp-text-2)]">
                로그인하면 오늘의 다짐을 남기고 +2점과 +10 PMP를 받을 수 있습니다.
              </span>
              <Link
                href="/auth/login?next=/lounge"
                className="font-semibold text-[var(--hp-brand)] shrink-0 hover:underline"
              >
                로그인
              </Link>
            </div>
          )}

          <div className="divide-y divide-[var(--hp-border)] border-t border-[var(--hp-border)]">
            {pledges.length === 0 ? (
              <div className="pt-4 pb-1 text-center text-[12.5px] text-[var(--hp-text-3)]">
                오늘 첫 번째 한 줄 다짐의 주인공이 되어 보세요.
              </div>
            ) : (
              pledges.map((item) => (
                <div
                  key={item.id}
                  className="py-3 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[12.5px] font-semibold text-[var(--hp-text)]">
                        {item.nickname}
                      </span>
                      <StatusPill tone="neutral" className="text-[10px]">
                        {LOUNGE_LEAGUE_SPECS[item.league].shortLabel}
                      </StatusPill>
                      <span className="text-[10.5px] text-[var(--hp-text-3)] hp-tabular">
                        {formatRelativeKst(item.createdAt)}
                      </span>
                    </div>
                    <p className="text-[13px] text-[var(--hp-text)] leading-relaxed break-words">
                      {item.message}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={!isAuthenticated || cheeringId === item.id}
                    onClick={() => void handleCheerClick("PLEDGE", item.id)}
                    title={isAuthenticated ? "원탭 응원" : "로그인 후 응원 가능"}
                    className={`h-8 px-2.5 rounded-lg border text-[11.5px] font-medium hp-tabular flex items-center gap-1 shrink-0 transition disabled:opacity-50 ${
                      item.cheeredByMe
                        ? "bg-[var(--hp-brand-soft)] border-[var(--hp-brand-border)] text-[var(--hp-brand)]"
                        : "bg-[var(--hp-surface-2)] border-[var(--hp-border)] text-[var(--hp-text-2)] hover:border-[var(--hp-border-strong)]"
                    }`}
                  >
                    <Flame className="w-3.5 h-3.5 stroke-[2]" />
                    <span>{item.cheerCount}</span>
                  </button>
                </div>
              ))
            )}
          </div>
        </SurfaceCard>
      </section>

      {/* 블록 D: 실시간 회독 · 격파 피드 */}
      <section className="space-y-2.5">
        <SectionHeader
          title="실시간 회독 · 격파 피드"
          subtitle="회독 체크 · 약점 O/X 졸업 · AI 스캔이 자동으로 기록됩니다."
        />

        <SurfaceCard className="divide-y divide-[var(--hp-border)]">
          {activityFeed.length === 0 ? (
            <div className="p-5 text-center space-y-2.5">
              <p className="text-[13px] font-medium text-[var(--hp-text)]">
                아직 기록된 학습 활동이 없습니다.
              </p>
              <p className="text-[12px] text-[var(--hp-text-3)]">
                첫 약점 O/X 졸업이나 69단원 회독 체크를 완료하면 이곳에 자동 공유됩니다.
              </p>
              <div className="pt-1 flex items-center justify-center gap-2">
                <Link
                  href="/study/planner"
                  className="h-8 px-3 rounded-lg bg-[var(--hp-surface-2)] border border-[var(--hp-border)] text-[12px] font-medium text-[var(--hp-text)] inline-flex items-center gap-1"
                >
                  <span>69단원 회독표</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
                <Link
                  href="/study/ox"
                  className="h-8 px-3 rounded-lg bg-[var(--hp-brand-soft)] text-[var(--hp-brand)] text-[12px] font-semibold inline-flex items-center gap-1"
                >
                  <span>약점 O/X 드릴</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            </div>
          ) : (
            activityFeed.map((item) => (
              <div
                key={item.id}
                className="px-3.5 py-3 flex items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="mt-0.5">
                    <ActivityIcon type={item.activityType} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[12.5px] text-[var(--hp-text)] leading-snug break-words">
                      <span className="font-semibold">{item.nickname}</span>{" "}
                      <span className="text-[var(--hp-text-2)]">{item.summaryText}</span>
                    </div>
                    <div className="text-[10.5px] text-[var(--hp-text-3)] hp-tabular mt-0.5">
                      {formatRelativeKst(item.createdAt)}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!isAuthenticated || cheeringId === item.id}
                  onClick={() => void handleCheerClick("FEED", item.id)}
                  title={isAuthenticated ? "원탭 응원" : "로그인 후 응원 가능"}
                  className={`h-8 px-2.5 rounded-lg border text-[11.5px] font-medium hp-tabular flex items-center gap-1 shrink-0 transition disabled:opacity-50 ${
                    item.cheeredByMe
                      ? "bg-[var(--hp-danger-soft)] border-transparent text-[var(--hp-danger)]"
                      : "bg-[var(--hp-surface-2)] border-[var(--hp-border)] text-[var(--hp-text-2)] hover:border-[var(--hp-border-strong)]"
                  }`}
                >
                  <Heart className="w-3.5 h-3.5 stroke-[2]" />
                  <span>{item.cheerCount}</span>
                </button>
              </div>
            ))
          )}
        </SurfaceCard>
      </section>
    </div>
  );
}
