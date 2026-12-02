"use client";

import { useMemo, useState } from "react";
import { Coffee, Crown, ExternalLink, Flame, MapPin, Sparkles, Trophy } from "lucide-react";
import { STUDY_CONE_STAGES } from "@/domain/study-room/study-cone-evolution";
import {
  computeStudyRoomLeaderboard,
  type StudyRankingSortBy,
  type StudyRoomCompanion,
} from "@/domain/study-room/room-companions";
import { getHealingRoomUrl } from "@/lib/posmul-urls";

interface StudyRoomNeighborsGridProps {
  companions: StudyRoomCompanion[];
  tickOffsetSeconds: number;
  onSendFirefly: (peer: StudyRoomCompanion) => void;
}

function formatCompactClock(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function formatGapShort(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m >= 60) return `${Math.floor(m / 60)}시간 ${m % 60}분`;
  return m > 0 ? `${m}분 ${s}초` : `${s}초`;
}

export function StudyRoomNeighborsGrid({
  companions,
  tickOffsetSeconds,
  onSendFirefly,
}: StudyRoomNeighborsGridProps) {
  const [sortBy, setSortBy] = useState<StudyRankingSortBy>("focus");

  const board = useMemo(
    () => computeStudyRoomLeaderboard({ companions, tickOffsetSeconds, sortBy }),
    [companions, tickOffsetSeconds, sortBy]
  );

  const focusingCount = companions.filter((c) => c.status === "focusing").length;
  const leaderScore = useMemo(() => {
    const first = board.ranked[0];
    if (!first) return 1;
    return Math.max(1, sortBy === "rounds" ? first.todayRounds : first.liveFocusSeconds);
  }, [board.ranked, sortBy]);

  return (
    <section className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3.5 space-y-3">
      {/* 상단 랭킹 헤더 & 순공/회독 정렬 토글 */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Trophy className="w-4 h-4 text-[var(--hp-warn)]" />
          <h2 className="text-[13px] font-bold text-[var(--hp-text)]">실시간 스터디 랭킹</h2>
          <span className="text-[11px] text-[var(--hp-success)] font-semibold hp-tabular">
            · {focusingCount}명 몰입 중
          </span>
        </div>

        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[var(--hp-bg)] border border-[var(--hp-border)]">
          <button
            type="button"
            onClick={() => setSortBy("focus")}
            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition ${
              sortBy === "focus"
                ? "bg-amber-400 text-slate-950"
                : "text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
            }`}
          >
            순공 순
          </button>
          <button
            type="button"
            onClick={() => setSortBy("rounds")}
            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition ${
              sortBy === "rounds"
                ? "bg-emerald-400 text-slate-950"
                : "text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
            }`}
          >
            회독 순
          </button>
        </div>
      </div>

      {/* 내 순위 & 바로 앞 순위 추격 배너 */}
      <div className="rounded-xl bg-gradient-to-r from-amber-500/12 via-orange-500/10 to-emerald-500/10 border border-amber-500/35 px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 min-w-0">
          {board.myRank === 1 ? (
            <Crown className="w-4 h-4 text-[var(--hp-warn)] shrink-0" />
          ) : (
            <Flame className="w-4 h-4 text-[var(--hp-orange)] shrink-0" />
          )}
          <span className="font-bold text-[var(--hp-warn)] shrink-0 hp-tabular">
            현재 {board.myRank}위 / {board.totalCount}명
          </span>
        </div>
        <span className="text-[11px] font-medium text-[var(--hp-text)] truncate">
          {board.nextTarget
            ? sortBy === "rounds"
              ? `${board.myRank - 1}위 ${board.nextTarget.nickname}님까지 +${Math.max(1, board.nextTarget.gapRounds)}회독`
              : `${board.myRank - 1}위 ${board.nextTarget.nickname}님까지 ${formatGapShort(board.nextTarget.gapFocusSeconds)}`
            : "방 1위 선두 독주 중!"}
        </span>
      </div>

      {/* 2열 실시간 랭킹 이웃 책상 그리드 */}
      <div className="grid grid-cols-2 gap-2">
        {board.ranked.map((peer) => {
          const stage =
            STUDY_CONE_STAGES.find((st) => st.level === peer.coneLevel) ?? STUDY_CONE_STAGES[0];
          const isTop1 = peer.rank === 1;
          const isTop2 = peer.rank === 2;
          const isTop3 = peer.rank === 3;

          const rankBadgeClass = isTop1
            ? "bg-amber-400 text-slate-950 border-amber-200"
            : isTop2
              ? "bg-slate-300 text-slate-950 border-slate-100"
              : isTop3
                ? "bg-orange-400 text-slate-950 border-orange-200"
                : "bg-[var(--hp-surface)] text-[var(--hp-text-2)] border-[var(--hp-border)]";

          return (
            <div
              key={peer.id}
              className={`p-2.5 rounded-xl border transition flex flex-col justify-between gap-2 relative ${
                peer.isMe
                  ? "bg-amber-400/12 border-amber-300/65 shadow-[0_0_14px_rgba(251,191,36,0.14)]"
                  : isTop1
                    ? "bg-amber-500/8 border-amber-400/45"
                    : peer.status === "focusing"
                      ? "bg-[var(--hp-bg)] border-[var(--hp-border)] hover:border-amber-300/40"
                      : "bg-[var(--hp-bg)]/70 border-[var(--hp-border)] opacity-90"
              }`}
            >
              {/* 상단 등수 + 동네 태그 */}
              <div className="flex items-center justify-between gap-1">
                <span
                  className={`px-1.5 py-0.5 rounded-md border text-[9.5px] font-bold hp-tabular inline-flex items-center gap-0.5 ${rankBadgeClass}`}
                >
                  {isTop1 && <Crown className="w-2.5 h-2.5" />}
                  <span>#{peer.rank}</span>
                </span>
                <span className="text-[9px] text-[var(--hp-text-3)] flex items-center gap-0.5 truncate">
                  <MapPin className="w-2.5 h-2.5 shrink-0" />
                  <span className="truncate">{peer.regionLabel}</span>
                </span>
              </div>

              {/* 아바타 + 닉네임 + 과목 */}
              <div className="flex items-center gap-2 min-w-0">
                <div className="relative w-10 h-10 shrink-0">
                  <img
                    src={stage.artSrc}
                    alt={stage.title}
                    className="w-10 h-10 rounded-full object-cover border-2"
                    style={{
                      borderColor:
                        peer.status === "focusing"
                          ? stage.ringColor
                          : peer.status === "achieved"
                            ? "#FDE047"
                            : "rgba(148,163,184,0.45)",
                    }}
                  />
                  <span
                    className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border border-slate-950 ${
                      peer.status === "focusing"
                        ? "bg-emerald-400 animate-pulse"
                        : peer.status === "achieved"
                          ? "bg-amber-300"
                          : "bg-sky-300"
                    }`}
                  />
                  <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1 rounded-full bg-slate-950 text-[8px] font-bold text-amber-200 border border-amber-300/45 whitespace-nowrap">
                    Lv.{peer.coneLevel}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <span className="text-xs font-bold truncate">
                      {peer.nickname}
                      {peer.isMe ? " (나)" : ""}
                    </span>
                    {peer.isLiveRealtime && !peer.isMe && (
                      <span className="px-1 rounded bg-emerald-500/20 text-[8px] font-bold text-emerald-300 shrink-0">
                        LIVE
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-[var(--hp-text-2)] truncate mt-0.5">
                    {peer.subjectLabel}
                  </p>
                  {/* 1위 대비 실시간 추격 미니 게이지 */}
                  <div className="mt-1 h-[3px] w-full rounded-full bg-[var(--hp-surface-2)] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        peer.isMe
                          ? "bg-amber-400"
                          : isTop1
                            ? "bg-emerald-400"
                            : "bg-sky-400/70"
                      }`}
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(
                            6,
                            Math.round(
                              ((sortBy === "rounds" ? peer.todayRounds : peer.liveFocusSeconds) /
                                leaderScore) *
                                100
                            )
                          )
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* 하단 실시간 시계 · 회독수 · 인터랙션 */}
              <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-[var(--hp-border)]">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-[11px] font-semibold hp-tabular text-[var(--hp-text)] flex items-center gap-0.5">
                    {peer.status === "resting" && (
                      <Coffee className="w-3 h-3 text-sky-300 shrink-0" />
                    )}
                    {peer.status === "achieved" && (
                      <Sparkles className="w-3 h-3 text-amber-300 shrink-0" />
                    )}
                    <span>{formatCompactClock(peer.liveFocusSeconds)}</span>
                  </span>
                  <span className="text-[10.5px] text-[var(--hp-success)] font-semibold shrink-0">
                    {peer.todayRounds}R
                  </span>
                </div>

                {!peer.isMe ? (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSendFirefly(peer)}
                      className="px-2 py-1 rounded-md bg-amber-500/15 hover:bg-amber-400 hover:text-slate-950 border border-amber-500/35 text-[10.5px] font-semibold text-[var(--hp-warn)] transition"
                      title="반딧불이 응원 보내기"
                    >
                      응원
                    </button>
                    <a
                      href={getHealingRoomUrl(peer.handle)}
                      target="_blank"
                      rel="noreferrer"
                      className="p-1.5 rounded-md bg-[var(--hp-surface)] border border-[var(--hp-border)] text-[var(--hp-text-2)] hover:text-[var(--hp-warn)] transition"
                      title={`${peer.nickname}님의 힐링룸 오두막 방문`}
                    >
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                ) : (
                  <span className="text-[10.5px] text-[var(--hp-warn)] font-bold shrink-0">내 순위</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
