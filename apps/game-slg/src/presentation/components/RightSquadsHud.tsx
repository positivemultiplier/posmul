"use client";

import { useState } from "react";
import { Compass, RotateCcw, Settings2, Swords, Zap } from "lucide-react";
import { useSharedNowMs } from "../hooks/useSharedClock";
import type { MarchEntity, PlayerEntity, PlayerGeneralEntity, SquadEntity } from "@/domain/entities/game-models";
import {
  classifySquadDeployments,
  type ActiveExpeditionRun,
} from "@/domain/services/operations-and-events-policy";
import { PLAYER_LOOP_NUMBERS } from "@/domain/services/player-loop-config";
import {
  evaluateSquadHudReadiness,
  getTroopHudBadgeMeta,
} from "@/domain/services/squad-hud-badge-policy";
import { resolveGeneralPortraitUrl } from "../assets/portrait-resolver";
import { soundEngine } from "../assets/sound-engine";
import { resolveLiveMarchFocusCoord } from "../canvas/hud-overlay-renderer";

interface RightSquadsHudProps {
  readonly myPlayer?: PlayerEntity | null;
  readonly homeCoord?: { readonly q: number; readonly r: number } | null;
  readonly squads: ReadonlyArray<SquadEntity>;
  readonly myGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly activeMarches: ReadonlyArray<MarchEntity>;
  readonly capturingSquadIds?: ReadonlyArray<string>;
  readonly activeExpedition?: ActiveExpeditionRun | null;
  readonly isPending?: boolean;
  readonly onFocusCoord: (q: number, r: number) => void;
  readonly onOpenSquadModal: () => void;
  readonly onRecallSquad?: (squadId: string) => void;
  readonly onReplenishSquad?: (squad: SquadEntity) => void;
  readonly onReplenishAllSquads?: (squads: ReadonlyArray<SquadEntity>) => void;
}

function formatShortEta(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return m > 0 ? `${m}:${String(rem).padStart(2, "0")}` : `${rem}초`;
}

/**
 * 삼국지: 천하결전 기준 우측 무장 초상 세로 열 (C-6 · C-7)
 * - 보유 무장 초상을 세로로 배치하고 체력바(0~100)와 상태(대기/출진/주둔/교전/귀환) 표시
 * - 초상 클릭 시 해당 부대(또는 본성) 좌표로 즉시 지도 이동
 */
export function RightSquadsHud({
  myPlayer = null,
  homeCoord = null,
  squads,
  myGenerals,
  activeMarches,
  capturingSquadIds = [],
  activeExpedition = null,
  isPending = false,
  onFocusCoord,
  onOpenSquadModal,
  onRecallSquad,
  onReplenishSquad,
  onReplenishAllSquads,
}: RightSquadsHudProps) {
  const nowMs = useSharedNowMs(500);
  const [openMenuSquadId, setOpenMenuSquadId] = useState<string | null>(null);

  const pgById = new Map(myGenerals.map((pg) => [pg.id, pg]));
  const activeExpSet = activeExpedition ? new Set([activeExpedition.squadId]) : new Set<string>();
  const capturingSet = new Set(capturingSquadIds);
  const deployment = classifySquadDeployments({
    squads,
    activeMarches,
    activeExpeditionSquadIds: activeExpSet,
    nowMs,
  });

  // A-1 단일 출처: 실제 편성된 부대(classifySquadDeployments)만 우측 세로 열에 표시!
  const squadEntries = deployment.rows.map((row) => {
    const commander = row.squad.commanderPgId ? pgById.get(row.squad.commanderPgId) ?? null : null;
    return {
      key: row.squad.id,
      squad: row.squad,
      commander,
      march: row.march,
      unifiedState: row.state,
      unifiedLabel: row.stateLabel,
    };
  });

  const entries = squadEntries.slice(0, 5);
  if (entries.length === 0) return null;

  const reserveTroops = Math.max(0, myPlayer?.reserveTroops ?? 0);
  const damagedIdleSquads = entries
    .filter(
      (e) =>
        e.unifiedState === "IDLE" &&
        Boolean(e.squad.commanderPgId) &&
        e.squad.troopsCount < e.squad.maxTroops
    )
    .map((e) => e.squad);

  return (
    <div className="pointer-events-auto flex flex-col items-end gap-1.5 overflow-visible pr-0.5">
      {(onReplenishAllSquads || onReplenishSquad) && damagedIdleSquads.length >= 2 && reserveTroops > 0 && (
        <button
          type="button"
          disabled={isPending}
          onClick={() => {
            soundEngine.playClick();
            if (onReplenishAllSquads) {
              onReplenishAllSquads(damagedIdleSquads);
            } else if (onReplenishSquad) {
              damagedIdleSquads.forEach((sq) => onReplenishSquad(sq));
            }
          }}
          title={`예비병 ${reserveTroops.toLocaleString()}명에서 손실 부대 ${damagedIdleSquads.length}개 일괄 보충`}
          className="mb-0.5 flex items-center gap-1 rounded-full border border-emerald-400/75 bg-emerald-950/92 px-2 py-0.5 text-[9px] font-black text-emerald-100 shadow-md transition hover:bg-emerald-900 disabled:opacity-45"
        >
          <Zap className="h-2.5 w-2.5 text-amber-300" />
          일괄 보충 ({damagedIdleSquads.length})
        </button>
      )}
      {entries.map(({ key, squad, commander, march, unifiedState, unifiedLabel }) => {
        const isCapturing = Boolean(squad && capturingSet.has(squad.id));
        const isRematch = unifiedState === "CLASHING";
        const isOutgoing = unifiedState === "MARCHING";
        const isGarrisoned = unifiedState === "GARRISONED";
        const canRecall = Boolean(squad && onRecallSquad && (isGarrisoned || isRematch || isOutgoing));

        const statusLabel = isCapturing ? "점령 진행" : unifiedLabel;
        const statusCls = isCapturing
          ? "border-amber-400 bg-amber-950/95 text-amber-200 animate-pulse"
          : unifiedState === "CLASHING"
            ? "border-rose-400 bg-rose-950/95 text-rose-100 animate-pulse"
            : unifiedState === "RETURNING"
              ? "border-emerald-400 bg-emerald-950/95 text-emerald-200"
              : unifiedState === "MARCHING"
                ? "border-sky-400 bg-sky-950/95 text-sky-200"
                : unifiedState === "GARRISONED"
                  ? "border-emerald-400/80 bg-emerald-950/90 text-amber-200"
                  : unifiedState === "EXPEDITION"
                    ? "border-amber-400/80 bg-amber-950/90 text-amber-200"
                    : "border-slate-500/80 bg-[#1B2430] text-slate-200";

        const stamina = Math.max(
          0,
          Math.min(PLAYER_LOOP_NUMBERS.MAX_STAMINA, Math.round(commander?.stamina ?? PLAYER_LOOP_NUMBERS.MAX_STAMINA))
        );
        const staminaPct = Math.round((stamina / PLAYER_LOOP_NUMBERS.MAX_STAMINA) * 100);
        const portraitUrl = commander?.general ? resolveGeneralPortraitUrl(commander.general) : null;
        const displayName = commander?.general.name ?? (squad ? `${squad.slotIndex}군` : "무장");

        const isIdleAtCastle = unifiedState === "IDLE" && Boolean(squad?.commanderPgId);
        const isMenuOpen = openMenuSquadId === squad.id && isIdleAtCastle;
        const effectiveHomeQ = homeCoord?.q ?? myPlayer?.homeQ;
        const effectiveHomeR = homeCoord?.r ?? myPlayer?.homeR;

        const handlePortraitClick = () => {
          soundEngine.playClick();
          if (!squad || !squad.commanderPgId) {
            onOpenSquadModal();
            return;
          }
          if (isIdleAtCastle) {
            setOpenMenuSquadId((prev) => (prev === squad.id ? null : squad.id));
            return;
          }
          setOpenMenuSquadId(null);
          if (march) {
            const livePt = resolveLiveMarchFocusCoord(march, nowMs);
            onFocusCoord(livePt.q, livePt.r);
          } else if (squad.status === "GARRISONED" && squad.currentQ !== null && squad.currentR !== null) {
            onFocusCoord(squad.currentQ, squad.currentR);
          } else if (effectiveHomeQ !== undefined && effectiveHomeR !== undefined) {
            onFocusCoord(effectiveHomeQ, effectiveHomeR);
          } else if (squad.currentQ !== null && squad.currentR !== null) {
            onFocusCoord(squad.currentQ, squad.currentR);
          } else {
            onOpenSquadModal();
          }
        };

        const troopsCount = squad?.troopsCount ?? 0;
        const maxTroops = Math.max(1, squad?.maxTroops ?? 1000);
        const troopsPct = Math.max(0, Math.min(100, Math.round((troopsCount / maxTroops) * 100)));
        const isDamaged = Boolean(squad?.commanderPgId) && troopsCount < maxTroops;
        const troopBadge = getTroopHudBadgeMeta(squad?.troopType);
        const readiness = evaluateSquadHudReadiness({
          hasCommander: Boolean(squad?.commanderPgId),
          troopsCount,
          maxTroops,
          stamina,
          isIdle: unifiedState === "IDLE",
        });
        const isWounded = readiness.isWounded;
        const isDefeatRetreating = Boolean(
          march && march.actionType === "RETURN" && march.battleOutcome === "DEFEAT"
        );
        const isInCombat = unifiedState === "CLASHING" || isRematch;
        const marchEtaSec = march
          ? Math.max(
              0,
              Math.ceil(
                ((isInCombat && march.battleEndsAt
                  ? Date.parse(march.battleEndsAt)
                  : Date.parse(march.arrivesAt)) -
                  nowMs) /
                  1000
              )
            )
          : null;

        // Sprint 50+: 《삼국지: 천하결전》 원형 초상 하단 직관 상태 띠 (교전/퇴각/점령/행군/귀환/주둔/탐방/중상)
        const ringOverlayTag = isCapturing
          ? { text: "점령", cls: "bg-amber-600/95 text-white" }
          : isInCombat
            ? { text: "교전", cls: "bg-rose-600/95 text-white animate-pulse" }
            : isDefeatRetreating
              ? { text: "퇴각", cls: "bg-rose-800/95 text-rose-100 animate-pulse" }
              : unifiedState === "MARCHING"
                ? { text: "행군", cls: "bg-sky-600/95 text-white" }
                : unifiedState === "RETURNING"
                  ? { text: "귀환", cls: "bg-emerald-600/95 text-white" }
                  : unifiedState === "GARRISONED"
                    ? { text: "주둔", cls: "bg-teal-700/95 text-amber-100" }
                    : unifiedState === "EXPEDITION"
                      ? { text: "탐방", cls: "bg-amber-700/95 text-amber-100" }
                      : isWounded
                        ? { text: "중상", cls: "bg-rose-700/95 text-rose-100" }
                        : readiness.isLowStamina
                          ? { text: "저체력", cls: "bg-amber-800/95 text-amber-100" }
                          : null;

        return (
          <div key={key} className="relative flex flex-col items-center">
            {isMenuOpen && (
              <div className="absolute right-full top-1 z-50 mr-2.5 flex w-28 flex-col gap-1 rounded-[5px] border border-[#DFC186]/75 bg-[#121822]/96 p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.85)] backdrop-blur-sm">
                <div className="border-b border-white/10 px-1.5 pb-1 text-center text-[10px] font-black text-[#F5DFA4]">
                  {squad.slotIndex}군 · {displayName}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setOpenMenuSquadId(null);
                    if (effectiveHomeQ !== undefined && effectiveHomeR !== undefined) {
                      onFocusCoord(effectiveHomeQ, effectiveHomeR);
                    }
                  }}
                  className="flex items-center gap-1.5 rounded bg-[#1B2432] px-2 py-1 text-[10.5px] font-bold text-[#DCE6F2] transition hover:bg-[#2A374B]"
                >
                  <Compass className="h-3 w-3 text-sky-300" />
                  주성 이동
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setOpenMenuSquadId(null);
                    onOpenSquadModal();
                  }}
                  className="flex items-center gap-1.5 rounded bg-[#2B2316] px-2 py-1 text-[10.5px] font-bold text-[#FFE5A3] transition hover:bg-[#3E321F]"
                >
                  <Settings2 className="h-3 w-3 text-[#F5C96B]" />
                  재편성
                </button>
                {onReplenishSquad && isDamaged && reserveTroops > 0 && (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      soundEngine.playClick();
                      setOpenMenuSquadId(null);
                      onReplenishSquad(squad);
                    }}
                    className="flex items-center gap-1.5 rounded bg-emerald-950/90 px-2 py-1 text-[10.5px] font-bold text-emerald-200 transition hover:bg-emerald-900 disabled:opacity-45"
                  >
                    <Zap className="h-3 w-3 text-amber-300" />
                    빠른 보충
                  </button>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={handlePortraitClick}
              aria-label={`${squad.slotIndex}군 ${displayName} (${troopBadge.fullLabel}) · 병력 ${troopsCount}/${maxTroops} · 체력 ${stamina}/100 · ${statusLabel}`}
              className="group relative flex flex-col items-center focus:outline-none"
            >
              <span className="pointer-events-none invisible absolute right-full top-1/2 z-50 mr-2 -translate-y-1/2 whitespace-nowrap rounded border border-[#DFC186]/70 bg-[#0E141D]/95 px-2 py-1 text-[10px] font-bold text-[#FFF7E2] opacity-0 shadow-[0_4px_16px_rgba(0,0,0,0.85)] transition-opacity duration-150 group-hover:visible group-hover:opacity-100">
                {squad && !squad.commanderPgId
                  ? `${squad.slotIndex}군 ${displayName} · 미편성 · 클릭해 부대 편성`
                  : `${squad.slotIndex}군 ${displayName} [${troopBadge.fullLabel}] · ⚔${troopsCount.toLocaleString()}/${maxTroops.toLocaleString()} · ⚡${stamina} · ${statusLabel}${readiness.tooltipWarning ? ` · ⚠️ ${readiness.tooltipWarning}` : ""}`}
              </span>
              <div className="relative">
                <div
                  className={`relative h-11 w-11 overflow-hidden rounded-full border-2 bg-[#171F28] shadow-[0_4px_12px_rgba(0,0,0,0.8)] transition group-hover:scale-105 ${
                    isRematch
                      ? "border-rose-400"
                      : march
                        ? "border-sky-400"
                        : isGarrisoned
                          ? "border-emerald-400"
                          : isWounded
                            ? "border-rose-400/90"
                            : "border-[#E0C078]"
                  }`}
                >
                  {portraitUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={portraitUrl}
                      alt={displayName}
                      className={`h-full w-full object-cover object-top transition ${
                        isDefeatRetreating || isWounded ? "brightness-75 saturate-75" : ""
                      }`}
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center text-xs font-black text-[#FEF08A]">
                      {displayName.slice(0, 1)}
                    </span>
                  )}
                  {ringOverlayTag && (
                    <span
                      className={`absolute inset-x-0 bottom-0 py-px text-center text-[8px] font-black leading-none tracking-tight ${ringOverlayTag.cls}`}
                    >
                      {ringOverlayTag.text}
                    </span>
                  )}
                </div>
                {/* 1~5군 슬롯 번호 원형 배지 */}
                <span className="absolute -left-1 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-[#F3D185]/80 bg-[#141A24] font-mono text-[8.5px] font-black text-[#F5D68E] shadow">
                  {squad.slotIndex}
                </span>
                {/* 5병종 1글자 컬러 배지 (기/방/궁/창/공) */}
                {squad?.commanderPgId && (
                  <span
                    title={troopBadge.fullLabel}
                    className={`absolute -bottom-0.5 -right-1 flex h-4 w-4 items-center justify-center rounded-full border text-[8.5px] font-black shadow ${troopBadge.badgeClass}`}
                  >
                    {troopBadge.shortChar}
                  </span>
                )}
                {/* 《삼국지: 천하결전》 실시간 전투 교전 중 쌍검(⚔️) 배지 */}
                {isInCombat && (
                  <span
                    title="현재 실시간 교전 중"
                    className="absolute -right-1 -top-1 flex h-5 w-5 animate-pulse items-center justify-center rounded-full border border-[#FEF08A] bg-gradient-to-br from-rose-600 to-amber-600 text-[#FEF9C3] shadow-[0_0_10px_rgba(244,63,94,0.95)]"
                  >
                    <Swords className="h-3 w-3" />
                  </span>
                )}
              </div>

              {/* 초심플 이름표 (행군·귀환·교전 중이면 실시간 ETA 카운트다운 동시 표시) */}
              <span
                className={`mt-0.5 whitespace-nowrap rounded-full border px-1.5 py-px text-[9px] font-black leading-tight shadow ${statusCls}`}
              >
                {displayName}
                {marchEtaSec !== null && marchEtaSec > 0 ? ` ${formatShortEta(marchEtaSec)}` : ""}
              </span>

              {/* 병력바 (손실 시 즉시 가시화) */}
              {squad?.commanderPgId && (
                <div className="mt-0.5 flex flex-col items-center">
                  <div className="h-1.5 w-11 overflow-hidden rounded-full border border-black/70 bg-[#121822]">
                    <div
                      className={`h-full transition-all ${
                        troopsPct >= 75
                          ? "bg-[#E0C078]"
                          : troopsPct >= 40
                            ? "bg-amber-400"
                            : "bg-rose-500"
                      }`}
                      style={{ width: `${troopsPct}%` }}
                    />
                  </div>
                  <span
                    className={`mt-0.5 font-mono text-[8.5px] font-bold leading-none drop-shadow ${
                      isDamaged ? "text-amber-200" : "text-[#DCE6F0]"
                    }`}
                  >
                    {troopsCount.toLocaleString()}
                  </span>
                </div>
              )}

              {/* 체력바 (숫자 제거하고 컬러 바로 심플하게 · 수치는 툴팁) */}
              <div className="mt-0.5 h-1.5 w-11 overflow-hidden rounded-full border border-black/70 bg-[#121822]">
                <div
                  className={`h-full transition-all ${
                    staminaPct >= 60
                      ? "bg-emerald-400"
                      : staminaPct >= 30
                        ? "bg-amber-400"
                        : "bg-rose-500"
                  }`}
                  style={{ width: `${staminaPct}%` }}
                />
              </div>
            </button>

            {canRecall && squad ? (
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  soundEngine.playClick();
                  onRecallSquad?.(squad.id);
                }}
                className="mt-0.5 flex items-center gap-0.5 rounded border border-amber-400/60 bg-[#231B0E]/95 px-1.5 py-px text-[8px] font-bold text-amber-200 hover:bg-[#352915] disabled:opacity-45"
              >
                <RotateCcw className="h-2.5 w-2.5" />
                귀환
              </button>
            ) : onReplenishSquad && squad && unifiedState === "IDLE" && isDamaged && reserveTroops > 0 ? (
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  soundEngine.playClick();
                  onReplenishSquad(squad);
                }}
                title={`예비병에서 최대 +${Math.min(maxTroops - troopsCount, reserveTroops).toLocaleString()}명 즉시 보충`}
                className="mt-0.5 flex items-center gap-0.5 rounded border border-emerald-400/70 bg-emerald-950/92 px-1.5 py-px text-[8px] font-bold text-emerald-200 hover:bg-emerald-900 disabled:opacity-45"
              >
                <Zap className="h-2.5 w-2.5 text-amber-300" />
                보충
              </button>
            ) : squad && unifiedState === "IDLE" && isDamaged && reserveTroops === 0 ? (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onOpenSquadModal();
                }}
                title="예비병 부족 — 클릭해 군영에서 징병"
                className="mt-0.5 flex items-center gap-0.5 rounded border border-amber-400/65 bg-amber-950/90 px-1.5 py-px text-[8px] font-bold text-amber-200 hover:bg-amber-900"
              >
                징병
              </button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
