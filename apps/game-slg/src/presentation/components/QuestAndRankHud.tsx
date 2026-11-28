"use client";

import { useState } from "react";
import { CheckCircle2, ChevronDown, ChevronUp, Circle, Crown, Gift, Target } from "lucide-react";
import type {
  HexTileEntity,
  PlayerEntity,
  PlayerGeneralEntity,
} from "@/domain/entities/game-models";
import { IMPERIAL_QUESTS, isQuestConditionMet } from "@/domain/services/quest-policy";

interface QuestAndRankHudProps {
  readonly myPlayer: PlayerEntity | null;
  readonly players: ReadonlyArray<PlayerEntity>;
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly myGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly isPending: boolean;
  readonly onClaimQuest: (questId: string) => void;
  readonly onOpenModal: (m: "CASTLE" | "TAVERN" | "ALLIANCE" | "DONATION") => void;
}

/** 좌측 패업 임무(실제 보상 수령 루프!) + 천하 세력 영토 랭킹 HUD */
export function QuestAndRankHud({
  myPlayer,
  players,
  tiles,
  myGenerals,
  isPending,
  onClaimQuest,
  onOpenModal,
}: QuestAndRankHudProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [view, setView] = useState<"QUEST" | "RANK">("QUEST");

  const tileCounts = new Map<string, number>();
  for (const t of tiles) {
    if (t.ownerPlayerId) {
      tileCounts.set(t.ownerPlayerId, (tileCounts.get(t.ownerPlayerId) ?? 0) + 1);
    }
  }

  const myTiles = myPlayer ? tileCounts.get(myPlayer.id) ?? 0 : 0;
  const claimedSet = new Set(myPlayer?.claimedQuests ?? []);

  const questStates = IMPERIAL_QUESTS.map((q) => {
    const claimed = claimedSet.has(q.id);
    const met = myPlayer
      ? isQuestConditionMet({ questId: q.id, player: myPlayer, ownedTileCount: myTiles, myGenerals })
      : false;
    return { quest: q, met, claimed, claimable: met && !claimed };
  });

  const claimableCount = questStates.filter((s) => s.claimable).length;
  const claimedCount = questStates.filter((s) => s.claimed).length;

  const ranking = [...players]
    .map((p) => ({ player: p, count: tileCounts.get(p.id) ?? 0 }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  return (
    <div className="slg-frame pointer-events-auto w-64 overflow-hidden rounded-xl border border-bronze-500/45">
      <div className="flex items-center justify-between border-b border-bronze-500/30 px-2.5 py-1.5">
        <div className="flex gap-1 text-[11px]">
          <button
            type="button"
            onClick={() => {
              setView("QUEST");
              setCollapsed(false);
            }}
            className={`relative flex items-center gap-1 rounded px-2 py-0.5 font-bold ${
              view === "QUEST" ? "bg-imperial-gold text-ink-950" : "text-bronze-300"
            }`}
          >
            <Target className="h-3 w-3" />
            패업 ({claimedCount}/{IMPERIAL_QUESTS.length})
            {claimableCount > 0 && (
              <span className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[9px] font-black text-white">
                {claimableCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setView("RANK");
              setCollapsed(false);
            }}
            className={`flex items-center gap-1 rounded px-2 py-0.5 font-bold ${
              view === "RANK" ? "bg-imperial-gold text-ink-950" : "text-bronze-300"
            }`}
          >
            <Crown className="h-3 w-3" />
            세력판
          </button>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="text-bronze-300 hover:text-white"
        >
          {collapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
        </button>
      </div>

      {!collapsed && (
        <div className="p-2.5 text-[11px]">
          {view === "QUEST" ? (
            <ul className="space-y-1.5">
              {questStates.map(({ quest, claimed, claimable }) => (
                <li
                  key={quest.id}
                  className={`rounded-lg border p-1.5 ${
                    claimable
                      ? "border-imperial-gold/70 bg-amber-950/35"
                      : "border-bronze-500/20 bg-ink-950/60"
                  }`}
                >
                  <div className="flex items-start justify-between gap-1">
                    <button
                      type="button"
                      disabled={!quest.actionModal || claimable}
                      onClick={() => quest.actionModal && onOpenModal(quest.actionModal)}
                      className="flex flex-1 items-start gap-1.5 text-left disabled:cursor-default"
                    >
                      {claimed ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      ) : (
                        <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-imperial-gold/70" />
                      )}
                      <div>
                        <p className={claimed ? "text-stone-500 line-through" : "font-semibold text-imperial-parchment"}>
                          {quest.title}
                        </p>
                        <p className="text-[9.5px] text-amber-300/80">{quest.rewardSummary}</p>
                      </div>
                    </button>

                    {claimable && (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => onClaimQuest(quest.id)}
                        className="animate-pulse flex shrink-0 items-center gap-0.5 rounded bg-imperial-gold px-2 py-1 text-[10px] font-black text-ink-950 hover:bg-amber-300 disabled:opacity-50"
                      >
                        <Gift className="h-3 w-3" />
                        수령
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <ol className="space-y-1.5">
              {ranking.map((r, idx) => (
                <li
                  key={r.player.id}
                  className={`flex items-center justify-between rounded-md px-2 py-1 ${
                    r.player.id === myPlayer?.id
                      ? "bg-imperial-gold/15 text-imperial-gold"
                      : "bg-ink-950/70 text-stone-200"
                  }`}
                >
                  <div className="flex items-center gap-1.5 truncate">
                    <span className="font-mono text-[10px] font-black text-imperial-gold">{idx + 1}</span>
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: r.player.colorHex }}
                    />
                    <span className="truncate font-semibold">{r.player.nickname}</span>
                  </div>
                  <span className="font-mono text-[10px] font-bold text-bronze-300">{r.count}칸</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
