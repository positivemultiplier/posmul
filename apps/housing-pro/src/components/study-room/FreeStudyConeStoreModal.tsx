"use client";

import { useMemo, useState } from "react";
import { Check, Clock, Lock, Sparkles, Store, X } from "lucide-react";
import {
  FREE_STUDY_CONE_CATALOG,
  isFreeStudyConeUnlocked,
  type FreeStudyConeCategory,
  type FreeStudyConeItem,
} from "@/domain/study-room/free-study-cones";
import { StudyConeAvatar } from "@/components/study/group/StudyConeAvatar";

interface FreeStudyConeStoreModalProps {
  open: boolean;
  equippedConeId: string;
  todayFocusSeconds: number;
  onEquipCone: (item: FreeStudyConeItem) => void;
  onClose: () => void;
}

type StoreFilter = "all" | FreeStudyConeCategory;

export function FreeStudyConeStoreModal({
  open,
  equippedConeId,
  todayFocusSeconds,
  onEquipCone,
  onClose,
}: FreeStudyConeStoreModalProps) {
  const [filter, setFilter] = useState<StoreFilter>("all");

  const visibleItems = useMemo(() => {
    if (filter === "all") return FREE_STUDY_CONE_CATALOG;
    return FREE_STUDY_CONE_CATALOG.filter((item) => item.category === filter);
  }, [filter]);

  const unlockedCount = useMemo(
    () =>
      FREE_STUDY_CONE_CATALOG.filter((item) =>
        isFreeStudyConeUnlocked(item, todayFocusSeconds)
      ).length,
    [todayFocusSeconds]
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[430px] max-h-[85vh] rounded-2xl bg-[var(--hp-bg)] border border-[var(--hp-border-strong)] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 헤더 */}
        <div className="px-4 py-3.5 border-b border-[var(--hp-border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center shrink-0">
              <Store className="w-4 h-4 text-[var(--hp-warn)]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[var(--hp-text)] truncate">스터디콘 상점</h2>
              <p className="text-[11px] text-[var(--hp-text-3)] truncate">
                전 품목 무료 · 사용 가능 {unlockedCount}/{FREE_STUDY_CONE_CATALOG.length}종
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-[var(--hp-surface)] flex items-center justify-center text-[var(--hp-text-2)]"
            aria-label="상점 닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 카테고리 탭 */}
        <div className="px-4 pt-3 pb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[var(--hp-surface)] border border-[var(--hp-border)] overflow-x-auto no-scrollbar">
            {(
              [
                { id: "all", label: "전체 12" },
                { id: "evolution", label: "부엉이" },
                { id: "theme", label: "테마" },
                { id: "vector", label: "10단계 진화" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap transition ${
                  filter === tab.id
                    ? "hp-cta-brand"
                    : "text-[var(--hp-text-2)] hover:text-[var(--hp-text)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <span className="text-[10.5px] text-[var(--hp-brand)] font-bold hp-tabular shrink-0">
            오늘 {Math.floor(todayFocusSeconds / 60)}분
          </span>
        </div>

        {/* 12종 무료 스터디콘 목록 */}
        <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-2">
          {visibleItems.map((item) => {
            const unlocked = isFreeStudyConeUnlocked(item, todayFocusSeconds);
            const isEquipped = equippedConeId === item.id;
            const remainMin = Math.max(
              1,
              Math.ceil((item.unlockFocusSeconds - todayFocusSeconds) / 60)
            );

            return (
              <div
                key={item.id}
                className={`p-3 rounded-xl border flex items-center gap-3 transition ${
                  isEquipped
                    ? "bg-[var(--hp-brand-soft)] border-[var(--hp-brand-border)]"
                    : "bg-[var(--hp-surface)] border-[var(--hp-border)]"
                }`}
              >
                <div className="relative shrink-0">
                  {item.artSrc ? (
                    <img
                      src={item.artSrc}
                      alt={item.name}
                      className={`w-12 h-12 rounded-full object-cover border-2 ${
                        unlocked ? "" : "opacity-60 grayscale-[35%]"
                      }`}
                      style={{
                        borderColor: isEquipped ? item.ringColor : "var(--hp-border-strong)",
                      }}
                    />
                  ) : (
                    <StudyConeAvatar
                      family={item.svgFamily || "CLASSIC_FLAME"}
                      seconds={Math.max(todayFocusSeconds, 3600 * 3)}
                      isStudying
                      size={48}
                      showProgressRing={false}
                    />
                  )}
                  {!unlocked && (
                    <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[var(--hp-bg)] border border-[var(--hp-border)] flex items-center justify-center">
                      <Lock className="w-2.5 h-2.5 text-[var(--hp-text-3)]" />
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-[var(--hp-text)] truncate">
                      {item.name}
                    </span>
                    <span className="px-1.5 py-0.2 rounded bg-emerald-500/15 border border-emerald-500/35 text-[var(--hp-success)] text-[9.5px] font-bold shrink-0">
                      무료
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--hp-text-2)] leading-snug truncate">
                    {item.subtitle}
                  </p>
                  <div className="text-[10px] text-[var(--hp-text-3)] flex items-center gap-1">
                    <Sparkles className="w-2.5 h-2.5 text-[var(--hp-warn)] shrink-0" />
                    <span className="truncate">{item.perkLabel}</span>
                  </div>
                </div>

                <div className="shrink-0">
                  {isEquipped ? (
                    <span className="px-2.5 py-1.5 rounded-lg bg-[var(--hp-brand-soft)] border border-[var(--hp-brand-border)] text-[var(--hp-brand)] text-[11px] font-bold inline-flex items-center gap-1">
                      <Check className="w-3 h-3" />
                      <span>장착중</span>
                    </span>
                  ) : unlocked ? (
                    <button
                      type="button"
                      onClick={() => onEquipCone(item)}
                      className="px-2.5 py-1.5 rounded-lg hp-cta-brand text-[11px] font-bold transition"
                    >
                      장착
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onEquipCone(item)}
                      className="px-2 py-1.5 rounded-lg bg-[var(--hp-bg)] border border-[var(--hp-border)] text-[var(--hp-text-2)] hover:text-[var(--hp-text)] text-[10px] font-semibold inline-flex items-center gap-1 transition"
                      title={`오늘 ${remainMin}분 더 집중하면 자동 해금`}
                    >
                      <Clock className="w-2.5 h-2.5" />
                      <span>+{remainMin}분</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
