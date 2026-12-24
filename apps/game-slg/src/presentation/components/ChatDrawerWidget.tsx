"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, MapPin, MessageSquare, Send } from "lucide-react";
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
  readonly onJumpToCoord?: (q: number, r: number) => void;
}

type ChatFilterTab = "ALLIANCE" | "WORLD" | "ALL";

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

const COORD_REGEX = /\((\d{1,3})\s*,\s*(\d{1,3})\)/g;

/** 데모·초기 동맹 채팅에 좌표 링크가 즉시 보이도록 하는 기본 동맹 지령 메시지 */
const DEFAULT_ALLIANCE_COORD_MESSAGES: ReadonlyArray<ChatMessageEntity> = [
  {
    id: "ally-preview-1",
    seasonId: "s1",
    channel: "ALLIANCE",
    allianceId: null,
    senderPlayerId: null,
    senderNickname: "제갈량",
    senderTag: "촉",
    message: "공병대 (60, 60) 낙양 공성 도로 집결 바랍니다!",
    createdAt: new Date().toISOString(),
  },
  {
    id: "ally-preview-2",
    seasonId: "s1",
    channel: "ALLIANCE",
    allianceId: null,
    senderPlayerId: null,
    senderNickname: "관우",
    senderTag: "촉",
    message: "서주 관문 방어선 (32, 86) 충차 호위 합류 완료.",
    createdAt: new Date().toISOString(),
  },
];

function formatTimeShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function renderMessageWithCoordLinks(
  text: string,
  onJumpToCoord?: (q: number, r: number) => void
) {
  const parts: Array<React.ReactNode> = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const regex = new RegExp(COORD_REGEX.source, "g");
  let idx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(<span key={`t-${idx++}`}>{text.slice(lastIndex, match.index)}</span>);
    }
    const q = Number(match[1]);
    const r = Number(match[2]);
    const raw = match[0];
    parts.push(
      <button
        key={`c-${idx++}`}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          soundEngine.playClick();
          onJumpToCoord?.(q, r);
        }}
        className="mx-0.5 inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1 py-px font-mono text-[10px] font-black text-[#FEF08A] underline decoration-amber-300/70 hover:bg-amber-400/35"
      >
        <MapPin className="h-2.5 w-2.5" />
        {raw}
      </button>
    );
    lastIndex = match.index + raw.length;
  }

  if (lastIndex < text.length) {
    parts.push(<span key={`t-${idx++}`}>{text.slice(lastIndex)}</span>);
  }
  return parts;
}

/**
 * E-10. 좌하단 동맹 채팅 미리보기 박스 (귀환/출성 원형 버튼 우측)
 * - 메시지 안의 (q, r) 좌표 링크 클릭 시 즉시 해당 위치로 지도 이동!
 */
export function ChatDrawerWidget({
  messages,
  myPlayer,
  isPending,
  onSendMessage,
  onJumpToCoord,
}: ChatDrawerWidgetProps) {
  const [expanded, setExpanded] = useState(false);
  const [tab, setTab] = useState<ChatFilterTab>("ALLIANCE");
  const [draft, setDraft] = useState("");
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const visibleMessages = useMemo(() => {
    const filtered = messages.filter((m) => {
      if (m.channel !== "ALLIANCE") return true;
      return Boolean(!m.allianceId || (myPlayer?.allianceId && m.allianceId === myPlayer.allianceId));
    });
    const hasAllianceMsg = filtered.some((m) => m.channel === "ALLIANCE");
    return hasAllianceMsg ? filtered : [...DEFAULT_ALLIANCE_COORD_MESSAGES, ...filtered];
  }, [messages, myPlayer?.allianceId]);

  const filteredMessages = useMemo(() => {
    if (tab === "ALL") return visibleMessages;
    return visibleMessages.filter((m) => m.channel === tab);
  }, [visibleMessages, tab]);

  const alliancePreviewLines = useMemo(() => {
    const allyOnly = visibleMessages.filter((m) => m.channel === "ALLIANCE");
    return (allyOnly.length > 0 ? allyOnly : visibleMessages).slice(-2);
  }, [visibleMessages]);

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
    soundEngine.playClick();
    onSendMessage(activeSendChannel, trimmed);
    setDraft("");
  };

  if (!expanded) {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => {
          soundEngine.playClick();
          setExpanded(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setExpanded(true);
          }
        }}
        className="pointer-events-auto fixed bottom-[64px] left-[72px] z-20 flex w-[250px] max-w-[calc(100vw-160px)] cursor-pointer items-center justify-between gap-1.5 rounded-md border border-[#BDA06E]/50 bg-[#101722]/90 px-2 py-1.5 text-left shadow-[0_6px_20px_rgba(0,0,0,0.72)] backdrop-blur-md transition hover:border-[#E8CFA0] sm:bottom-[68px] sm:left-[84px] sm:w-[295px]"
      >
        <div className="min-w-0 flex-1 space-y-0.5">
          {alliancePreviewLines.map((msg) => {
            const badge = CHANNEL_BADGE[msg.channel];
            return (
              <div key={msg.id} className="flex items-center gap-1 truncate text-[10.5px]">
                <span
                  className={`shrink-0 rounded-[2px] border px-1 py-px text-[8.5px] font-bold leading-tight ${badge.cls}`}
                >
                  {badge.label}
                </span>
                <span className="shrink-0 font-bold text-[#DFC186]">{msg.senderNickname}:</span>
                <span className="truncate text-[#E6EDF5]">
                  {renderMessageWithCoordLinks(msg.message, onJumpToCoord)}
                </span>
              </div>
            );
          })}
        </div>
        <div className="flex shrink-0 flex-col items-center gap-0.5 text-[#DFC186]">
          <MessageSquare className="h-3.5 w-3.5" />
          <ChevronUp className="h-3 w-3" />
        </div>
      </div>
    );
  }

  return (
    <div className="slg-frame pointer-events-auto fixed bottom-[64px] left-[72px] z-30 flex h-[300px] w-[330px] max-w-[calc(100vw-92px)] flex-col overflow-hidden rounded-[4px] border border-[#BDA06E]/60 sm:bottom-[68px] sm:left-[84px] sm:h-[330px] sm:w-[360px]">
      <div className="flex items-center justify-between border-b border-[#BDA06E]/35 bg-[#161E28]/95 px-2.5 py-1.5">
        <div className="flex items-center gap-1">
          {(
            [
              { id: "ALLIANCE", label: "동맹" },
              { id: "WORLD", label: "세계" },
              { id: "ALL", label: "전체" },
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
          className="flex items-center gap-0.5 rounded-[2px] border border-[#4A5B6E]/60 bg-[#1B232D] px-2 py-1 text-[10px] font-semibold text-[#C4D0DC] hover:border-[#DFC186] hover:text-white"
        >
          접기
          <ChevronDown className="h-3 w-3" />
        </button>
      </div>

      <div ref={scrollRef} className="flex-1 space-y-1.5 overflow-y-auto bg-[#11161E]/95 p-2.5">
        {filteredMessages.map((msg) => {
          const badge = CHANNEL_BADGE[msg.channel];
          return (
            <div
              key={msg.id}
              className="rounded-[2px] border border-slate-800/80 bg-[#171F2A]/90 px-2 py-1.5 text-[11px]"
            >
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1.5">
                  <span className={`rounded-[2px] border px-1 py-px text-[8.5px] font-bold ${badge.cls}`}>
                    {badge.label}
                  </span>
                  <span className="font-bold text-[#F0D395]">
                    {msg.senderTag ? `[${msg.senderTag}] ` : ""}
                    {msg.senderNickname}
                  </span>
                </div>
                <span className="font-mono text-[9px] text-slate-400">
                  {formatTimeShort(msg.createdAt)}
                </span>
              </div>
              <p className="mt-0.5 leading-snug text-slate-100">
                {renderMessageWithCoordLinks(msg.message, onJumpToCoord)}
              </p>
            </div>
          );
        })}
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-1.5 border-t border-[#BDA06E]/30 bg-[#151D27] p-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="메시지 또는 (60, 60) 좌표 입력..."
          className="min-w-0 flex-1 rounded border border-slate-600/80 bg-[#0D131C] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-[#DFC186] focus:outline-none"
        />
        <button
          type="submit"
          disabled={!draft.trim() || !myPlayer || isPending}
          className="tactics-btn-gold flex items-center gap-1 rounded px-2.5 py-1.5 text-[11px] font-black disabled:opacity-45"
        >
          <Send className="h-3.5 w-3.5" />
          전송
        </button>
      </form>
    </div>
  );
}
