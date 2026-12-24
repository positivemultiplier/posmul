"use client";

import { useState } from "react";
import {
  Check,
  Flag,
  Hammer,
  MapPin,
  Share2,
  Shield,
  Swords,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import type { BookmarkKind, MapBookmark, PlayerEntity, SquadEntity } from "@/domain/entities/game-models";
import {
  formatDurationKorean,
  isPlotReady,
  type ActiveRelocationPlot,
} from "@/domain/services/castle-relocation-policy";
import { TROOP_LABELS } from "@/domain/value-objects/troop-type";
import { useSharedNowMs } from "../hooks/useSharedClock";
import { soundEngine } from "../assets/sound-engine";
import { TileBookmarkButton } from "./TileScoutAndBookmarkBar";

interface RelocationPlotInspectorOverlayProps {
  readonly plot: ActiveRelocationPlot;
  readonly regionName: string;
  readonly allianceLabel: string;
  readonly myPlayer: PlayerEntity;
  readonly mySquads: ReadonlyArray<SquadEntity>;
  readonly isPending: boolean;
  readonly onExecuteRelocate: () => void;
  readonly onInstantFinishPlot: () => void;
  readonly onCancelPlot: () => void;
  readonly onDispatchMarch: (squadId: string, q: number, r: number, autoReturn?: boolean) => void;
  readonly onToggleBookmark?: (
    current: ReadonlyArray<MapBookmark>,
    target: { q: number; r: number; label: string; kind: BookmarkKind }
  ) => void;
  readonly onCopyCoord: (label: string) => void;
  readonly onClose: () => void;
}

/**
 * 《삼국지: 천하결전》 부지 클릭 시 3단 전술 오버레이
 * - 중앙 상단: [부지] 배너 + 녹색 내구도 바 (1000/1000)
 * - 좌측: 동맹 태그·주공 이름·건설 진행 상태
 * - 우측: [이전 실행 / 즉시 완공] · [행군] · [주둔] · [철거] 세로 명령 버튼 스택
 * - 하단: 좌표 표시 + 3개 원형 퀵 버튼 (즐겨찾기 · 표시 · 공유)
 */
export function RelocationPlotInspectorOverlay({
  plot,
  regionName,
  allianceLabel,
  myPlayer,
  mySquads,
  isPending,
  onExecuteRelocate,
  onInstantFinishPlot,
  onCancelPlot,
  onDispatchMarch,
  onToggleBookmark,
  onCopyCoord,
  onClose,
}: RelocationPlotInspectorOverlayProps) {
  const nowMs = useSharedNowMs(1000);
  const ready = isPlotReady(plot, nowMs);
  const remMs = Math.max(0, plot.completesAtMs - nowMs);
  const dispatchableSquads = mySquads.filter(
    (s) => (s.status === "IDLE" || s.status === "GARRISONED") && s.commanderPgId && s.troopsCount >= 100
  );
  const [selectedSquadId, setSelectedSquadId] = useState<string>(dispatchableSquads[0]?.id ?? "");
  const activeSquad =
    dispatchableSquads.find((s) => s.id === selectedSquadId) ?? dispatchableSquads[0] ?? null;
  const [copied, setCopied] = useState(false);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[74px] z-[30] flex flex-col items-center px-3 pb-1 md:pr-44">
      <div className="pointer-events-auto relative flex w-full max-w-2xl flex-col items-center gap-2">
        {/* 상단 중앙: 천하결전 [부지] 배너 + 녹색 내구도 1000/1000 */}
        <div className="flex flex-col items-center">
          <div className="relative flex items-center gap-2 rounded-[3px] border border-[#D4AF37]/75 bg-gradient-to-r from-[#1A222E]/95 via-[#253041]/98 to-[#1A222E]/95 px-7 py-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.75)]">
            <Hammer className="h-3.5 w-3.5 text-purple-300" />
            <span className="text-sm font-black tracking-wide text-[#F5E6C4]">부지</span>
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-black ${
                ready
                  ? "bg-emerald-900/80 text-emerald-200"
                  : "bg-purple-900/80 text-purple-200"
              }`}
            >
              {ready ? "완공 · 이전 가능" : `건설 중 ${formatDurationKorean(remMs)}`}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="ml-1 rounded p-0.5 text-[#C4A874] hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="relative mt-1 h-4 w-56 overflow-hidden rounded-[2px] border border-emerald-400/50 bg-[#0D131A]/95 shadow">
            <div className="h-full w-full bg-gradient-to-r from-emerald-600 via-emerald-500 to-green-400" />
            <span className="absolute inset-0 flex items-center justify-center font-mono text-[10px] font-black text-white drop-shadow">
              1000/1000
            </span>
          </div>
        </div>

        {/* 중단: 좌측 정보 카드 + 우측 세로 명령 스택 */}
        <div className="grid w-full grid-cols-1 items-start gap-2.5 sm:grid-cols-12">
          {/* 좌측 정보 카드 (동맹 · 주공 · 출진 부대) */}
          <div className="slg-frame space-y-2 rounded-[3px] border border-[#BDA06E]/55 bg-[#19202B]/92 p-3 text-xs backdrop-blur-md sm:col-span-6">
            <div className="flex items-center gap-2 border-b border-white/10 pb-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-[2px] border border-amber-400/60 bg-amber-900/60 text-[10px] font-black text-amber-200">
                盟
              </span>
              <span className="font-black text-[#F4D89C]">{allianceLabel}</span>
            </div>
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="flex items-center gap-1.5 text-[#AEB9C6]">
                <Shield className="h-3.5 w-3.5 text-amber-300" />
                주공
              </span>
              <span className="font-bold text-[#FFF3D1]">{myPlayer.nickname}</span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#AEB9C6]">부지 상태</span>
              <span className={`font-bold ${ready ? "text-emerald-300" : "text-purple-200"}`}>
                {ready ? "완공됨 — 주성 이전 준비 완료" : `남은 시간 ${formatDurationKorean(remMs)}`}
              </span>
            </div>

            {dispatchableSquads.length > 0 && (
              <div className="pt-1">
                <select
                  value={activeSquad?.id ?? ""}
                  onChange={(e) => setSelectedSquadId(e.target.value)}
                  className="w-full rounded-[2px] border border-[#4A5869] bg-[#10161F] px-2 py-1 text-[11px] font-semibold text-[#FFF3D1]"
                >
                  {dispatchableSquads.map((sq) => (
                    <option key={sq.id} value={sq.id}>
                      {sq.name} ({TROOP_LABELS[sq.troopType]} · {sq.troopsCount.toLocaleString()}명)
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* 우측 세로 명령 스택 (천하결전 베벨 버튼) */}
          <div className="flex flex-col gap-1.5 sm:col-span-6">
            {ready ? (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onExecuteRelocate();
                }}
                className="flex items-center justify-between rounded-[3px] border border-[#F0D18A] bg-gradient-to-r from-[#6E5019] via-[#8F6A23] to-[#6E5019] px-4 py-2.5 text-sm font-black text-[#FFF7DE] shadow-[0_6px_18px_rgba(0,0,0,0.6)] hover:brightness-110"
              >
                <span className="flex items-center gap-2.5">
                  <MapPin className="h-4 w-4 text-amber-200" />
                  이전
                </span>
                <span className="text-[10.5px] font-bold text-amber-100">주성 즉시 이동</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onInstantFinishPlot();
                }}
                className="flex items-center justify-between rounded-[3px] border border-amber-400/70 bg-gradient-to-r from-[#4D3816] via-[#664A1C] to-[#4D3816] px-4 py-2 text-xs font-black text-amber-100 shadow hover:brightness-110"
              >
                <span className="flex items-center gap-2.5">
                  <Zap className="h-4 w-4 text-amber-300" />
                  즉시 완공
                </span>
                <span className="text-[10px] font-normal text-amber-200/85">건설 가속</span>
              </button>
            )}

            <button
              type="button"
              disabled={isPending || !activeSquad}
              onClick={() => {
                if (!activeSquad) return;
                soundEngine.playMarchCavalry();
                onDispatchMarch(activeSquad.id, plot.q, plot.r, true);
              }}
              className="flex items-center gap-3 rounded-[3px] border border-[#6E8096]/65 bg-gradient-to-r from-[#1C2532]/95 via-[#253142]/95 to-[#1B2330]/95 px-4 py-2.5 text-sm font-black text-[#F5EBD4] shadow hover:border-[#D4AF37]/80 hover:brightness-110 disabled:opacity-45"
            >
              <Swords className="h-4 w-4 text-[#DFC186]" />
              <span>행군</span>
            </button>

            <button
              type="button"
              disabled={isPending || !activeSquad}
              onClick={() => {
                if (!activeSquad) return;
                soundEngine.playMarchCavalry();
                onDispatchMarch(activeSquad.id, plot.q, plot.r, false);
              }}
              className="flex items-center gap-3 rounded-[3px] border border-[#6E8096]/65 bg-gradient-to-r from-[#1C2532]/95 via-[#253142]/95 to-[#1B2330]/95 px-4 py-2.5 text-sm font-black text-[#F5EBD4] shadow hover:border-[#D4AF37]/80 hover:brightness-110 disabled:opacity-45"
            >
              <Flag className="h-4 w-4 text-[#DFC186]" />
              <span>주둔</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onCancelPlot();
              }}
              className="flex items-center justify-between rounded-[3px] border border-rose-500/40 bg-[#23181B]/90 px-4 py-1.5 text-[11px] font-bold text-rose-200 hover:border-rose-400/75 hover:bg-[#311F24]"
            >
              <span className="flex items-center gap-2">
                <Trash2 className="h-3.5 w-3.5 text-rose-300" />
                부지 철거
              </span>
              <span className="text-[10px] text-rose-300/75">건설 취소</span>
            </button>
          </div>
        </div>

        {/* 하단 좌표 바 + 3개 원형 퀵 버튼 */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="rounded-full border border-white/15 bg-black/70 px-3 py-0.5 text-[11px] font-semibold text-[#E8DEC5]">
            {regionName} <span className="font-mono text-emerald-300">({plot.q}, {plot.r})</span>
          </div>
          <div className="flex items-center gap-2.5">
            {onToggleBookmark && (
              <TileBookmarkButton
                bookmarks={myPlayer.bookmarks ?? []}
                q={plot.q}
                r={plot.r}
                defaultLabel={`부지 (${plot.q}, ${plot.r})`}
                defaultKind="ALLY"
                isPending={isPending}
                onToggleBookmark={onToggleBookmark}
              />
            )}
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onCopyCoord(`${regionName} 부지 (${plot.q}, ${plot.r})`);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1400);
              }}
              title="좌표 공유"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#BDA06E]/60 bg-[#1B222C]/92 text-[#F3E2BA] shadow hover:border-amber-300 hover:bg-[#273140]"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Share2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
