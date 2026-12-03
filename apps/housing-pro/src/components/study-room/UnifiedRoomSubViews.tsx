"use client";

import { Send } from "lucide-react";
import type { StudyGroupChatMessage } from "@/data/study-timer-tools";
import { formatShortClock } from "@/lib/study-theme";
import {
  StudyConeAvatar,
  getStudyConeStageMeta,
  type StudyConeFamily,
} from "@/components/study/group/StudyConeAvatar";

export type RoomSubTab = "seats" | "rank" | "attendance" | "chat";

export interface UnifiedSeat {
  id: string;
  nickname: string;
  subject: string;
  color: string;
  coneFamily: StudyConeFamily;
  coneId: string;
  todaySeconds: number;
  weeklySeconds: number[];
  isStudying: boolean;
  isMe: boolean;
  rank: number;
}

const WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"];

function getRankBadgeClass(rank: number): string {
  if (rank === 1) return "bg-amber-500/20 text-[var(--hp-warn)] border-amber-500/45";
  if (rank === 2) return "bg-slate-400/15 text-[var(--hp-text-2)] border-slate-400/40";
  if (rank === 3) return "bg-orange-500/15 text-[var(--hp-orange)] border-orange-500/40";
  return "bg-[var(--hp-bg)] text-[var(--hp-text-3)] border-[var(--hp-border)]";
}

function formatHMM(totalSec: number): string {
  if (totalSec <= 0) return "-";
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  return `${h}:${String(m).padStart(2, "0")}`;
}

interface UnifiedRoomSubViewsProps {
  subTab: RoomSubTab;
  seats: UnifiedSeat[];
  rankedByPeriod: UnifiedSeat[];
  maxPeriodSeconds: number;
  rankPeriod: "day" | "week";
  myRank: number;
  chats: StudyGroupChatMessage[];
  chatDraft: string;
  onChangeRankPeriod: (p: "day" | "week") => void;
  onChangeChatDraft: (val: string) => void;
  onSendChat: () => void;
  onOpenConeStore: () => void;
}

export function UnifiedRoomSubViews({
  subTab,
  seats,
  rankedByPeriod,
  maxPeriodSeconds,
  rankPeriod,
  myRank,
  chats,
  chatDraft,
  onChangeRankPeriod,
  onChangeChatDraft,
  onSendChat,
  onOpenConeStore,
}: UnifiedRoomSubViewsProps) {
  if (subTab === "seats") {
    return (
      <div className="grid grid-cols-3 gap-2">
        {seats.map((seat) => {
          const stageMeta = getStudyConeStageMeta(seat.todaySeconds);
          return (
            <div
              key={seat.id}
              onClick={() => {
                if (seat.isMe) onOpenConeStore();
              }}
              className={`relative p-2.5 rounded-xl border flex flex-col items-center text-center transition ${
                seat.isMe
                  ? "bg-[var(--hp-surface-2)] border-[var(--hp-brand-border)] cursor-pointer"
                  : "bg-[var(--hp-surface)] border-[var(--hp-border)]"
              } ${seat.isStudying ? "" : "opacity-65"}`}
            >
              <span
                className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md border text-[9.5px] font-bold hp-tabular leading-none ${getRankBadgeClass(
                  seat.rank
                )}`}
              >
                {seat.rank}위
              </span>
              <span className="absolute top-1.5 right-1.5 text-[9px] hp-tabular text-[var(--hp-text-3)]">
                {stageMeta.hourLabel}
              </span>
              <div className="mt-3 relative">
                <StudyConeAvatar
                  family={seat.coneFamily}
                  coneId={seat.coneId}
                  seconds={seat.todaySeconds}
                  isStudying={seat.isStudying}
                  size={48}
                />
                <span
                  className="absolute right-0 bottom-0 w-2.5 h-2.5 rounded-full border-2 border-[var(--hp-surface)]"
                  style={{
                    backgroundColor: seat.isStudying ? seat.color : "var(--hp-text-3)",
                  }}
                />
              </div>
              <div className="mt-1.5 text-xs font-semibold text-[var(--hp-text)] truncate w-full">
                {seat.isMe ? `${seat.nickname} (나)` : seat.nickname}
              </div>
              <div className="text-[10px] text-[var(--hp-text-3)] truncate w-full">
                {seat.isStudying ? seat.subject : "휴식"}
              </div>
              <div className="mt-0.5 text-[11px] font-medium hp-tabular text-[var(--hp-text-2)]">
                {formatShortClock(seat.todaySeconds)}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  if (subTab === "rank") {
    return (
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-[var(--hp-text-2)]">
            내 순위 <strong className="text-[var(--hp-brand)] hp-tabular">{myRank}위</strong>
          </span>
          <div className="flex items-center gap-1">
            {(["day", "week"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => onChangeRankPeriod(p)}
                className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                  rankPeriod === p
                    ? "hp-cta-brand border-transparent"
                    : "border-[var(--hp-border)] text-[var(--hp-text-2)]"
                }`}
              >
                {p === "day" ? "일간" : "주간"}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          {rankedByPeriod.map((seat, idx) => {
            const sec =
              rankPeriod === "day"
                ? seat.todaySeconds
                : seat.weeklySeconds.reduce((s, v) => s + v, 0);
            const pct = Math.max(4, Math.round((sec / maxPeriodSeconds) * 100));
            return (
              <div
                key={seat.id}
                className={`p-2.5 rounded-xl border flex items-center gap-2.5 ${
                  seat.isMe
                    ? "bg-[var(--hp-surface-2)] border-[var(--hp-brand-border)]"
                    : "bg-[var(--hp-surface)] border-[var(--hp-border)]"
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-lg border text-[11px] font-bold hp-tabular flex items-center justify-center shrink-0 ${getRankBadgeClass(
                    idx + 1
                  )}`}
                >
                  {idx + 1}
                </span>
                <StudyConeAvatar
                  family={seat.coneFamily}
                  coneId={seat.coneId}
                  seconds={seat.todaySeconds}
                  isStudying={seat.isStudying}
                  size={34}
                  showProgressRing={false}
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold truncate">
                      {seat.isMe ? `${seat.nickname} (나)` : seat.nickname}
                    </span>
                    <span className="hp-tabular font-semibold text-[var(--hp-text-2)] shrink-0">
                      {formatShortClock(sec)}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--hp-bg)] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${pct}%`, backgroundColor: seat.color }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (subTab === "attendance") {
    return (
      <div className="rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] overflow-hidden">
        <div className="grid grid-cols-[90px_repeat(7,1fr)] px-2.5 py-2 border-b border-[var(--hp-border)] text-[10.5px] text-[var(--hp-text-3)] text-center">
          <span className="text-left">멤버</span>
          {WEEKDAYS.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>
        <div className="divide-y divide-[var(--hp-border)]">
          {seats.slice(0, 8).map((seat) => (
            <div
              key={seat.id}
              className="grid grid-cols-[90px_repeat(7,1fr)] items-center px-2.5 py-2 text-[10.5px] hp-tabular text-center"
            >
              <span className="text-left font-medium truncate pr-1">
                {seat.isMe ? `${seat.nickname}(나)` : seat.nickname}
              </span>
              {seat.weeklySeconds.slice(0, 7).map((sec, wi) => (
                <span
                  key={wi}
                  className={
                    sec > 0 ? "text-[var(--hp-brand)] font-semibold" : "text-[var(--hp-text-3)]"
                  }
                >
                  {formatHMM(sec)}
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="space-y-1.5 max-h-64 overflow-y-auto">
        {chats.length === 0 ? (
          <div className="py-8 text-center text-xs text-[var(--hp-text-3)]">
            첫 응원 메시지를 남겨보세요.
          </div>
        ) : (
          chats.map((msg) => (
            <div
              key={msg.id}
              className={`p-2.5 rounded-xl border text-xs ${
                msg.isMe
                  ? "bg-[var(--hp-brand-soft)] border-[var(--hp-brand-border)]"
                  : "bg-[var(--hp-surface)] border-[var(--hp-border)]"
              }`}
            >
              <div className="flex items-center justify-between text-[10.5px] text-[var(--hp-text-3)] mb-0.5">
                <span className="font-semibold text-[var(--hp-text)]">{msg.sender}</span>
                <span className="hp-tabular">{msg.timeLabel}</span>
              </div>
              <p className="text-[var(--hp-text)] leading-snug">{msg.text}</p>
            </div>
          ))
        )}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSendChat();
        }}
        className="flex items-center gap-1.5"
      >
        <input
          type="text"
          value={chatDraft}
          onChange={(e) => onChangeChatDraft(e.target.value)}
          placeholder="응원 한 줄..."
          className="flex-1 h-9 px-3 rounded-xl bg-[var(--hp-surface)] border border-[var(--hp-border)] text-xs outline-none"
        />
        <button
          type="submit"
          className="h-9 px-3 rounded-xl hp-cta-brand text-xs font-bold inline-flex items-center gap-1"
        >
          <Send className="w-3.5 h-3.5" />
          <span>전송</span>
        </button>
      </form>
    </div>
  );
}
