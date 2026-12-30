"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Clock, Shield, Swords, Users, X, Zap } from "lucide-react";
import type {
  HexTileEntity,
  PlayerEntity,
  PlayerGeneralEntity,
  SquadEntity,
} from "@/domain/entities/game-models";
import {
  calculateLoopStaminaCost,
  calculateUnifiedMarchDurationSeconds,
  formatMarchSecondsLabel,
  resolveEffectiveDefenderPower,
} from "@/domain/services/player-loop-config";
import { planServerSmartRefill } from "@/domain/services/smart-refill-plan";
import { estimateBattleOdds } from "@/domain/services/synergy-and-formation";
import { resolveAnyTileGarrisonProfile } from "@/domain/services/tile-defender-tiers";
import { calculateMarchMorale } from "@/domain/services/morale-and-wounded";
import { TROOP_LABELS, type TroopType } from "@/domain/value-objects/troop-type";
import { resolveGeneralPortraitUrl } from "../assets/portrait-resolver";
import { soundEngine } from "../assets/sound-engine";

export type DispatchDockMode =
  | "OCCUPY"
  | "MARCH"
  | "SWEEP"
  | "GARRISON"
  | "DEVELOP"
  | "SIEGE"
  | "SIEGE_FOUNDATION"
  | "SIEGE_MAIN"
  | "SIEGE_DEMO";

export interface DispatchDockTarget {
  readonly tile: HexTileEntity;
  readonly mode: DispatchDockMode;
  readonly autoRoadStepCount: number;
  readonly regionLabel: string;
  readonly siegeCampId?: string;
}

interface DispatchSquadDockProps {
  readonly target: DispatchDockTarget;
  readonly myPlayer: PlayerEntity;
  readonly mySquads: ReadonlyArray<SquadEntity>;
  readonly myGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly speedMultiplier: number;
  readonly isPending: boolean;
  readonly infiniteStamina?: boolean;
  readonly onQuickRefillSquad: (squadId: string) => void;
  readonly onQuickChangeSquadTroop?: (squadId: string, troopType: TroopType) => void;
  readonly onOpenSquadModal: () => void;
  readonly onOpenCastleModal: () => void;
  readonly onConfirmDispatch: (squadId: string, q: number, r: number, autoReturn: boolean) => void;
  readonly onClose: () => void;
}

const TROOP_SHORT_ICON: Record<TroopType, string> = {
  CAVALRY: "🐎",
  SHIELD: "🛡️",
  ARCHER: "🏹",
  SPEAR: "🔱",
  SIEGE: "⚙️",
};

const RESOURCE_LABEL: Record<string, string> = {
  FOOD: "식량지",
  WOOD: "목재지",
  IRON: "철광지",
  STONE: "석재지",
  GOLD: "금광지",
  NONE: "황무지",
};

/**
 * 《삼국지: 천하결전》 스타일 하단 가로 부대 선택 & 예비군 충원(빠른 보충) 출정 도크
 * - 토지 클릭 → [점령/행군] 선택 시 하단에 부대 초상화 카드를 가로로 배치
 * - 손실 부대 선택 시 [출정] 버튼 바로 왼쪽에 [예비군 충원 / 빠른 보충] 1클릭 버튼 노출
 * - 충원 완료 즉시 부대 병력이 갱신되며 만충 시 버튼이 사라지고 [출정]만 깔끔하게 유지
 */
export function DispatchSquadDock({
  target,
  myPlayer,
  mySquads,
  myGenerals,
  speedMultiplier,
  isPending,
  infiniteStamina = false,
  onQuickRefillSquad,
  onQuickChangeSquadTroop,
  onOpenSquadModal,
  onOpenCastleModal,
  onConfirmDispatch,
  onClose,
}: DispatchSquadDockProps) {
  const { tile, mode, regionLabel } = target;

  const sortedSquads = useMemo(
    () => [...mySquads].sort((a, b) => a.slotIndex - b.slotIndex),
    [mySquads]
  );

  const defaultSquadId = useMemo(() => {
    const idleWithCmd = sortedSquads.find(
      (s) => (s.status === "IDLE" || s.status === "GARRISONED") && Boolean(s.commanderPgId)
    );
    return idleWithCmd?.id ?? sortedSquads[0]?.id ?? "";
  }, [sortedSquads]);

  const [selectedSquadId, setSelectedSquadId] = useState<string>(defaultSquadId);
  const [autoReturn, setAutoReturn] = useState<boolean>(mode === "OCCUPY" || mode === "SIEGE");

  const activeSquad = useMemo(
    () => sortedSquads.find((s) => s.id === selectedSquadId) ?? sortedSquads[0] ?? null,
    [sortedSquads, selectedSquadId]
  );

  const generalsById = useMemo(
    () => new Map(myGenerals.map((g) => [g.id, g])),
    [myGenerals]
  );

  const activeCommander = activeSquad?.commanderPgId
    ? generalsById.get(activeSquad.commanderPgId) ?? null
    : null;

  const garrisonProfile = useMemo(
    () =>
      resolveAnyTileGarrisonProfile({
        q: tile.q,
        r: tile.r,
        resourceLevel: tile.resourceLevel,
      }),
    [tile.q, tile.r, tile.resourceLevel]
  );
  const garrisonTroops = Math.round(
    resolveEffectiveDefenderPower(tile, null) * garrisonProfile.powerModifier
  );

  const refillPlan = useMemo(() => {
    if (!activeSquad) return null;
    return planServerSmartRefill({
      squadTroops: activeSquad.troopsCount,
      squadMaxTroops: activeSquad.maxTroops,
      reserveTroops: myPlayer.reserveTroops,
      woundedTroops: myPlayer.woundedTroops ?? 0,
      resources: {
        food: myPlayer.resources.food,
        wood: myPlayer.resources.wood,
        iron: myPlayer.resources.iron,
      },
    });
  }, [activeSquad, myPlayer.reserveTroops, myPlayer.woundedTroops, myPlayer.resources.food, myPlayer.resources.wood, myPlayer.resources.iron]);

  const marchMeta = useMemo(() => {
    if (!activeSquad) return null;
    const dist = Math.max(
      1,
      Math.abs(tile.q - activeSquad.currentQ) + Math.abs(tile.r - activeSquad.currentR)
    );
    const marchSeconds = calculateUnifiedMarchDurationSeconds({
      distanceTiles: dist,
      speedMultiplier,
    });
    const staminaCost = calculateLoopStaminaCost({
      distanceTiles: dist,
      includeBattle: mode === "OCCUPY" || mode === "SIEGE" || mode === "SWEEP" || mode === "DEVELOP",
    });
    const squadGeneralIds = [
      activeSquad.commanderPgId,
      activeSquad.vice1PgId,
      activeSquad.vice2PgId,
    ].filter((id): id is string => Boolean(id));
    const squadGenerals = squadGeneralIds
      .map((id) => generalsById.get(id))
      .filter((g): g is PlayerGeneralEntity => Boolean(g));
    const morale = calculateMarchMorale(dist, false);
    const odds = estimateBattleOdds({
      squad: activeSquad,
      squadGenerals,
      targetTile: { ...tile, garrisonPower: garrisonTroops },
      targetCity: null,
      morale,
    });
    return { dist, marchSeconds, staminaCost, odds };
  }, [activeSquad, tile, speedMultiplier, mode, generalsById, garrisonTroops]);

  const canRefillActive = Boolean(
    activeSquad &&
      activeSquad.status === "IDLE" &&
      activeSquad.maxTroops > 0 &&
      refillPlan &&
      !refillPlan.isAlreadyFull
  );

  const isSquadDispatchable = Boolean(
    activeSquad &&
      (activeSquad.status === "IDLE" || activeSquad.status === "GARRISONED") &&
      Boolean(activeSquad.commanderPgId)
  );

  const isTroopsTooLow = Boolean(activeSquad && activeSquad.troopsCount < 100);
  const isStaminaShort = Boolean(
    !infiniteStamina &&
      activeCommander &&
      marchMeta &&
      activeCommander.stamina < marchMeta.staminaCost
  );

  const canDispatchNow = Boolean(
    isSquadDispatchable && !isTroopsTooLow && !isStaminaShort && !isPending
  );

  const tileTitle = `${tile.resourceLevel > 0 ? `Lv.${tile.resourceLevel} ` : ""}${
    RESOURCE_LABEL[tile.resourceType ?? "NONE"] ?? "영지"
  } (${tile.q}, ${tile.r})`;

  return (
    <div className="fixed inset-x-0 bottom-0 z-[36] border-t-2 border-[#D4AF37]/80 bg-gradient-to-b from-[#151C26]/98 via-[#0F151E]/98 to-[#090D14]/99 text-[#F5EBD4] shadow-[0_-14px_40px_rgba(0,0,0,0.85)] backdrop-blur-md">
      <div className="mx-auto max-w-6xl px-3 py-2.5 sm:px-5 sm:py-3">
        {/* 상단 헤더 바 */}
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-[#D4AF37]/25 pb-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-black tracking-wide text-[#F7DC94]">
              출정할 부대를 선택하세요.
            </span>
            <span className="rounded-[2px] border border-[#D4AF37]/45 bg-[#231B0E]/90 px-2 py-0.5 text-[11px] font-bold text-[#F3D28B]">
              {mode === "OCCUPY"
                ? "⚔️ 점령"
                : mode === "SIEGE"
                  ? "🔥 공성"
                  : mode === "SIEGE_FOUNDATION"
                    ? "⛺ 공성 부지 점령"
                    : mode === "SIEGE_MAIN"
                      ? "⚔️ 주력 공견대 위탁"
                      : mode === "SIEGE_DEMO"
                        ? "🔨 공성 철거대 위탁"
                        : mode === "SWEEP"
                          ? "⚔️ 소탕"
                          : mode === "GARRISON"
                            ? "🛡️ 주둔"
                            : mode === "DEVELOP"
                              ? "🌾 토지 개발"
                              : "🚩 행군"}{" "}
              · {tileTitle}
            </span>
            <span className="hidden text-[11px] text-slate-300 md:inline">
              {regionLabel}
            </span>
            {marchMeta && (mode === "OCCUPY" || mode === "SIEGE" || mode === "DEVELOP") && (
              <span
                className={`rounded-[2px] border px-1.5 py-0.5 font-mono text-[10.5px] font-black ${
                  marchMeta.odds.winRatePercent >= 70
                    ? "border-emerald-400/60 bg-emerald-950/65 text-emerald-200"
                    : marchMeta.odds.winRatePercent >= 45
                      ? "border-amber-400/60 bg-amber-950/65 text-amber-200"
                      : "border-rose-400/65 bg-rose-950/70 text-rose-200"
                }`}
              >
                예상 승률 {marchMeta.odds.winRatePercent}%
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="rounded-[2px] border border-emerald-400/40 bg-emerald-950/50 px-2 py-1 font-mono text-[10.5px] font-bold text-emerald-200">
              보유 예비병 {myPlayer.reserveTroops.toLocaleString()}
              {(myPlayer.woundedTroops ?? 0) > 0
                ? ` · 부상 ${(myPlayer.woundedTroops ?? 0).toLocaleString()}`
                : ""}
            </span>

            {activeSquad &&
              activeSquad.status === "IDLE" &&
              onQuickChangeSquadTroop &&
              garrisonProfile.counterTroop &&
              activeSquad.troopType !== garrisonProfile.counterTroop && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => {
                    soundEngine.playClick();
                    onQuickChangeSquadTroop(activeSquad.id, garrisonProfile.counterTroop);
                  }}
                  className="rounded-[2px] border border-sky-400/70 bg-sky-950/75 px-2 py-1 text-[10.5px] font-black text-sky-200 hover:bg-sky-900/80 disabled:opacity-45"
                >
                  🔄 {TROOP_LABELS[garrisonProfile.counterTroop]} 전환
                </button>
              )}

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onOpenSquadModal();
              }}
              className="flex items-center gap-1 rounded-[2px] border border-[#D4AF37]/50 bg-[#1B2330] px-2.5 py-1 text-[11px] font-bold text-[#F3D28B] hover:bg-[#273244]"
            >
              <Users className="h-3.5 w-3.5" />
              편성
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              aria-label="부대 선택 닫기"
              className="rounded-[2px] border border-slate-600/70 bg-slate-900/80 p-1 text-slate-300 hover:border-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 메인 가로 레이아웃: 좌측 부대 초상화 카드 리스트 + 우측 [빠른 보충(예비군 충원)] & [출정] */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          {/* 부대 초상화 카드 열 */}
          <div className="flex flex-1 items-stretch gap-2 overflow-x-auto pb-1">
            {sortedSquads.map((sq) => {
              const cmd = sq.commanderPgId ? generalsById.get(sq.commanderPgId) ?? null : null;
              const isSelected = activeSquad?.id === sq.id;
              const isDamaged = sq.maxTroops > 0 && sq.troopsCount < sq.maxTroops;
              const isReady = (sq.status === "IDLE" || sq.status === "GARRISONED") && Boolean(cmd);
              const portraitUrl = cmd ? resolveGeneralPortraitUrl(cmd.general) : null;
              const statusLabel =
                sq.status === "IDLE"
                  ? isDamaged
                    ? "보충 필요"
                    : "대기 중"
                  : sq.status === "GARRISONED"
                    ? "주둔 중"
                    : sq.status === "MARCHING"
                      ? "행군 중"
                      : "귀환 중";

              return (
                <button
                  key={sq.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setSelectedSquadId(sq.id);
                  }}
                  className={`group relative flex w-[112px] shrink-0 flex-col overflow-hidden rounded-[3px] border text-left transition-all ${
                    isSelected
                      ? "-translate-y-1 border-[#F7DC94] bg-[#211A10] shadow-[0_0_18px_rgba(245,211,128,0.45)]"
                      : isReady
                        ? "border-[#4A5B6E]/80 bg-[#121923] hover:border-[#C9A660]/75"
                        : "border-slate-700/70 bg-[#0D1219]/80 opacity-70"
                  }`}
                >
                  {/* 상단 상태 띠 */}
                  <div
                    className={`flex items-center justify-between px-1.5 py-0.5 text-[9.5px] font-black ${
                      sq.status === "IDLE"
                        ? isDamaged
                          ? "bg-amber-950/90 text-amber-200"
                          : "bg-emerald-950/90 text-emerald-200"
                        : sq.status === "GARRISONED"
                          ? "bg-sky-950/90 text-sky-200"
                          : "bg-slate-800/95 text-slate-300"
                    }`}
                  >
                    <span>{statusLabel}</span>
                    <span>{TROOP_SHORT_ICON[sq.troopType]}</span>
                  </div>

                  {/* 장수 초상화 영역 */}
                  <div className="relative h-[74px] w-full overflow-hidden bg-gradient-to-b from-[#1E2736] to-[#0E141D]">
                    {portraitUrl ? (
                      <img
                        src={portraitUrl}
                        alt={cmd?.general.name ?? sq.name}
                        className="h-full w-full object-cover object-top transition-transform group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[11px] font-bold text-slate-500">
                        미편성
                      </div>
                    )}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-1.5 pb-1 pt-3">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-[11px] font-black text-[#FFF7E2]">
                          {cmd ? cmd.general.name : sq.name}
                        </span>
                        {cmd && (
                          <span className="shrink-0 font-mono text-[9.5px] font-bold text-[#F3D28B]">
                            Lv.{cmd.level}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 하단 병력 표시 */}
                  <div className="flex items-center justify-between border-t border-white/10 bg-[#0B1017] px-1.5 py-1 font-mono text-[10px]">
                    <span className="text-slate-400">병력</span>
                    <span
                      className={`font-black ${
                        sq.troopsCount < 100
                          ? "text-rose-400"
                          : isDamaged
                            ? "text-amber-300"
                            : "text-emerald-300"
                      }`}
                    >
                      {sq.troopsCount.toLocaleString()}
                      <span className="text-[8.5px] font-normal text-slate-500">
                        /{sq.maxTroops.toLocaleString()}
                      </span>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* 우측 컨트롤: 체력/시간 + [예비군 충원 / 빠른 보충] + [출정] */}
          <div className="flex shrink-0 flex-col gap-1.5 lg:min-w-[330px]">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-white/10 bg-black/35 px-2.5 py-1 text-[11px]">
              <span className="flex items-center gap-1 font-mono">
                <Zap className="h-3.5 w-3.5 text-amber-300" />
                체력{" "}
                <strong className={isStaminaShort ? "text-rose-400" : "text-emerald-300"}>
                  {activeCommander ? activeCommander.stamina : 0}
                </strong>
                <span className="text-slate-400">
                  ({infiniteStamina ? "무소모" : `-${marchMeta?.staminaCost ?? 15}`})
                </span>
              </span>
              <span className="flex items-center gap-1 font-mono text-slate-200">
                <Clock className="h-3.5 w-3.5 text-sky-300" />
                시간{" "}
                <strong className="text-sky-200">
                  {marchMeta ? formatMarchSecondsLabel(marchMeta.marchSeconds) : "--"}
                </strong>
              </span>
              {mode === "OCCUPY" || mode === "SIEGE" ? (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setAutoReturn((prev) => !prev);
                  }}
                  className="rounded border border-slate-600/70 bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-200 hover:border-[#D4AF37]/70"
                >
                  {autoReturn ? (mode === "SIEGE" ? "🏠 공성 후 귀환" : "🏠 점령 후 귀환") : "⛺ 현지 주둔"}
                </button>
              ) : mode === "SWEEP" ? (
                <span className="rounded border border-amber-500/45 bg-amber-950/70 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                  ✨ 경험치 +{Math.max(1, tile.resourceLevel) * 15} · 자동 귀환
                </span>
              ) : mode === "GARRISON" ? (
                <span className="rounded border border-emerald-500/45 bg-emerald-950/70 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                  🛡️ 해당 영토 방어 배치
                </span>
              ) : mode === "DEVELOP" ? (
                <span className="rounded border border-amber-500/45 bg-amber-950/70 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                  🌾 승급 전투 · 자동 귀환
                </span>
              ) : mode === "SIEGE_FOUNDATION" ? (
                <span className="rounded border border-amber-500/50 bg-amber-950/75 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                  ⛺ 수비군 100×1 · 점령 후 대영 축성
                </span>
              ) : mode === "SIEGE_MAIN" ? (
                <span className="rounded border border-rose-500/50 bg-rose-950/75 px-1.5 py-0.5 text-[10px] font-bold text-rose-200">
                  ⚔️ 성문 수비군 우선 격파 위탁
                </span>
              ) : mode === "SIEGE_DEMO" ? (
                <span className="rounded border border-amber-500/50 bg-amber-950/75 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                  🔨 성문 내구도 집중 철거 위탁
                </span>
              ) : (
                <span className="rounded border border-sky-500/45 bg-sky-950/70 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                  ⛺ 도착 후 대기
                </span>
              )}
            </div>

            <div className="flex items-stretch gap-2">
              {/* ★ 영상 핵심: 선택 부대 병력 부족 시 [출정] 왼쪽에 [예비군 충원 / 빠른 보충] 버튼 노출! */}
              {canRefillActive && activeSquad && refillPlan && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => {
                    soundEngine.playClick();
                    if (refillPlan.canRefillAny) {
                      onQuickRefillSquad(activeSquad.id);
                    } else {
                      onOpenCastleModal();
                    }
                  }}
                  className={`flex flex-1 flex-col items-center justify-center rounded-[3px] border px-3 py-2 text-center shadow transition hover:brightness-110 disabled:opacity-45 ${
                    refillPlan.canRefillAny
                      ? "border-[#56B895]/85 bg-gradient-to-b from-[#174036] via-[#12322A] to-[#0D251F] text-emerald-100"
                      : "border-rose-400/75 bg-gradient-to-b from-[#451A1C] to-[#2B1012] text-rose-100"
                  }`}
                >
                  <span className="flex items-center gap-1 font-mono text-xs font-black">
                    {refillPlan.canRefillAny ? (
                      <>
                        <Shield className="h-3.5 w-3.5 text-emerald-300" />
                        +{refillPlan.totalAdded.toLocaleString()}명
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-3.5 w-3.5 text-rose-300" />
                        징병 필요
                      </>
                    )}
                  </span>
                  <span className="text-[11px] font-black tracking-wide">
                    {refillPlan.canRefillAny ? refillPlan.modeLabel : "내성 징병 열기"}
                  </span>
                  <span className="text-[9.5px] opacity-85">
                    {refillPlan.canRefillAny
                      ? refillPlan.recruitAmount > 0 || refillPlan.healWounded > 0
                        ? `예비${refillPlan.fromReserve} · 치료${refillPlan.healWounded} · 징병${refillPlan.recruitAmount}`
                        : "보유 예비병 즉시 투입"
                      : `${refillPlan.shortageResources.join("·") || "자원"} 부족`}
                  </span>
                </button>
              )}

              {/* 우측 대형 황금 [출정] 버튼 */}
              <button
                type="button"
                disabled={!canDispatchNow}
                onClick={() => {
                  if (!activeSquad) return;
                  soundEngine.playMarchCavalry();
                  onConfirmDispatch(activeSquad.id, tile.q, tile.r, autoReturn);
                }}
                className="flex flex-[1.2] flex-col items-center justify-center rounded-[3px] border-2 border-[#F5D380]/90 bg-gradient-to-b from-[#C79A45] via-[#A97B2C] to-[#7D5718] px-5 py-2.5 text-sm font-black text-[#1A1205] shadow-[0_6px_20px_rgba(199,154,69,0.45)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:border-slate-600 disabled:from-slate-800 disabled:via-slate-800 disabled:to-slate-900 disabled:text-slate-400 disabled:shadow-none"
              >
                <span className="flex items-center gap-1.5 text-base font-black tracking-wider">
                  <Swords className="h-4 w-4" />
                  {isTroopsTooLow
                    ? "병력 보충 필요"
                    : isStaminaShort
                      ? "체력 부족"
                      : !isSquadDispatchable
                        ? "출정 불가"
                        : mode === "SWEEP"
                          ? "소탕 출정"
                          : mode === "GARRISON"
                            ? "주둔 출정"
                            : mode === "DEVELOP"
                              ? "개발 출정"
                              : mode === "SIEGE"
                                ? "공성 출정"
                                : mode === "SIEGE_FOUNDATION"
                                  ? "부지 점령"
                                  : mode === "SIEGE_MAIN"
                                    ? "주력 위탁"
                                    : mode === "SIEGE_DEMO"
                                      ? "철거 위탁"
                                      : mode === "MARCH"
                                        ? "행군 출정"
                                        : "출정"}
                </span>
                {activeSquad && (
                  <span className="text-[10px] font-bold opacity-85">
                    {activeSquad.name} · {activeSquad.troopsCount.toLocaleString()}명
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
