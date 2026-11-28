"use client";

import { useState } from "react";
import { BookOpen, Megaphone, Sparkles } from "lucide-react";
import type { AllianceEntity, AllianceTechKey } from "@/domain/entities/game-models";
import {
  ALLIANCE_TECH_SPECS,
  getAllianceTechNeedExp,
} from "@/domain/services/slg-depth-systems";
import { soundEngine } from "../assets/sound-engine";

interface AllianceTechPanelProps {
  readonly alliance: AllianceEntity;
  readonly isLeader: boolean;
  readonly isPending: boolean;
  readonly onDonateTech: (params: {
    techKey: AllianceTechKey;
    resourceType: "FOOD" | "WOOD" | "IRON" | "STONE";
    amount: number;
  }) => void;
  readonly onUpdateNotice: (notice: string) => void;
}

const DONATE_RES: ReadonlyArray<{
  readonly key: "FOOD" | "WOOD" | "IRON" | "STONE";
  readonly label: string;
}> = [
  { key: "FOOD", label: "식량" },
  { key: "WOOD", label: "목재" },
  { key: "IRON", label: "철광" },
  { key: "STONE", label: "석재" },
];

/** 연맹 법령(공지) + 연맹 기술 4종 협동 기부 패널 */
export function AllianceTechPanel({
  alliance,
  isLeader,
  isPending,
  onDonateTech,
  onUpdateNotice,
}: AllianceTechPanelProps) {
  const [noticeDraft, setNoticeDraft] = useState(alliance.notice ?? "");
  const [editingNotice, setEditingNotice] = useState(false);
  const [resType, setResType] = useState<"FOOD" | "WOOD" | "IRON" | "STONE">("WOOD");

  const techLevels = alliance.techLevels ?? { production: 0, march_speed: 0, siege: 0, territory: 0 };
  const techExp = alliance.techExp ?? { production: 0, march_speed: 0, siege: 0, territory: 0 };

  return (
    <div className="space-y-3">
      {/* 연맹 법령 (공지) */}
      <div className="rounded-xl border border-imperial-gold/35 bg-ink-950/90 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-bold text-imperial-gold">
            <Megaphone className="h-3.5 w-3.5" />
            연맹 법령 (작전 지침)
          </span>
          {isLeader && !editingNotice && (
            <button
              type="button"
              onClick={() => {
                setNoticeDraft(alliance.notice ?? "");
                setEditingNotice(true);
              }}
              className="rounded border border-bronze-500/40 bg-ink-800 px-2 py-0.5 text-[10px] font-bold text-bronze-200 hover:border-imperial-gold"
            >
              법령 수정
            </button>
          )}
        </div>

        {editingNotice ? (
          <div className="mt-2 space-y-2">
            <textarea
              rows={2}
              maxLength={200}
              value={noticeDraft}
              onChange={(e) => setNoticeDraft(e.target.value)}
              placeholder="연맹원에게 전달할 공성 목표 좌표·작전 지침을 입력하세요 (최대 200자)"
              className="w-full rounded-lg border border-bronze-500/40 bg-ink-900 px-2.5 py-1.5 text-xs text-white"
            />
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setEditingNotice(false)}
                className="rounded border border-bronze-500/40 px-2.5 py-1 text-[11px] text-bronze-300"
              >
                취소
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  onUpdateNotice(noticeDraft);
                  setEditingNotice(false);
                }}
                className="rounded bg-imperial-gold px-3 py-1 text-[11px] font-bold text-ink-950 disabled:opacity-50"
              >
                법령 공포
              </button>
            </div>
          </div>
        ) : (
          <p className="mt-1.5 text-xs text-stone-200">
            {alliance.notice && alliance.notice.trim().length > 0
              ? alliance.notice
              : "등록된 연맹 법령이 없습니다. (맹주가 작전 지침을 공포할 수 있습니다)"}
          </p>
        )}
      </div>

      {/* 연맹 기술 4종 */}
      <div className="space-y-2 rounded-xl border border-bronze-500/35 bg-ink-950/90 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-bold text-imperial-gold">
            <BookOpen className="h-3.5 w-3.5" />
            연맹 기술 (자원 1,000 기부 시 보답 전법점 +40)
          </span>
          <div className="flex items-center gap-1">
            {DONATE_RES.map((r) => (
              <button
                key={r.key}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setResType(r.key);
                }}
                className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                  resType === r.key
                    ? "bg-imperial-gold text-ink-950"
                    : "border border-bronze-500/35 bg-ink-900 text-bronze-300"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {ALLIANCE_TECH_SPECS.map((spec) => {
            const lv = techLevels[spec.key] ?? 0;
            const exp = techExp[spec.key] ?? 0;
            const need = getAllianceTechNeedExp(lv);
            const pct = lv >= spec.maxLevel ? 100 : Math.min(100, Math.round((exp / need) * 100));

            return (
              <div
                key={spec.key}
                className="flex flex-col justify-between rounded-lg border border-bronze-500/30 bg-ink-900 p-2.5"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">{spec.name}</span>
                    <span className="font-mono text-[11px] font-bold text-imperial-gold">
                      Lv.{lv}/{spec.maxLevel}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10px] text-emerald-300">{spec.effectPerLevel}</p>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-ink-950">
                    <div className="h-full bg-imperial-gold transition-all" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="mt-1 font-mono text-[10px] text-bronze-300">
                    {lv >= spec.maxLevel ? "최대 레벨 달성" : `${exp.toLocaleString()} / ${need.toLocaleString()} EXP`}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isPending || lv >= spec.maxLevel}
                  onClick={() => {
                    soundEngine.playClick();
                    onDonateTech({ techKey: spec.key, resourceType: resType, amount: 1000 });
                  }}
                  className="mt-2 flex w-full items-center justify-center gap-1 rounded border border-imperial-gold/50 bg-imperial-gold/15 py-1 text-[11px] font-bold text-imperial-gold hover:bg-imperial-gold/25 disabled:opacity-40"
                >
                  <Sparkles className="h-3 w-3" />
                  {lv >= spec.maxLevel ? "연구 완료" : `${DONATE_RES.find((r) => r.key === resType)?.label} 1,000 기부`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
