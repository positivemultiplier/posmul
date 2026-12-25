"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, Crown, Sparkles, X } from "lucide-react";
import { useSharedNowMs } from "../hooks/useSharedClock";
import type {
  AllianceEntity,
  AllianceRallyEntity,
  CityEntity,
  HexTileEntity,
  PlayerEntity,
  SquadEntity,
  WorldBossEntity,
} from "@/domain/entities/game-models";
import { evaluateChronicles } from "@/domain/services/chronicle-and-boss";
import { soundEngine } from "../assets/sound-engine";
import { S1HegemonyAndSiegeBoard } from "./S1HegemonyAndSiegeBoard";
import { S1MetaAndPioneeringPanel } from "./S1MetaAndPioneeringPanel";
import {
  AllianceRallyPanel,
  WorldBossPanel,
  type CreateRallyInput,
} from "./WorldBossAndRallyPanels";

export type { CreateRallyInput };
export type ChronicleModalTab = "CHRONICLE" | "BOSS" | "RALLY";

interface ChronicleAndBossModalProps {
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly alliances: ReadonlyArray<AllianceEntity>;
  readonly bosses: ReadonlyArray<WorldBossEntity>;
  readonly rallies: ReadonlyArray<AllianceRallyEntity>;
  readonly serverNowIso?: string;
  readonly myPlayer: PlayerEntity | null;
  readonly mySquads: ReadonlyArray<SquadEntity>;
  readonly defaultTab?: ChronicleModalTab;
  readonly isPending: boolean;
  readonly onClaimChronicle: (chapterId: string) => void;
  readonly onAttackBoss: (bossId: string, squadId: string) => void;
  readonly onCreateRally: (input: CreateRallyInput) => void;
  readonly onJoinRally: (rallyId: string, squadId: string) => void;
  readonly onFocusCoord: (q: number, r: number) => void;
  readonly onClose: () => void;
}

/** 천하대세 5챕터 · 중원 보스 토벌 · 연맹 공성/보스 집결 통합 모달 */
export function ChronicleAndBossModal({
  tiles,
  cities,
  alliances,
  bosses,
  rallies,
  serverNowIso,
  myPlayer,
  mySquads,
  defaultTab = "CHRONICLE",
  isPending,
  onClaimChronicle,
  onAttackBoss,
  onCreateRally,
  onJoinRally,
  onFocusCoord,
  onClose,
}: ChronicleAndBossModalProps) {
  const [tab, setTab] = useState<ChronicleModalTab>(defaultTab);
  // #16: 서버 시각(serverNowIso) 기준 시계 오프셋 보정 → 동맹원 모두 동일한 집결 카운트다운 표시!
  const [clockOffsetMs] = useState<number>(() =>
    serverNowIso ? Date.parse(serverNowIso) - Date.now() : 0
  );
  const rawNowMs = useSharedNowMs(1000);
  const nowMs = rawNowMs + clockOffsetMs;

  const idleSquads = useMemo(
    () => mySquads.filter((s) => s.status === "IDLE" && s.commanderPgId && s.troopsCount >= 100),
    [mySquads]
  );
  const [selectedSquadId, setSelectedSquadId] = useState<string>(idleSquads[0]?.id ?? "");
  const activeSquad = idleSquads.find((s) => s.id === selectedSquadId) ?? idleSquads[0] ?? null;

  const chapters = useMemo(
    () =>
      evaluateChronicles({
        tiles,
        cities,
        alliances,
        bosses,
        claimedChronicles: myPlayer?.claimedChronicles ?? [],
      }),
    [tiles, cities, alliances, bosses, myPlayer?.claimedChronicles]
  );

  const claimableCount = chapters.filter((c) => c.canClaim).length;
  const aliveBossCount = bosses.filter((b) => b.status === "ALIVE").length;
  const gatheringRallies = useMemo(
    () => rallies.filter((r) => r.status === "GATHERING" || r.status === "LAUNCHED"),
    [rallies]
  );

  const jumpToCoord = (q: number, r: number) => {
    onFocusCoord(q, r);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-2.5 backdrop-blur-sm">
      <div className="slg-frame slg-modal-shell flex flex-col overflow-hidden rounded-[3px] border border-[#BDA06E]/55">
        {/* 상단 헤더 + 3탭 */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#BDA06E]/35 bg-[#18202A]/95 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <Crown className="h-4 w-4 text-[#DFC186]" />
              <h2 className="text-sm font-bold text-[#EFE7D6]">천하대세 · 중원 보스 · 연맹 집결</h2>
            </div>
            <div className="flex border border-[#4A5B6E]/65 bg-[#141A22] text-xs">
              {(
                [
                  { id: "CHRONICLE", label: "천하대세", badge: claimableCount },
                  { id: "BOSS", label: "중원 보스", badge: aliveBossCount },
                  { id: "RALLY", label: "연맹 집결", badge: gatheringRallies.length },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setTab(t.id);
                  }}
                  className={`flex items-center gap-1 px-3 py-1 font-bold transition ${
                    tab === t.id
                      ? "tactics-btn-gold !text-[#1A1308]"
                      : "bg-[#141A22] !text-[#DCE6F0] hover:bg-[#222C38] hover:!text-white"
                  }`}
                >
                  <span>{t.label}</span>
                  {t.badge > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-px font-mono text-[9px] font-black ${
                        tab === t.id ? "bg-[#1F1910]/20 text-[#1F1910]" : "bg-[#A3362C] text-white"
                      }`}
                    >
                      {t.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#C4A874] hover:bg-[#2B3746] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {tab === "CHRONICLE" && (
            <div className="space-y-2.5">
              <S1HegemonyAndSiegeBoard />
              <S1MetaAndPioneeringPanel />
              <p className="text-xs text-[#AEB9C6]">
                서버 전체 군주들의 합동 업적으로 시대 연대기가 개방됩니다. 달성된 챕터의 패업 보상을 수령하세요.
              </p>
              {chapters.map((ch) => {
                const pct = Math.min(100, Math.round((ch.current / Math.max(1, ch.target)) * 100));
                return (
                  <div
                    key={ch.spec.id}
                    className={`rounded-[2px] border p-3 transition ${
                      ch.canClaim
                        ? "border-[#E8CFA0] bg-gradient-to-r from-[#2A2417] via-[#1E2631] to-[#171F29]"
                        : ch.claimed
                          ? "border-emerald-500/35 bg-[#15201E]/75"
                          : "border-[#435263]/65 bg-[#151C24]"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-[2px] border border-[#DFC186]/55 bg-[#2B251A] px-2 py-0.5 text-[10px] font-bold text-[#F0D395]">
                            {ch.spec.eraLabel}
                          </span>
                          <span className="text-xs font-bold text-[#FFF7E2]">{ch.spec.goalDesc}</span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                          {ch.spec.rewardGold > 0 && (
                            <span className="rounded-[2px] border border-[#BDA06E]/45 bg-[#1D242E] px-1.5 py-0.5 font-mono text-[#F0D395]">
                              금화 +{ch.spec.rewardGold.toLocaleString()}
                            </span>
                          )}
                          {ch.spec.rewardTacticPoints > 0 && (
                            <span className="rounded-[2px] border border-sky-400/40 bg-sky-950/45 px-1.5 py-0.5 font-mono text-sky-200">
                              전법점 +{ch.spec.rewardTacticPoints.toLocaleString()}
                            </span>
                          )}
                          {ch.spec.rewardTroops > 0 && (
                            <span className="rounded-[2px] border border-emerald-400/40 bg-emerald-950/45 px-1.5 py-0.5 font-mono text-emerald-200">
                              예비병 +{ch.spec.rewardTroops.toLocaleString()}
                            </span>
                          )}
                        </div>
                      </div>

                      {ch.claimed ? (
                        <span className="flex items-center gap-1 rounded-[2px] border border-emerald-400/45 bg-emerald-950/55 px-3 py-1.5 text-xs font-bold text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          수령 완료
                        </span>
                      ) : ch.canClaim && myPlayer ? (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => {
                            soundEngine.playClick();
                            onClaimChronicle(ch.spec.id);
                          }}
                          className="tactics-btn-gold flex items-center gap-1 rounded-[2px] px-4 py-1.5 text-xs font-bold disabled:opacity-45"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          보상 수령
                        </button>
                      ) : (
                        <span className="rounded-[2px] border border-[#4A5B6E] bg-[#1A222C] px-3 py-1.5 font-mono text-[11px] font-semibold text-[#9EB0C4]">
                          진행 중 ({pct}%)
                        </span>
                      )}
                    </div>

                    <div className="mt-2.5 flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-[1px] bg-[#0F141B]">
                        <div
                          className={`h-full transition-all ${
                            ch.completed
                              ? "bg-gradient-to-r from-[#B8924C] to-[#F0D395]"
                              : "bg-gradient-to-r from-[#3B5978] to-[#6A9AC4]"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="shrink-0 font-mono text-[10px] text-[#C8D4E0]">
                        {ch.progressText}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === "BOSS" && (
            <WorldBossPanel
              bosses={bosses}
              myPlayer={myPlayer}
              idleSquads={idleSquads}
              activeSquad={activeSquad}
              nowMs={nowMs}
              isPending={isPending}
              onSelectSquad={setSelectedSquadId}
              onAttackBoss={onAttackBoss}
              onCreateRally={onCreateRally}
              onJumpToCoord={jumpToCoord}
            />
          )}

          {tab === "RALLY" && (
            <AllianceRallyPanel
              rallies={gatheringRallies}
              myPlayer={myPlayer}
              idleSquads={idleSquads}
              activeSquad={activeSquad}
              nowMs={nowMs}
              isPending={isPending}
              onSelectSquad={setSelectedSquadId}
              onJoinRally={onJoinRally}
              onJumpToCoord={jumpToCoord}
            />
          )}
        </div>
      </div>
    </div>
  );
}
