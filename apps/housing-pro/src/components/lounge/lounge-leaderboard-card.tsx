"use client";

import Link from "next/link";
import {
  ArrowRight,
  Award,
  Flame,
  LogIn,
  Target,
  Trophy,
} from "lucide-react";
import type {
  LoungeLeaderboardRow,
  LoungeProfileDto,
  LoungeSnapshot,
} from "@/app/actions/lounge.actions";
import {
  LOUNGE_LEAGUE_SPECS,
  type LoungeLeague,
} from "@/domain/lounge/ranking-policy";
import {
  SectionHeader,
  StatusPill,
  SurfaceCard,
} from "@/components/ui/primitives";

interface LoungeLeaderboardCardProps {
  selectedLeague: LoungeLeague;
  isAuthenticated: boolean;
  myProfile: LoungeProfileDto | null;
  myStanding: LoungeSnapshot["myStanding"];
  leaderboard: LoungeLeaderboardRow[];
  leagueParticipants: number;
}

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) {
    return (
      <span className="w-7 h-7 rounded-lg bg-[var(--hp-warn-soft)] text-[var(--hp-warn)] flex items-center justify-center shrink-0">
        <Trophy className="w-3.5 h-3.5 stroke-[2]" />
      </span>
    );
  }
  if (rank === 2 || rank === 3) {
    return (
      <span className="w-7 h-7 rounded-lg bg-[var(--hp-brand-soft)] text-[var(--hp-brand)] flex items-center justify-center shrink-0">
        <Award className="w-3.5 h-3.5 stroke-[2]" />
      </span>
    );
  }
  return (
    <span className="w-7 h-7 rounded-lg bg-[var(--hp-surface-2)] text-[var(--hp-text-2)] text-[12px] font-semibold hp-tabular flex items-center justify-center shrink-0">
      {rank}
    </span>
  );
}

export function LoungeLeaderboardCard({
  selectedLeague,
  isAuthenticated,
  myProfile,
  myStanding,
  leaderboard,
  leagueParticipants,
}: LoungeLeaderboardCardProps) {
  const leagueSpec = LOUNGE_LEAGUE_SPECS[selectedLeague];
  const isViewingMyLeague = myProfile?.league === selectedLeague;

  return (
    <div className="space-y-5">
      {/* 블록 A: 내 순위 & 추격 카드 */}
      <SurfaceCard className="p-4 space-y-3">
        {!isAuthenticated ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <StatusPill tone="brand">
                  <Target className="w-3 h-3 stroke-[2]" />
                  <span>{leagueSpec.label}</span>
                </StatusPill>
                <h2 className="text-[15px] font-semibold text-[var(--hp-text)]">
                  로그인하고 직장인/전업 리그에 합류하세요
                </h2>
                <p className="text-[12px] text-[var(--hp-text-2)] leading-relaxed">
                  약점 O/X 졸업(+3), 단원 회독(+5), 종이책 스캔(+4), 오늘의 다짐(+2)이
                  자동으로 주간 순위에 반영됩니다.
                </p>
              </div>
            </div>
            <Link
              href="/auth/login?next=/lounge"
              className="h-10 px-4 rounded-xl hp-cta-brand text-[13px] font-semibold flex items-center justify-center gap-2 transition"
            >
              <LogIn className="w-4 h-4 stroke-[2]" />
              <span>PosMul 계정으로 합류하기</span>
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[14px] font-semibold text-[var(--hp-text)] truncate">
                  {myProfile?.nickname}
                </span>
                <StatusPill tone="brand">
                  {LOUNGE_LEAGUE_SPECS[myProfile?.league ?? "WORKER"].shortLabel}
                </StatusPill>
              </div>
              <StatusPill tone={(myProfile?.streakDays ?? 0) >= 3 ? "success" : "neutral"}>
                <Flame className="w-3 h-3 stroke-[2]" />
                <span>연속 {myProfile?.streakDays ?? 0}일</span>
              </StatusPill>
            </div>

            {!isViewingMyLeague ? (
              <div className="rounded-xl bg-[var(--hp-surface-2)] px-3.5 py-2.5 text-[12px] text-[var(--hp-text-2)]">
                현재 {leagueSpec.label} 현황을 둘러보는 중입니다. 내 소속 리그는{" "}
                <span className="font-semibold text-[var(--hp-text)]">
                  {LOUNGE_LEAGUE_SPECS[myProfile?.league ?? "WORKER"].label}
                </span>
                입니다.
              </div>
            ) : myStanding && myStanding.rank !== null ? (
              <>
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl bg-[var(--hp-surface-2)] p-2.5">
                    <div className="text-[11px] text-[var(--hp-text-3)]">내 순위</div>
                    <div className="text-[18px] font-bold hp-tabular text-[var(--hp-text)] mt-0.5">
                      #{myStanding.rank}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[var(--hp-surface-2)] p-2.5">
                    <div className="text-[11px] text-[var(--hp-text-3)]">주간 점수</div>
                    <div className="text-[18px] font-bold hp-tabular text-[var(--hp-brand)] mt-0.5">
                      {myStanding.totalScore}점
                    </div>
                  </div>
                  <div className="rounded-xl bg-[var(--hp-surface-2)] p-2.5">
                    <div className="text-[11px] text-[var(--hp-text-3)]">이번 주 요약</div>
                    <div className="text-[11.5px] font-medium hp-tabular text-[var(--hp-text)] mt-1 leading-tight">
                      O/X {myStanding.oxGraduatedCount} · 회독 {myStanding.roundsCompletedCount}
                    </div>
                  </div>
                </div>

                {myStanding.chaseGap && (
                  <div className="rounded-xl bg-[var(--hp-brand-soft)] border border-[var(--hp-brand-border)] px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Target className="w-4 h-4 stroke-[2] text-[var(--hp-brand)] shrink-0" />
                      <span className="text-[12.5px] font-semibold text-[var(--hp-brand)] truncate hp-tabular">
                        {myStanding.chaseGap.label}
                      </span>
                    </div>
                    {!myStanding.chaseGap.isLeader && (
                      <Link
                        href="/study/ox"
                        className="text-[11.5px] font-semibold text-[var(--hp-brand)] hover:underline flex items-center gap-0.5 shrink-0"
                      >
                        <span>격파하러 가기</span>
                        <ArrowRight className="w-3.5 h-3.5 stroke-[2]" />
                      </Link>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-xl bg-[var(--hp-surface-2)] p-3.5 space-y-2.5">
                <div className="text-[13px] font-medium text-[var(--hp-text)]">
                  이번 주 첫 기록을 남기면 순위가 즉시 집계됩니다.
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/study/ox"
                    className="h-8 px-3 rounded-lg bg-[var(--hp-brand-soft)] text-[var(--hp-brand)] text-[12px] font-semibold flex items-center gap-1"
                  >
                    <span>약점 O/X +3</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                  <Link
                    href="/study/planner"
                    className="h-8 px-3 rounded-lg bg-[var(--hp-surface)] border border-[var(--hp-border)] text-[var(--hp-text)] text-[12px] font-medium flex items-center gap-1"
                  >
                    <span>회독 체크 +5</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}
      </SurfaceCard>

      {/* 블록 B: 주간 Top 10 리더보드 */}
      <section className="space-y-2.5">
        <SectionHeader
          title={`${leagueSpec.label} 주간 Top 10`}
          subtitle={`${leagueSpec.description} · 참여 ${leagueParticipants}명`}
        />

        <SurfaceCard className="divide-y divide-[var(--hp-border)]">
          {leaderboard.length === 0 ? (
            <div className="p-5 text-center space-y-2.5">
              <p className="text-[13px] font-medium text-[var(--hp-text)]">
                아직 이번 주 {leagueSpec.label} 첫 기록이 등록되지 않았습니다.
              </p>
              <p className="text-[12px] text-[var(--hp-text-3)]">
                약점 O/X 졸업, 69단원 회독 체크, 종이책 스캔, 한 줄 다짐 중 하나만 완료해도 1위로 시작할 수 있습니다.
              </p>
              <div className="pt-1 flex items-center justify-center gap-2">
                <Link
                  href="/study/ox"
                  className="h-8 px-3 rounded-lg bg-[var(--hp-brand-soft)] text-[var(--hp-brand)] text-[12px] font-semibold inline-flex items-center gap-1"
                >
                  <span>약점 O/X 시작</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
                <Link
                  href="/scan?mode=quick"
                  className="h-8 px-3 rounded-lg bg-[var(--hp-surface-2)] border border-[var(--hp-border)] text-[var(--hp-text)] text-[12px] font-medium inline-flex items-center gap-1"
                >
                  <span>종이책 스캔</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            </div>
          ) : (
            leaderboard.map((row) => (
              <div
                key={row.userId}
                className={`px-3.5 py-3 flex items-center justify-between gap-3 ${
                  row.isMe ? "bg-[var(--hp-brand-soft)]/50" : ""
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <RankBadge rank={row.rank} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[13.5px] font-semibold text-[var(--hp-text)] truncate">
                        {row.nickname}
                      </span>
                      {row.isMe && (
                        <StatusPill tone="brand" className="text-[10px]">
                          나
                        </StatusPill>
                      )}
                      {row.streakDays >= 3 && (
                        <span className="inline-flex items-center gap-0.5 text-[10.5px] font-medium hp-tabular text-[var(--hp-warn)]">
                          <Flame className="w-3 h-3 stroke-[2]" />
                          {row.streakDays}d
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--hp-text-3)] hp-tabular truncate mt-0.5">
                      약점격파 {row.oxGraduatedCount} · 회독 {row.roundsCompletedCount} · 스캔{" "}
                      {row.scansCount}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[15px] font-bold hp-tabular text-[var(--hp-text)]">
                    {row.totalScore}
                    <span className="text-[11px] font-medium text-[var(--hp-text-3)] ml-0.5">
                      점
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </SurfaceCard>
      </section>
    </div>
  );
}
