"use client";

import { useState } from "react";
import { Clock, Flag, LogOut, MapPin, PlusCircle, Shield, Swords, Trophy, Users, X } from "lucide-react";
import { useSharedNowMs } from "../hooks/useSharedClock";
import type {
  AllianceEntity,
  AllianceRallyEntity,
  AllianceTechKey,
  CityEntity,
  DiplomacyStance,
  PlayerEntity,
  SquadEntity,
} from "@/domain/entities/game-models";
import {
  ALLIANCE_STRATAGEMS,
  ALLIANCE_STRATAGEM_CONTRIBUTION_COST,
  getStratagemSharedCooldownSec,
  type ActiveStratagemEffect,
  type AllianceStratagemId,
} from "@/domain/services/operations-and-events-policy";
import {
  getSeasonRoleSpec,
  type SeasonLoungeSelection,
  type SeasonRoleId,
} from "@/domain/services/season-macro-policy";
import { calculateMarchDurationSeconds } from "@/domain/services/territory-policy";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import { soundEngine } from "../assets/sound-engine";
import { AiWarlordDiplomacyPanel } from "./AiWarlordDiplomacyPanel";
import { AllianceBenefitsPanel } from "./AllianceBenefitsPanel";
import { AllianceCityBuildingsPanel, type AllianceLoopCallbacks } from "./AllianceCityBuildingsPanel";
import { AllianceGovernanceAndNationPanel } from "./AllianceGovernanceAndNationPanel";
import { S1CoreSystemsPanel } from "./S1CoreSystemsPanel";
import { BasicGuideCompletePanel } from "./BasicGuideCompletePanel";
import type { AllianceCityBuildingId } from "@/domain/services/cheongyeol-alliance-buildings";
import { AllianceDiplomacyPanel } from "./AllianceDiplomacyPanel";
import { AllianceTechPanel } from "./AllianceTechPanel";

interface AllianceModalProps {
  readonly player: PlayerEntity;
  readonly alliances: ReadonlyArray<AllianceEntity>;
  readonly activeRallies?: ReadonlyArray<AllianceRallyEntity>;
  readonly mySquads?: ReadonlyArray<SquadEntity>;
  readonly cities?: ReadonlyArray<CityEntity>;
  readonly loungeSelection?: SeasonLoungeSelection | null;
  readonly loopBuiltRoadCount?: number;
  readonly loopConvoyCompleted?: boolean;
  readonly speedMultiplier?: number;
  readonly allianceContributionPoints?: number;
  readonly stratagemLastUsedAtMs?: number | null;
  readonly activeStratagems?: ReadonlyArray<ActiveStratagemEffect>;
  readonly onUseStratagem?: (
    stratagemId: AllianceStratagemId,
    targetKey: string,
    targetLabel: string
  ) => void;
  readonly isPending: boolean;
  readonly onCreate: (params: { name: string; tag: string; bannerColor: string }) => void;
  readonly onJoin: (allianceId: string) => void;
  readonly onLeave: () => void;
  readonly onCreateRally?: (input: {
    squadId: string;
    targetQ: number;
    targetR: number;
    targetName: string;
    targetCityId?: string | null;
  }) => void;
  readonly onJoinRally?: (rallyId: string, squadId: string) => void;
  readonly onFocusCoord?: (q: number, r: number) => void;
  readonly onDonateTech?: (params: {
    techKey: AllianceTechKey;
    resourceType: "FOOD" | "WOOD" | "IRON" | "STONE";
    amount: number;
  }) => void;
  readonly onUpdateNotice?: (notice: string) => void;
  readonly onSetDiplomacy?: (targetAllianceId: string, stance: DiplomacyStance) => void;
  readonly onClaimDailyStipend?: () => void;
  readonly onClaimCityReward?: (cityId: string) => void;
  readonly onConstructCityBuilding?: (cityId: string, buildingId: AllianceCityBuildingId) => void;
  readonly allianceLoopActions?: AllianceLoopCallbacks;
  readonly onClose: () => void;
}

interface AllianceMemberRow {
  readonly id: string;
  readonly nickname: string;
  readonly roleId: SeasonRoleId;
  readonly isMe: boolean;
  readonly combatScore: number;
  readonly engineerRoadScore: number;
  readonly logisticsConvoyScore: number;
}

const BANNER_COLORS = ["#2E8B75", "#D97706", "#3B82F6", "#DC2626", "#7C3AED", "#EC4899"];

export function AllianceModal({
  player,
  alliances,
  activeRallies = [],
  mySquads = [],
  cities = [],
  loungeSelection = null,
  loopBuiltRoadCount = 0,
  loopConvoyCompleted = false,
  speedMultiplier = 1,
  allianceContributionPoints = 600,
  stratagemLastUsedAtMs = null,
  activeStratagems = [],
  onUseStratagem,
  isPending,
  onCreate,
  onJoin,
  onLeave,
  onCreateRally,
  onJoinRally,
  onFocusCoord,
  onDonateTech,
  onUpdateNotice,
  onSetDiplomacy,
  onClaimDailyStipend,
  onClaimCityReward,
  onConstructCityBuilding,
  allianceLoopActions,
  onClose,
}: AllianceModalProps) {
  const [name, setName] = useState("");
  const [tag, setTag] = useState("");
  const [color, setColor] = useState(BANNER_COLORS[0] ?? "#2E8B75");
  const [allianceTab, setAllianceTab] = useState<"WAR" | "MEMBERS" | "CITY" | "DIPLOMACY">("WAR");
  const [unjoinedTab, setUnjoinedTab] = useState<"JOIN" | "AI_DIPLOMACY">("JOIN");
  const nowMs = useSharedNowMs(1000);
  const readySquads = mySquads.filter((s) => s.status !== "MARCHING" && s.troopsCount >= 100);
  const [selectedRallySquadId, setSelectedRallySquadId] = useState<string>(readySquads[0]?.id ?? "");

  const activeSquadForRally =
    readySquads.find((s) => s.id === selectedRallySquadId) ?? readySquads[0] ?? null;

  const myAlliance = player.allianceId
    ? alliances.find((a) => a.id === player.allianceId) ?? null
    : null;

  const myRoleId: SeasonRoleId = loungeSelection?.roleId ?? "VANGUARD";
  const allianceMembers: AllianceMemberRow[] = myAlliance
    ? [
        {
          id: player.id,
          nickname: `${player.nickname} (나)`,
          roleId: myRoleId,
          isMe: true,
          combatScore: 680 + (player.meritPoints ?? 0),
          engineerRoadScore: loopBuiltRoadCount * 180 + (myRoleId === "ENGINEER" ? 360 : 120),
          logisticsConvoyScore: (loopConvoyCompleted ? 500 : 180) + (myRoleId === "LOGISTICS" ? 320 : 100),
        },
      ]
    : [];

  const rankedMembers = allianceMembers
    .map((m) => {
      const roleSpec = getSeasonRoleSpec(m.roleId);
      const baseTotal = m.combatScore + m.engineerRoadScore + m.logisticsConvoyScore;
      const weightedScore = Math.round(baseTotal * roleSpec.rankingMultiplier);
      return { ...m, roleSpec, baseTotal, weightedScore };
    })
    .sort((a, b) => b.weightedScore - a.weightedScore);

  const visibleRallies = myAlliance
    ? activeRallies.filter((r) => r.allianceId === myAlliance.id || activeRallies.length <= 2)
    : activeRallies;
  const defaultRallyCity =
    cities.find((c) => c.ownerPlayerId !== player.id && (!myAlliance || c.ownerAllianceId !== myAlliance.id)) ??
    cities[0] ??
    null;
  const [selectedRallyCityId, setSelectedRallyCityId] = useState<string>(defaultRallyCity?.id ?? "");
  const targetRallyCity =
    cities.find((c) => c.id === selectedRallyCityId) ?? defaultRallyCity;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm">
      <div className="slg-frame slg-modal-shell flex flex-col overflow-hidden rounded-[3px] border border-[#BDA06E]/55">
        {/* 《삼국지: 천하결전》 동맹 군영·성채 키비주얼 헤더 */}
        <div className="relative overflow-hidden border-b border-[#BDA06E]/45 px-4 py-3">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-45"
            style={{ backgroundImage: "url('/assets/scenes/alliance-warroom-bg.jpg')" }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0D131C]/90 via-[#0D131C]/70 to-[#0D131C]/88"
          />
          <div className="relative z-10 flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              {myAlliance ? (
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[2px] border border-[#E8CFA0]/75 text-xs font-black text-white shadow-lg"
                  style={{ backgroundColor: myAlliance.bannerColor }}
                >
                  {myAlliance.tag}
                </span>
              ) : (
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[2px] border border-[#DFC186]/60 bg-[#231D14]">
                  <Flag className="h-5 w-5 text-[#F0D395]" />
                </span>
              )}
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-black tracking-wide text-[#FFF7E2]">
                    {myAlliance ? myAlliance.name : "동맹 본부 · 합동 공성"}
                  </h2>
                  {myAlliance && (
                    <span className="rounded-[2px] border border-[#DFC186]/55 bg-[#2A2318]/90 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#F0D395]">
                      연맹원 {myAlliance.memberCount}명 · 공헌 {allianceContributionPoints.toLocaleString()}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] text-[#CBD6E2]">
                  {myAlliance ? (
                    <>
                      누적 기부 실적{" "}
                      <strong className="text-emerald-300">
                        {myAlliance.totalDonatedKrw.toLocaleString()}원
                      </strong>{" "}
                      · 연지(영토) 공유 · 성채 수성 시 [연맹명 + 공성 MVP] 기부 확정
                    </>
                  ) : (
                    "연맹원의 영토를 징검다리(연지)로 공유하고, 성채 수성 시 [연맹명 + 공성 MVP]로 기부 확정!"
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {myAlliance && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={onLeave}
                  className="flex items-center gap-1 rounded-[2px] border border-red-400/50 bg-red-950/75 px-2.5 py-1 text-[11px] font-bold text-red-200 hover:bg-red-900/80"
                >
                  <LogOut className="h-3.5 w-3.5" /> 탈퇴
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="rounded p-1 text-[#DFC186] hover:bg-[#1E2836] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
          {myAlliance?.notice && (
            <p className="relative z-10 mt-2 rounded-[2px] border border-amber-400/40 bg-[#0B1018]/80 px-2.5 py-1 text-[11px] text-amber-100">
              📢 {myAlliance.notice}
            </p>
          )}
        </div>

        {/* 《삼국지: 천하결전》 동맹 세그먼트 탭 바 (가입 시 4탭 / 미가입 시 2탭) */}
        {!myAlliance && (
          <div className="grid grid-cols-2 gap-1 border-b border-[#BDA06E]/35 bg-[#121821] px-3 py-2">
            {([
              { id: "JOIN", label: "연맹 가입 · 창설", badge: alliances.length },
              { id: "AI_DIPLOMACY", label: "AI 군웅 외교 서신", badge: 5 },
            ] as const).map((t) => {
              const active = unjoinedTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setUnjoinedTab(t.id);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-[2px] border py-1.5 text-[11px] font-black transition ${
                    active
                      ? "border-[#F0D395] bg-[#DFC186] text-[#1A1308] shadow-[0_0_12px_rgba(223,193,134,0.28)]"
                      : "border-[#3E4C5C]/70 bg-[#18202B] text-[#C8D4E0] hover:border-[#BDA06E] hover:text-white"
                  }`}
                >
                  <span>{t.label}</span>
                  <span
                    className={`rounded-[2px] px-1 py-px font-mono text-[9.5px] ${
                      active ? "bg-[#1A1308]/15 text-[#1A1308]" : "bg-[#0E141C] text-[#9EB0C4]"
                    }`}
                  >
                    {t.badge}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {myAlliance && (
          <div className="grid grid-cols-4 gap-1 border-b border-[#BDA06E]/35 bg-[#121821] px-3 py-2">
            {([
              { id: "WAR", label: "전황 · 공성", badge: visibleRallies.length },
              { id: "MEMBERS", label: "맹원 · 공헌", badge: rankedMembers.length },
              { id: "CITY", label: "성채 · 기술", badge: 12 },
              { id: "DIPLOMACY", label: "외교 · 목록", badge: alliances.length },
            ] as const).map((t) => {
              const active = allianceTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setAllianceTab(t.id);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-[2px] border py-1.5 text-[11px] font-black transition ${
                    active
                      ? "border-[#F0D395] bg-[#DFC186] text-[#1A1308] shadow-[0_0_12px_rgba(223,193,134,0.28)]"
                      : "border-[#3E4C5C]/70 bg-[#18202B] text-[#C8D4E0] hover:border-[#BDA06E] hover:text-white"
                  }`}
                >
                  <span>{t.label}</span>
                  <span
                    className={`rounded-[2px] px-1 py-px font-mono text-[9.5px] ${
                      active ? "bg-[#1A1308]/15 text-[#1A1308]" : "bg-[#0E141C] text-[#9EB0C4]"
                    }`}
                  >
                    {t.badge}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
          {myAlliance ? (
            <>
            {allianceTab === "CITY" && (
              <div className="space-y-3">
                {/* MOD-11: 실서버 동맹 혜택 (일일 봉록 · 성지 점령 보상) */}
                <AllianceBenefitsPanel
                  allianceCities={cities.filter((c) => c.ownerAllianceId === myAlliance.id)}
                  benefitsState={player.allianceBenefits ?? null}
                  isPending={isPending}
                  onClaimDailyStipend={onClaimDailyStipend}
                  onClaimCityReward={onClaimCityReward}
                />
                {/* MOD-13: 천하결전 공식 동맹 성지 건물 12종(실서버 DB 건설) · 보급 운송 · 숙청 경매 배당 · 원정 48h */}
                <AllianceCityBuildingsPanel
                  allianceCities={cities.filter((c) => c.ownerAllianceId === myAlliance.id)}
                  builtBuildingsByCity={player.allianceCityBuildings ?? null}
                  allianceLoops={player.allianceLoops ?? null}
                  mySquads={mySquads}
                  goldBalance={player.resources.gold}
                  isPending={isPending}
                  onConstructBuilding={onConstructCityBuilding}
                  loopActions={allianceLoopActions}
                />
                {/* MOD-43: 국도 천도(48h)·S1 건국 축제·성주 임명/성지 군단 컨트롤·천호 봉읍·동맹원 직업 지원 3종 */}
                <AllianceGovernanceAndNationPanel
                  player={player}
                  allianceCities={cities.filter((c) => c.ownerAllianceId === myAlliance.id)}
                  nationFounded={Boolean((player.allianceLoops as { nationFounded?: boolean } | null)?.nationFounded)}
                />
                {/* MOD-45 · MOD-46: S1 · 신규 S1 핵심 작전 및 마무리 4대 디테일 */}
                <S1CoreSystemsPanel
                  player={player}
                  isAllianceLeader={myAlliance.leaderPlayerId === player.id}
                />
                {/* MOD-47: 기초 가이드 100% 완결 6대 마무리 작전실 */}
                <BasicGuideCompletePanel player={player} />
                {onDonateTech && onUpdateNotice && (
                  <AllianceTechPanel
                    alliance={myAlliance}
                    isLeader={myAlliance.leaderPlayerId === player.id}
                    isPending={isPending}
                    onDonateTech={onDonateTech}
                    onUpdateNotice={onUpdateNotice}
                  />
                )}
              </div>
            )}

            {/* 동맹 기여 랭킹 */}
            {allianceTab === "MEMBERS" && (
            <div className="space-y-2 rounded-xl border border-emerald-400/35 bg-ink-950/90 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-black text-emerald-300">
                  <Trophy className="h-4 w-4" /> 동맹 랭킹
                </div>
                <span className="rounded border border-emerald-400/40 bg-emerald-950/60 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-200">
                  공병·운송 ×1.5
                </span>
              </div>
              <div className="space-y-1.5">
                {rankedMembers.map((m, idx) => (
                  <div
                    key={m.id}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                      m.isMe
                        ? "border-[#FACC15]/70 bg-amber-950/35 text-[#FFF7E2]"
                        : "border-slate-700/60 bg-slate-900/60 text-slate-200"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-black text-[#F0D395]">#{idx + 1}</span>
                      <span className="font-bold">{m.nickname}</span>
                      <span
                        className={`rounded border px-1.5 py-px text-[9.5px] font-black ${
                          m.roleSpec.f2pBoosted
                            ? "border-emerald-400/60 bg-emerald-950/75 text-emerald-200"
                            : "border-slate-500/60 bg-slate-800 text-slate-200"
                        }`}
                      >
                        {m.roleSpec.name} ×{m.roleSpec.rankingMultiplier.toFixed(1)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 font-mono text-[10.5px]">
                      <span className="text-slate-400">
                        ⚔️{m.combatScore} 🛣️{m.engineerRoadScore} 🪵{m.logisticsConvoyScore}
                      </span>
                      <strong className="text-emerald-300">{m.weightedScore.toLocaleString()}</strong>
                    </div>
                  </div>
                ))}
              </div>
              <details className="text-[10px] text-slate-400">
                <summary className="cursor-pointer font-bold text-emerald-300/80">우대 규칙</summary>
                <p className="mt-1">
                  (전투+도로+운송)×역할 배율(공병·운송 ×1.5 / 수비 ×1.2 / 주력 ×1.0, 상한 ×1.5, 구독 중복 없음).
                </p>
              </details>
            </div>
            )}

            {/* 동맹 집결 + 동맹계책 4종 (전황 · 공성 탭) */}
            {allianceTab === "WAR" && (
            <>
            <div className="space-y-2 rounded-xl border border-amber-400/40 bg-ink-950/90 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-black text-[#F0D395]">
                  <Swords className="h-4 w-4 text-amber-300" /> 집결 ({visibleRallies.length})
                </div>
                {onCreateRally && activeSquadForRally && (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      soundEngine.playRallyHorn();
                      onCreateRally({
                        squadId: activeSquadForRally.id,
                        targetQ: targetRallyCity?.centerQ ?? 20,
                        targetR: targetRallyCity?.centerR ?? 20,
                        targetName: targetRallyCity?.name ?? "낙양",
                        targetCityId: targetRallyCity?.id ?? null,
                      });
                    }}
                    className="tactics-btn-gold rounded px-2.5 py-1 text-[10.5px] font-black disabled:opacity-45"
                  >
                    + {targetRallyCity ? `${targetRallyCity.name} 소집` : "소집"}
                  </button>
                )}
              </div>

              {readySquads.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="text-slate-300">부대</span>
                  <select
                    value={activeSquadForRally?.id ?? ""}
                    onChange={(e) => setSelectedRallySquadId(e.target.value)}
                    className="rounded border border-slate-600 bg-slate-900 px-2 py-1 text-xs text-white"
                  >
                    {readySquads.map((sq) => (
                      <option key={sq.id} value={sq.id}>
                        {sq.name} ({sq.troopsCount.toLocaleString()})
                      </option>
                    ))}
                  </select>
                  {cities.length > 0 && (
                    <>
                      <span className="text-slate-300">목표</span>
                      <select
                        value={targetRallyCity?.id ?? ""}
                        onChange={(e) => setSelectedRallyCityId(e.target.value)}
                        className="rounded border border-slate-600 bg-slate-900 px-2 py-1 text-xs text-white"
                      >
                        {cities.map((c) => {
                          const dist = Math.abs(c.centerQ - player.homeQ) + Math.abs(c.centerR - player.homeR);
                          return (
                            <option key={c.id} value={c.id}>
                              {c.name} ({dist}칸)
                            </option>
                          );
                        })}
                      </select>
                    </>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-amber-300">대기 부대 없음</p>
              )}

              {visibleRallies.length === 0 ? (
                <p className="rounded border border-slate-700/60 bg-slate-900/50 p-2 text-center text-[11px] text-slate-400">
                  진행 중인 집결 없음
                </p>
              ) : (
                <div className="space-y-2">
                  {visibleRallies.map((rally) => {
                    const remSec = Math.max(
                      0,
                      Math.ceil((new Date(rally.launchesAt).getTime() - nowMs) / 1000)
                    );
                    const isExpired = remSec <= 0 || rally.status !== "GATHERING";
                    const mm = Math.floor(remSec / 60);
                    const ss = remSec % 60;
                    const alreadyJoined = rally.memberPlayerIds.includes(player.id);

                    const originQ =
                      activeSquadForRally?.status === "GARRISONED"
                        ? activeSquadForRally.currentQ
                        : player.homeQ;
                    const originR =
                      activeSquadForRally?.status === "GARRISONED"
                        ? activeSquadForRally.currentR
                        : player.homeR;
                    const distTiles = Math.max(
                      1,
                      new HexCoord(originQ, originR).distanceTo(
                        new HexCoord(rally.targetQ, rally.targetR)
                      )
                    );
                    const estMarchSec = activeSquadForRally
                      ? Math.max(
                          3,
                          calculateMarchDurationSeconds(
                            new HexCoord(originQ, originR),
                            new HexCoord(rally.targetQ, rally.targetR),
                            activeSquadForRally.troopType,
                            Math.max(1, speedMultiplier)
                          )
                        )
                      : 0;
                    const cannotArriveBeforeLaunch = !isExpired && estMarchSec > remSec;

                    return (
                      <div
                        key={rally.id}
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                          isExpired
                            ? "border-slate-700 bg-slate-900/60 opacity-75"
                            : "border-amber-400/35 bg-amber-950/20"
                        }`}
                      >
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded px-1.5 py-px text-[9.5px] font-black ${
                                isExpired
                                  ? "bg-slate-700 text-slate-300"
                                  : "bg-amber-400 text-ink-950"
                              }`}
                            >
                              {isExpired ? "만료" : `[${rally.allianceTag}]`}
                            </span>
                            <strong className="text-white">{rally.targetName}</strong>
                            <button
                              type="button"
                              onClick={() => {
                                soundEngine.playClick();
                                onFocusCoord?.(rally.targetQ, rally.targetR);
                                onClose();
                              }}
                              className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-px font-mono text-[10.5px] font-black text-[#FEF08A] hover:bg-amber-400/30"
                            >
                              <MapPin className="h-3 w-3" />({rally.targetQ},{rally.targetR})
                            </button>
                          </div>
                          <p className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] text-slate-300">
                            <span className="inline-flex items-center gap-1 text-amber-200">
                              <Clock className="h-3 w-3" /> {isExpired ? "만료" : `${mm}:${String(ss).padStart(2, "0")}`}
                            </span>
                            <span>{rally.memberCount}부대 · {rally.totalTroops.toLocaleString()}</span>
                            {!isExpired && activeSquadForRally && (
                              <span className="text-sky-200">{distTiles}칸·{estMarchSec}초</span>
                            )}
                          </p>
                          {cannotArriveBeforeLaunch && (
                            <p className="font-mono text-[10px] font-bold text-rose-300">
                              ⚠️ 지연 합류 ({estMarchSec}초 &gt; {remSec}초)
                            </p>
                          )}
                        </div>
                        {onJoinRally && (
                          <button
                            type="button"
                            disabled={isPending || isExpired || !activeSquadForRally}
                            onClick={() => {
                              if (!activeSquadForRally || isExpired) return;
                              soundEngine.playRallyHorn();
                              onJoinRally(rally.id, activeSquadForRally.id);
                              onFocusCoord?.(rally.targetQ, rally.targetR);
                              onClose();
                            }}
                            className="tactics-btn-gold rounded px-3 py-1.5 text-[11px] font-black disabled:opacity-45"
                          >
                            {isExpired ? "만료" : alreadyJoined ? "추가" : "참가"}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 동맹계책 4종 */}
            {onUseStratagem && (() => {
              const cdSec = getStratagemSharedCooldownSec(stratagemLastUsedAtMs, nowMs);
              const cdMin = Math.floor(cdSec / 60);
              const cdRemS = cdSec % 60;
              const liveEffects = activeStratagems.filter((e) => e.expiresAtMs > nowMs);
              return (
                <div className="space-y-2 rounded-xl border border-purple-400/40 bg-ink-950/90 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-black text-purple-200">
                      <Shield className="h-4 w-4 text-purple-300" /> 동맹계책 (-{ALLIANCE_STRATAGEM_CONTRIBUTION_COST})
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10.5px]">
                      <span className="rounded border border-emerald-400/45 bg-emerald-950/55 px-2 py-0.5 font-bold text-emerald-200">
                        기여 {allianceContributionPoints.toLocaleString()}
                      </span>
                      <span
                        className={`rounded border px-2 py-0.5 font-bold ${
                          cdSec > 0
                            ? "border-amber-400/45 bg-amber-950/55 text-amber-200"
                            : allianceContributionPoints < ALLIANCE_STRATAGEM_CONTRIBUTION_COST
                              ? "border-rose-400/45 bg-rose-950/55 text-rose-200"
                              : "border-purple-400/45 bg-purple-950/55 text-purple-200"
                        }`}
                      >
                        {cdSec > 0
                          ? `⏱ ${cdMin}:${String(cdRemS).padStart(2, "0")}`
                          : allianceContributionPoints < ALLIANCE_STRATAGEM_CONTRIBUTION_COST
                            ? "기여 부족"
                            : "가능"}
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {ALLIANCE_STRATAGEMS.map((st) => {
                      const targetKey =
                        st.targetKind === "SIEGE_CITY"
                          ? `city:${targetRallyCity?.id ?? "luoyang"}`
                          : st.targetKind === "ENEMY_MARCH"
                            ? "enemy:frontline"
                            : st.targetKind === "ALLY_MARCH"
                              ? `ally:${myAlliance.id}`
                              : `defense:${player.id}`;
                      const targetLabel =
                        st.targetKind === "SIEGE_CITY"
                          ? targetRallyCity?.name ?? "낙양"
                          : st.targetKind === "ENEMY_MARCH"
                            ? "적 행군"
                            : st.targetKind === "ALLY_MARCH"
                              ? "아군 행군"
                              : "방어선";
                      const activeOnTarget = liveEffects.find(
                        (e) => e.stratagemId === st.id && e.targetKey === targetKey
                      );
                      const activeRem = activeOnTarget
                        ? Math.max(0, Math.ceil((activeOnTarget.expiresAtMs - nowMs) / 1000))
                        : 0;
                      const blocked =
                        cdSec > 0 ||
                        allianceContributionPoints < st.contributionCost ||
                        Boolean(activeOnTarget);

                      return (
                        <div
                          key={st.id}
                          className="flex flex-col justify-between rounded-lg border border-slate-700/70 bg-slate-900/75 p-2.5 text-[11px]"
                        >
                          <div>
                            <div className="flex items-center justify-between">
                              <strong className="text-[#FFF7E2]">{st.name}</strong>
                              <span className="font-mono text-[10px] text-amber-300">
                                -{st.contributionCost} · {Math.round(st.durationSec / 60)}분
                              </span>
                            </div>
                            <p className="mt-0.5 text-[10.5px] text-sky-200">{st.effectSummary}</p>
                          </div>
                          <button
                            type="button"
                            disabled={blocked}
                            onClick={() => onUseStratagem(st.id, targetKey, targetLabel)}
                            className="tactics-btn-gold mt-2 w-full rounded py-1 text-[10.5px] font-black disabled:opacity-40"
                          >
                            {activeOnTarget
                              ? `${activeRem}초`
                              : cdSec > 0
                                ? `${cdMin}:${String(cdRemS).padStart(2, "0")}`
                                : "발동"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <details className="text-[10px] text-slate-400">
                    <summary className="cursor-pointer font-bold text-purple-300">계책 규칙</summary>
                    <p className="mt-1">전력 +0%(공정 상한), 공유 쿨다운 30분, 중복 적용·1틱 마무리·기부 확정 불가. 기여도는 헌납(+120~150)·점령/집결(+40~50)로 획득.</p>
                  </details>
                </div>
              );
            })()}
            </>
            )}
            {allianceTab === "DIPLOMACY" && onSetDiplomacy && (
              <AllianceDiplomacyPanel
                myAlliance={myAlliance}
                otherAlliances={alliances.filter((a) => a.id !== myAlliance.id)}
                isLeader={myAlliance.leaderPlayerId === player.id}
                isPending={isPending}
                onSetDiplomacy={onSetDiplomacy}
              />
            )}
            </>
          ) : unjoinedTab === "JOIN" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (name.trim().length >= 2 && tag.trim().length >= 1) {
                  onCreate({ name: name.trim(), tag: tag.trim(), bannerColor: color });
                }
              }}
              className="space-y-3 rounded-xl border border-bronze-500/35 bg-ink-950 p-3.5"
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-imperial-gold">
                <PlusCircle className="h-4 w-4" />
                새 연맹 창설
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={16}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="연맹명 (예: 도원결의)"
                  className="rounded-lg border border-bronze-500/35 bg-ink-900 px-3 py-2 text-xs text-white sm:col-span-2"
                />
                <input
                  type="text"
                  required
                  minLength={1}
                  maxLength={4}
                  value={tag}
                  onChange={(e) => setTag(e.target.value)}
                  placeholder="약칭 (예: 촉한)"
                  className="rounded-lg border border-bronze-500/35 bg-ink-900 px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-bronze-300">깃발 색상:</span>
                  {BANNER_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      className={`h-5 w-5 rounded-full border-2 ${
                        color === c ? "border-white scale-110" : "border-transparent"
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded-lg bg-imperial-gold px-4 py-1.5 text-xs font-bold text-ink-950 hover:bg-amber-300 disabled:opacity-50"
                >
                  창설
                </button>
              </div>
            </form>
          ) : null}

          {((!myAlliance && unjoinedTab === "AI_DIPLOMACY") || (myAlliance && allianceTab === "DIPLOMACY")) && (
            <AiWarlordDiplomacyPanel
              myFactionId={player?.loungeFaction ?? null}
            />
          )}

          {((!myAlliance && unjoinedTab === "JOIN") || (myAlliance && allianceTab === "DIPLOMACY")) && (
          <>
          {/* 시즌 전체 연맹 목록 */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-bronze-300">
              <Shield className="h-3.5 w-3.5 text-imperial-gold" />
              시즌 활성 연맹 ({alliances.length})
            </div>
            {alliances.length === 0 ? (
              <p className="rounded-xl border border-bronze-500/20 bg-ink-950 p-4 text-center text-xs text-stone-400">
                아직 창설된 연맹이 없습니다. 첫 번째 연맹의 맹주가 되어 중원을 제패해 보세요!
              </p>
            ) : (
              alliances.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between rounded-xl border border-bronze-500/25 bg-ink-950/90 p-3"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="flex h-8 w-8 items-center justify-center rounded-md text-[11px] font-black text-white"
                      style={{ backgroundColor: a.bannerColor }}
                    >
                      {a.tag}
                    </span>
                    <div>
                      <p className="text-sm font-bold text-white">{a.name}</p>
                      <p className="flex items-center gap-2 text-[11px] text-bronze-300">
                        <span className="flex items-center gap-1">
                          <Users className="h-3 w-3" /> {a.memberCount}명
                        </span>
                        <span className="flex items-center gap-1 text-emerald-300">
                          <Trophy className="h-3 w-3" /> 누적 기부 {a.totalDonatedKrw.toLocaleString()}원
                        </span>
                      </p>
                    </div>
                  </div>
                  {!myAlliance && (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => onJoin(a.id)}
                      className="rounded-lg border border-imperial-gold/50 bg-imperial-gold/15 px-3 py-1.5 text-xs font-bold text-imperial-gold hover:bg-imperial-gold/30 disabled:opacity-50"
                    >
                      가입
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
          </>
          )}
        </div>
      </div>
    </div>
  );
}
