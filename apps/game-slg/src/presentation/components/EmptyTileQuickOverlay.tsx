"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Eye,
  Hammer,
  Info,
  ScrollText,
  Share2,
  Shield,
  SlidersHorizontal,
  Swords,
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
import {
  resolveEffectiveDefenderPower,
  resolveTileGarrisonWaveCount,
} from "@/domain/services/player-loop-config";
import { buildAutoPaveRouteSummary } from "@/domain/services/cheongyeol-qol-depth";
import {
  getTileProsperityBonus,
  resolveAnyTileGarrisonProfile,
} from "@/domain/services/tile-defender-tiers";
import { TROOP_LABELS, type TroopType } from "@/domain/value-objects/troop-type";
import {
  evaluateSupplyLineEffect,
  rankSquadsForTarget,
} from "@/domain/services/supply-and-counter-policy";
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
  readonly onOpenCoordReports?: (q: number, r: number) => void;
  readonly onToggleAutoRefillOnDispatch?: () => void;
  readonly onQuickRefillSquad?: (squadId: string) => void;
  readonly onQuickChangeSquadTroop?: (squadId: string, troopType: TroopType) => void;
  readonly onOccupyTile: (squadId: string, q: number, r: number) => void;
  readonly onMarchTile: (squadId: string, q: number, r: number) => void;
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
 * MOD-05: 《삼국지: 천하결전》 초경량 토지 정보 미니 카드 & [전황] 직행 오버레이
 * - 맵 시야를 가리지 않는 콤팩트 2단 레이아웃 (부대 선택·만충·예측은 MOD-01 출정 도크에 위임)
 * - 상단 배너 우측 및 하단 퀵 바에서 [전황] 아이콘 클릭 시 해당 좌표 필터 전보함으로 즉시 이동
 */
export function EmptyTileQuickOverlay({
  tile,
  regionName,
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
  onOpenCoordReports,
  onToggleAutoRefillOnDispatch,
  onQuickRefillSquad,
  onQuickChangeSquadTroop,
  onOccupyTile,
  onMarchTile,
  onStartAutoPave,
  onStartPlot,
  onScoutTile,
  onOpenFullDetail,
  onToggleBookmark,
  onCopyCoord,
  onClose,
}: EmptyTileQuickOverlayProps) {
  void myGenerals;
  void autoRefillOnDispatch;
  void infiniteStamina;
  void onToggleAutoRefillOnDispatch;
  void onQuickRefillSquad;
  void onQuickChangeSquadTroop;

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
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setShowGarrisonInfo(false);
  }, [tile.q, tile.r]);

  const supplyEffect = useMemo(
    () => evaluateSupplyLineEffect(hybridSupplyDistance),
    [hybridSupplyDistance]
  );
  const baseGarrisonTroops = resolveEffectiveDefenderPower(tile, null);
  const garrisonTroops = Math.round(baseGarrisonTroops * garrisonProfile.powerModifier);
  const garrisonSquads = resolveTileGarrisonWaveCount(tile, null);
  const prosperityBonus = getTileProsperityBonus(tile.resourceLevel);

  const autoPaveSummary = useMemo(() => {
    if (!activeSquad) return null;
    const rawDist =
      Math.abs(tile.q - activeSquad.currentQ) + Math.abs(tile.r - activeSquad.currentR);
    const effectiveSteps = Math.round(
      autoRoadStepCount > 0
        ? autoRoadStepCount + 1
        : hybridSupplyDistance !== null && hybridSupplyDistance > 0
          ? hybridSupplyDistance
          : rawDist
    );
    if (effectiveSteps < 2) return null;
    return buildAutoPaveRouteSummary({
      fromQ: tile.q - effectiveSteps,
      fromR: tile.r,
      targetQ: tile.q,
      targetR: tile.r,
      squadPower: activeSquad.troopsCount,
      targetDefenderPower: garrisonTroops,
    });
  }, [activeSquad, autoRoadStepCount, hybridSupplyDistance, tile.q, tile.r, garrisonTroops]);

  const titleLabel =
    tile.terrain === "PLAIN" && tile.resourceLevel <= 3
      ? "공터"
      : `${TERRAIN_LABEL[tile.terrain] ?? "공터"} Lv.${tile.resourceLevel}`;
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
    tile.terrain !== "MOUNTAIN" && tile.terrain !== "RIVER" && !plotCooldownLabel;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[74px] z-[30] flex flex-col items-center px-3 pb-1 md:pr-44">
      <div className="pointer-events-auto relative flex w-full max-w-lg flex-col items-center gap-2">
        {/* 상단 중앙 미니 배너: [토지명 Lv.N] + [전황 직행] + [닫기] */}
        <div className="flex items-center gap-2 rounded-[3px] border border-[#BDA06E]/70 bg-gradient-to-r from-[#1A222D]/95 via-[#253040]/98 to-[#1A222D]/95 px-4 py-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.75)]">
          <span className="text-sm font-black tracking-wide text-[#F5E6C4]">{titleLabel}</span>
          <span className="font-mono text-[11px] font-bold text-emerald-300">
            ({tile.q}, {tile.r})
          </span>
          {onOpenCoordReports && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onOpenCoordReports(tile.q, tile.r);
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

        {/* 중단: 좌측 초경량 미니 정보 카드 + 우측 3단 명령 버튼 */}
        <div className="grid w-full grid-cols-1 items-start gap-2 sm:grid-cols-12">
          {/* 좌측 미니 카드 (핵심 지표 2~3줄만 노출) */}
          <div className="slg-frame space-y-1.5 rounded-[3px] border border-[#BDA06E]/55 bg-[#19202B]/92 p-2.5 text-xs backdrop-blur-md sm:col-span-7">
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="flex items-center gap-1.5 text-[#C7D1DC]">
                <Shield className="h-3.5 w-3.5 text-slate-300" />
                수비군
              </span>
              <span className="flex items-center gap-1.5 font-mono font-bold text-[#FFF3D1]">
                {garrisonTroops.toLocaleString()}×{garrisonSquads}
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
              </span>
            </div>

            {showGarrisonInfo && (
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

            <div className="flex items-center justify-between text-[11.5px]">
              <span className="flex items-center gap-1.5 text-[#C7D1DC]">
                <Wheat className="h-3.5 w-3.5 text-amber-300" />
                {yieldLabel}
              </span>
              <span className="font-mono font-bold text-[#FFF3D1]">
                {yieldLabel === "개척 산출"
                  ? "식량 +20 · 목재 +20/h"
                  : `+${hourlyYield.toLocaleString()}/h`}
              </span>
            </div>

            {hybridSupplyDistance !== null && (
              <div className="flex items-center justify-between rounded-[2px] border border-slate-500/40 bg-slate-900/60 px-2 py-0.5 text-[10px] font-bold text-slate-200">
                <span>보급 거리</span>
                <span className="font-mono">{supplyEffect.badgeLabel}</span>
              </div>
            )}

            {autoRoadStepCount > 0 && (
              <div className="rounded-[2px] border border-amber-400/55 bg-amber-950/60 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                🛣️ 자동 도로 연결 · {autoRoadStepCount}칸 경유
              </div>
            )}

            {autoPaveSummary && onStartAutoPave && activeSquad && (
              <div className="flex items-center justify-between gap-1.5 rounded-[2px] border border-cyan-400/40 bg-cyan-950/50 px-2 py-1 text-[10px] font-bold text-cyan-200">
                <span className="truncate">🛤️ {autoPaveSummary.badgeLabel}</span>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => {
                    soundEngine.playClick();
                    onStartAutoPave(activeSquad.id, tile.q, tile.r);
                  }}
                  className="shrink-0 rounded border border-cyan-300/75 bg-cyan-800/80 px-1.5 py-0.5 text-[9.5px] font-black text-white hover:bg-cyan-700 disabled:opacity-50"
                >
                  자동 길뚫기
                </button>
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
              정찰 · 예약 공성 · 상세 보기
            </button>
          </div>

          {/* 우측 3단 세로 명령 스택: 점령 / 행군 / 부지 */}
          <div className="flex flex-col gap-1.5 sm:col-span-5">
            <button
              type="button"
              disabled={isPending || !myPlayer}
              onClick={() => {
                soundEngine.playClick();
                if (activeSquad) onOccupyTile(activeSquad.id, tile.q, tile.r);
                else onOpenFullDetail();
              }}
              className="flex items-center justify-between gap-2 rounded-[3px] border border-rose-400/70 bg-gradient-to-r from-[#5B211E] via-[#732A26] to-[#5B211E] px-3.5 py-2 text-xs font-black text-[#FFF1DC] shadow-[0_6px_18px_rgba(0,0,0,0.6)] hover:brightness-110 disabled:opacity-45"
            >
              <span className="flex items-center gap-2">
                <Swords className="h-3.5 w-3.5 text-rose-200" />
                <span>{autoRoadStepCount > 0 ? "자동 도로 점령" : "점령"}</span>
              </span>
              {autoRoadStepCount > 0 && (
                <span className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-[9.5px] text-amber-200">
                  {autoRoadStepCount + 1}단계
                </span>
              )}
            </button>

            <button
              type="button"
              disabled={isPending || !myPlayer}
              onClick={() => {
                soundEngine.playMarchCavalry();
                if (activeSquad) onMarchTile(activeSquad.id, tile.q, tile.r);
                else onOpenFullDetail();
              }}
              className="flex items-center gap-2 rounded-[3px] border border-[#6E8096]/65 bg-gradient-to-r from-[#1C2532]/95 via-[#253142]/95 to-[#1B2330]/95 px-3.5 py-2 text-xs font-black text-[#F5EBD4] shadow hover:border-[#D4AF37]/80 hover:brightness-110 disabled:opacity-45"
            >
              <Shield className="h-3.5 w-3.5 text-[#DFC186]" />
              <span>행군</span>
            </button>

            <button
              type="button"
              disabled={!myPlayer || !canBuildPlot}
              onClick={() => {
                soundEngine.playClick();
                onStartPlot(tile.q, tile.r);
              }}
              className="flex items-center justify-between rounded-[3px] border border-[#B08956]/75 bg-gradient-to-r from-[#4B3926] via-[#5E472F] to-[#4B3926] px-3.5 py-2 text-xs font-black text-[#FFF1D2] shadow hover:border-[#E5C27D] hover:brightness-110 disabled:opacity-45"
            >
              <span className="flex items-center gap-2">
                <Hammer className="h-3.5 w-3.5 text-[#F3D28B]" />
                <span>부지</span>
              </span>
              <span className="text-[9.5px] font-bold text-amber-200/85">
                {plotCooldownLabel ? `쿨 ${plotCooldownLabel}` : "이전"}
              </span>
            </button>
          </div>
        </div>

        {/* 하단 지역명 + 원형 퀵 버튼 (즐겨찾기 · 정찰 · 전황 · 공유) */}
        <div className="flex flex-col items-center gap-1">
          <div className="rounded-full border border-white/15 bg-black/70 px-3 py-0.5 text-[10.5px] font-semibold text-[#E8DEC5]">
            {regionName}
          </div>
          <div className="flex items-center gap-2">
            {myPlayer && onToggleBookmark && (
              <TileBookmarkButton
                bookmarks={myPlayer.bookmarks ?? []}
                q={tile.q}
                r={tile.r}
                defaultLabel={`${titleLabel} (${tile.q}, ${tile.r})`}
                defaultKind="RESOURCE"
                isPending={isPending}
                onToggleBookmark={onToggleBookmark}
              />
            )}
            {onScoutTile && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setShowGarrisonInfo(true);
                  onScoutTile(tile.q, tile.r);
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
                  onOpenCoordReports(tile.q, tile.r);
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
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onCopyCoord(`${regionName} ${titleLabel} (${tile.q}, ${tile.r})`);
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
