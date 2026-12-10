"use client";

import { useEffect, useState } from "react";
import { RotateCcw, Sparkles } from "lucide-react";
import type { MarchEntity, PlayerGeneralEntity, SquadEntity } from "@/domain/entities/game-models";
import { evaluateSquadSynergies } from "@/domain/services/synergy-and-formation";
import { soundEngine } from "../assets/sound-engine";

interface RightSquadsHudProps {
  readonly squads: ReadonlyArray<SquadEntity>;
  readonly myGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly activeMarches: ReadonlyArray<MarchEntity>;
  readonly isPending?: boolean;
  readonly onFocusCoord: (q: number, r: number) => void;
  readonly onOpenSquadModal: () => void;
  readonly onRecallSquad?: (squadId: string) => void;
}

/**
 * 우측 상단 내 부대 1~3 주장 원형 얼굴 퀵슬롯 HUD
 * - 부대별 상태(대기 / 주둔 / 출진 / 교전 / 연전 / 귀환) + 병력 바 + 주둔/연전 즉시 귀환 버튼
 */
export function RightSquadsHud({
  squads,
  myGenerals,
  activeMarches,
  isPending = false,
  onFocusCoord,
  onOpenSquadModal,
  onRecallSquad,
}: RightSquadsHudProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  if (squads.length === 0) return null;

  const pgById = new Map(myGenerals.map((pg) => [pg.id, pg]));
  const marchBySquadId = new Map(activeMarches.map((m) => [m.squadId, m]));

  return (
    <div className="pointer-events-auto flex flex-col items-end gap-2">
      {squads.map((sq) => {
        const commander = sq.commanderPgId ? pgById.get(sq.commanderPgId) : null;
        const vice1 = sq.vice1PgId ? pgById.get(sq.vice1PgId) : null;
        const vice2 = sq.vice2PgId ? pgById.get(sq.vice2PgId) : null;
        const squadMembers = [commander, vice1, vice2].filter(
          (pg): pg is PlayerGeneralEntity => Boolean(pg)
        );
        const synergyCount = evaluateSquadSynergies(
          squadMembers.map((m) => m.general),
          squadMembers.flatMap((m) =>
            [m.equippedTactic1, m.equippedTactic2].filter((t): t is string => Boolean(t))
          )
        ).length;
        const march = marchBySquadId.get(sq.id);
        const troopsPct = sq.maxTroops > 0 ? Math.min(100, Math.round((sq.troopsCount / sq.maxTroops) * 100)) : 0;

        const isRematch = march?.actionType === "REMATCH";
        const isOutgoing = Boolean(march && march.actionType !== "RETURN" && !isRematch);
        const isGarrisoned = !march && sq.status === "GARRISONED";
        const canRecall = Boolean(onRecallSquad && (isGarrisoned || isRematch || isOutgoing));

        let badgeLabel = "대기";
        let badgeTone = "bg-[#25303D] text-[#C4D0DC] border-[#536478]";
        if (march) {
          const isReturn = march.actionType === "RETURN";
          const battleEndsMs = march.battleEndsAt ? new Date(march.battleEndsAt).getTime() : 0;
          if (isRematch) {
            badgeLabel = "연전";
            badgeTone = "bg-red-900/95 text-red-100 border-red-400 animate-pulse";
          } else if (isReturn && nowMs < battleEndsMs) {
            badgeLabel = "교전";
            badgeTone = "bg-red-900/95 text-red-100 border-red-400 animate-pulse";
          } else if (isReturn) {
            badgeLabel = "귀환";
            badgeTone = "bg-emerald-900/95 text-emerald-200 border-emerald-400";
          } else {
            badgeLabel = "출진";
            badgeTone = "bg-sky-900/95 text-sky-200 border-sky-400";
          }
        } else if (isGarrisoned) {
          badgeLabel = "주둔";
          badgeTone = "bg-emerald-950/95 text-[#F0D395] border-emerald-400/80";
        }

        return (
          <div key={sq.id} className="flex flex-col items-center">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                if (march) {
                  onFocusCoord(
                    march.actionType === "RETURN" ? march.originQ : march.targetQ,
                    march.actionType === "RETURN" ? march.originR : march.targetR
                  );
                } else if (isGarrisoned) {
                  onFocusCoord(sq.currentQ, sq.currentR);
                } else {
                  onOpenSquadModal();
                }
              }}
              title={`${sq.name} (${squadMembers.map((m) => m.general.name).join("·") || "미편성"} · 시너지 ${synergyCount}종 · ${sq.troopsCount.toLocaleString()}/${sq.maxTroops.toLocaleString()})${isGarrisoned ? ` · 주둔 (${sq.currentQ}, ${sq.currentR})` : ""}`}
              className="group relative flex flex-col items-center"
            >
              <div className="relative flex items-end gap-1">
                {/* 부장 1·2 미니 얼굴 스택 (3인 1부대 편성 상태 즉시 시각화) */}
                <div className="flex flex-col gap-0.5 pb-1">
                  {[vice1, vice2].map((vice, vIdx) => (
                    <div
                      key={`${sq.id}-v-${vIdx}`}
                      title={vice ? `부장 ${vIdx + 1}: ${vice.general.name}` : `부장 ${vIdx + 1} 미배치`}
                      className={`h-5 w-5 overflow-hidden rounded-full border bg-[#141C25] shadow ${
                        vice ? "border-[#BDA06E]/80" : "border-dashed border-[#536478]/80"
                      }`}
                    >
                      {vice?.general.portraitUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={vice.general.portraitUrl}
                          alt={vice.general.name}
                          className="h-full w-full object-cover object-top"
                        />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center text-[8px] font-bold text-[#9EB0C4]">
                          {vice ? vice.general.name.slice(0, 1) : "+"}
                        </span>
                      )}
                    </div>
                  ))}
                </div>

                <div
                  className={`relative h-12 w-12 overflow-hidden rounded-full border-2 bg-[#171F28] shadow-[0_4px_14px_rgba(0,0,0,0.75)] transition group-hover:scale-105 ${
                    isRematch
                      ? "border-red-400"
                      : isGarrisoned
                        ? "border-emerald-400"
                        : "border-[#DFC186]"
                  }`}
                >
                  {commander?.general.portraitUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={commander.general.portraitUrl}
                      alt={commander.general.name}
                      className="h-full w-full object-cover object-top"
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center text-xs font-bold text-[#DFC186]">
                      {commander ? commander.general.name.slice(0, 1) : `${sq.slotIndex}군`}
                    </span>
                  )}
                </div>

                {/* 활성 시너지 개수 황금 뱃지 */}
                {synergyCount > 0 && (
                  <span
                    title={`활성 시너지 ${synergyCount}종`}
                    className="absolute -right-1 -top-1 z-20 inline-flex items-center gap-0.5 rounded-full border border-[#F0D395] bg-[#2D2210] px-1 py-0.2 font-mono text-[8.5px] font-black text-[#FFF2CF] shadow"
                  >
                    <Sparkles className="h-2 w-2 text-[#F0D395]" />
                    {synergyCount}
                  </span>
                )}
              </div>

              {/* 상태 미니 배지 */}
              <span
                className={`-mt-2 z-10 rounded-[2px] border px-1.5 py-0.5 text-[9px] font-bold shadow ${badgeTone}`}
              >
                {badgeLabel}
              </span>

              {/* 병력 녹색 바 */}
              <div className="mt-0.5 h-1.5 w-11 overflow-hidden rounded-full border border-black/80 bg-[#12171E]">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-lime-400 transition-all"
                  style={{ width: `${troopsPct}%` }}
                />
              </div>
            </button>

            {canRecall && onRecallSquad && (
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  soundEngine.playClick();
                  onRecallSquad(sq.id);
                }}
                title={isOutgoing ? "출진 취소 및 2x 회군" : isRematch ? "연전 중단 및 2x 철수" : "본성으로 2x 고속 귀환"}
                className="mt-1 flex items-center gap-0.5 rounded-[2px] border border-[#BDA06E]/60 bg-[#18202A]/95 px-1.5 py-0.5 text-[9px] font-bold text-[#F0D395] shadow hover:border-[#F0D395] hover:bg-[#26313E] disabled:opacity-45"
              >
                <RotateCcw className="h-2.5 w-2.5" />
                {isOutgoing ? "취소" : isRematch ? "철수" : "귀환"}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
