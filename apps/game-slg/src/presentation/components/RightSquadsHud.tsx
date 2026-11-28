"use client";

import { useEffect, useState } from "react";
import type { MarchEntity, PlayerGeneralEntity, SquadEntity } from "@/domain/entities/game-models";
import { soundEngine } from "../assets/sound-engine";

interface RightSquadsHudProps {
  readonly squads: ReadonlyArray<SquadEntity>;
  readonly myGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly activeMarches: ReadonlyArray<MarchEntity>;
  readonly onFocusCoord: (q: number, r: number) => void;
  readonly onOpenSquadModal: () => void;
}

/**
 * 스크린샷 우측 상단 스타일: 내 부대 1~3 주장 장수 원형 얼굴 퀵슬롯 HUD
 * - 부대별 상태(대기 / 출진 / 교전 / 귀환) + 하단 녹색 병력 게이지
 */
export function RightSquadsHud({
  squads,
  myGenerals,
  activeMarches,
  onFocusCoord,
  onOpenSquadModal,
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
        const march = marchBySquadId.get(sq.id);
        const troopsPct = sq.maxTroops > 0 ? Math.min(100, Math.round((sq.troopsCount / sq.maxTroops) * 100)) : 0;

        let badgeLabel = "대기";
        let badgeTone = "bg-[#25303D] text-[#C4D0DC] border-[#536478]";
        if (march) {
          const isReturn = march.actionType === "RETURN";
          const battleEndsMs = march.battleEndsAt ? new Date(march.battleEndsAt).getTime() : 0;
          if (isReturn && nowMs < battleEndsMs) {
            badgeLabel = "교전";
            badgeTone = "bg-red-900/95 text-red-100 border-red-400 animate-pulse";
          } else if (isReturn) {
            badgeLabel = "귀환";
            badgeTone = "bg-emerald-900/95 text-emerald-200 border-emerald-400";
          } else {
            badgeLabel = "출진";
            badgeTone = "bg-sky-900/95 text-sky-200 border-sky-400";
          }
        }

        return (
          <button
            key={sq.id}
            type="button"
            onClick={() => {
              soundEngine.playClick();
              if (march) {
                onFocusCoord(march.actionType === "RETURN" ? march.originQ : march.targetQ, march.actionType === "RETURN" ? march.originR : march.targetR);
              } else {
                onOpenSquadModal();
              }
            }}
            title={`${sq.name} (${sq.troopsCount.toLocaleString()}/${sq.maxTroops.toLocaleString()})`}
            className="group relative flex flex-col items-center"
          >
            <div className="relative h-12 w-12 overflow-hidden rounded-full border-2 border-[#DFC186] bg-[#171F28] shadow-[0_4px_14px_rgba(0,0,0,0.75)] transition group-hover:scale-105">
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
        );
      })}
    </div>
  );
}
