"use client";

import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Crown,
  Flame,
  Flag,
  Gift,
  Package,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  Users,
  X,
} from "lucide-react";
import type {
  AllianceEntity,
  BattleReportEntity,
  BookmarkKind,
  CityEntity,
  HexTileEntity,
  MapBookmark,
  MarchEntity,
  PlayerEntity,
  SquadEntity,
} from "@/domain/entities/game-models";
import {
  aggregateCitySiegeRankings,
  canAttackCity,
  getCityGarrisonStatus,
  getNpcCityProfile,
  getRemainingHoldSeconds,
  resolveCityDonationInfo,
} from "@/domain/services/city-siege-policy";
import {
  estimateEnemyCastleSiegeDamage,
  getSiegeDamageMultiplierForTroopType,
} from "@/domain/services/castle-assault-policy";
import { evaluateNightBattleProtection } from "@/domain/services/cheongyeol-combat-depth";
import {
  getCityBurnStatusFromServerState,
  hydrateCityBurnAndStructuresState,
} from "@/domain/services/cheonha-city-burn-and-structures-policy";
import { getSeasonRoleCombatBonuses } from "@/domain/services/season-macro-policy";
import { getCityFootprintRadius } from "@/domain/services/map-footprint-policy";
import { SIEGE_DAY2_SINK_COSTS } from "@/domain/services/player-loop-config";
import { calculateMarchDurationSeconds } from "@/domain/services/territory-policy";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import { MUSE_SQUARE_ASSETS } from "../assets/muse-square-assets";
import { soundEngine } from "../assets/sound-engine";
import type { WorldSiegeCampState } from "@/domain/services/npc-city-siege-camp.service";
import type { CreateRallyInput } from "./ChronicleAndBossModal";
import { TileBookmarkButton } from "./TileScoutAndBookmarkBar";

interface NpcCityInspectorOverlayProps {
  readonly tile: HexTileEntity;
  readonly city: CityEntity;
  readonly activeMarches?: ReadonlyArray<MarchEntity>;
  readonly isAdjacentToCity?: boolean;
  readonly roadStepCount?: number;
  readonly ownerPlayer: PlayerEntity | null;
  readonly ownerAlliance: AllianceEntity | null;
  readonly allPlayers: ReadonlyArray<PlayerEntity>;
  readonly battleReports: ReadonlyArray<BattleReportEntity>;
  readonly myPlayer: PlayerEntity | null;
  readonly mySquads: ReadonlyArray<SquadEntity>;
  readonly isPending: boolean;
  readonly citySiegeCamps?: ReadonlyArray<WorldSiegeCampState>;
  readonly onFocusSiegeCamp?: (q: number, r: number) => void;
  readonly onOpenCityDispatchDock?: (mode: "SIEGE" | "MARCH") => void;
  readonly onDispatchMarch: (squadId: string, q: number, r: number, autoReturn?: boolean) => void;
  readonly onCreateRally?: (input: CreateRallyInput) => void;
  readonly onContributeCityConvoy?: (cityId: string) => void;
  readonly onCraftSiegeRam?: () => void;
  readonly onFieldSupply?: (squadId: string) => void;
  readonly onOpenRecruit: () => void;
  readonly onOpenEntrust: () => void;
  readonly onOpenRallyModal: () => void;
  readonly onOpenCityRelocation?: () => void;
  readonly onDeclareCityBurn?: (cityId: string, cityName: string) => void;
  readonly onCompleteCityBurn?: (cityId: string, cityName: string) => void;
  readonly onOpenCityBattleReport?: (reportId: string) => void;
  readonly onToggleBookmark?: (
    current: ReadonlyArray<MapBookmark>,
    target: { q: number; r: number; label: string; kind: BookmarkKind }
  ) => void;
  readonly onClose: () => void;
}

function formatMan(val: number): string {
  if (val >= 10_000) return `${Math.round(val / 10_000).toLocaleString()}만`;
  return val.toLocaleString();
}

/**
 * 정통 삼국지 SLG NPC 성채 전용 3단 전술 오버레이 (유양 Lv.13 레퍼런스 반영)
 * - 좌측: 성 등급·점령 동맹·6대 지표(동맹/주민 자원·주민·동원·보급·패업점수)·고유 특성·기부 성채 보너스
 * - 중앙 하단: 접이식 [첫 점령 정보] (적군 처치 랭킹 TOP3 + 공성 랭킹 TOP3) & 출진 부대 선택
 * - 우측: 5대 성 전용 세로 명령 스택 [행군 · 동원 · 징병 · 보급품 생산 · 위탁]
 */
export function NpcCityInspectorOverlay({
  tile,
  city,
  activeMarches = [],
  isAdjacentToCity = false,
  roadStepCount = 0,
  ownerPlayer,
  ownerAlliance,
  allPlayers,
  battleReports,
  myPlayer,
  mySquads,
  isPending,
  onDeclareCityBurn,
  onCompleteCityBurn,
  citySiegeCamps = [],
  onFocusSiegeCamp,
  onOpenCityDispatchDock,
  onDispatchMarch,
  onCreateRally,
  onContributeCityConvoy,
  onCraftSiegeRam,
  onFieldSupply,
  onOpenRecruit,
  onOpenEntrust,
  onOpenRallyModal,
  onOpenCityRelocation,
  onOpenCityBattleReport,
  onToggleBookmark,
  onClose,
}: NpcCityInspectorOverlayProps) {
  const [firstCaptureOpen, setFirstCaptureOpen] = useState(true);
  const dispatchableSquads = mySquads.filter(
    (s) => (s.status === "IDLE" || s.status === "GARRISONED") && s.commanderPgId && s.troopsCount >= 100
  );
  const activeSquad = dispatchableSquads[0] ?? null;

  const profile = useMemo(() => getNpcCityProfile(city), [city]);
  const garrisonStatus = useMemo(
    () => getCityGarrisonStatus({ city, centerTile: tile, activeMarches }),
    [city, tile, activeMarches]
  );
  const footprintSide = getCityFootprintRadius(city.tier) >= 2 ? 5 : 3;
  const footprintTiles = footprintSide * footprintSide;
  const playersById = useMemo(() => new Map(allPlayers.map((p) => [p.id, p])), [allPlayers]);
  const rankings = useMemo(
    () => aggregateCitySiegeRankings({ cityId: city.id, reports: battleReports, playersById }),
    [city.id, battleReports, playersById]
  );
  const latestCityReport = useMemo(
    () =>
      battleReports.find(
        (r) => r.cityId === city.id || (r.targetQ === city.centerQ && r.targetR === city.centerR)
      ) ?? null,
    [battleReports, city.id, city.centerQ, city.centerR]
  );

  const attackCheck = canAttackCity(city);
  const holdRemain = getRemainingHoldSeconds(city);
  const isOwnerMine = Boolean(
    myPlayer &&
      (city.ownerPlayerId === myPlayer.id ||
        (myPlayer.allianceId && city.ownerAllianceId === myPlayer.allianceId))
  );

  const residentCount = ownerAlliance ? Math.min(profile.maxResidents, Math.max(1, ownerAlliance.memberCount)) : ownerPlayer ? 1 : 0;
  const durabilityPct = city.maxDurability > 0 ? Math.round((city.currentDurability / city.maxDurability) * 100) : 100;
  const currentSupply = Math.round(profile.maxSupply * (isOwnerMine || ownerAlliance ? 0.68 : 0.45));
  const cityActiveMarchCount = useMemo(
    () =>
      activeMarches.filter(
        (m) => m.status === "MARCHING" && m.targetQ === city.centerQ && m.targetR === city.centerR
      ).length,
    [activeMarches, city.centerQ, city.centerR]
  );
  const cityDonationInfo = useMemo(() => resolveCityDonationInfo(city), [city]);
  const cityBurnStatus = useMemo(() => {
    const burnState = hydrateCityBurnAndStructuresState(myPlayer?.cityBurnAndStructures ?? null);
    return getCityBurnStatusFromServerState({
      state: burnState,
      cityId: city.id,
      nowMs: Date.now(),
    });
  }, [myPlayer?.cityBurnAndStructures, city.id]);

  const squadOriginQ = activeSquad?.currentQ ?? myPlayer?.homeQ ?? city.centerQ;
  const squadOriginR = activeSquad?.currentR ?? myPlayer?.homeR ?? city.centerR;
  const cityMarchDist = Math.max(
    1,
    new HexCoord(squadOriginQ, squadOriginR).distanceTo(new HexCoord(city.centerQ, city.centerR))
  );
  const cityMarchSec = activeSquad
    ? Math.max(
        3,
        calculateMarchDurationSeconds(
          new HexCoord(squadOriginQ, squadOriginR),
          new HexCoord(city.centerQ, city.centerR),
          activeSquad.troopType,
          1
        )
      )
    : 0;
  const cannotReachCity = !isOwnerMine && !isAdjacentToCity && roadStepCount <= 0;

  const ramCost = SIEGE_DAY2_SINK_COSTS.RAM_CRAFT_PER_UNIT;
  const canAffordRam = Boolean(
    myPlayer &&
      myPlayer.resources.food >= ramCost.food &&
      myPlayer.resources.wood >= ramCost.wood &&
      myPlayer.resources.iron >= ramCost.iron &&
      myPlayer.resources.stone >= ramCost.stone
  );
  const convoyCost = SIEGE_DAY2_SINK_COSTS.ESCORT_SUPPLY.LIGHT_ESCORT;
  const canAffordConvoy = Boolean(
    myPlayer &&
      myPlayer.resources.food >= convoyCost.food &&
      myPlayer.resources.wood >= convoyCost.wood &&
      myPlayer.resources.iron >= convoyCost.iron
  );

  const garrisonedSupplySquad =
    activeSquad?.status === "GARRISONED"
      ? activeSquad
      : dispatchableSquads.find((s) => s.status === "GARRISONED") ?? null;

  const ownerBadgeText = ownerAlliance
    ? `[${ownerAlliance.tag}] ${ownerAlliance.name}`
    : ownerPlayer
      ? `${ownerPlayer.nickname} 군주`
      : "중립 NPC 수비군";

  const cityThumbSrc =
    city.tier <= 1
      ? MUSE_SQUARE_ASSETS.cityLuoyang
      : city.tier === 2
        ? MUSE_SQUARE_ASSETS.cityBuff
        : MUSE_SQUARE_ASSETS.cityStandard;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[74px] z-[29] flex flex-col items-center justify-end gap-2 px-3 pb-1 md:pr-44">
      {/* 천하결전 성 클릭 상단 중앙 배너 + 원형 [성지] 버튼 */}
      <div className="pointer-events-auto flex items-center gap-3">
        <div className="flex flex-wrap items-center gap-2 rounded-[3px] border border-[#D4AF37]/75 bg-gradient-to-r from-[#1A212B]/95 via-[#283242]/98 to-[#1A212B]/95 px-5 py-1 shadow-[0_8px_24px_rgba(0,0,0,0.75)]">
          <span className="font-mono text-xs font-black text-amber-300">{profile.level}</span>
          <span className="text-sm font-black tracking-wide text-[#FFF3D1]">{city.name}</span>
          <span className="rounded border border-sky-400/50 bg-sky-950/75 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
            {profile.gradeLabel}
          </span>
          <span
            className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
              cityBurnStatus.phase === "REVIVED"
                ? "border-emerald-400/60 bg-emerald-950/80 text-emerald-200"
                : cityBurnStatus.phase === "BURNING"
                  ? "border-orange-400/70 bg-orange-950/80 text-orange-200"
                  : cityBurnStatus.phase === "RUINED"
                    ? "border-rose-400/60 bg-rose-950/80 text-rose-200"
                    : "border-slate-500/50 bg-slate-900/70 text-slate-300"
            }`}
          >
            {cityBurnStatus.badgeLabel}
          </span>
          {cityBurnStatus.phase === "IDLE" && onDeclareCityBurn && (
            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                soundEngine.playClick();
                onDeclareCityBurn(city.id, city.name);
              }}
              className="rounded border border-orange-400/70 bg-orange-900/80 px-2 py-0.5 text-[10px] font-black text-orange-100 hover:bg-orange-800 disabled:opacity-50"
            >
              🔥 연소 선전포고
            </button>
          )}
          {cityBurnStatus.phase === "BURNING" && onCompleteCityBurn && (
            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                soundEngine.playClick();
                onCompleteCityBurn(city.id, city.name);
              }}
              className="rounded border border-emerald-400/70 bg-emerald-800/85 px-2 py-0.5 text-[10px] font-black text-emerald-100 hover:bg-emerald-700 disabled:opacity-50"
            >
              ✨ 부흥 확정
            </button>
          )}
        </div>
        {onOpenCityRelocation && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onOpenCityRelocation();
            }}
            title="동맹 성지 주변 부지 신청 / 주성 이전"
            className="flex h-11 w-11 flex-col items-center justify-center rounded-full border-2 border-[#E7C77D] bg-gradient-to-b from-[#4C391F] via-[#2B2014] to-[#1A130C] text-[10px] font-black text-[#FFE9B3] shadow-[0_6px_18px_rgba(0,0,0,0.8)] hover:brightness-115"
          >
            <Crown className="h-3.5 w-3.5 text-amber-300" />
            <span>성지</span>
          </button>
        )}
      </div>

      <div className="pointer-events-auto relative grid w-full max-w-3xl grid-cols-1 items-end gap-2 md:grid-cols-12">
        {/* ============================================================
            좌측: NPC 성 정보 카드 (성문 썸네일·레벨·등급·6대 지표·고유 특성·기부)
           ============================================================ */}
        <section className="slg-frame overflow-hidden rounded-[3px] border border-[#BDA06E]/60 md:col-span-5">
          {/* 성 헤더 + 배너 */}
          <div className="relative border-b border-[#BDA06E]/35 bg-gradient-to-r from-[#27303C] via-[#1C242E] to-[#141A22] px-3.5 py-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="whitespace-nowrap text-sm font-black text-[#FFF3D1]">
                  {city.name} <span className="font-mono text-xs text-amber-300">Lv.{profile.level}</span>
                </span>
                <span className="whitespace-nowrap rounded-[2px] border border-purple-400/60 bg-purple-950/75 px-1.5 py-0.5 text-[10px] font-bold text-purple-200">
                  {profile.gradeLabel} · {footprintTiles}타일
                </span>
                {garrisonStatus.isUnderSiege && (
                  <span className="inline-flex items-center gap-0.5 whitespace-nowrap rounded-[2px] border border-orange-400/80 bg-red-950/85 px-1.5 py-0.5 text-[9.5px] font-black text-orange-200">
                    <Flame className="h-3 w-3 animate-pulse text-orange-300" />
                    공성전 진행 중
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1">
                {myPlayer && onToggleBookmark && (
                  <TileBookmarkButton
                    bookmarks={myPlayer.bookmarks ?? []}
                    q={tile.q}
                    r={tile.r}
                    defaultLabel={`${city.name} Lv.${profile.level}`}
                    defaultKind="RALLY"
                    isPending={isPending}
                    onToggleBookmark={onToggleBookmark}
                  />
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded p-1 text-[#C4A874] hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <p className="mt-0.5 text-[10px] text-[#AEB9C6]">
              {city.regionName} ({tile.q}, {tile.r}) · 성문: {profile.gateLabel}
            </p>
          </div>

          {/* 성문 썸네일 배너 (천하결전 성 정보 카드 오마주) */}
          <div className="relative h-16 w-full overflow-hidden border-b border-[#BDA06E]/30 bg-gradient-to-b from-[#1E2733] to-[#12171F]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={cityThumbSrc}
              alt={city.name}
              className="h-full w-full object-cover object-center opacity-85"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#141A22] via-transparent to-black/30" />
            <span className="absolute bottom-1 left-2.5 text-[10px] font-black text-[#F4D89C] drop-shadow">
              {ownerBadgeText}
            </span>
            <span className="absolute bottom-1 right-2.5 font-mono text-[10px] font-bold text-emerald-300 drop-shadow">
              ({tile.q}, {tile.r})
            </span>
          </div>

          <div className="max-h-[42vh] space-y-2 overflow-y-auto p-3 text-[11px]">
            {/* 천하결전 6대 성지 지표 상시 노출 */}
            <div className="space-y-0.5 rounded-[2px] border border-[#3A4554] bg-[#141A23]/90 px-2.5 py-1.5 text-[10.5px]">
              <MetricRow label="동맹 전체 자원" value={`${profile.allianceHourlyResource.toLocaleString()}/시간`} accent />
              <MetricRow label="주민 자원" value={`${profile.residentHourlyResource.toLocaleString()}/시간`} />
              <MetricRow label="주민 수" value={`${residentCount}/${profile.maxResidents}`} />
              <MetricRow label="동원 행군" value={cityActiveMarchCount > 0 ? `${cityActiveMarchCount}부대 이동 중` : "대기 중"} accent={cityActiveMarchCount > 0} />
              <MetricRow label="보급품" value={`${formatMan(currentSupply)}/${formatMan(profile.maxSupply)}`} />
              <MetricRow label="패업 점수" value={`${profile.hegemonyScore}`} accent />
            </div>

            {/* 핵심 2단계 공성 지표: ① 수비군 격파 → ② 성벽 파괴 */}
            <div className="space-y-1.5 rounded-[2px] border border-orange-400/45 bg-gradient-to-b from-[#23191A] to-[#161B23] p-2.5">
              <div className="flex items-center gap-1 text-[9.5px] font-black">
                <span
                  className={`rounded px-1.5 py-0.5 ${
                    garrisonStatus.currentTroops > 0
                      ? "border border-rose-400/70 bg-rose-950/80 text-rose-200"
                      : "border border-emerald-400/50 bg-emerald-950/70 text-emerald-300 line-through"
                  }`}
                >
                  ① 수비군 격파
                </span>
                <span className="text-slate-500">→</span>
                <span
                  className={`rounded px-1.5 py-0.5 ${
                    garrisonStatus.currentTroops === 0 && city.currentDurability > 0
                      ? "border border-amber-400/80 bg-amber-950/80 text-amber-200"
                      : city.currentDurability <= 0
                        ? "border border-emerald-400/50 bg-emerald-950/70 text-emerald-300"
                        : "border border-slate-600/60 bg-slate-900/70 text-slate-400"
                  }`}
                >
                  ② 성벽 파괴
                </span>
              </div>

              <div className="flex items-center justify-between text-[10.5px]">
                <span className="flex items-center gap-1 font-black text-orange-200">
                  <Shield className="h-3.5 w-3.5 text-rose-400" /> ① 주둔부대
                </span>
                <span className="font-mono font-bold text-rose-200">
                  {garrisonStatus.aliveWallGarrisonWaves}/{garrisonStatus.wallGarrisonWaveCount}부대 · {garrisonStatus.currentTroops.toLocaleString()}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/65">
                <div
                  className="h-full bg-gradient-to-r from-red-700 via-rose-500 to-orange-400 transition-all"
                  style={{
                    width: `${Math.max(
                      0,
                      Math.min(100, Math.round((garrisonStatus.currentTroops / Math.max(1, garrisonStatus.maxTroops)) * 100))
                    )}%`,
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-bold text-sky-300">🏰 성방군(城防军)</span>
                <span className="font-mono font-bold text-sky-200">
                  {garrisonStatus.wallDefenseCorpsTroops.toLocaleString()}명 (성벽 상시 방어)
                </span>
              </div>

              <div className="flex items-center justify-between pt-0.5 text-[10.5px]">
                <span className="font-bold text-amber-200">🧱 ② 성벽 내구도</span>
                <span className="font-mono font-bold text-[#FFF3D1]">
                  {city.currentDurability.toLocaleString()}/{city.maxDurability.toLocaleString()} ({durabilityPct}%)
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/65">
                <div
                  className="h-full bg-gradient-to-r from-amber-700 via-amber-400 to-yellow-200 transition-all"
                  style={{ width: `${durabilityPct}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-1 pt-0.5 text-[9.5px]">
                <span className="rounded border border-sky-400/50 bg-sky-950/70 px-1.5 py-0.5 font-bold text-sky-200">
                  {garrisonStatus.isUnderSiege || city.status === "HOLDING" || city.status === "DONATED"
                    ? "🔒 예측 마감"
                    : "⏱ 개시 전 마감"}
                </span>
                {(() => {
                  const don = resolveCityDonationInfo(city);
                  return (
                    <span className="rounded border border-emerald-400/45 bg-emerald-950/60 px-1.5 py-0.5 font-bold text-emerald-200">
                      🎁 {don.itemLabel} · {don.recipientLabel}
                    </span>
                  );
                })()}
              </div>
              {!isOwnerMine && (() => {
                const nightState = evaluateNightBattleProtection(new Date().getHours());
                const roleBonuses = getSeasonRoleCombatBonuses(myPlayer?.loungeRole);
                const siegeMult = activeSquad ? getSiegeDamageMultiplierForTroopType(activeSquad.troopType) : 1.0;
                const estDmg = activeSquad
                  ? estimateEnemyCastleSiegeDamage({
                      troopType: activeSquad.troopType,
                      remainingTroops: activeSquad.troopsCount,
                      siegeBonusMult: roleBonuses.siegeMult,
                    })
                  : 0;
                return (
                  <div className="space-y-1 pt-0.5">
                    {activeSquad && (
                      <div className="flex flex-wrap items-center justify-between gap-1 rounded border border-amber-400/30 bg-black/35 px-1.5 py-0.5 text-[9.5px]">
                        <span className="font-bold text-amber-200">
                          철거 예상 {estDmg.toLocaleString()} ({(siegeMult * roleBonuses.siegeMult).toFixed(2)}×)
                        </span>
                        <span
                          className={`font-black ${
                            activeSquad.troopType === "SIEGE" ? "text-emerald-300" : "text-amber-300/90"
                          }`}
                        >
                          {activeSquad.troopType === "SIEGE" ? "공성기 최적" : "공성기(2.4×) 추천"}
                        </span>
                      </div>
                    )}
                    {roleBonuses.roleId && (
                      <div className="rounded border border-sky-400/40 bg-sky-950/55 px-1.5 py-0.5 text-[9.5px] font-bold text-sky-200">
                        활성 역할 · {roleBonuses.shortBadge}
                      </div>
                    )}
                    {nightState.phase !== "DAYTIME" && (
                      <div className="rounded border border-indigo-400/55 bg-indigo-950/75 px-1.5 py-0.5 text-[9.5px] font-bold text-indigo-200">
                        {nightState.badgeLabel}
                      </div>
                    )}
                    <p className="font-mono text-[10px] font-semibold text-emerald-300">
                      {isAdjacentToCity
                        ? "✓ 인접 · 즉시 공성"
                        : roadStepCount > 0
                          ? `🛣️ 도로 ${roadStepCount}칸 자동 연결`
                          : "⚠ 인접 영토 필요"}
                    </p>
                  </div>
                );
              })()}
            </div>

            {/* 점령 상태 + 성채 전보 바로가기 */}
            <div className="flex items-center justify-between rounded-[2px] border border-amber-400/35 bg-[#1B212A] px-2.5 py-1.5">
              <span className="flex items-center gap-1.5 font-bold text-[#F4D89C]">
                <Crown className="h-3.5 w-3.5 text-amber-300" />
                {ownerBadgeText}
              </span>
              <span className="font-mono text-[10px] text-amber-200/90">
                {garrisonStatus.phaseLabel}
              </span>
            </div>
            {onOpenCityBattleReport && (
              <button
                type="button"
                disabled={!latestCityReport}
                onClick={() => {
                  if (!latestCityReport) return;
                  soundEngine.playClick();
                  onOpenCityBattleReport(latestCityReport.id);
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-[2px] border border-sky-400/55 bg-sky-950/60 px-2.5 py-1.5 text-[11px] font-black text-sky-200 transition hover:bg-sky-900/70 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ScrollText className="h-3.5 w-3.5 text-sky-300" />
                <span>
                  {latestCityReport ? "📜 이 성채 공성 전보 확인" : "📜 이 성채 공성 전보 없음"}
                </span>
              </button>
            )}

            {city.bounty && (
              <div className="flex items-center justify-between rounded-[2px] border border-amber-400/55 bg-amber-950/35 px-2.5 py-1.5 text-[10.5px]">
                <span className="flex items-center gap-1 truncate font-bold text-white">
                  <Gift className="h-3.5 w-3.5 shrink-0 text-amber-300" /> {city.bounty.bountyTitle}
                </span>
                <span className="shrink-0 font-mono font-bold text-amber-300">
                  {city.status === "HOLDING"
                    ? `⏱ ${Math.floor(holdRemain / 60)}:${String(holdRemain % 60).padStart(2, "0")}`
                    : `${cityDonationInfo.valueKrw.toLocaleString()}원`}
                </span>
              </div>
            )}

            {/* 성채 고유 특성 · 공성 규칙은 접기 */}
            <details className="rounded-[2px] border border-[#323C4A] bg-[#131820]/90 px-2.5 py-1.5 text-[10.5px]">
              <summary className="cursor-pointer font-bold text-[#F0D395]">
                성채 특성 · 공성 규칙
              </summary>
              <div className="mt-2 space-y-2">
                <div>
                  <p className="flex items-center gap-1 font-bold text-[#F0D395]">
                    <ScrollText className="h-3 w-3 text-amber-300" /> {profile.traitTitle}
                  </p>
                  <ul className="mt-1 space-y-0.5 text-[10px] text-emerald-300">
                    {profile.traitEffects.map((eff) => (
                      <li key={eff}>• {eff}</li>
                    ))}
                  </ul>
                </div>
                <p className="border-t border-[#323C4A] pt-1.5 text-[10px] text-[#AEB9C6]">
                  ① 도로 건설 → ② 충차 운송 → ③ 1틱 근접 결전(원거리 마무리 불가)
                </p>
              </div>
            </details>
          </div>
        </section>

        {/* ============================================================
            중앙 하단: 접이식 [첫 점령 정보] (처치 TOP3 · 공성 TOP3) + 부대 선택
           ============================================================ */}
        <section className="space-y-2 md:col-span-4">
          <div className="slg-frame overflow-hidden rounded-[3px] border border-[#BDA06E]/55 bg-[#191B1E]/95">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setFirstCaptureOpen((v) => !v);
              }}
              className="flex w-full items-center justify-between border-b border-[#BDA06E]/30 bg-gradient-to-r from-[#3D2E1B] to-[#231E18] px-3 py-2 text-xs font-black text-[#F4D89C]"
            >
              <span>첫 점령 정보</span>
              {firstCaptureOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
            </button>

            {firstCaptureOpen && (
              <div className="space-y-2.5 p-3 text-[11px]">
                <div className="flex items-center gap-1.5 font-bold text-[#F5E0B0]">
                  <Shield className="h-3.5 w-3.5 text-amber-300" />
                  <span>{ownerBadgeText}</span>
                </div>

                {/* 적군 처치 랭킹 TOP 3 */}
                <div>
                  <p className="mb-1 border-b border-[#3A4350] pb-0.5 text-center text-[10px] font-bold text-[#AEB9C6]">
                    적군 처치 랭킹
                  </p>
                  {rankings.killTop3.length > 0 ? (
                    <ul className="space-y-1">
                      {rankings.killTop3.map((r, i) => (
                        <li key={r.playerId} className="flex items-center justify-between">
                          <span className="truncate font-semibold text-[#EFE7D6]">
                            <span className="mr-1 font-mono text-amber-300">{i + 1}.</span>
                            {r.nickname}
                          </span>
                          <span className="font-mono font-bold text-[#DFC186]">
                            {r.score.toLocaleString()}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="py-1 text-center text-[10px] text-slate-400">
                      아직 공성 전투 기록 없음 · 첫 처치 MVP에 도전하세요!
                    </p>
                  )}
                </div>

                {/* 공성 랭킹 TOP 3 */}
                <div>
                  <p className="mb-1 border-b border-[#3A4350] pb-0.5 text-center text-[10px] font-bold text-[#AEB9C6]">
                    공성 랭킹
                  </p>
                  {rankings.siegeTop3.length > 0 ? (
                    <ul className="space-y-1">
                      {rankings.siegeTop3.map((r, i) => (
                        <li key={r.playerId} className="flex items-center justify-between">
                          <span className="truncate font-semibold text-[#EFE7D6]">
                            <span className="mr-1 font-mono text-amber-300">{i + 1}.</span>
                            {r.nickname}
                          </span>
                          <span className="font-mono font-bold text-emerald-300">
                            {r.score.toLocaleString()}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="py-1 text-center text-[10px] text-slate-400">
                      성벽 파괴 기여 TOP 3가 기부 명패에 함께 기록됩니다!
                    </p>
                  )}
                </div>

                {/* 마지막 일격(막타) 영웅 배지 */}
                {rankings.lastHitPlayer && (
                  <div className="flex items-center justify-between rounded-[2px] border border-amber-400/50 bg-amber-950/45 px-2 py-1 text-[10px]">
                    <span className="font-bold text-amber-300">👑 마지막 일격</span>
                    <span className="font-black text-[#FFF7E2]">
                      {rankings.lastHitPlayer.nickname}{" "}
                      <span className="font-mono text-amber-300">
                        (-{rankings.lastHitPlayer.score.toLocaleString()})
                      </span>
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* MOD-07 공성 대영 현황 & 1클릭 공성 부지 이동 바 (구형 <select> 완전 제거) */}
          {myPlayer && (() => {
            const declaredCamp = citySiegeCamps.find((c) => c.phase === "DECLARED_COUNTDOWN");
            const builtCamp = citySiegeCamps.find((c) => c.phase === "CAMP_BUILT");
            const occupiedCamp = citySiegeCamps.find((c) => c.phase === "FOUNDATION_OCCUPIED");
            const focusCamp = declaredCamp ?? builtCamp ?? occupiedCamp ?? citySiegeCamps[0] ?? null;
            return (
              <div className="slg-frame flex flex-wrap items-center justify-between gap-2 rounded-[3px] border border-[#BDA06E]/65 bg-[#1B222D]/95 p-2 text-[11px]">
                <div className="flex flex-col">
                  <span className="font-black text-[#F5D68E]">
                    {declaredCamp
                      ? `⚔️ ${declaredCamp.gateLabel} 선전포고 진행 중 (위탁 ${declaredCamp.delegatedSquads.length}부대)`
                      : builtCamp
                        ? `🏕️ ${builtCamp.gateLabel} 공성 대영 완성 · 선전포고 가능`
                        : occupiedCamp
                          ? `🚩 ${occupiedCamp.gateLabel} 공성 부지 점령됨 · 대영 축성 필요`
                          : "⛺ 공성 절차: 외곽 [공성 부지] 점령 → 대영 축성 → 선전포고"}
                  </span>
                  <span className="text-[10px] text-slate-300">
                    출정 가능 부대 {dispatchableSquads.length}개 · 우측 [공성/행군] 클릭 시 하단 부대 도크 오픈
                  </span>
                </div>
                {focusCamp && onFocusSiegeCamp && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onFocusSiegeCamp(focusCamp.q, focusCamp.r);
                    }}
                    className="shrink-0 rounded-[2px] border border-amber-400/75 bg-amber-950/75 px-2.5 py-1 text-[10.5px] font-black text-amber-100 hover:bg-amber-900/80"
                  >
                    {declaredCamp || builtCamp ? "🏕️ 공성 대영 이동" : "🎯 공성 부지 이동"}
                  </button>
                )}
              </div>
            );
          })()}
        </section>

        {/* ============================================================
            우측: 5대 성 전용 세로 명령 스택 [공성/행군 · 호위 · 집결 · 징병 · 위탁]
           ============================================================ */}
        <section className="flex flex-row gap-1.5 overflow-x-auto md:col-span-3 md:flex-col">
          <CityCommandButton
            icon={
              garrisonStatus.isUnderSiege ? (
                <Flame className="h-4 w-4 text-orange-300" />
              ) : (
                <Swords className="h-4 w-4 text-amber-300" />
              )
            }
            label={isOwnerMine ? "행군" : "공성"}
            sub={
              isOwnerMine
                ? `${cityMarchDist}칸 · ⏱${cityMarchSec}초`
                : !attackCheck.ok
                  ? "보호 대기"
                  : cannotReachCity
                    ? "인접 영토 필요"
                    : `${cityMarchDist}칸 · ⏱${cityMarchSec}초`
            }
            disabled={isPending || (!isOwnerMine && !attackCheck.ok) || cannotReachCity}
            highlight
            onClick={() => {
              if (cannotReachCity) return;
              soundEngine.playMarchCavalry();
              if (onOpenCityDispatchDock) {
                onOpenCityDispatchDock(isOwnerMine ? "MARCH" : "SIEGE");
                return;
              }
              if (!activeSquad) return;
              onDispatchMarch(activeSquad.id, city.centerQ, city.centerR, false);
            }}
          />
          {onCraftSiegeRam && (
            <CityCommandButton
              icon={<Package className="h-4 w-4 text-amber-300" />}
              label="충차 제작"
              sub={
                canAffordRam
                  ? `🌾${ramCost.food.toLocaleString()} 🪵${ramCost.wood.toLocaleString()} ⛏${ramCost.iron.toLocaleString()} 🪨${ramCost.stone.toLocaleString()}`
                  : "자원 부족"
              }
              disabled={isPending || !myPlayer || !canAffordRam}
              onClick={() => {
                if (!canAffordRam) return;
                soundEngine.playConscriptDone();
                onCraftSiegeRam();
              }}
            />
          )}
          {onContributeCityConvoy && (
            <CityCommandButton
              icon={<Flame className="h-4 w-4 text-orange-300" />}
              label="호위"
              sub={
                canAffordConvoy
                  ? `${city.convoyProgress ?? 0}/${city.convoyTarget ?? 100} · 🌾${convoyCost.food.toLocaleString()} 🪵${convoyCost.wood} ⛏${convoyCost.iron.toLocaleString()}`
                  : "자원 부족"
              }
              disabled={isPending || !myPlayer || !canAffordConvoy}
              onClick={() => {
                if (!canAffordConvoy) return;
                soundEngine.playWarDrum();
                onContributeCityConvoy(city.id);
              }}
            />
          )}
          <CityCommandButton
            icon={<Flag className="h-4 w-4 text-emerald-300" />}
            label="동원"
            sub={myPlayer?.allianceId ? "동맹 집결" : "동맹 필요"}
            disabled={isPending || !myPlayer}
            onClick={() => {
              soundEngine.playRallyHorn();
              if (myPlayer?.allianceId && onCreateRally && activeSquad) {
                onCreateRally({
                  squadId: activeSquad.id,
                  targetQ: tile.q,
                  targetR: tile.r,
                  targetName: city.name,
                  targetCityId: city.id,
                });
              } else {
                onOpenRallyModal();
              }
            }}
          />
          <CityCommandButton
            icon={<Users className="h-4 w-4 text-sky-300" />}
            label="징병"
            sub="병영"
            disabled={!myPlayer}
            onClick={() => {
              soundEngine.playClick();
              onOpenRecruit();
            }}
          />
          <CityCommandButton
            icon={<Package className="h-4 w-4 text-amber-200" />}
            label="보급품 생산"
            sub={garrisonedSupplySquad && onFieldSupply ? "야전 보급" : "내정 보급"}
            disabled={isPending || !myPlayer}
            onClick={() => {
              soundEngine.playClick();
              if (garrisonedSupplySquad && onFieldSupply) {
                onFieldSupply(garrisonedSupplySquad.id);
              } else {
                onOpenRecruit();
              }
            }}
          />
          <CityCommandButton
            icon={<Sparkles className="h-4 w-4 text-purple-300" />}
            label="위탁"
            sub="자동 내정"
            disabled={!myPlayer}
            onClick={() => {
              soundEngine.playClick();
              onOpenEntrust();
            }}
          />
        </section>
      </div>
    </div>
  );
}

function MetricRow({
  label,
  value,
  accent = false,
}: {
  readonly label: string;
  readonly value: string;
  readonly accent?: boolean;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[#AEB9C6]">{label}</span>
      <span className={`font-mono font-bold ${accent ? "text-amber-300" : "text-[#EFE7D6]"}`}>
        {value}
      </span>
    </div>
  );
}

function CityCommandButton({
  icon,
  label,
  sub,
  disabled,
  highlight = false,
  onClick,
}: {
  readonly icon: React.ReactNode;
  readonly label: string;
  readonly sub: string;
  readonly disabled?: boolean;
  readonly highlight?: boolean;
  readonly onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`flex min-w-[108px] flex-1 items-center gap-2.5 rounded-[3px] border px-3 py-2.5 text-left shadow-lg transition md:min-w-0 md:flex-none ${
        highlight
          ? "border-[#E8CFA0]/80 bg-gradient-to-r from-[#3C2F1C]/95 via-[#28241C]/95 to-[#161B22]/95 text-[#FFF3D1] hover:brightness-115"
          : "border-[#566478]/65 bg-gradient-to-r from-[#232B36]/95 to-[#141A22]/95 text-[#EFE7D6] hover:border-[#DFC186]/75"
      } disabled:opacity-45`}
    >
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-[#BDA06E]/35 bg-black/45">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="truncate text-xs font-black tracking-wide">{label}</p>
        <p className="truncate text-[9.5px] text-[#AEB9C6]">{sub}</p>
      </div>
    </button>
  );
}
