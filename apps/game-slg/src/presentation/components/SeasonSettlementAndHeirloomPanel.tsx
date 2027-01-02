"use client";

import React, { useMemo, useState } from "react";
import { Award, CheckCircle2, Lock, ShieldCheck, Trophy } from "lucide-react";
import {
  claimSeasonSettlementMilestoneAction,
  toggleSeasonHeirloomAction,
} from "@/app/actions/cheonha-mod41.actions";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import type { PlayerEntity, PlayerGeneralEntity } from "@/domain/entities/game-models";
import {
  computePersonalSeasonScore,
  hydrateSeasonSettlementState,
  MAX_SAVED_HEIRLOOMS,
  SEASON_SETTLEMENT_MILESTONES,
} from "@/domain/services/cheonha-season-settlement-policy";

interface SeasonSettlementAndHeirloomPanelProps {
  readonly player: PlayerEntity | null;
  readonly myGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly onNotify?: (kind: "ok" | "err", message: string) => void;
  readonly onSnapshotUpdated?: (snapshot: WorldSnapshotDto) => void;
}

interface HeirloomCandidate {
  readonly itemId: string;
  readonly label: string;
  readonly source: string;
}

export function SeasonSettlementAndHeirloomPanel({
  player,
  myGenerals,
  onNotify,
  onSnapshotUpdated,
}: SeasonSettlementAndHeirloomPanelProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const settlementState = useMemo(
    () => hydrateSeasonSettlementState(player?.seasonSettlement),
    [player?.seasonSettlement]
  );

  // 클라이언트 표시용 추정치 (수령 시 서버에서 실DB 영토·성지·무훈 기준으로 권위 재계산)
  const scorePreview = useMemo(() => {
    const estTiles = Math.max(4, Math.min(30, Math.round((player?.meritPoints ?? 0) / 100) + 6));
    return computePersonalSeasonScore({
      meritPoints: player?.meritPoints ?? 0,
      ownedTilesCount: estTiles,
      allianceOwnedCitiesCount: player?.allianceId ? 1 : 0,
      allianceHegemonyScore: player?.allianceId ? 100 : 0,
    });
  }, [player?.allianceId, player?.meritPoints]);

  const heirloomCandidates = useMemo<ReadonlyArray<HeirloomCandidate>>(() => {
    const map = new Map<string, HeirloomCandidate>();
    for (const pg of myGenerals) {
      if (pg.weaponCode) {
        map.set(`weapon:${pg.weaponCode}`, {
          itemId: `weapon:${pg.weaponCode}`,
          label: `${pg.weaponCode} (${pg.general.name} 무기)`,
          source: "장착 무기",
        });
      }
      if (pg.mountCode) {
        map.set(`mount:${pg.mountCode}`, {
          itemId: `mount:${pg.mountCode}`,
          label: `${pg.mountCode} (${pg.general.name} 명마)`,
          source: "장착 명마",
        });
      }
      if (pg.bookCode) {
        map.set(`book:${pg.bookCode}`, {
          itemId: `book:${pg.bookCode}`,
          label: `${pg.bookCode} (${pg.general.name} 보물)`,
          source: "장착 보물",
        });
      }
    }
    for (const saved of settlementState.savedHeirlooms) {
      if (!map.has(saved.itemId)) {
        map.set(saved.itemId, {
          itemId: saved.itemId,
          label: saved.label,
          source: "저장됨",
        });
      }
    }
    if (map.size === 0) {
      map.set("starter:qinglong_blade", {
        itemId: "starter:qinglong_blade",
        label: "청룡언월도 (S1 기념 무기)",
        source: "시즌 기본",
      });
      map.set("starter:red_hare", {
        itemId: "starter:red_hare",
        label: "적토마 (S1 기념 명마)",
        source: "시즌 기본",
      });
      map.set("starter:taiping_book", {
        itemId: "starter:taiping_book",
        label: "태평요술서 (S1 기념 보물)",
        source: "시즌 기본",
      });
    }
    return Array.from(map.values());
  }, [myGenerals, settlementState.savedHeirlooms]);

  const handleToggleHeirloom = async (candidate: HeirloomCandidate) => {
    if (!player || busyKey) return;
    setBusyKey(`HEIR_${candidate.itemId}`);
    try {
      const res = await toggleSeasonHeirloomAction({
        itemId: candidate.itemId,
        label: candidate.label,
      });
      if (!res.ok) {
        onNotify?.("err", res.error);
        return;
      }
      onSnapshotUpdated?.(res.data.snapshot);
      onNotify?.("ok", res.data.note);
    } finally {
      setBusyKey(null);
    }
  };

  const handleClaimMilestone = async (tier: 1 | 2 | 3) => {
    if (!player || busyKey) return;
    setBusyKey(`CLAIM_${tier}`);
    try {
      const res = await claimSeasonSettlementMilestoneAction({ tier });
      if (!res.ok) {
        onNotify?.("err", res.error);
        return;
      }
      onSnapshotUpdated?.(res.data.snapshot);
      onNotify?.("ok", res.data.note);
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-3 rounded-lg border border-emerald-500/35 bg-[#101724]/95 p-3">
      {/* 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-500/20 pb-2">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-emerald-400" />
          <div>
            <h4 className="text-xs font-extrabold tracking-wide text-emerald-200">
              시즌 결산 · 개인 시즌 점수 · 다음 시즌 장비 계승 (DB 영속)
            </h4>
            <p className="text-[10px] text-slate-400">
              무훈·영토·공성·동맹 기여로 패업/축록 정원을 판정하고, 다음 시즌에 계승할 장비 최대 2점을 보관합니다.
            </p>
          </div>
        </div>
        <span className="rounded border border-emerald-400/50 bg-emerald-950/60 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
          {scorePreview.settlementTierLabel} · {scorePreview.totalScore.toLocaleString()}pt
        </span>
      </div>

      {/* 시즌 결산 3단계 마일스톤 */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {SEASON_SETTLEMENT_MILESTONES.map((m) => {
          const claimed = settlementState.claimedMilestoneTiers.includes(m.tier);
          return (
            <div
              key={m.tier}
              className={`flex flex-col justify-between rounded-md border p-2.5 ${
                claimed
                  ? "border-emerald-500/40 bg-emerald-950/20"
                  : "border-slate-700/80 bg-[#0D1420]"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-slate-100">{m.label}</span>
                  <span className="font-mono text-[10px] text-amber-300">
                    {m.requiredScore.toLocaleString()}pt
                  </span>
                </div>
                <p className="mt-1 text-[10px] text-slate-400">
                  황금 +{m.goldReward} · 전법점 +{m.tacticPointsReward}
                </p>
              </div>
              <button
                type="button"
                disabled={!player || claimed || busyKey !== null}
                onClick={() => void handleClaimMilestone(m.tier)}
                className={`mt-2 inline-flex w-full items-center justify-center gap-1 rounded border py-1 text-[10px] font-bold transition-colors disabled:opacity-45 ${
                  claimed
                    ? "border-emerald-500/40 bg-emerald-950/50 text-emerald-300"
                    : "border-amber-400/60 bg-amber-900/50 text-amber-200 hover:bg-amber-800/60"
                }`}
              >
                {claimed ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" /> 수령 완료
                  </>
                ) : (
                  <>
                    <Award className="h-3 w-3" /> 결산 보상 수령
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {/* 다음 시즌 계승 장비 저장 (최대 2점) */}
      <div className="space-y-2 rounded-md border border-slate-700/70 bg-[#0B111B] p-2.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] font-bold text-amber-200">
            <ShieldCheck className="h-3.5 w-3.5 text-amber-400" />
            다음 시즌 계승 장비 저장 ({settlementState.savedHeirlooms.length}/{MAX_SAVED_HEIRLOOMS})
          </span>
          <span className="text-[10px] text-slate-400">저장 시 시즌 초기화 후에도 계승 유지</span>
        </div>

        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {heirloomCandidates.slice(0, 6).map((c) => {
            const isSaved = settlementState.savedHeirlooms.some((h) => h.itemId === c.itemId);
            return (
              <div
                key={c.itemId}
                className={`flex items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-[10px] ${
                  isSaved
                    ? "border-amber-400/65 bg-amber-950/35 text-amber-100"
                    : "border-slate-700/70 bg-[#111927] text-slate-300"
                }`}
              >
                <div className="min-w-0 truncate">
                  <span className="mr-1.5 rounded bg-slate-800 px-1 py-0.5 text-[9px] text-slate-400">
                    {c.source}
                  </span>
                  <span className="font-semibold">{c.label}</span>
                </div>
                <button
                  type="button"
                  disabled={!player || busyKey !== null}
                  onClick={() => void handleToggleHeirloom(c)}
                  className={`inline-flex shrink-0 items-center gap-1 rounded border px-2 py-0.5 font-bold disabled:opacity-40 ${
                    isSaved
                      ? "border-rose-500/50 bg-rose-950/50 text-rose-200 hover:bg-rose-900/60"
                      : "border-emerald-500/50 bg-emerald-950/50 text-emerald-200 hover:bg-emerald-900/60"
                  }`}
                >
                  <Lock className="h-2.5 w-2.5" />
                  {isSaved ? "해제" : "계승 저장"}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
