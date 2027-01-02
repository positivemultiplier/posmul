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
  const [chronicleSubTab, setChronicleSubTab] = useState<"CHAPTERS" | "SIEGE_RULES" | "META">("CHAPTERS");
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
  const completedChapterCount = chapters.filter((c) => c.completed).length;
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
        {/* 《삼국지: 천하결전》 낙양 황성 패업 키비주얼 헤더 + 5챕터 진행 스테퍼 */}
        <div className="relative overflow-hidden border-b border-[#BDA06E]/45 px-4 py-3">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-45"
            style={{ backgroundImage: "url('/assets/scenes/chronicle-luoyang-bg.jpg')" }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0C121B]/90 via-[#0C121B]/70 to-[#0C121B]/90"
          />
          <div className="relative z-10 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-1.5">
                  <Crown className="h-4 w-4 text-[#F0D395]" />
                  <h2 className="text-sm font-black tracking-wide text-[#FFF7E2]">
                    천하대세 · 패업 연대기
                  </h2>
                </div>
                <span className="rounded-[2px] border border-[#DFC186]/55 bg-[#2A2318]/90 px-2 py-0.5 font-mono text-[10px] font-bold text-[#F0D395]">
                  패업 달성 {completedChapterCount}/{chapters.length}장
                </span>
                {claimableCount > 0 && (
                  <span className="animate-pulse rounded-[2px] border border-emerald-400/70 bg-emerald-950/80 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                    🎁 수령 가능 {claimableCount}건
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <div className="flex border border-[#4A5B6E]/70 bg-[#121821]/90 text-xs">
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
                          : "bg-transparent !text-[#DCE6F0] hover:bg-[#222C38] hover:!text-white"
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
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded p-1 text-[#DFC186] hover:bg-[#2B3746] hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* 패업 챕터 수평 타임라인 스테퍼 */}
            {tab === "CHRONICLE" && chapters.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {chapters.map((ch, idx) => (
                  <div
                    key={ch.spec.id}
                    className={`flex shrink-0 items-center gap-1.5 rounded-[2px] border px-2 py-1 text-[10px] font-bold ${
                      ch.canClaim
                        ? "border-[#F0D395] bg-[#3B2E18]/90 text-[#FFF3D1]"
                        : ch.claimed
                          ? "border-emerald-400/55 bg-emerald-950/75 text-emerald-200"
                          : ch.completed
                            ? "border-amber-400/55 bg-amber-950/70 text-amber-200"
                            : "border-[#46566A]/70 bg-[#111720]/85 text-[#9EB0C4]"
                    }`}
                  >
                    <span className="font-mono text-[9.5px] opacity-80">#{idx + 1}</span>
                    <span>{ch.spec.eraLabel}</span>
                    <span className="font-mono text-[9.5px]">
                      {ch.claimed ? "✓" : ch.canClaim ? "🎁" : `${Math.min(100, Math.round((ch.current / Math.max(1, ch.target)) * 100))}%`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
          {tab === "CHRONICLE" && (
            <div className="space-y-2.5">
              {/* 천하대세 내부 3서브탭: 패업 챕터 보상 우선 노출 */}
              <div className="flex flex-wrap items-center gap-1.5">
                {([
                  { id: "CHAPTERS", label: `패업 챕터 보상 (${completedChapterCount}/${chapters.length})` },
                  { id: "SIEGE_RULES", label: "S1 패업 · 공성 규칙" },
                  { id: "META", label: "S1 개척 · 메타 가이드" },
                ] as const).map((sub) => {
                  const active = chronicleSubTab === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setChronicleSubTab(sub.id);
                      }}
                      className={`rounded-[2px] border px-2.5 py-1 text-[11px] font-black transition ${
                        active
                          ? "border-[#F0D395] bg-[#DFC186] text-[#1A1308]"
                          : "border-[#46566A]/70 bg-[#161E28] text-[#C4D0DC] hover:border-[#BDA06E]"
                      }`}
                    >
                      {sub.label}
                    </button>
                  );
                })}
              </div>

              {chronicleSubTab === "SIEGE_RULES" && (
                <S1HegemonyAndSiegeBoard
                  myPlayer={myPlayer}
                  cities={cities}
                  ownedTileCount={
                    myPlayer ? tiles.filter((t) => t.ownerPlayerId === myPlayer.id).length : 0
                  }
                />
              )}
              {chronicleSubTab === "META" && <S1MetaAndPioneeringPanel />}

              {chronicleSubTab === "CHAPTERS" && (
              <div className="space-y-2">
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
