"use client";

import { Flag, Skull, Swords } from "lucide-react";
import type {
  HexTileEntity,
  PlayerEntity,
  SquadEntity,
  WorldBossEntity,
} from "@/domain/entities/game-models";
import { getEquipmentByCode } from "@/domain/services/equipment-catalog";
import type { CreateRallyInput } from "./ChronicleAndBossModal";

interface TileBossCardProps {
  readonly boss: WorldBossEntity;
  readonly tile: HexTileEntity;
  readonly myPlayer: PlayerEntity | null;
  readonly activeSquad: SquadEntity | null;
  readonly isPending: boolean;
  readonly onAttackBoss?: (bossId: string, squadId: string) => void;
  readonly onCreateRally?: (input: CreateRallyInput) => void;
}

/** 타일 인스펙터 내 중원 월드 보스 크림슨 전투 카드 */
export function TileBossCard({
  boss,
  tile,
  myPlayer,
  activeSquad,
  isPending,
  onAttackBoss,
  onCreateRally,
}: TileBossCardProps) {
  if (boss.status !== "ALIVE") return null;

  const hpPct = Math.max(
    0,
    Math.min(100, Math.round((boss.currentHp / Math.max(1, boss.maxHp)) * 100))
  );
  const rewardSpec = getEquipmentByCode(boss.rewardItemCode);

  return (
    <div className="mt-3 rounded-[2px] border border-[#A3362C]/75 bg-gradient-to-b from-[#2A171B] to-[#1A1418] p-3">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-bold text-rose-200">
          <Skull className="h-3.5 w-3.5 text-rose-400" />
          Lv.{boss.level} {boss.name} · {boss.title}
        </span>
        <span className="font-mono text-[10px] font-bold text-rose-300">{hpPct}%</span>
      </div>
      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-[1px] bg-[#110D10]">
        <div
          className="h-full bg-gradient-to-r from-[#9E2E26] to-[#EB6B5E] transition-all"
          style={{ width: `${hpPct}%` }}
        />
      </div>
      <div className="mt-1.5 flex items-center justify-between text-[10px] text-[#D7C4C6]">
        <span className="font-mono">
          HP {boss.currentHp.toLocaleString()} / {boss.maxHp.toLocaleString()}
        </span>
        <span className="text-[#F0D395]">
          드랍: {rewardSpec ? `${rewardSpec.rarity}★ ${rewardSpec.name}` : boss.rewardItemCode}
        </span>
      </div>
      {myPlayer && activeSquad && (onAttackBoss || onCreateRally) && (
        <div className="mt-2.5 flex gap-1.5">
          {onAttackBoss && (
            <button
              type="button"
              disabled={isPending}
              onClick={() => onAttackBoss(boss.id, activeSquad.id)}
              className="flex flex-1 items-center justify-center gap-1 rounded-[2px] bg-[#A3362C] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#BE3E32] disabled:opacity-45"
            >
              <Swords className="h-3.5 w-3.5" />
              보스 토벌 출격
            </button>
          )}
          {myPlayer.allianceId && onCreateRally && (
            <button
              type="button"
              disabled={isPending}
              onClick={() =>
                onCreateRally({
                  squadId: activeSquad.id,
                  targetQ: tile.q,
                  targetR: tile.r,
                  targetName: boss.name,
                  targetBossId: boss.id,
                })
              }
              className="tactics-btn-gold flex flex-1 items-center justify-center gap-1 rounded-[2px] px-3 py-1.5 text-xs font-bold disabled:opacity-45"
            >
              <Flag className="h-3.5 w-3.5" />
              연맹 집결 소집
            </button>
          )}
        </div>
      )}
    </div>
  );
}
