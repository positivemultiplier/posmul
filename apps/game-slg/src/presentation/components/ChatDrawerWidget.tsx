"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, MessageSquare, Send } from "lucide-react";
import type {
  ChatChannel,
  ChatMessageEntity,
  PlayerEntity,
} from "@/domain/entities/game-models";
import { soundEngine } from "../assets/sound-engine";

interface ChatDrawerWidgetProps {
  readonly messages: ReadonlyArray<ChatMessageEntity>;
  readonly myPlayer: PlayerEntity | null;
  readonly isPending: boolean;
  readonly onSendMessage: (channel: "WORLD" | "ALLIANCE", message: string) => void;
}

type ChatFilterTab = "ALL" | "WORLD" | "ALLIANCE";

const CHANNEL_BADGE: Readonly<Record<ChatChannel, { readonly label: string; readonly cls: string }>> = {
  ALLIANCE: {
    label: "동맹",
    cls: "border-emerald-400/55 bg-emerald-950/75 text-emerald-300",
  },
  WORLD: {
    label: "세계",
    cls: "border-[#DFC186]/55 bg-[#2B2417] text-[#F0D395]",
  },
  SYSTEM: {
    label: "속보",
    cls: "border-rose-400/55 bg-rose-950/75 text-rose-200",
  },
};

function formatTimeShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

/** 하단 실시간 세계 · 동맹 · 속보 채팅 위젯 (접힘 2줄 미니바 ↔ 펼침 드로어) */
export function ChatDrawerWidget({
  messages,
  myPlayer,
  isPending,
  onSendMessage,
}: ChatDrawerWidgetProps) {
  const [expanded, setExpanded] = useState(false);
  const [tab, setTab] = useState<ChatFilterTab>("ALL");
  const [draft, setDraft] = useState("");
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const visibleMessages = useMemo(() => {
    return messages.filter((m) => {
      if (m.channel !== "ALLIANCE") return true;
      return Boolean(myPlayer?.allianceId && m.allianceId === myPlayer.allianceId);
    });
  }, [messages, myPlayer?.allianceId]);

  const filteredMessages = useMemo(() => {
    if (tab === "ALL") return visibleMessages;
    return visibleMessages.filter((m) => m.channel === tab);
  }, [visibleMessages, tab]);

  const previewLines = useMemo(
    () => visibleMessages.slice(-2),
    [visibleMessages]
  );

  useEffect(() => {
    if (!expanded) return;
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [expanded, filteredMessages.length]);

  const activeSendChannel: "WORLD" | "ALLIANCE" =
    tab === "ALLIANCE" && myPlayer?.allianceId ? "ALLIANCE" : "WORLD";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || !myPlayer || isPending) return;
    if (tab === "ALLIANCE" && !myPlayer.allianceId) return;
    soundEngine.playClick();
    onSendMessage(activeSendChannel, trimmed);
    setDraft("");
  };

  if (!expanded) {
    return (
      <button
        type="button"
        onClick={() => {
          soundEngine.playClick();
          setExpanded(true);
        }}
        className="pointer-events-auto fixed bottom-[66px] left-3 z-20 flex w-[310px] max-w-[calc(100vw-88px)] items-center justify-between gap-2 rounded-[3px] border border-[#BDA06E]/45 bg-[#121820]/88 px-2.5 py-1.5 text-left shadow-[0_6px_20px_rgba(0,0,0,0.65)] backdrop-blur-md transition hover:border-[#E8CFA0]"
      >
        <div className="min-w-0 flex-1 space-y-0.5">
          {previewLines.length === 0 ? (
            <p className="truncate text-[11px] text-[#9EB0C4]">
              중원 채팅 대기 중 · 클릭해 세계/동맹 대화를 여세요
            </p>
          ) : (
            previewLines.map((msg) => {
              const badge = CHANNEL_BADGE[msg.channel];
              return (
                <div key={msg.id} className="flex items-center gap-1.5 truncate text-[11px]">
                  <span
                    className={`shrink-0 rounded-[2px] border px-1 py-px text-[9px] font-bold leading-tight ${badge.cls}`}
                  >
                    {badge.label}
                  </span>
                  <span className="shrink-0 font-semibold text-[#DFC186]">
                    {msg.senderTag ? `[${msg.senderTag}]` : ""}
                    {msg.senderNickname}:
                  </span>
                  <span className="truncate text-[#E6EDF5]">{msg.message}</span>
                </div>
              );
            })
          )}
        </div>
        <div className="flex shrink-0 flex-col items-center gap-0.5 text-[#DFC186]">
          <MessageSquare className="h-3.5 w-3.5" />
          <ChevronUp className="h-3 w-3" />
        </div>
      </button>
    );
  }

  return (
    <div className="slg-frame pointer-events-auto fixed bottom-[66px] left-3 z-30 flex h-[340px] w-[360px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-[3px] border border-[#BDA06E]/55">
      {/* 상단 탭 + 접기 */}
      <div className="flex items-center justify-between border-b border-[#BDA06E]/35 bg-[#161E28]/95 px-2.5 py-1.5">
        <div className="flex items-center gap-1">
          {(
            [
              { id: "ALL", label: "전체" },
              { id: "WORLD", label: "세계" },
              { id: "ALLIANCE", label: "동맹" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setTab(item.id);
              }}
              className={`rounded-[2px] px-2.5 py-1 text-[11px] font-bold transition ${
                tab === item.id
                  ? "tactics-btn-gold"
                  : "border border-transparent text-[#AEBBC9] hover:border-[#4A5B6E] hover:text-white"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setExpanded(false);
          }}
          title="채팅 접기"
          className="flex items-center gap-0.5 rounded-[2px] border border-[#4A5B6E]/60 bg-[#1B232D] px-2 py-1 text-[10px] font-semibold text-[#C4D0DC] hover:border-[#DFC186] hover:text-white"
        >
          접기
          <ChevronDown className="h-3 w-3" />
        </button>
      </div>

      {/* 메시지 리스트 */}
      <div ref={scrollRef} className="flex-1 space-y-1.5 overflow-y-auto bg-[#11161E]/95 p-2.5">
        {tab === "ALLIANCE" && !myPlayer?.allianceId ? (
          <div className="flex h-full items-center justify-center text-center text-xs text-[#9EB0C4]">
            연맹에 가입하면 동맹 전용 작전 채널을 사용할 수 있습니다.
          </div>
        ) : filteredMessages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center text-xs text-[#9EB0C4]">
            아직 대화가 없습니다. 첫 군령을 전해 보세요.
          </div>
        ) : (
          filteredMessages.map((msg) => {
            const badge = CHANNEL_BADGE[msg.channel];
            const isMine = Boolean(myPlayer && msg.senderPlayerId === myPlayer.id);
            return (
              <div
                key={msg.id}
                className={`rounded-[2px] border px-2 py-1.5 text-[11px] leading-relaxed ${
                  msg.channel === "SYSTEM"
                    ? "border-rose-400/35 bg-rose-950/30 text-rose-100"
                    : isMine
                      ? "border-[#DFC186]/45 bg-[#242B35] text-[#FFF7E2]"
                      : "border-[#324050]/60 bg-[#171F29] text-[#DCE4EE]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      className={`shrink-0 rounded-[2px] border px-1 py-px text-[9px] font-bold ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                    <span className="truncate font-bold text-[#F0D395]">
                      {msg.senderTag ? `[${msg.senderTag}] ` : ""}
                      {msg.senderNickname}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[9px] text-[#7E8FA3]">
                    {formatTimeShort(msg.createdAt)}
                  </span>
                </div>
                <p className="mt-0.5 break-words text-[11px]">{msg.message}</p>
              </div>
            );
          })
        )}
      </div>

      {/* 메시지 입력 폼 */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-1.5 border-t border-[#BDA06E]/35 bg-[#161E28] p-2"
      >
        <span
          className={`shrink-0 rounded-[2px] border px-1.5 py-1 text-[10px] font-bold ${CHANNEL_BADGE[activeSendChannel].cls}`}
        >
          {CHANNEL_BADGE[activeSendChannel].label}
        </span>
        <input
          type="text"
          value={draft}
          maxLength={160}
          disabled={!myPlayer || isPending || (tab === "ALLIANCE" && !myPlayer.allianceId)}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={
            !myPlayer
              ? "시즌 합류 후 대화 가능"
              : tab === "ALLIANCE" && !myPlayer.allianceId
                ? "연맹 가입 필요"
                : `${CHANNEL_BADGE[activeSendChannel].label} 채팅 입력...`
          }
          className="min-w-0 flex-1 rounded-[2px] border border-[#4E5E70] bg-[#11161E] px-2.5 py-1.5 text-xs text-[#FFF7E2] placeholder:text-[#6E7F91] focus:border-[#DFC186] focus:outline-none disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!myPlayer || isPending || !draft.trim() || (tab === "ALLIANCE" && !myPlayer.allianceId)}
          className="tactics-btn-gold flex shrink-0 items-center gap-1 rounded-[2px] px-2.5 py-1.5 text-xs font-bold disabled:opacity-40"
        >
          <Send className="h-3.5 w-3.5" />
          전송
        </button>
      </form>
    </div>
  );
}
