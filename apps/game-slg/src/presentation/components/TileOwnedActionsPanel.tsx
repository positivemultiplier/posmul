"use client";

import { useState } from "react";
import { Castle, Flag, Navigation, ScrollText, Shield, Sprout, Swords, Trash2 } from "lucide-react";
import type {
  BattleReportEntity,
  HexTileEntity,
  SquadEntity,
} from "@/domain/entities/game-models";
import { resolveLandDevelopmentPlan } from "@/domain/services/cheongyeol-rules";
import {
  SQUAD_QUEUE_COMMAND_SPECS,
  type SquadQueueCommandItem,
} from "@/domain/services/command-queue-policy";
import type { MainCastleEligibility } from "@/domain/services/map-footprint-policy";
import { soundEngine } from "../assets/sound-engine";
import { FieldStructuresBar } from "./TileScoutAndBookmarkBar";

interface TileOwnedActionsPanelProps {
  readonly tile: HexTileEntity;
  readonly terrainLabel: string;
  readonly isMyHome: boolean;
  readonly isPending: boolean;
  readonly dispatchableSquads: ReadonlyArray<SquadEntity>;
  readonly activeSquad: SquadEntity | null;
  readonly onSelectSquadId: (squadId: string) => void;
  readonly actionPanel: "QUICK" | "DISPATCH" | "ROAD" | "FORTIFY";
  readonly onToggleFortify: () => void;
  readonly developedLandCount: number;
  readonly isLogisticsProfession: boolean;
  readonly onDevelopLand?: (squadId: string, q: number, r: number) => void;
  readonly onTileAction: (params: {
    q: number;
    r: number;
    action: "SWEEP" | "TUNTIAN" | "BUILD_FORT" | "BUILD_WATCHTOWER" | "BUILD_BARRICADE";
    squadId?: string | null;
  }) => void;
  readonly castleEligibility: MainCastleEligibility | null;
  readonly onRelocateCapital?: (q: number, r: number) => void;
  readonly commandQueueDrafts?: Readonly<Record<string, ReadonlyArray<SquadQueueCommandItem>>>;
  readonly onAppendQueueDraft?: (squadId: string, item: Omit<SquadQueueCommandItem, "id">) => void;
  readonly onStartCommandQueue?: (squadId: string) => void;
  readonly tileBattleReports: ReadonlyArray<BattleReportEntity>;
  readonly onOpenTileBattleReport?: (reportId?: string | null) => void;
  readonly onConvertTileToRoad?: (q: number, r: number) => void;
  readonly onCancelTileRoad?: (q: number, r: number) => void;
  readonly onAbandonTile: (q: number, r: number) => void;
  readonly onMarchToTile?: (squadId: string, q: number, r: number) => void;
  readonly onGarrisonTile?: (squadId: string, q: number, r: number) => void;
}

/**
 * SLG_MODULES.md Step 4: TileInspectorSheet에서 분리한 내 점령 영토 관리 패널
 * - 소탕 · 둔전 · 막사 · 축성 · 토지 개발(Lv.2~5→7) · 이 토지 전보 확인 · 도로 전환/취소 · 점령 포기
 */
export function TileOwnedActionsPanel({
  tile,
  terrainLabel,
  isMyHome,
  isPending,
  dispatchableSquads,
  activeSquad,
  onSelectSquadId,
  actionPanel,
  onToggleFortify,
  developedLandCount,
  isLogisticsProfession,
  onDevelopLand,
  onTileAction,
  castleEligibility,
  onRelocateCapital,
  commandQueueDrafts,
  onAppendQueueDraft,
  onStartCommandQueue,
  tileBattleReports,
  onOpenTileBattleReport,
  onConvertTileToRoad,
  onCancelTileRoad,
  onAbandonTile,
  onMarchToTile,
  onGarrisonTile,
}: TileOwnedActionsPanelProps) {
  const tileKey = `${tile.q},${tile.r}`;
  const [confirmAbandonKey, setConfirmAbandonKey] = useState<string | null>(null);
  const isConfirmingAbandon = confirmAbandonKey === tileKey;
  const hasActiveSquadTroops = Boolean(activeSquad && activeSquad.troopsCount > 0);
  const protRemainMs = tile.protectedUntil
    ? Math.max(0, new Date(tile.protectedUntil).getTime() - Date.now())
    : 0;
  const protMin = Math.floor(Math.ceil(protRemainMs / 1000) / 60);
  const protSec = Math.ceil(protRemainMs / 1000) % 60;

  return (
    <div className="mt-2.5 space-y-2 border-t border-[#4A5B6E]/45 pt-2.5">
      {protRemainMs > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold">
          <span className="rounded border border-teal-400/60 bg-teal-950/70 px-2 py-0.5 font-mono text-teal-200">
            🛡️ 면전 보호 {String(protMin).padStart(2, "0")}:{String(protSec).padStart(2, "0")}
          </span>
        </div>
      )}

      {dispatchableSquads.length > 0 && (
        <select
          value={activeSquad?.id ?? ""}
          onChange={(e) => onSelectSquadId(e.target.value)}
          className="w-full rounded-[2px] border border-[#536478] bg-[#141A22] px-2.5 py-1.5 text-xs text-white"
        >
          {dispatchableSquads.map((s) => (
            <option key={s.id} value={s.id}>
              {s.status === "GARRISONED" ? "[주둔] " : ""}
              {s.name} ({s.troopsCount.toLocaleString()})
            </option>
          ))}
        </select>
      )}

      {/* 아군 타일 핵심 3단 명령: [행군] · [소탕] · [주둔] */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          disabled={isPending || !hasActiveSquadTroops || !onMarchToTile}
          onClick={() => {
            if (!activeSquad || !onMarchToTile) return;
            soundEngine.playMarchCavalry();
            onMarchToTile(activeSquad.id, tile.q, tile.r);
          }}
          className="flex flex-col items-center gap-0.5 rounded-[2px] border border-sky-400/55 bg-[#162231] px-2 py-2 text-xs font-black text-sky-100 hover:bg-[#1E2F44] disabled:opacity-40"
        >
          <Navigation className="h-3.5 w-3.5 text-sky-300" />
          <span>행군</span>
          <span className="text-[9px] font-normal text-sky-200/80">이동 후 대기</span>
        </button>

        <button
          type="button"
          disabled={isPending || !hasActiveSquadTroops}
          title={
            !activeSquad
              ? "출진 가능한 부대가 없습니다"
              : activeSquad.troopsCount <= 0
                ? "선택한 부대에 병력이 없습니다. 먼저 병력을 보충하세요"
                : `소탕 출진 (장수 경험치 +${tile.resourceLevel * 15})`
          }
          onClick={() =>
            activeSquad &&
            activeSquad.troopsCount > 0 &&
            onTileAction({ q: tile.q, r: tile.r, action: "SWEEP", squadId: activeSquad.id })
          }
          className="flex flex-col items-center gap-0.5 rounded-[2px] border border-[#DFC186]/65 bg-[#2A2418] px-2 py-2 text-xs font-black text-[#F0D395] hover:bg-[#383020] disabled:opacity-40"
        >
          <Swords className="h-3.5 w-3.5" />
          <span>소탕</span>
          <span className="font-mono text-[9px] font-normal text-[#C4D0DC]">
            경험치 +{tile.resourceLevel * 15}
          </span>
        </button>

        <button
          type="button"
          disabled={isPending || !hasActiveSquadTroops || !onGarrisonTile}
          onClick={() => {
            if (!activeSquad || !onGarrisonTile) return;
            soundEngine.playClick();
            onGarrisonTile(activeSquad.id, tile.q, tile.r);
          }}
          className="flex flex-col items-center gap-0.5 rounded-[2px] border border-emerald-400/55 bg-emerald-950/55 px-2 py-2 text-xs font-black text-emerald-100 hover:bg-emerald-900/60 disabled:opacity-40"
        >
          <Shield className="h-3.5 w-3.5 text-emerald-300" />
          <span>주둔</span>
          <span className="text-[9px] font-normal text-emerald-200/80">방어 배치</span>
        </button>
      </div>

      {/* 보조 내정·축성 버튼 */}
      <div className="grid grid-cols-3 gap-1.5">

        <button
          type="button"
          disabled={isPending}
          onClick={() => onTileAction({ q: tile.q, r: tile.r, action: "TUNTIAN" })}
          className="flex flex-col items-center gap-0.5 rounded-[2px] border border-emerald-400/50 bg-emerald-950/50 px-1.5 py-1.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-900/50 disabled:opacity-40"
        >
          <Sprout className="h-3.5 w-3.5" />
          <span>둔전</span>
          <span className="font-mono text-[9px] font-normal text-emerald-300/80">🪙40</span>
        </button>

        <button
          type="button"
          disabled={isPending || tile.buildingType === "FORT"}
          onClick={() => onTileAction({ q: tile.q, r: tile.r, action: "BUILD_FORT" })}
          className="flex flex-col items-center gap-0.5 rounded-[2px] border border-sky-400/50 bg-sky-950/50 px-1.5 py-1.5 text-[11px] font-bold text-sky-200 hover:bg-sky-900/50 disabled:opacity-40"
        >
          <Castle className="h-3.5 w-3.5" />
          <span>{tile.buildingType === "FORT" ? "완공" : "막사"}</span>
          <span className="font-mono text-[9px] font-normal text-sky-300/80">×1.65</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onToggleFortify();
          }}
          className={`flex flex-col items-center gap-0.5 rounded-[2px] border px-1.5 py-1.5 text-[11px] font-bold transition ${
            actionPanel === "FORTIFY"
              ? "border-amber-300 bg-amber-950/70 text-amber-100"
              : "border-slate-600/70 bg-[#17202E] text-slate-200 hover:border-amber-400/60"
          }`}
        >
          <Flag className="h-3.5 w-3.5" />
          <span>축성·기타</span>
          <span className="font-mono text-[9px] font-normal opacity-80">
            {actionPanel === "FORTIFY" ? "접기 ▲" : "펼치기 ▼"}
          </span>
        </button>
      </div>

      {onDevelopLand &&
        tile.resourceLevel >= 2 &&
        tile.resourceLevel <= 5 &&
        (() => {
          const devPlan = resolveLandDevelopmentPlan({
            resourceLevel: tile.resourceLevel,
            isInnerCity: false,
            currentDevelopedCount: developedLandCount,
            isLogisticsProfession,
          });
          return (
            <button
              type="button"
              disabled={isPending || !hasActiveSquadTroops || !devPlan.canDevelop}
              onClick={() => {
                if (!activeSquad || activeSquad.troopsCount <= 0) return;
                soundEngine.playWarDrum();
                onDevelopLand(activeSquad.id, tile.q, tile.r);
              }}
              className="flex w-full items-center justify-between rounded-[2px] border border-amber-400/65 bg-gradient-to-r from-amber-950/80 via-yellow-950/75 to-amber-950/80 px-2.5 py-1.5 text-[11px] font-bold text-amber-100 hover:brightness-110 disabled:opacity-45"
              title={
                !hasActiveSquadTroops
                  ? "병력이 있는 부대를 선택해야 토지 개발을 시작할 수 있습니다"
                  : (devPlan.reason ?? `Lv.${devPlan.defenderLevel} 수비군 격파 시 Lv.${devPlan.targetLevel}로 승급`)
              }
            >
              <span>
                🌾 토지 개발 (Lv.{tile.resourceLevel} → Lv.{devPlan.targetLevel ?? 7})
              </span>
              <span className="font-mono text-[10px] text-amber-200/90">
                수비군 Lv.{devPlan.defenderLevel ?? 7} · {devPlan.currentCount}/{devPlan.maxLimit}
              </span>
            </button>
          );
        })()}

      {actionPanel === "FORTIFY" && (
        <>
          <FieldStructuresBar
            tile={tile}
            isPending={isPending}
            castleEligibility={castleEligibility}
            onBuildStructure={(action) => onTileAction({ q: tile.q, r: tile.r, action })}
            onRelocateCapital={onRelocateCapital}
          />

          {/* 아군 영토 대열 추가 */}
          {activeSquad && onAppendQueueDraft && onStartCommandQueue && (
            <div className="flex flex-wrap items-center gap-1 rounded-[2px] border border-sky-400/40 bg-[#101824] px-2 py-1 text-[10px]">
              <span className="font-bold text-sky-200">🧭</span>
              {(["MOVE", "GARRISON", "MINE", "MOBILIZE"] as const).map((ct) => (
                <button
                  key={ct}
                  type="button"
                  onClick={() =>
                    onAppendQueueDraft(activeSquad.id, {
                      type: ct,
                      targetQ: tile.q,
                      targetR: tile.r,
                      targetLabel: `${terrainLabel}(${tile.q},${tile.r})`,
                      onRoad: Boolean(tile.isRoad),
                    })
                  }
                  className="rounded border border-sky-400/50 bg-sky-950/60 px-1.5 py-0.5 font-bold text-sky-100 hover:bg-sky-800/70"
                >
                  +{SQUAD_QUEUE_COMMAND_SPECS[ct].label}
                </button>
              ))}
              {(commandQueueDrafts?.[activeSquad.id]?.length ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => onStartCommandQueue(activeSquad.id)}
                  className="tactics-btn-gold ml-auto rounded px-2 py-0.5 font-black"
                >
                  실행({commandQueueDrafts?.[activeSquad.id]?.length})
                </button>
              )}
            </div>
          )}
        </>
      )}

      {/* 이 토지 전보 바로 보기 (점령했던 토지 클릭 시 전보 즉시 확인) */}
      {onOpenTileBattleReport &&
        !isMyHome &&
        (() => {
          const latestReport = tileBattleReports[0] ?? null;
          const latestOutcomeLabel =
            latestReport?.outcome === "VICTORY"
              ? "승리"
              : latestReport?.outcome === "DRAW"
                ? "무승부"
                : latestReport?.outcome === "DEFEAT"
                  ? "패배"
                  : null;
          return (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onOpenTileBattleReport(latestReport?.id ?? null);
              }}
              className="flex w-full items-center justify-between rounded-[2px] border border-[#DFC186]/55 bg-[#221D14] px-2.5 py-1.5 text-[11px] font-bold text-[#F5DC9B] transition hover:bg-[#30281B]"
            >
              <span className="flex items-center gap-1.5">
                <ScrollText className="h-3.5 w-3.5 text-[#DFC186]" />
                {latestReport ? "이 토지 전보 확인" : "전보함 확인"}
              </span>
              <span className="font-mono text-[10px] text-[#D7C49E]">
                {latestReport
                  ? `최근 ${latestOutcomeLabel} · ${tileBattleReports.length}건`
                  : "최근 기록 없음"}
              </span>
            </button>
          );
        })()}

      {/* 천하결전 토지 관리: 도로 전환/취소 · 점령 취소(포기) 원클릭 바 */}
      {!isMyHome && (
        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
          {tile.isRoad && onCancelTileRoad ? (
            <button
              type="button"
              disabled={isPending}
              onClick={() => onCancelTileRoad(tile.q, tile.r)}
              title="도로 상태를 취소하고 일반 자원 영지로 복구합니다."
              className="flex items-center justify-center gap-1 rounded-[2px] border border-emerald-400/50 bg-emerald-950/40 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-900/50 disabled:opacity-45"
            >
              ↩️ 도로 취소 (영지 복구)
            </button>
          ) : onConvertTileToRoad ? (
            <button
              type="button"
              disabled={isPending || Boolean(tile.isRoad)}
              onClick={() => onConvertTileToRoad(tile.q, tile.r)}
              title="이 영지를 도로로 전환해 영지 점유 상한을 1칸 확보하면서 연결선은 유지합니다."
              className="flex items-center justify-center gap-1 rounded-[2px] border border-amber-400/45 bg-amber-950/35 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-900/45 disabled:opacity-45"
            >
              🛣️ 도로 전환
            </button>
          ) : null}
          {isConfirmingAbandon ? (
            <div
              className={`flex items-center gap-1 rounded-[2px] border border-red-400/70 bg-red-950/70 px-1.5 py-1 ${
                onConvertTileToRoad || onCancelTileRoad ? "" : "col-span-2"
              }`}
            >
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  soundEngine.playClick();
                  setConfirmAbandonKey(null);
                  onAbandonTile(tile.q, tile.r);
                }}
                className="flex-1 rounded-[2px] bg-red-600 px-1.5 py-0.5 text-[10.5px] font-black text-white hover:bg-red-500 disabled:opacity-50"
              >
                정말 포기
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setConfirmAbandonKey(null);
                }}
                className="rounded-[2px] border border-slate-500/60 bg-slate-900/80 px-1.5 py-0.5 text-[10.5px] font-semibold text-slate-200 hover:bg-slate-800"
              >
                취소
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                soundEngine.playClick();
                setConfirmAbandonKey(tileKey);
              }}
              title={
                tile.isRoad
                  ? "이 도로 점유를 완전히 취소하고 무주지로 되돌립니다."
                  : "이 토지 점령을 취소(포기)하고 무주지로 되돌립니다."
              }
              className={`flex items-center justify-center gap-1.5 rounded-[2px] border border-red-400/35 bg-red-950/35 px-2.5 py-1.5 text-[11px] font-semibold text-red-300 hover:bg-red-900/45 disabled:opacity-50 ${
                onConvertTileToRoad || onCancelTileRoad ? "" : "col-span-2"
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" /> {tile.isRoad ? "도로 포기" : "점령 취소(포기)"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
