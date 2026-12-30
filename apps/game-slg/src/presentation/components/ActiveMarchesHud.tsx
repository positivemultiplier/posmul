"use client";

import { AlertTriangle, Flag, Flame, Navigation, RotateCcw, Swords } from "lucide-react";
import type {
  AllianceRallyEntity,
  CityEntity,
  HexTileEntity,
  MarchEntity,
  TileCaptureProgressEntity,
} from "@/domain/entities/game-models";
import { selectLiveHudRallies } from "@/domain/services/alliance-rally-hud-policy";
import { soundEngine } from "../assets/sound-engine";
import { isMarchTargetingMyAssets } from "../canvas/hud-overlay-renderer";
import { useSharedNowMs } from "../hooks/useSharedClock";

interface ActiveMarchesHudProps {
  readonly marches: ReadonlyArray<MarchEntity>;
  readonly capturingTiles?: Readonly<Record<string, TileCaptureProgressEntity>>;
  readonly activeRallies?: ReadonlyArray<AllianceRallyEntity>;
  readonly myAllianceId?: string | null;
  readonly myPlayerId: string | null;
  readonly myHomeCoord?: { readonly q: number; readonly r: number } | null;
  readonly tiles?: ReadonlyArray<HexTileEntity>;
  readonly cities?: ReadonlyArray<CityEntity>;
  readonly isPending?: boolean;
  readonly onFocusCoord: (q: number, r: number) => void;
  readonly onOpenAllianceModal?: () => void;
  readonly onRecallSquad?: (squadId: string) => void;
  readonly onRecallAllSquads?: (squadIds: ReadonlyArray<string>) => void;
  readonly onCancelAutoChain?: (marchId: string) => void;
  readonly onAbortTileCapture?: (tileKey: string) => void;
}

/** 좌측 실시간 행군·교전·점령·침공경보·동맹집결 HUD */
export function ActiveMarchesHud({
  marches,
  capturingTiles,
  activeRallies = [],
  myAllianceId = null,
  myPlayerId,
  myHomeCoord = null,
  tiles = [],
  cities = [],
  isPending = false,
  onFocusCoord,
  onOpenAllianceModal,
  onRecallSquad,
  onRecallAllSquads,
  onCancelAutoChain,
  onAbortTileCapture,
}: ActiveMarchesHudProps) {
  const capList = capturingTiles ? Object.values(capturingTiles) : [];
  const nowMs = useSharedNowMs(
    500,
    marches.length > 0 || capList.length > 0 || activeRallies.length > 0
  );

  const myMarches = marches.filter((m) => m.playerId === myPlayerId);

  const myTileKeys = new Set<string>();
  if (myPlayerId) {
    for (const t of tiles) {
      if (t.ownerPlayerId === myPlayerId) myTileKeys.add(`${t.q},${t.r}`);
    }
  }
  const myCityByCoord = new Map<string, CityEntity>();
  if (myPlayerId) {
    for (const c of cities) {
      if (c.ownerPlayerId === myPlayerId) myCityByCoord.set(`${c.centerQ},${c.centerR}`, c);
    }
  }

  const incomingThreatMarches = myPlayerId
    ? marches.filter((m) =>
        isMarchTargetingMyAssets({
          march: m,
          myPlayerId,
          myHomeQ: myHomeCoord?.q,
          myHomeR: myHomeCoord?.r,
          targetTileOwnerId: myTileKeys.has(`${m.targetQ},${m.targetR}`) ? myPlayerId : null,
          targetCityOwnerId: myCityByCoord.has(`${m.targetQ},${m.targetR}`) ? myPlayerId : null,
        })
      )
    : [];

  const liveRallies = selectLiveHudRallies({
    activeRallies,
    myAllianceId,
    myPlayerId,
    nowMs,
    maxItems: 3,
  });

  if (
    myMarches.length === 0 &&
    capList.length === 0 &&
    incomingThreatMarches.length === 0 &&
    liveRallies.length === 0
  ) {
    return null;
  }

  const outgoingMarches = myMarches.filter((m) => m.actionType !== "RETURN");

  return (
    <div className="slg-frame pointer-events-auto w-68 max-w-[276px] space-y-1.5 rounded-[3px] border border-[#BDA06E]/45 p-2.5">
      {liveRallies.length > 0 && (
        <div className="space-y-1 rounded-[2px] border border-amber-400/75 bg-[#2A1E0D]/90 p-2 shadow-[0_0_12px_rgba(245,158,11,0.22)]">
          <div className="flex items-center justify-between text-[11px] font-black text-[#FDE68A]">
            <span className="flex items-center gap-1">
              <Flag className="h-3.5 w-3.5 text-amber-300" />
              동맹 집결 ({liveRallies.length})
            </span>
            <span className="font-mono text-[9.5px] text-amber-200/85">출발 카운트다운</span>
          </div>
          {liveRallies.map(({ rally, formattedCountdown, alreadyJoined, isUrgent }) => (
            <div
              key={rally.id}
              className={`flex items-center justify-between gap-1.5 rounded-[2px] border px-2 py-1 text-[10px] ${
                isUrgent
                  ? "border-amber-300/85 bg-amber-950/75"
                  : "border-amber-500/35 bg-[#1B140A]/80"
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onFocusCoord(rally.targetQ, rally.targetR);
                }}
                className="min-w-0 flex-1 text-left"
              >
                <div className="flex items-center gap-1 truncate font-bold text-[#FFF7E2]">
                  <span className="rounded bg-amber-500/25 px-1 text-[9px] text-amber-200">
                    {rally.allianceTag}
                  </span>
                  <span className="truncate">{rally.targetName}</span>
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[9.5px] text-amber-200/90">
                  <span className={isUrgent ? "animate-pulse font-black text-rose-300" : "font-bold text-amber-300"}>
                    ⏱ {formattedCountdown}
                  </span>
                  <span>
                    {rally.memberCount}부대 · {rally.totalTroops.toLocaleString()}
                  </span>
                </div>
              </button>
              {onOpenAllianceModal && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onOpenAllianceModal();
                  }}
                  className={`shrink-0 rounded border px-1.5 py-0.5 text-[9.5px] font-black transition ${
                    alreadyJoined
                      ? "border-emerald-400/60 bg-emerald-950/70 text-emerald-200 hover:bg-emerald-900/80"
                      : "border-amber-300/80 bg-amber-500/25 text-[#FEF08A] hover:bg-amber-500/40"
                  }`}
                >
                  {alreadyJoined ? "참가중" : "합류"}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {incomingThreatMarches.length > 0 && (
        <div className="space-y-1 rounded-[2px] border border-red-400/80 bg-red-950/75 p-2 shadow-[0_0_12px_rgba(239,68,68,0.28)]">
          <div className="flex items-center justify-between text-[11px] font-black text-red-200">
            <span className="flex items-center gap-1">
              <AlertTriangle className="h-3.5 w-3.5 animate-pulse text-red-400" />
              적 침공 경보 ({incomingThreatMarches.length})
            </span>
            <span className="font-mono text-[9.5px] text-red-300/90">클릭→이동</span>
          </div>
          {incomingThreatMarches.slice(0, 3).map((m) => {
            const start = new Date(m.departedAt).getTime();
            const end = new Date(m.arrivesAt).getTime();
            const remainSec = Math.max(0, Math.ceil((end - nowMs) / 1000));
            const pct = Math.max(0, Math.min(100, ((nowMs - start) / Math.max(1, end - start)) * 100));
            const isHomeHit = Boolean(
              myHomeCoord &&
                m.targetQ >= myHomeCoord.q &&
                m.targetQ <= myHomeCoord.q + 1 &&
                m.targetR >= myHomeCoord.r &&
                m.targetR <= myHomeCoord.r + 1
            );
            const hitCity = myCityByCoord.get(`${m.targetQ},${m.targetR}`);
            const targetLabel = isHomeHit
              ? "내 주성"
              : hitCity
                ? hitCity.name
                : `영토(${m.targetQ},${m.targetR})`;
            return (
              <button
                key={`threat-${m.id}`}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onFocusCoord(m.targetQ, m.targetR);
                }}
                className="w-full rounded-[2px] border border-red-400/50 bg-[#2A0E12]/90 px-2 py-1 text-left transition hover:border-red-300"
              >
                <div className="flex items-center justify-between gap-1 text-[10.5px]">
                  <span className="truncate font-bold text-red-100">
                    ⚔️ {m.commanderName ?? "적군"} → {targetLabel}
                  </span>
                  <span className="shrink-0 font-mono font-black text-amber-200">{remainSec}초</span>
                </div>
                <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-red-950">
                  <div
                    className="h-full bg-gradient-to-r from-red-500 to-amber-400"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}

      {(myMarches.length > 0 || capList.length > 0) && (
        <div className="flex items-center justify-between gap-1.5 text-[11px] font-bold text-[#DFC186]">
          <span className="flex items-center gap-1.5">
            <Navigation className="h-3.5 w-3.5" />
            작전 중인 부대 ({myMarches.length + capList.length})
          </span>
          {(onRecallAllSquads || onRecallSquad) && outgoingMarches.length >= 2 && (
            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                soundEngine.playClick();
                if (onRecallAllSquads) {
                  onRecallAllSquads(outgoingMarches.map((m) => m.squadId));
                } else if (onRecallSquad) {
                  outgoingMarches.forEach((m) => onRecallSquad(m.squadId));
                }
              }}
              title="출진 중인 모든 부대 일괄 귀환"
              className="flex items-center gap-0.5 rounded border border-amber-400/60 bg-[#2C1D18] px-1.5 py-0.5 text-[9px] font-bold text-amber-200 hover:bg-[#3F2720] disabled:opacity-45"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              전체 귀환
            </button>
          )}
        </div>
      )}
      {capList.map((cap) => {
        const remSec = Math.max(0, Math.ceil((cap.completesAtMs - nowMs) / 1000));
        const remMin = Math.floor(remSec / 60);
        const remRem = remSec % 60;
        const timeStr = remMin > 0 ? `${remMin}:${String(remRem).padStart(2, "0")}` : `${remRem}초`;
        const pct = Math.max(
          0,
          Math.min(100, ((nowMs - cap.startedAtMs) / Math.max(1, cap.totalDurationMs)) * 100)
        );
        const ic = cap.interceptor;
        const icActive = Boolean(ic && !ic.resolved);
        const icInBattle = Boolean(icActive && ic?.battleEndsAtMs && ic.battleEndsAtMs > nowMs);
        const icRemSec = icActive && ic
          ? Math.max(0, Math.ceil(((icInBattle ? ic.battleEndsAtMs! : ic.arrivesAtMs) - nowMs) / 1000))
          : 0;
        return (
          <div
            key={cap.tileKey}
            className={`rounded-[2px] border p-2 transition ${
              icActive
                ? "border-rose-400/80 bg-rose-950/55"
                : "border-emerald-400/60 bg-emerald-950/40"
            }`}
          >
            <div className="flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onFocusCoord(cap.q, cap.r);
                }}
                className="min-w-0 flex-1 text-left"
              >
                <div className="flex items-center justify-between gap-1.5 text-[11px]">
                  <span className="truncate font-bold text-emerald-100">
                    🚩 {cap.commanderName} ({cap.q},{cap.r})
                  </span>
                  <span className="shrink-0 font-mono text-[10px] font-black text-amber-200">{timeStr}</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-400 to-amber-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                {icActive && ic && (
                  <p className="mt-1 truncate text-[9.5px] font-bold text-rose-200">
                    {icInBattle
                      ? `⚔️ ${ic.attackerName} 방어 교전 중 (${icRemSec}초)`
                      : `⚠️ ${ic.attackerName} 방해 접근 (${icRemSec}초)`}
                  </p>
                )}
              </button>
              {onAbortTileCapture && !icInBattle && (
                <button
                  type="button"
                  onClick={() => onAbortTileCapture(cap.tileKey)}
                  title="점령 포기 및 본성 철수"
                  className="shrink-0 rounded border border-rose-400/60 bg-rose-950/75 px-1.5 py-1 text-[9.5px] font-black text-rose-200 hover:bg-rose-900/80"
                >
                  철수
                </button>
              )}
            </div>
          </div>
        );
      })}
      {myMarches.map((m) => {
        const start = new Date(m.departedAt).getTime();
        const battleEnd = m.battleEndsAt ? new Date(m.battleEndsAt).getTime() : start;
        const end = new Date(m.arrivesAt).getTime();
        const isRematch = m.actionType === "REMATCH";
        const isReturn = m.actionType === "RETURN";
        const isEngageClash = !isReturn && Boolean(m.battleEndsAt) && nowMs >= end && nowMs < battleEnd;
        const isClashing = isEngageClash || (isReturn && nowMs < battleEnd);

        const segStart = isEngageClash ? end : isClashing ? start : isReturn ? battleEnd : start;
        const segEnd = isClashing ? battleEnd : end;
        const pct = Math.max(0, Math.min(100, ((nowMs - segStart) / Math.max(1, segEnd - segStart)) * 100));
        const remainSec = Math.max(0, Math.ceil((segEnd - nowMs) / 1000));

        const rawChain = (m.predictedJson?.autoChain ?? null) as {
          readonly remaining?: ReadonlyArray<{ readonly q?: unknown; readonly r?: unknown }>;
        } | null;
        const chainRemainingCount = Array.isArray(rawChain?.remaining)
          ? rawChain.remaining.filter((s) => typeof s?.q === "number" && typeof s?.r === "number").length
          : 0;
        const rematchRound = (m.rematchCount ?? 1) + 1;
        const statusLabel = isRematch
          ? `연속 전투 ${rematchRound}차 (${remainSec}초)`
          : isClashing
            ? "⚔️ 쌍검 교전 중"
            : isReturn
              ? m.battleOutcome === "DEFEAT"
                ? "↩ 산개 후퇴"
                : "🏠 본성 귀환"
              : m.actionType === "SIEGE"
                ? "공성 출진"
                : chainRemainingCount > 0
                  ? `연속 점령 (+${chainRemainingCount}칸)`
                  : "토지 출진";

        const barClass =
          isRematch || isClashing
            ? "from-red-500 to-amber-400"
            : isReturn
              ? "from-emerald-400 to-teal-300"
              : "from-sky-400 to-[#DFC186]";

        return (
          <div
            key={m.id}
            className={`flex items-center gap-2 rounded-[2px] border p-2 transition ${
              isRematch
                ? "border-red-400/80 bg-red-950/60"
                : isClashing
                  ? "border-red-400/70 bg-red-950/50"
                  : isReturn
                    ? "border-emerald-400/50 bg-emerald-950/35"
                    : "border-[#4A5B6E]/60 bg-[#141A22]/90 hover:border-[#DFC186]"
            }`}
          >
            <button
              type="button"
              onClick={() =>
                onFocusCoord(
                  isReturn && isClashing ? m.originQ : m.targetQ,
                  isReturn && isClashing ? m.originR : m.targetR
                )
              }
              className="flex min-w-0 flex-1 items-center gap-2 text-left"
            >
              <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border-2 border-[#DFC186] bg-[#1D2631]">
                {m.commanderPortraitUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={m.commanderPortraitUrl}
                    alt={m.commanderName ?? "장수"}
                    className="h-full w-full object-cover object-top"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-xs font-bold text-[#DFC186]">
                    {(m.commanderName ?? "군").slice(0, 1)}
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1 truncate font-bold text-[#FFF7E2]">
                    {isRematch ? (
                      <Flame className="h-3 w-3 shrink-0 animate-pulse text-amber-300" />
                    ) : isClashing ? (
                      <Swords className="h-3 w-3 shrink-0 text-red-400" />
                    ) : isReturn ? (
                      <RotateCcw className="h-3 w-3 shrink-0 text-emerald-300" />
                    ) : null}
                    <span className="truncate">
                      {m.commanderName ?? "부대"} · {statusLabel}
                    </span>
                  </span>
                  {!isRematch && (
                    <span className="ml-1 shrink-0 font-mono font-bold text-[#F0D395]">
                      {remainSec}초
                    </span>
                  )}
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#1E2631]">
                  <div
                    className={`h-full bg-gradient-to-r transition-all ${barClass}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            </button>

            {!isReturn && (
              <div className="flex shrink-0 flex-col gap-1">
                {chainRemainingCount > 0 && onCancelAutoChain && (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      soundEngine.playClick();
                      onCancelAutoChain(m.id);
                    }}
                    title="현재 타일만 점령하고 후속 연속 전진을 중단합니다"
                    className="rounded-[2px] border border-cyan-400/70 bg-cyan-950/75 px-1.5 py-0.5 text-[9px] font-black text-cyan-200 hover:bg-cyan-900/80 disabled:opacity-45"
                  >
                    연속중단
                  </button>
                )}
                {onRecallSquad && (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      soundEngine.playClick();
                      onRecallSquad(m.squadId);
                    }}
                    title={isRematch ? "연속 전투 중단 및 철수" : "행군 취소 및 귀환"}
                    className="rounded-[2px] border border-amber-400/70 bg-[#2C1D18] px-1.5 py-0.5 text-[9.5px] font-bold text-amber-200 hover:bg-[#3F2720] disabled:opacity-45"
                  >
                    {isRematch ? "철수" : "취소"}
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
