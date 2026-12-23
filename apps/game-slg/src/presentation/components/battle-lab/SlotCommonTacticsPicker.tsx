"use client";

import { BookMarked } from "lucide-react";
import {
  COMMON_TACTIC_ROLE_LABELS,
  COMMON_TACTICS_V3,
  getCommonTacticV3ById,
  type CommonTacticIdV3,
  type CommonTacticRoleV3,
} from "@/domain/services/tactics-catalog";

interface SlotCommonTacticsPickerProps {
  readonly selectedIds: readonly [CommonTacticIdV3 | "", CommonTacticIdV3 | ""];
  /** 같은 부대 타 무장이 이미 장착 중인 공용 일반전법 ID 집합 (중복 장착 방지) */
  readonly usedByOtherMembers: ReadonlySet<string>;
  readonly onChange: (next: readonly [CommonTacticIdV3 | "", CommonTacticIdV3 | ""]) => void;
}

const ROLE_ORDER: readonly CommonTacticRoleV3[] = [
  "ELEMENTAL",
  "BLITZ_STREAK",
  "FORTRESS_COUNTER",
  "CONTROL_ANTI_META",
  "SUSTAIN_BATTERY",
  "POE_RULE_BREAK",
];

/**
 * 무장 1인당 공용 일반전법 2슬롯(슬롯 2 · 슬롯 3) 선택기
 * - 07번 정본 24선 6대 역할군별 그룹 표시 + 부대 내 중복 선택 원천 방지
 */
export function SlotCommonTacticsPicker({
  selectedIds,
  usedByOtherMembers,
  onChange,
}: SlotCommonTacticsPickerProps) {
  const handleSelect = (slotIdx: 0 | 1, value: CommonTacticIdV3 | "") => {
    const next: [CommonTacticIdV3 | "", CommonTacticIdV3 | ""] = [selectedIds[0], selectedIds[1]];
    next[slotIdx] = value;
    onChange(next);
  };

  return (
    <div className="mt-2 border-t border-white/5 pt-2">
      <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold text-sky-300">
        <span className="inline-flex items-center gap-1">
          <BookMarked className="h-3 w-3" />
          공용 일반전법 2슬롯 (부대 내 중복 불가)
        </span>
        <span className="text-slate-400">
          {selectedIds.filter(Boolean).length}/2 장착
        </span>
      </div>

      <div className="grid gap-1.5 sm:grid-cols-2">
        {([0, 1] as const).map((slotIdx) => {
          const current = selectedIds[slotIdx];
          const otherSelf = selectedIds[slotIdx === 0 ? 1 : 0];
          const spec = getCommonTacticV3ById(current);

          return (
            <div key={slotIdx} className="space-y-1">
              <select
                value={current}
                onChange={(e) => handleSelect(slotIdx, e.target.value as CommonTacticIdV3 | "")}
                className="w-full rounded-md border border-sky-500/35 bg-slate-900 px-2 py-1 text-[11px] font-bold text-slate-100 outline-none focus:border-amber-400"
              >
                <option value="">-- 일반전법 슬롯 {slotIdx + 2} 비움 --</option>
                {ROLE_ORDER.map((role) => (
                  <optgroup key={role} label={COMMON_TACTIC_ROLE_LABELS[role]}>
                    {COMMON_TACTICS_V3.filter((t) => t.role === role).map((t) => {
                      const takenByTeam = usedByOtherMembers.has(t.id) || otherSelf === t.id;
                      const isDisabled = takenByTeam && current !== t.id;
                      return (
                        <option key={t.id} value={t.id} disabled={isDisabled}>
                          {t.name} ({t.timingLabel} {t.triggerRate}%)
                          {isDisabled ? " [장착중]" : ""}
                        </option>
                      );
                    })}
                  </optgroup>
                ))}
              </select>
              {spec && (
                <p className="truncate text-[9.5px] text-slate-400" title={spec.summary}>
                  <span className="font-bold text-sky-300">[{spec.timingLabel}]</span> {spec.summary}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
