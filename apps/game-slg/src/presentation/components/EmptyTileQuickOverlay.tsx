"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Castle,
  Check,
  Eye,
  Flame,
  Hammer,
  Info,
  Navigation,
  Route,
  ScrollText,
  Share2,
  Shield,
  SlidersHorizontal,
  Sprout,
  Swords,
  Trash2,
  Users,
  Wheat,
  X,
} from "lucide-react";
import type {
  BookmarkKind,
  HexTileEntity,
  MapBookmark,
  PlayerEntity,
  PlayerGeneralEntity,
  SquadEntity,
} from "@/domain/entities/game-models";
import { resolveLandDevelopmentPlan } from "@/domain/services/cheongyeol-rules";
import {
  evaluateOfficialTileStaminaCost,
  evaluateTileReadinessGuide,
} from "@/domain/services/cheonha-official-guide-policy";
import {
  resolveEffectiveDefenderPower,
  resolveTileGarrisonWaveCount,
} from "@/domain/services/player-loop-config";
import {
  getTileProsperityBonus,
  resolveAnyTileGarrisonProfile,
} from "@/domain/services/tile-defender-tiers";
import { TROOP_LABELS, type TroopType } from "@/domain/value-objects/troop-type";
import { rankSquadsForTarget } from "@/domain/services/supply-and-counter-policy";
import { soundEngine } from "../assets/sound-engine";
import { CombatGlossaryDrawer } from "./CombatGlossaryDrawer";
import { TileBookmarkButton } from "./TileScoutAndBookmarkBar";

const TERRAIN_LABEL: Record<string, string> = {
  PLAIN: "중원 평야",
  FARM: "비옥한 농장",
  FOREST: "벌목림",
  IRON: "철광맥",
  MINE: "철광맥",
  QUARRY: "채석장",
  MOUNTAIN: "험준한 산맥",
  RIVER: "대하(강)",
  PASS: "전략 관문",
  CITY: "성채",
};

interface EmptyTileQuickOverlayProps {
  readonly tile: HexTileEntity;
  readonly regionName: string;
  readonly owner?: PlayerEntity | null;
  readonly occupyingHomeOwner?: PlayerEntity | null;
  readonly myPlayer: PlayerEntity | null;
  readonly mySquads: ReadonlyArray<SquadEntity>;
  readonly myGenerals?: ReadonlyArray<PlayerGeneralEntity>;
  readonly isPending: boolean;
  readonly autoRoadStepCount?: number;
  readonly plotCooldownLabel?: string | null;
  readonly hybridSupplyDistance?: number | null;
  readonly autoRefillOnDispatch?: boolean;
  readonly infiniteStamina?: boolean;
  readonly coordReportCount?: number;
  readonly developedLandCount?: number;
  readonly isLogisticsProfession?: boolean;
  readonly onOpenCoordReports?: (q: number, r: number) => void;
  readonly onToggleAutoRefillOnDispatch?: () => void;
  readonly onQuickRefillSquad?: (squadId: string) => void;
  readonly onQuickChangeSquadTroop?: (squadId: string, troopType: TroopType) => void;
  readonly onOccupyTile: (squadId: string, q: number, r: number) => void;
  readonly onMarchTile: (squadId: string, q: number, r: number) => void;
  readonly onSiegeTile?: (q: number, r: number) => void;
  readonly onSweepTile?: (q: number, r: number) => void;
  readonly onGarrisonTile?: (q: number, r: number) => void;
  readonly onDevelopLand?: (q: number, r: number) => void;
  readonly onTuntianTile?: (q: number, r: number) => void;
  readonly onToggleRoadTile?: (q: number, r: number, nextIsRoad: boolean) => void;
  readonly onAbandonTile?: (q: number, r: number) => void;
  readonly onOpenMyCastle?: () => void;
  readonly onOpenMySquad?: () => void;
  readonly onStartAutoPave?: (squadId: string, q: number, r: number) => void;
  readonly onStartPlot: (q: number, r: number) => void;
  readonly onScoutTile?: (q: number, r: number) => void;
  readonly onOpenFullDetail: () => void;
  readonly onToggleBookmark?: (
    current: ReadonlyArray<MapBookmark>,
    target: { q: number; r: number; label: string; kind: BookmarkKind }
  ) => void;
  readonly onCopyCoord: (label: string) => void;
  readonly onClose: () => void;
}

/**
 * MOD-05 통합 타일·주성 초경량 미니 카드
 * - 미점령 공터 / 내 영토 / 내 주성 / 적군·동맹 영토 / 적군 주성을 단일 다크골드 미니 카드로 통일
 * - 모든 부대 출정 명령(점령·공성·행군·소탕·주둔·토지개발)은 MOD-01 DispatchSquadDock으로 연결
 */
export function EmptyTileQuickOverlay({
  tile,
  regionName,
  owner = null,
  occupyingHomeOwner = null,
  myPlayer,
  mySquads,
  myGenerals = [],
  isPending,
  autoRoadStepCount = 0,
  plotCooldownLabel = null,
  hybridSupplyDistance = null,
  autoRefillOnDispatch = true,
  infiniteStamina = false,
  coordReportCount = 0,
  developedLandCount = 0,
  isLogisticsProfession = false,
  onOpenCoordReports,
  onToggleAutoRefillOnDispatch,
  onQuickRefillSquad,
  onQuickChangeSquadTroop,
  onOccupyTile,
  onMarchTile,
  onSiegeTile,
  onSweepTile,
  onGarrisonTile,
  onDevelopLand,
  onTuntianTile,
  onToggleRoadTile,
  onAbandonTile,
  onOpenMyCastle,
  onOpenMySquad,
  onStartAutoPave,
  onStartPlot,
  onScoutTile,
  onOpenFullDetail,
  onToggleBookmark,
  onCopyCoord,
  onClose,
}: EmptyTileQuickOverlayProps) {
  void autoRoadStepCount;
  void hybridSupplyDistance;
  void autoRefillOnDispatch;
  void infiniteStamina;
  void onToggleAutoRefillOnDispatch;
  void onQuickRefillSquad;
  void onQuickChangeSquadTroop;
  void onStartAutoPave;

  const isMyHome = Boolean(
    myPlayer && occupyingHomeOwner && occupyingHomeOwner.id === myPlayer.id
  );
  const isEnemyHome = Boolean(
    occupyingHomeOwner && (!myPlayer || occupyingHomeOwner.id !== myPlayer.id)
  );
  const isMyOwnedTile = Boolean(
    !isMyHome &&
      !isEnemyHome &&
      myPlayer &&
      (tile.ownerPlayerId === myPlayer.id || owner?.id === myPlayer.id)
  );
  const isAllyTile = Boolean(
    !isMyHome &&
      !isMyOwnedTile &&
      !isEnemyHome &&
      myPlayer?.allianceId &&
      ((owner?.allianceId && owner.allianceId === myPlayer.allianceId) ||
        (tile.ownerAllianceId && tile.ownerAllianceId === myPlayer.allianceId))
  );
  const isEnemyOwnedTile = Boolean(
    !isMyHome &&
      !isMyOwnedTile &&
      !isEnemyHome &&
      !isAllyTile &&
      (Boolean(owner) || Boolean(tile.ownerPlayerId))
  );

  const dispatchableSquads = useMemo(
    () =>
      mySquads.filter(
        (s) =>
          (s.status === "IDLE" || s.status === "GARRISONED") &&
          s.commanderPgId &&
          s.troopsCount >= 100
      ),
    [mySquads]
  );

  const garrisonProfile = useMemo(
    () =>
      resolveAnyTileGarrisonProfile({
        q: tile.q,
        r: tile.r,
        resourceLevel: tile.resourceLevel,
      }),
    [tile.q, tile.r, tile.resourceLevel]
  );

  const rankedSquads = useMemo(
    () => rankSquadsForTarget(dispatchableSquads, garrisonProfile.troopType),
    [dispatchableSquads, garrisonProfile.troopType]
  );
  const activeSquad = rankedSquads[0]?.squad ?? null;

  const [pioneerTableOpen, setPioneerTableOpen] = useState(false);
  const [showGarrisonInfo, setShowGarrisonInfo] = useState(false);
  const [showImproveTips, setShowImproveTips] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmAbandonKey, setConfirmAbandonKey] = useState<string | null>(null);

  const tileKey = `${tile.q},${tile.r}`;
  const isConfirmingAbandon = confirmAbandonKey === tileKey;

  useEffect(() => {
    setShowGarrisonInfo(false);
    setShowImproveTips(false);
    setConfirmAbandonKey(null);
  }, [tile.q, tile.r]);

  const baseGarrisonTroops = resolveEffectiveDefenderPower(tile, null);
  const garrisonTroops = Math.round(baseGarrisonTroops * garrisonProfile.powerModifier);
  const garrisonSquads = resolveTileGarrisonWaveCount(tile, null);
  const prosperityBonus = getTileProsperityBonus(tile.resourceLevel);

  const activeSquadLevels = useMemo(() => {
    if (!activeSquad) return [];
    const pgById = new Map(myGenerals.map((g) => [g.id, g]));
    return [activeSquad.commanderPgId, activeSquad.vice1PgId, activeSquad.vice2PgId]
      .map((id) => (id ? pgById.get(id)?.level : undefined))
      .filter((lv): lv is number => typeof lv === "number");
  }, [activeSquad, myGenerals]);

  const avgSquadLevel =
    activeSquadLevels.length > 0
      ? Math.round(activeSquadLevels.reduce((a, b) => a + b, 0) / activeSquadLevels.length)
      : 1;
  const minSquadLevel =
    activeSquadLevels.length > 0 ? Math.min(...activeSquadLevels) : 1;

  const readinessGuide = useMemo(
    () =>
      evaluateTileReadinessGuide({
        targetTileLevel: tile.resourceLevel || 1,
        squadAvgLevel: avgSquadLevel,
        squadTroops: activeSquad?.troopsCount ?? 0,
        defenderTroops: garrisonTroops,
      }),
    [tile.resourceLevel, avgSquadLevel, activeSquad?.troopsCount, garrisonTroops]
  );

  const staminaCostEval = useMemo(
    () =>
      evaluateOfficialTileStaminaCost({
        minGeneralLevel: minSquadLevel,
        targetTileLevel: tile.resourceLevel || 1,
        isPvp: isEnemyOwnedTile || isEnemyHome,
      }),
    [minSquadLevel, tile.resourceLevel, isEnemyOwnedTile, isEnemyHome]
  );

  const baseTitleLabel =
    tile.terrain === "PLAIN" && tile.resourceLevel <= 3
      ? "공터"
      : `${TERRAIN_LABEL[tile.terrain] ?? "공터"} Lv.${tile.resourceLevel}`;
  const titleLabel = isMyHome
    ? `내 주성 · ${myPlayer?.nickname ?? "군주"}`
    : isEnemyHome
      ? `${occupyingHomeOwner?.nickname ?? "적군"}의 주성`
      : baseTitleLabel;

  const yieldLabel =
    tile.resourceType === "FOOD" || tile.terrain === "FARM"
      ? "식량"
      : tile.resourceType === "WOOD" || tile.terrain === "FOREST"
        ? "목재"
        : tile.resourceType === "IRON" || tile.terrain === "IRON"
          ? "철광"
          : tile.resourceType === "STONE" || tile.terrain === "QUARRY"
            ? "석재"
            : "개척 산출";
  const lv = Math.max(1, tile.resourceLevel || 1);
  const hourlyYield =
    tile.resourceType === "FOOD" ||
    tile.resourceType === "WOOD" ||
    tile.terrain === "FARM" ||
    tile.terrain === "FOREST"
      ? lv * 60
      : tile.resourceType === "IRON" ||
          tile.resourceType === "STONE" ||
          tile.terrain === "IRON" ||
          tile.terrain === "QUARRY"
        ? lv * 50
        : 20;

  const canBuildPlot =
    !isMyHome &&
    !isEnemyHome &&
    !isEnemyOwnedTile &&
    tile.terrain !== "MOUNTAIN" &&
    tile.terrain !== "RIVER" &&
    !plotCooldownLabel;

  const devPlan = useMemo(() => {
    if (!isMyOwnedTile || tile.resourceLevel < 2 || tile.resourceLevel > 5) return null;
    return resolveLandDevelopmentPlan({
      resourceLevel: tile.resourceLevel,
      isInnerCity: false,
      currentDevelopedCount: developedLandCount,
      isLogisticsProfession,
    });
  }, [isMyOwnedTile, tile.resourceLevel, developedLandCount, isLogisticsProfession]);

  const protRemainMs = tile.protectedUntil
    ? Math.max(0, new Date(tile.protectedUntil).getTime() - Date.now())
    : 0;
  const protMin = Math.floor(Math.ceil(protRemainMs / 1000) / 60);
  const protSec = Math.ceil(protRemainMs / 1000) % 60;

  const targetQ = occupyingHomeOwner ? occupyingHomeOwner.homeQ : tile.q;
  const targetR = occupyingHomeOwner ? occupyingHomeOwner.homeR : tile.r;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[74px] z-[30] flex flex-col items-center px-3 pb-1 md:pr-44">
      <div className="pointer-events-auto relative flex w-full max-w-lg flex-col items-center gap-2">
        {/* 상단 중앙 미니 배너: [토지/주성명] + [소유 배지] + [좌표] + [전황 직행] + [닫기] */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-[3px] border border-[#BDA06E]/70 bg-gradient-to-r from-[#1A222D]/95 via-[#253040]/98 to-[#1A222D]/95 px-3.5 py-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.75)]">
          <span className="text-sm font-black tracking-wide text-[#F5E6C4]">{titleLabel}</span>
          {isMyHome && (
            <span className="rounded-[2px] border border-amber-400/70 bg-amber-950/75 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
              본성
            </span>
          )}
          {isMyOwnedTile && (
            <span className="rounded-[2px] border border-emerald-400/70 bg-emerald-950/75 px-1.5 py-0.5 text-[10px] font-black text-emerald-200">
              {tile.isRoad ? "🛣️ 내 도로" : "내 영토"}
            </span>
          )}
          {isEnemyHome && (
            <span className="rounded-[2px] border border-rose-400/75 bg-rose-950/80 px-1.5 py-0.5 text-[10px] font-black text-rose-200">
              적군 주성
            </span>
          )}
          {isEnemyOwnedTile && (
            <span className="rounded-[2px] border border-rose-400/70 bg-rose-950/75 px-1.5 py-0.5 text-[10px] font-black text-rose-200">
              적 영토
            </span>
          )}
          {isAllyTile && (
            <span className="rounded-[2px] border border-sky-400/70 bg-sky-950/75 px-1.5 py-0.5 text-[10px] font-black text-sky-200">
              동맹 영토
            </span>
          )}
          <span className="font-mono text-[11px] font-bold text-emerald-300">
            ({targetQ}, {targetR})
          </span>
          {onOpenCoordReports && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onOpenCoordReports(targetQ, targetR);
              }}
              title="이 좌표의 전황(전보) 바로 보기"
              className="inline-flex items-center gap-1 rounded-[2px] border border-[#DFC186]/70 bg-[#2C2415]/90 px-2 py-0.5 text-[10.5px] font-black text-[#FFF2CF] transition hover:bg-[#3F331D]"
            >
              <ScrollText className="h-3 w-3 text-[#F2D492]" />
              <span>전황</span>
              {coordReportCount > 0 && (
                <span className="rounded-full bg-amber-400 px-1 font-mono text-[9px] font-black text-[#121720]">
                  {coordReportCount}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded p-0.5 text-[#C4A874] hover:bg-white/10 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* 중단: 좌측 초경량 미니 정보 카드 + 우측 핵심 명령 (MOD-01 부대 도크 연동) */}
        <div className="grid w-full grid-cols-1 items-start gap-2 sm:grid-cols-12">
          <div className="slg-frame space-y-1.5 rounded-[3px] border border-[#BDA06E]/55 bg-[#19202B]/92 p-2.5 text-xs backdrop-blur-md sm:col-span-7">
            {isMyHome && myPlayer ? (
              <>
                <div className="flex items-center justify-between text-[11.5px]">
                  <span className="flex items-center gap-1.5 text-[#C7D1DC]">
                    <Shield className="h-3.5 w-3.5 text-emerald-300" />
                    보유 예비병
                  </span>
                  <span className="font-mono font-bold text-[#FFF3D1]">
                    {myPlayer.reserveTroops.toLocaleString()}명
                    {(myPlayer.woundedTroops ?? 0) > 0
                      ? ` · 부상 ${(myPlayer.woundedTroops ?? 0).toLocaleString()}`
                      : ""}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11.5px]">
                  <span className="flex items-center gap-1.5 text-[#C7D1DC]">
                    <Users className="h-3.5 w-3.5 text-amber-300" />
                    출정 가능 부대
                  </span>
                  <span className="font-mono font-bold text-emerald-300">
                    {dispatchableSquads.length} / {mySquads.length} 부대
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onOpenFullDetail();
                  }}
                  className="flex w-full items-center justify-center gap-1 rounded-[2px] border border-white/15 bg-white/5 py-1 text-[10px] font-bold text-[#D9C7A3] hover:bg-white/10 hover:text-white"
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  주성 상세 · 천도 보기
                </button>
              </>
            ) : (
              <>
                {(isEnemyOwnedTile || isAllyTile || isEnemyHome) && (
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className="text-[#C7D1DC]">소유 군주</span>
                    <span className="font-bold text-[#FFF3D1]">
                      {occupyingHomeOwner?.nickname ?? owner?.nickname ?? "상대 군주"}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between text-[11.5px]">
                  <span className="flex items-center gap-1.5 text-[#C7D1DC]">
                    <Shield className="h-3.5 w-3.5 text-slate-300" />
                    {isMyOwnedTile ? "영토 수비" : "수비군"}
                  </span>
                  <span className="flex items-center gap-1.5 font-mono font-bold text-[#FFF3D1]">
                    {garrisonTroops.toLocaleString()}
                    {!isMyOwnedTile && `×${garrisonSquads}`}
                    {!isMyOwnedTile && (
                      <button
                        type="button"
                        aria-label="수비군 정보 보기"
                        onClick={() => {
                          soundEngine.playClick();
                          setShowGarrisonInfo((v) => !v);
                        }}
                        className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[10px] font-black transition ${
                          showGarrisonInfo
                            ? "border-amber-300 bg-amber-500/25 text-amber-100"
                            : "border-amber-400/60 bg-amber-950/60 text-amber-200 hover:bg-amber-900/80"
                        }`}
                      >
                        <Info className="h-3 w-3" />
                        <span>{showGarrisonInfo ? "접기" : "정보"}</span>
                      </button>
                    )}
                  </span>
                </div>

                {isMyOwnedTile && protRemainMs > 0 && (
                  <div className="flex items-center justify-between rounded-[2px] border border-teal-400/45 bg-teal-950/55 px-2 py-0.5 text-[10px] font-bold text-teal-200">
                    <span>🛡️ 면전 보호 중</span>
                    <span className="font-mono">
                      {String(protMin).padStart(2, "0")}:{String(protSec).padStart(2, "0")}
                    </span>
                  </div>
                )}

                {!isMyOwnedTile && !isAllyTile && (
                  <div className="flex flex-wrap items-center justify-between gap-1 rounded-[2px] border border-slate-700/75 bg-[#111722]/90 px-2 py-1 text-[10px]">
                    <span className="font-bold text-[#DFC186]">
                      권장 Lv.{readinessGuide.recommendedLevel}
                    </span>
                    <span
                      className={`rounded px-1.5 py-px font-black ${
                        staminaCostEval.isFreeRoadPave
                          ? "bg-emerald-950/90 text-emerald-200"
                          : staminaCostEval.staminaCost === 10
                            ? "bg-sky-950/90 text-sky-200"
                            : "bg-slate-800/90 text-slate-200"
                      }`}
                    >
                      {staminaCostEval.badgeLabel}
                    </span>
                  </div>
                )}

                {!isMyOwnedTile && !isAllyTile && readinessGuide.isTooStrong && (
                  <div className="space-y-1 rounded-[2px] border border-rose-500/60 bg-rose-950/45 px-2 py-1.5 text-[10px]">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-black text-rose-200">
                        ⚠️ {readinessGuide.warningTitle}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setShowImproveTips((v) => !v);
                        }}
                        className="rounded border border-rose-400/60 bg-rose-900/70 px-1.5 py-0.5 text-[9.5px] font-black text-rose-100 hover:bg-rose-800"
                      >
                        {showImproveTips ? "닫기" : "향상 방법"}
                      </button>
                    </div>
                    {showImproveTips && (
                      <div className="space-y-1 border-t border-rose-500/30 pt-1 text-[9.5px] text-rose-100/90">
                        {readinessGuide.improvementActions.slice(0, 3).map((act) => (
                          <p key={act.id}>
                            <strong className="text-amber-200">· {act.label}:</strong> {act.detail}
                          </p>
                        ))}
                        {onOpenMySquad && (
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              onOpenMySquad();
                            }}
                            className="mt-1 w-full rounded border border-amber-400/60 bg-amber-950/80 py-1 text-[10px] font-black text-amber-100 hover:bg-amber-900"
                          >
                            부대 편성 · 장수 육성 바로가기
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {showGarrisonInfo && !isMyOwnedTile && (
                  <div className="space-y-1 rounded-[2px] border border-amber-400/50 bg-[#121822]/96 px-2 py-1.5 text-[10.5px]">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-black text-amber-200">
                        난이도 {garrisonProfile.difficultyLabel} ({Math.round(garrisonProfile.powerModifier * 100)}%)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setPioneerTableOpen(true);
                        }}
                        className="rounded border border-amber-400/55 bg-amber-950/75 px-1.5 py-0.2 text-[9.5px] font-black text-amber-200 hover:bg-amber-900/80"
                      >
                        📊 개척표
                      </button>
                    </div>
                    <div className="font-bold text-[#FFF3D1]">
                      {garrisonProfile.defenderLineup} ({TROOP_LABELS[garrisonProfile.troopType]})
                    </div>
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-emerald-300">
                        약점: {TROOP_LABELS[garrisonProfile.counterTroop]} (+20%)
                      </span>
                      <span className="text-amber-200">번영도 +{prosperityBonus}</span>
                    </div>
                  </div>
                )}

                {!isEnemyHome && (
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className="flex items-center gap-1.5 text-[#C7D1DC]">
                      <Wheat className="h-3.5 w-3.5 text-amber-300" />
                      {tile.isRoad ? "도로 효과" : yieldLabel}
                    </span>
                    <span className="font-mono font-bold text-[#FFF3D1]">
                      {tile.isRoad
                        ? "행군 속도 +30% · 영지 미차지"
                        : yieldLabel === "개척 산출"
                          ? "식량 +20 · 목재 +20/h"
                          : `+${hourlyYield.toLocaleString()}/h`}
                    </span>
                  </div>
                )}

                {/* 내 영토 전용 초경량 내정·도로·개발·포기 퀵 액션 바 */}
                {isMyOwnedTile && (
                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    {onTuntianTile && (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => {
                          soundEngine.playClick();
                          onTuntianTile(tile.q, tile.r);
                        }}
                        className="inline-flex items-center gap-1 rounded-[2px] border border-emerald-400/55 bg-emerald-950/60 px-2 py-0.5 text-[10px] font-bold text-emerald-200 hover:bg-emerald-900/70 disabled:opacity-45"
                      >
                        <Sprout className="h-3 w-3" />
                        둔전 🪙40
                      </button>
                    )}
                    {onDevelopLand && devPlan && (
                      <button
                        type="button"
                        disabled={isPending || !devPlan.canDevelop}
                        title={devPlan.reason ?? `Lv.${devPlan.targetLevel} 토지 개발 도전`}
                        onClick={() => {
                          soundEngine.playClick();
                          onDevelopLand(tile.q, tile.r);
                        }}
                        className="inline-flex items-center gap-1 rounded-[2px] border border-amber-400/60 bg-amber-950/65 px-2 py-0.5 text-[10px] font-bold text-amber-200 hover:bg-amber-900/75 disabled:opacity-40"
                      >
                        🌾 개발 Lv.{devPlan.targetLevel ?? 7}
                      </button>
                    )}
                    {onToggleRoadTile && (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => {
                          soundEngine.playClick();
                          onToggleRoadTile(tile.q, tile.r, !tile.isRoad);
                        }}
                        className="inline-flex items-center gap-1 rounded-[2px] border border-sky-400/55 bg-sky-950/60 px-2 py-0.5 text-[10px] font-bold text-sky-200 hover:bg-sky-900/70 disabled:opacity-45"
                      >
                        <Route className="h-3 w-3" />
                        {tile.isRoad ? "자원 복원" : "도로 전환"}
                      </button>
                    )}
                    {onAbandonTile && (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => {
                          soundEngine.playClick();
                          if (isConfirmingAbandon) {
                            setConfirmAbandonKey(null);
                            onAbandonTile(tile.q, tile.r);
                          } else {
                            setConfirmAbandonKey(tileKey);
                          }
                        }}
                        className={`inline-flex items-center gap-1 rounded-[2px] border px-2 py-0.5 text-[10px] font-bold transition disabled:opacity-45 ${
                          isConfirmingAbandon
                            ? "border-rose-300 bg-rose-700/90 text-white"
                            : "border-rose-400/50 bg-rose-950/55 text-rose-200 hover:bg-rose-900/65"
                        }`}
                      >
                        <Trash2 className="h-3 w-3" />
                        {isConfirmingAbandon ? "포기 확정" : "포기"}
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onOpenFullDetail();
                  }}
                  className="flex w-full items-center justify-center gap-1 rounded-[2px] border border-white/15 bg-white/5 py-1 text-[10px] font-bold text-[#D9C7A3] hover:bg-white/10 hover:text-white"
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  {isMyOwnedTile
                    ? "축성 · 막사 · 상세 보기"
                    : isEnemyHome
                      ? "정찰 · 집결 · 상세 보기"
                      : "정찰 · 상세 보기"}
                </button>
              </>
            )}
          </div>

          {/* 우측 핵심 명령 스택 (모두 MOD-01 DispatchSquadDock 또는 내성/부대 모달로 직행) */}
          <div className="flex flex-col gap-2 sm:col-span-5">
            {isMyHome ? (
              <>
                <button
                  type="button"
                  disabled={isPending || !onOpenMyCastle}
                  onClick={() => {
                    soundEngine.playClick();
                    onOpenMyCastle?.();
                  }}
                  className="flex items-center justify-center gap-2 rounded-[3px] border border-[#F5D380]/80 bg-gradient-to-r from-[#8A6320] via-[#B4842E] to-[#8A6320] px-4 py-2.5 text-sm font-black text-[#FFF7E2] shadow-[0_6px_18px_rgba(0,0,0,0.6)] hover:brightness-110 disabled:opacity-45"
                >
                  <Castle className="h-4 w-4 text-[#FFF1C2]" />
                  <span>내성 입장</span>
                </button>
                <button
                  type="button"
                  disabled={isPending || !onOpenMySquad}
                  onClick={() => {
                    soundEngine.playClick();
                    onOpenMySquad?.();
                  }}
                  className="flex items-center justify-center gap-2 rounded-[3px] border border-[#6E8096]/70 bg-gradient-to-r from-[#1C2532]/95 via-[#253142]/95 to-[#1B2330]/95 px-4 py-2.5 text-sm font-black text-[#F5EBD4] shadow hover:border-[#D4AF37]/80 hover:brightness-110 disabled:opacity-45"
                >
                  <Users className="h-4 w-4 text-[#DFC186]" />
                  <span>부대 편성</span>
                </button>
              </>
            ) : isMyOwnedTile ? (
              <>
                <button
                  type="button"
                  disabled={isPending || !myPlayer || !onSweepTile}
                  onClick={() => {
                    soundEngine.playClick();
                    onSweepTile?.(tile.q, tile.r);
                  }}
                  className="flex items-center justify-center gap-2 rounded-[3px] border border-[#DFC186]/80 bg-gradient-to-r from-[#4A3718] via-[#684E21] to-[#4A3718] px-4 py-2 text-sm font-black text-[#FFF3D1] shadow-[0_6px_18px_rgba(0,0,0,0.55)] hover:brightness-110 disabled:opacity-45"
                >
                  <Swords className="h-4 w-4 text-[#F7DC94]" />
                  <span>소탕</span>
                  <span className="font-mono text-[10px] font-bold text-amber-200/90">
                    +{lv * 15}xp
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isPending || !myPlayer}
                  onClick={() => {
                    soundEngine.playMarchCavalry();
                    onMarchTile(activeSquad?.id ?? "", tile.q, tile.r);
                  }}
                  className="flex items-center justify-center gap-2 rounded-[3px] border border-sky-400/65 bg-gradient-to-r from-[#172536]/95 via-[#1F334A]/95 to-[#172536]/95 px-4 py-2 text-sm font-black text-sky-100 shadow hover:border-sky-300 hover:brightness-110 disabled:opacity-45"
                >
                  <Navigation className="h-4 w-4 text-sky-300" />
                  <span>행군</span>
                </button>
                <button
                  type="button"
                  disabled={isPending || !myPlayer || !onGarrisonTile}
                  onClick={() => {
                    soundEngine.playClick();
                    onGarrisonTile?.(tile.q, tile.r);
                  }}
                  className="flex items-center justify-center gap-2 rounded-[3px] border border-emerald-400/65 bg-gradient-to-r from-[#123027]/95 via-[#194236]/95 to-[#123027]/95 px-4 py-2 text-sm font-black text-emerald-100 shadow hover:border-emerald-300 hover:brightness-110 disabled:opacity-45"
                >
                  <Shield className="h-4 w-4 text-emerald-300" />
                  <span>주둔</span>
                </button>
              </>
            ) : isEnemyHome ? (
              <>
                <button
                  type="button"
                  disabled={isPending || !myPlayer}
                  onClick={() => {
                    soundEngine.playWarDrum();
                    if (onSiegeTile) onSiegeTile(targetQ, targetR);
                    else onOccupyTile(activeSquad?.id ?? "", targetQ, targetR);
                  }}
                  className="flex items-center justify-center gap-2 rounded-[3px] border border-rose-400/80 bg-gradient-to-r from-[#6B1D1B] via-[#8B2622] to-[#6B1D1B] px-4 py-2.5 text-sm font-black text-[#FFF1DC] shadow-[0_6px_18px_rgba(0,0,0,0.6)] hover:brightness-110 disabled:opacity-45"
                >
                  <Flame className="h-4 w-4 text-amber-200" />
                  <span>공성</span>
                </button>
                <button
                  type="button"
                  disabled={isPending || !myPlayer}
                  onClick={() => {
                    soundEngine.playMarchCavalry();
                    onMarchTile(activeSquad?.id ?? "", targetQ, targetR);
                  }}
                  className="flex items-center justify-center gap-2 rounded-[3px] border border-[#6E8096]/70 bg-gradient-to-r from-[#1C2532]/95 via-[#253142]/95 to-[#1B2330]/95 px-4 py-2.5 text-sm font-black text-[#F5EBD4] shadow hover:border-[#D4AF37]/80 hover:brightness-110 disabled:opacity-45"
                >
                  <Shield className="h-4 w-4 text-[#DFC186]" />
                  <span>행군</span>
                </button>
              </>
            ) : isAllyTile ? (
              <>
                <button
                  type="button"
                  disabled={isPending || !myPlayer}
                  onClick={() => {
                    soundEngine.playMarchCavalry();
                    onMarchTile(activeSquad?.id ?? "", tile.q, tile.r);
                  }}
                  className="flex items-center justify-center gap-2 rounded-[3px] border border-sky-400/65 bg-gradient-to-r from-[#172536]/95 via-[#1F334A]/95 to-[#172536]/95 px-4 py-2.5 text-sm font-black text-sky-100 shadow hover:brightness-110 disabled:opacity-45"
                >
                  <Navigation className="h-4 w-4 text-sky-300" />
                  <span>행군</span>
                </button>
                <button
                  type="button"
                  disabled={isPending || !myPlayer || !onGarrisonTile}
                  onClick={() => {
                    soundEngine.playClick();
                    onGarrisonTile?.(tile.q, tile.r);
                  }}
                  className="flex items-center justify-center gap-2 rounded-[3px] border border-emerald-400/65 bg-gradient-to-r from-[#123027]/95 via-[#194236]/95 to-[#123027]/95 px-4 py-2.5 text-sm font-black text-emerald-100 shadow hover:brightness-110 disabled:opacity-45"
                >
                  <Shield className="h-4 w-4 text-emerald-300" />
                  <span>지원 주둔</span>
                </button>
              </>
            ) : tile.terrain === "MOUNTAIN" || tile.terrain === "RIVER" ? (
              <div className="flex flex-col items-center justify-center rounded-[3px] border border-slate-600/80 bg-[#151C26]/95 px-3 py-3 text-center">
                <span className="text-xs font-black text-slate-200">
                  {tile.terrain === "MOUNTAIN" ? "⛰️ 험준한 산맥" : "🌊 대하(강)"}
                </span>
                <span className="mt-1 text-[10.5px] font-bold text-slate-400">
                  이동·점령 불가 지형
                </span>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  disabled={isPending || !myPlayer}
                  onClick={() => {
                    soundEngine.playClick();
                    onOccupyTile(activeSquad?.id ?? "", tile.q, tile.r);
                  }}
                  className="flex items-center justify-center gap-2 rounded-[3px] border border-rose-400/75 bg-gradient-to-r from-[#5B211E] via-[#732A26] to-[#5B211E] px-4 py-2.5 text-sm font-black text-[#FFF1DC] shadow-[0_6px_18px_rgba(0,0,0,0.6)] hover:brightness-110 disabled:opacity-45"
                >
                  <Swords className="h-4 w-4 text-rose-200" />
                  <span>점령</span>
                </button>

                <button
                  type="button"
                  disabled={isPending || !myPlayer}
                  onClick={() => {
                    soundEngine.playMarchCavalry();
                    onMarchTile(activeSquad?.id ?? "", tile.q, tile.r);
                  }}
                  className="flex items-center justify-center gap-2 rounded-[3px] border border-[#6E8096]/70 bg-gradient-to-r from-[#1C2532]/95 via-[#253142]/95 to-[#1B2330]/95 px-4 py-2.5 text-sm font-black text-[#F5EBD4] shadow hover:border-[#D4AF37]/80 hover:brightness-110 disabled:opacity-45"
                >
                  <Shield className="h-4 w-4 text-[#DFC186]" />
                  <span>행군</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* 하단 지역명 + 원형 퀵 버튼 (즐겨찾기 · 정찰 · 전황 · 부지 · 공유) */}
        <div className="flex flex-col items-center gap-1">
          <div className="rounded-full border border-white/15 bg-black/70 px-3 py-0.5 text-[10.5px] font-semibold text-[#E8DEC5]">
            {regionName}
          </div>
          <div className="flex items-center gap-2">
            {myPlayer && onToggleBookmark && (
              <TileBookmarkButton
                bookmarks={myPlayer.bookmarks ?? []}
                q={targetQ}
                r={targetR}
                defaultLabel={`${titleLabel} (${targetQ}, ${targetR})`}
                defaultKind={
                  isEnemyHome || isEnemyOwnedTile
                    ? "ENEMY"
                    : isMyHome || isAllyTile
                      ? "ALLY"
                      : "RESOURCE"
                }
                isPending={isPending}
                onToggleBookmark={onToggleBookmark}
              />
            )}
            {onScoutTile && !isMyHome && !isMyOwnedTile && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setShowGarrisonInfo(true);
                  onScoutTile(targetQ, targetR);
                }}
                title="수비군 정찰"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#BDA06E]/60 bg-[#1B222C]/92 text-[#F3E2BA] shadow hover:border-amber-300 hover:bg-[#273140]"
              >
                <Eye className="h-3.5 w-3.5" />
              </button>
            )}
            {onOpenCoordReports && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onOpenCoordReports(targetQ, targetR);
                }}
                title="이 토지 전황 보기"
                className="relative flex h-8 w-8 items-center justify-center rounded-full border border-[#DFC186]/70 bg-[#272116]/92 text-[#F5D68E] shadow hover:border-amber-300 hover:bg-[#382F1E]"
              >
                <ScrollText className="h-3.5 w-3.5" />
                {coordReportCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 font-mono text-[9px] font-black text-[#121720]">
                    {coordReportCount}
                  </span>
                )}
              </button>
            )}
            {myPlayer && canBuildPlot && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onStartPlot(tile.q, tile.r);
                }}
                title="주성 이전 부지 건설"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#B08956]/70 bg-[#3B2D1F]/92 text-[#F3D28B] shadow hover:border-amber-300 hover:bg-[#523E2A]"
              >
                <Hammer className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onCopyCoord(`${regionName} ${titleLabel} (${targetQ}, ${targetR})`);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1400);
              }}
              title="좌표 공유"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#BDA06E]/60 bg-[#1B222C]/92 text-[#F3E2BA] shadow hover:border-amber-300 hover:bg-[#273140]"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-300" />
              ) : (
                <Share2 className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>
      <CombatGlossaryDrawer
        open={pioneerTableOpen}
        defaultTab="PIONEER"
        onClose={() => setPioneerTableOpen(false)}
      />
    </div>
  );
}
