"use client";

import { Clock, Flag, MapPin, ShieldAlert, Skull, Swords, Users } from "lucide-react";
import type {
  AllianceRallyEntity,
  PlayerEntity,
  SquadEntity,
  WorldBossEntity,
} from "@/domain/entities/game-models";
import {
  getRallyEffectiveTroops,
  RALLY_ATTACK_BONUS,
} from "@/domain/services/chronicle-and-boss";
import { getEquipmentByCode } from "@/domain/services/equipment-catalog";
import { TROOP_LABELS } from "@/domain/value-objects/troop-type";
import { soundEngine } from "../assets/sound-engine";
import { formatEquipmentStats } from "./EquipmentSlotBadges";

export interface CreateRallyInput {
  readonly squadId: string;
  readonly targetQ: number;
  readonly targetR: number;
  readonly targetName: string;
  readonly targetBossId?: string | null;
  readonly targetCityId?: string | null;
}

export function formatCountdown(targetIso: string | null, nowMs: number): string {
  if (!targetIso) return "대기 중";
  const diffSec = Math.max(0, Math.ceil((new Date(targetIso).getTime() - nowMs) / 1000));
  if (diffSec <= 0) return "출격 임박";
  const min = Math.floor(diffSec / 60);
  const sec = diffSec % 60;
  return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

interface BossPanelProps {
  readonly bosses: ReadonlyArray<WorldBossEntity>;
  readonly myPlayer: PlayerEntity | null;
  readonly idleSquads: ReadonlyArray<SquadEntity>;
  readonly activeSquad: SquadEntity | null;
  readonly nowMs: number;
  readonly isPending: boolean;
  readonly onSelectSquad: (id: string) => void;
  readonly onAttackBoss: (bossId: string, squadId: string) => void;
  readonly onCreateRally: (input: CreateRallyInput) => void;
  readonly onJumpToCoord: (q: number, r: number) => void;
}

/** 중원 4대 보스 토벌 패널 */
export function WorldBossPanel({
  bosses,
  myPlayer,
  idleSquads,
  activeSquad,
  nowMs,
  isPending,
  onSelectSquad,
  onAttackBoss,
  onCreateRally,
  onJumpToCoord,
}: BossPanelProps) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-[#4A5B6E]/60 bg-[#151C24] p-2.5">
        <span className="text-xs font-bold text-[#DFC186]">출격 대기 부대</span>
        {idleSquads.length > 0 ? (
          <select
            value={activeSquad?.id ?? ""}
            onChange={(e) => onSelectSquad(e.target.value)}
            className="rounded-[2px] border border-[#536478] bg-[#1C242F] px-2.5 py-1.5 text-xs text-[#FFF7E2]"
          >
            {idleSquads.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({TROOP_LABELS[s.troopType]} · {s.troopsCount.toLocaleString()}명)
              </option>
            ))}
          </select>
        ) : (
          <span className="flex items-center gap-1 text-xs text-amber-300">
            <ShieldAlert className="h-3.5 w-3.5" />
            출격 가능한 대기 부대가 없습니다
          </span>
        )}
      </div>

      {bosses.length === 0 ? (
        <p className="py-8 text-center text-xs text-[#9EB0C4]">현재 출현한 중원 보스가 없습니다.</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {bosses.map((boss) => {
            const hpPct = Math.max(
              0,
              Math.min(100, Math.round((boss.currentHp / Math.max(1, boss.maxHp)) * 100))
            );
            const rewardSpec = getEquipmentByCode(boss.rewardItemCode);
            const isAlive = boss.status === "ALIVE";

            return (
              <div
                key={boss.id}
                className={`flex flex-col justify-between rounded-[2px] border p-3 ${
                  isAlive
                    ? "border-[#A3362C]/70 bg-gradient-to-b from-[#23181C] to-[#161A22]"
                    : "border-[#435263]/55 bg-[#141A22] opacity-80"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <Skull className={`h-4 w-4 ${isAlive ? "text-rose-400" : "text-[#7E8FA3]"}`} />
                        <span className="text-sm font-bold text-[#FFF7E2]">
                          Lv.{boss.level} {boss.name}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#B6C3D1]">{boss.title}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onJumpToCoord(boss.q, boss.r);
                      }}
                      className="flex shrink-0 items-center gap-1 rounded-[2px] border border-[#536478] bg-[#1B232D] px-2 py-1 font-mono text-[10px] text-[#DFC186] hover:border-[#E8CFA0]"
                    >
                      <MapPin className="h-3 w-3" />({boss.q}, {boss.r})
                    </button>
                  </div>

                  <div className="mt-2.5">
                    <div className="flex items-center justify-between font-mono text-[10px]">
                      <span className={isAlive ? "font-bold text-rose-300" : "text-[#9EB0C4]"}>
                        {isAlive
                          ? `HP ${boss.currentHp.toLocaleString()} / ${boss.maxHp.toLocaleString()}`
                          : "격파 완료"}
                      </span>
                      <span className="text-[#C8D4E0]">{hpPct}%</span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-[1px] bg-[#0F141B]">
                      <div
                        className="h-full bg-gradient-to-r from-[#9E2E26] to-[#EB6B5E] transition-all"
                        style={{ width: `${hpPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-2.5 rounded-[2px] border border-[#DFC186]/40 bg-[#252016] px-2.5 py-1.5 text-[11px]">
                    <span className="text-[#B6A789]">확정 드랍 전설 보물: </span>
                    <strong className="text-[#F0D395]">
                      {rewardSpec ? `[${rewardSpec.rarity}★] ${rewardSpec.name}` : boss.rewardItemCode}
                    </strong>
                    {rewardSpec && (
                      <span className="ml-1.5 font-mono text-[10px] text-[#DFC186]">
                        ({formatEquipmentStats(rewardSpec)})
                      </span>
                    )}
                  </div>

                  {!isAlive && (
                    <p className="mt-1.5 text-[10px] text-[#9EB0C4]">
                      최후 일격: {boss.lastKillerName ?? "미상"} · 재출현{" "}
                      {formatCountdown(boss.respawnAt, nowMs)}
                    </p>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={isPending || !isAlive || !activeSquad}
                    onClick={() => {
                      if (!activeSquad) return;
                      soundEngine.playWarDrum();
                      onAttackBoss(boss.id, activeSquad.id);
                    }}
                    className="flex flex-1 items-center justify-center gap-1 rounded-[2px] bg-[#A3362C] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#BE3E32] disabled:opacity-40"
                  >
                    <Swords className="h-3.5 w-3.5" />
                    즉시 토벌
                  </button>
                  {myPlayer?.allianceId && (
                    <button
                      type="button"
                      disabled={isPending || !isAlive || !activeSquad}
                      onClick={() => {
                        if (!activeSquad) return;
                        soundEngine.playWarDrum();
                        onCreateRally({
                          squadId: activeSquad.id,
                          targetQ: boss.q,
                          targetR: boss.r,
                          targetName: boss.name,
                          targetBossId: boss.id,
                        });
                      }}
                      className="tactics-btn-gold flex flex-1 items-center justify-center gap-1 rounded-[2px] px-3 py-1.5 text-xs font-bold disabled:opacity-40"
                    >
                      <Flag className="h-3.5 w-3.5" />
                      연맹 집결 소집
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface RallyPanelProps {
  readonly rallies: ReadonlyArray<AllianceRallyEntity>;
  readonly myPlayer: PlayerEntity | null;
  readonly idleSquads: ReadonlyArray<SquadEntity>;
  readonly activeSquad: SquadEntity | null;
  readonly nowMs: number;
  readonly isPending: boolean;
  readonly onSelectSquad: (id: string) => void;
  readonly onJoinRally: (rallyId: string, squadId: string) => void;
  readonly onJumpToCoord: (q: number, r: number) => void;
}

/** 연맹 집결 작전 목록 패널 */
export function AllianceRallyPanel({
  rallies,
  myPlayer,
  idleSquads,
  activeSquad,
  nowMs,
  isPending,
  onSelectSquad,
  onJoinRally,
  onJumpToCoord,
}: RallyPanelProps) {
  const rallyBonusPct = Math.round((RALLY_ATTACK_BONUS - 1) * 100);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-[#DFC186]/45 bg-[#202631] p-2.5">
        <div className="flex items-center gap-2 text-xs">
          <Users className="h-4 w-4 text-[#F0D395]" />
          <span className="font-bold text-[#FFF7E2]">
            연맹 합동 집결 버프: 연합 총병력 공격력 +{rallyBonusPct}%
          </span>
        </div>
        {idleSquads.length > 0 && (
          <select
            value={activeSquad?.id ?? ""}
            onChange={(e) => onSelectSquad(e.target.value)}
            className="rounded-[2px] border border-[#536478] bg-[#141A22] px-2.5 py-1 text-xs text-[#FFF7E2]"
          >
            {idleSquads.map((s) => (
              <option key={s.id} value={s.id}>
                합류 부대: {s.name} ({s.troopsCount.toLocaleString()}명)
              </option>
            ))}
          </select>
        )}
      </div>

      {rallies.length === 0 ? (
        <div className="rounded-[2px] border border-[#435263]/60 bg-[#151C24] p-8 text-center text-xs text-[#9EB0C4]">
          현재 진행 중인 연맹 집결이 없습니다. 중원 보스 또는 기부 성채에서 [연맹 집결 소집]을 시작해 보세요.
        </div>
      ) : (
        <div className="space-y-2.5">
          {rallies.map((rally) => {
            const isSameAlliance = Boolean(
              myPlayer?.allianceId && myPlayer.allianceId === rally.allianceId
            );
            const alreadyJoined = Boolean(
              myPlayer && rally.memberPlayerIds.includes(myPlayer.id)
            );
            const effTroops = getRallyEffectiveTroops(rally.totalTroops);

            return (
              <div
                key={rally.id}
                className="rounded-[2px] border border-[#BDA06E]/50 bg-[#161E28] p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-[2px] border border-emerald-400/50 bg-emerald-950/60 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                        [{rally.allianceTag}]
                      </span>
                      <span className="text-sm font-bold text-[#FFF7E2]">
                        {rally.targetName} 집결전
                      </span>
                      <span className="flex items-center gap-1 rounded-[2px] border border-[#DFC186]/50 bg-[#2C2518] px-2 py-0.5 font-mono text-[10px] font-bold text-[#F0D395]">
                        <Clock className="h-3 w-3" />
                        {formatCountdown(rally.launchesAt, nowMs)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#AEB9C6]">
                      집결장: {rally.leaderNickname} · 참여 {rally.memberCount}명 · 연합 총병력{" "}
                      <strong className="font-mono text-[#FFF7E2]">
                        {rally.totalTroops.toLocaleString()}명
                      </strong>{" "}
                      <span className="font-mono text-emerald-300">
                        (+{rallyBonusPct}% 유효 {effTroops.toLocaleString()})
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onJumpToCoord(rally.targetQ, rally.targetR);
                      }}
                      className="flex items-center gap-1 rounded-[2px] border border-[#536478] bg-[#1B232D] px-2 py-1.5 font-mono text-[10px] text-[#DFC186] hover:border-[#E8CFA0]"
                    >
                      <MapPin className="h-3 w-3" />({rally.targetQ}, {rally.targetR})
                    </button>

                    {alreadyJoined ? (
                      <span className="rounded-[2px] border border-emerald-400/50 bg-emerald-950/60 px-3 py-1.5 text-xs font-bold text-emerald-300">
                        합류 완료
                      </span>
                    ) : isSameAlliance && rally.status === "GATHERING" ? (
                      <button
                        type="button"
                        disabled={isPending || !activeSquad}
                        onClick={() => {
                          if (!activeSquad) return;
                          soundEngine.playWarDrum();
                          onJoinRally(rally.id, activeSquad.id);
                        }}
                        className="tactics-btn-gold rounded-[2px] px-3.5 py-1.5 text-xs font-bold disabled:opacity-40"
                      >
                        집결 합류
                      </button>
                    ) : (
                      <span className="rounded-[2px] border border-[#4A5B6E] bg-[#1A222C] px-2.5 py-1.5 text-[11px] text-[#9EB0C4]">
                        타 연맹 작전
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
