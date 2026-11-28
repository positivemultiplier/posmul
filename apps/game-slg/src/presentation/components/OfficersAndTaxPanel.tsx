"use client";

import { Coins, Crown, ScrollText } from "lucide-react";
import type {
  OfficerRole,
  PlayerEntity,
  PlayerGeneralEntity,
} from "@/domain/entities/game-models";
import {
  calculateDailyTaxGold,
  calculateOfficerBonusPct,
  DAILY_TAX_LIMIT,
  OFFICER_ROLE_SPECS,
} from "@/domain/services/slg-depth-systems";
import { soundEngine } from "../assets/sound-engine";

interface OfficersAndTaxPanelProps {
  readonly player: PlayerEntity;
  readonly generals: ReadonlyArray<PlayerGeneralEntity>;
  readonly isPending: boolean;
  readonly onCollectTax: () => void;
  readonly onAssignOfficer: (role: OfficerRole, pgId: string | null) => void;
}

/** 6대 내정관 위임 · 일일 세금 징수(징세) 성내 패널 */
export function OfficersAndTaxPanel({
  player,
  generals,
  isPending,
  onCollectTax,
  onAssignOfficer,
}: OfficersAndTaxPanelProps) {
  const officers = player.officers ?? {};
  const pgById = new Map(generals.map((g) => [g.id, g]));
  const todayStr = new Date().toISOString().slice(0, 10);
  const usedTax = player.lastTaxDate === todayStr ? (player.dailyTaxCount ?? 0) : 0;
  const taxFinished = usedTax >= DAILY_TAX_LIMIT;

  const taxOfficerPg = officers.TAX ? pgById.get(officers.TAX) : null;
  const taxOfficerBonusPct = calculateOfficerBonusPct(taxOfficerPg);
  const nextTaxGold = calculateDailyTaxGold({
    hallLevel: player.buildings.hall ?? 1,
    taxOfficerBonusPct,
    nextAttemptIndex: Math.min(DAILY_TAX_LIMIT, usedTax + 1),
  });

  // 관직 위임 추천순 정렬 (지력+통솔 합 높은 순)
  const sortedGenerals = [...generals].sort((a, b) => {
    const scoreA = a.general.intellect + a.general.leadership + (a.bonusIntellect ?? 0) + (a.bonusLeadership ?? 0);
    const scoreB = b.general.intellect + b.general.leadership + (b.bonusIntellect ?? 0) + (b.bonusLeadership ?? 0);
    return scoreB - scoreA;
  });

  return (
    <div className="space-y-4">
      {/* 일일 세금 징수(징세) */}
      <div className="rounded-[2px] border border-[#DFC186]/55 bg-gradient-to-r from-[#2A251A] via-[#1C232D] to-[#151C24] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Coins className="h-4 w-4 text-[#F0D395]" />
              <h3 className="text-sm font-bold text-[#FFF7E2]">일일 세금 징수 (징세)</h3>
              <span className="rounded-[2px] border border-[#DFC186]/50 bg-[#2C2518] px-2 py-0.5 font-mono text-[11px] font-bold text-[#F0D395]">
                오늘 {usedTax} / {DAILY_TAX_LIMIT}회
              </span>
            </div>
            <p className="mt-1 text-xs text-[#C4D0DC]">
              군왕전 Lv.{player.buildings.hall ?? 1} 기준 징수 · 예상 획득{" "}
              <strong className="font-mono text-[#F0D395]">+{nextTaxGold.toLocaleString()} 금화</strong>
              {taxOfficerBonusPct > 0 && (
                <span className="ml-1 text-emerald-300">(세무관 +{taxOfficerBonusPct}% 적용)</span>
              )}
            </p>
          </div>
          <button
            type="button"
            disabled={isPending || taxFinished}
            onClick={() => {
              soundEngine.playClick();
              onCollectTax();
            }}
            className="tactics-btn-gold shrink-0 rounded-[2px] px-5 py-2 text-xs font-bold disabled:opacity-45"
          >
            {taxFinished ? "오늘 징세 완료" : `세금 징수 (+${nextTaxGold.toLocaleString()} 금화)`}
          </button>
        </div>
      </div>

      {/* 6대 내정관 위임 */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#DFC186]">
            <ScrollText className="h-4 w-4" />
            6대 내정관 위임 (남는 명장을 관직에 임명하여 실시간 내정 보너스 획득)
          </div>
          <span className="text-[10px] text-[#9EB0C4]">지력·통솔·각성에 비례해 최대 +38%</span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {OFFICER_ROLE_SPECS.map((spec) => {
            const assignedId = officers[spec.role] ?? "";
            const assignedPg = assignedId ? pgById.get(assignedId) ?? null : null;
            const bonusPct = calculateOfficerBonusPct(assignedPg);

            return (
              <div
                key={spec.role}
                className={`rounded-[2px] border p-3 transition ${
                  assignedPg
                    ? "border-[#DFC186]/55 bg-[#1B232E]"
                    : "border-[#3E4C5C]/75 bg-[#141A22]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[#FFF7E2]">{spec.title}</p>
                    <p className="text-[10px] text-[#9EB0C4]">{spec.effectLabel}</p>
                  </div>
                  <span
                    className={`rounded-[2px] border px-2 py-0.5 font-mono text-[11px] font-bold ${
                      bonusPct > 0
                        ? "border-emerald-400/55 bg-emerald-950/60 text-emerald-200"
                        : "border-[#4A5B6E] bg-[#1B232D] text-[#8FA0B2]"
                    }`}
                  >
                    {bonusPct > 0 ? `+${bonusPct}%` : "공석"}
                  </span>
                </div>

                <div className="mt-2 flex items-center gap-2">
                  <select
                    disabled={isPending}
                    value={assignedId}
                    onChange={(e) => {
                      soundEngine.playClick();
                      onAssignOfficer(spec.role, e.target.value || null);
                    }}
                    className="w-full rounded-[2px] border border-[#536478] bg-[#131920] px-2 py-1.5 text-[11px] text-[#EFE7D6]"
                  >
                    <option value="">-- 내정관 해임 (공석) --</option>
                    {sortedGenerals.map((pg) => {
                      const pct = calculateOfficerBonusPct(pg);
                      return (
                        <option key={pg.id} value={pg.id}>
                          {pg.isAwakened ? "[각성] " : ""}
                          {pg.general.name} (지{pg.general.intellect + (pg.bonusIntellect ?? 0)}·통
                          {pg.general.leadership + (pg.bonusLeadership ?? 0)} → +{pct}%)
                        </option>
                      );
                    })}
                  </select>
                </div>

                {assignedPg && (
                  <div className="mt-1.5 flex items-center gap-1 text-[10px] text-[#DFC186]">
                    <Crown className="h-3 w-3" />
                    <span>
                      {assignedPg.general.name} Lv.{assignedPg.level} 위임 중
                      {spec.role === "RECRUIT" && ` · 징병 자원 ${bonusPct}% 할인`}
                      {spec.role === "TAX" && ` · 징세 금화 +${bonusPct}%`}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
