"use client";

import { useEffect, useRef, useState } from "react";
import { Bookmark, MapPin, Trash2, X } from "lucide-react";
import type { BookmarkKind, MapBookmark } from "@/domain/entities/game-models";
import { soundEngine } from "../assets/sound-engine";

interface BookmarkQuickDrawerProps {
  readonly bookmarks: ReadonlyArray<MapBookmark>;
  readonly isPending: boolean;
  readonly onJumpToCoord: (q: number, r: number) => void;
  readonly onDeleteBookmark: (nextBookmarks: ReadonlyArray<MapBookmark>) => void;
}

const KIND_BADGE: Record<BookmarkKind, { readonly label: string; readonly cls: string }> = {
  ALLY: { label: "아군", cls: "border-emerald-400/55 bg-emerald-950/70 text-emerald-200" },
  ENEMY: { label: "적군", cls: "border-red-400/55 bg-red-950/70 text-red-200" },
  RESOURCE: { label: "자원", cls: "border-[#DFC186]/55 bg-[#2D2517] text-[#F0D395]" },
  RALLY: { label: "집결", cls: "border-sky-400/55 bg-sky-950/70 text-sky-200" },
};

/** 상단바 전략 좌표 북마크(즐겨찾기 핀) 퀵 점프 팝오버 */
export function BookmarkQuickDrawer({
  bookmarks,
  isPending,
  onJumpToCoord,
  onDeleteBookmark,
}: BookmarkQuickDrawerProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => {
          soundEngine.playClick();
          setOpen((v) => !v);
        }}
        title="저장된 전략 좌표 북마크 퀵 이동"
        className={`flex h-7 items-center gap-1 rounded-[2px] border px-2 text-[11px] font-bold transition ${
          open
            ? "tactics-btn-gold border-[#F0D395]"
            : "border-[#BDA06E]/55 bg-[#1B232D] text-[#EFE7D6] hover:border-[#F0D395] hover:bg-[#26313E]"
        }`}
      >
        <Bookmark className="h-3.5 w-3.5" />
        <span className="hidden md:inline">좌표첩</span>
        {bookmarks.length > 0 && (
          <span className="rounded bg-[#2C2518] px-1 font-mono text-[10px] text-[#F0D395]">
            {bookmarks.length}
          </span>
        )}
      </button>

      {open && (
        <div className="slg-frame absolute right-0 top-9 z-50 w-72 max-w-[calc(100vw-24px)] rounded-[3px] border border-[#BDA06E]/60 p-3 shadow-2xl">
          <div className="flex items-center justify-between border-b border-[#BDA06E]/35 pb-2">
            <span className="flex items-center gap-1.5 text-xs font-bold text-[#F0D395]">
              <MapPin className="h-3.5 w-3.5" />
              전략 좌표첩 ({bookmarks.length}/12)
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded p-0.5 text-[#C4A874] hover:bg-[#2B3746] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-2 max-h-64 space-y-1.5 overflow-y-auto">
            {bookmarks.length === 0 ? (
              <p className="py-4 text-center text-[11px] text-[#9EB0C4]">
                저장된 좌표가 없습니다. 지도에서 토지나 성채를 클릭해 우측 상단 북마크 아이콘을 눌러 저장하세요.
              </p>
            ) : (
              bookmarks.map((bm) => {
                const badge = KIND_BADGE[bm.kind] ?? KIND_BADGE.RESOURCE;
                return (
                  <div
                    key={bm.id}
                    className="flex items-center justify-between gap-2 rounded-[2px] border border-[#3E4C5C]/70 bg-[#151C24] px-2.5 py-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onJumpToCoord(bm.q, bm.r);
                        setOpen(false);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-1.5 text-left hover:text-[#F0D395]"
                    >
                      <span className={`shrink-0 rounded-[2px] border px-1 py-0.5 text-[9px] font-bold ${badge.cls}`}>
                        {badge.label}
                      </span>
                      <span className="truncate text-[11px] font-semibold text-[#FFF7E2]">
                        {bm.label}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-[#9EB0C4]">
                        ({bm.q},{bm.r})
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() =>
                        onDeleteBookmark(bookmarks.filter((item) => item.id !== bm.id))
                      }
                      className="shrink-0 rounded p-1 text-red-300/80 hover:bg-red-950/60 hover:text-red-200"
                      title="북마크 삭제"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
