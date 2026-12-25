"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Crosshair, Home, Map as MapIcon } from "lucide-react";
import type { HexTileEntity, MarchEntity } from "@/domain/entities/game-models";
import type { TacticalStructureEntity } from "@/domain/services/battlefield-structures";
import type { SoloAiRaidMarch } from "@/domain/services/solo-sparring-ai";
import { soundEngine } from "../assets/sound-engine";

interface TacticalBattlefieldMinimapProps {
  readonly mapSize?: number;
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly myPlayerId: string | null;
  readonly myAllianceId: string | null;
  readonly homeCoord: { readonly q: number; readonly r: number };
  readonly tacticalStructures: ReadonlyArray<TacticalStructureEntity>;
  readonly activeMarches: ReadonlyArray<MarchEntity>;
  readonly activeRaids: ReadonlyArray<SoloAiRaidMarch>;
  readonly latestBattleCoord: { readonly q: number; readonly r: number } | null;
  readonly onJumpToCoord: (q: number, r: number) => void;
  readonly onOpenWorldAtlas: () => void;
}

const CANVAS_SIZE = 168;

/**
 * 실시간 120×120 전장 레이더 미니맵
 * - 내 영토(파랑), 적군 영토(빨강), 요충지/화살탑(황금/주황), 실시간 행군·침공(펄스 선)을 한눈에 표시
 * - 미니맵 아무 곳이나 클릭하면 해당 (q, r) 좌표로 2.5D 카메라 즉시 이동
 */
export function TacticalBattlefieldMinimap({
  mapSize = 120,
  tiles,
  myPlayerId,
  myAllianceId,
  homeCoord,
  tacticalStructures,
  activeMarches,
  activeRaids,
  latestBattleCoord,
  onJumpToCoord,
  onOpenWorldAtlas,
}: TacticalBattlefieldMinimapProps) {
  const [expanded, setExpanded] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!expanded) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const scale = CANVAS_SIZE / Math.max(1, mapSize);
    const toPx = (v: number) => Math.max(1, Math.min(CANVAS_SIZE - 1, v * scale));

    // 1) 배경 & 격자
    ctx.fillStyle = "#0b131e";
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const p = (CANVAS_SIZE / 4) * i;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, CANVAS_SIZE);
      ctx.moveTo(0, p);
      ctx.lineTo(CANVAS_SIZE, p);
      ctx.stroke();
    }

    // 2) 중앙 낙양 기준점 (60, 60)
    const cx = toPx(mapSize / 2);
    const cy = toPx(mapSize / 2);
    ctx.fillStyle = "rgba(251, 191, 36, 0.25)";
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(251, 191, 36, 0.85)";
    ctx.stroke();

    // 3) 점령 타일 (아군 파랑 / 동맹 초록 / 적군 빨강)
    for (const t of tiles) {
      if (!t.ownerPlayerId) continue;
      if (t.ownerPlayerId === myPlayerId) {
        ctx.fillStyle = "#38bdf8";
      } else if (myAllianceId && t.ownerAllianceId === myAllianceId) {
        ctx.fillStyle = "#34d399";
      } else {
        ctx.fillStyle = "#f43f5e";
      }
      const px = toPx(t.q);
      const py = toPx(t.r);
      ctx.fillRect(px - 1.5, py - 1.5, 3.2, 3.2);
    }

    // 4) 전술 구조물 (요충지 · 화살탑 · 거마)
    for (const st of tacticalStructures) {
      const px = toPx(st.q);
      const py = toPx(st.r);
      ctx.fillStyle =
        st.owner === "MINE"
          ? "#38bdf8"
          : st.kind === "KEYPOINT"
            ? "#fbbf24"
            : "#fb7185";
      ctx.beginPath();
      ctx.arc(px, py, st.kind === "KEYPOINT" ? 3 : 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5) 활성 행군 & 적군 침공 경로
    for (const m of activeMarches) {
      if (m.status !== "MARCHING") continue;
      const isMine = m.playerId === myPlayerId;
      ctx.strokeStyle = isMine ? "rgba(56, 189, 248, 0.85)" : "rgba(251, 113, 133, 0.9)";
      ctx.lineWidth = isMine ? 1.4 : 1.8;
      ctx.beginPath();
      ctx.moveTo(toPx(m.originQ), toPx(m.originR));
      ctx.lineTo(toPx(m.targetQ), toPx(m.targetR));
      ctx.stroke();
    }

    // 6) 실시간 침공 목표 펄스 링
    for (const r of activeRaids) {
      const px = toPx(r.targetQ);
      const py = toPx(r.targetR);
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 7) 최근 전투 좌표 마커
    if (latestBattleCoord) {
      const px = toPx(latestBattleCoord.q);
      const py = toPx(latestBattleCoord.r);
      ctx.strokeStyle = "rgba(251, 191, 36, 0.9)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 8) 내 주성 마커
    const hx = toPx(homeCoord.q);
    const hy = toPx(homeCoord.r);
    ctx.fillStyle = "#e0f2fe";
    ctx.strokeStyle = "#0284c7";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(hx, hy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }, [
    expanded,
    mapSize,
    tiles,
    myPlayerId,
    myAllianceId,
    homeCoord.q,
    homeCoord.r,
    tacticalStructures,
    activeMarches,
    activeRaids,
    latestBattleCoord,
  ]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const q = Math.max(0, Math.min(mapSize - 1, Math.round((x / rect.width) * mapSize)));
    const r = Math.max(0, Math.min(mapSize - 1, Math.round((y / rect.height) * mapSize)));
    soundEngine.playClick();
    onJumpToCoord(q, r);
  };

  const hotTarget = activeRaids[0]
    ? { q: activeRaids[0].targetQ, r: activeRaids[0].targetR }
    : latestBattleCoord;

  return (
    <div className="pointer-events-auto w-[184px] rounded-[6px] border border-[#BDA06E]/70 bg-[#0F151F]/95 text-[10.5px] shadow-[0_8px_24px_rgba(0,0,0,0.82)] backdrop-blur-md">
      <div className="flex items-center justify-between border-b border-[#BDA06E]/30 px-2 py-1.5">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onOpenWorldAtlas();
          }}
          className="flex items-center gap-1 font-black text-[#F0D395] hover:text-white"
          title="전체 대륙 지도 열기"
        >
          <MapIcon className="h-3.5 w-3.5 text-amber-300" />
          <span>전장 미니맵</span>
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onJumpToCoord(homeCoord.q, homeCoord.r);
            }}
            className="rounded bg-sky-900/70 p-1 text-sky-200 hover:bg-sky-700"
            title={`주성 (${homeCoord.q},${homeCoord.r})으로 이동`}
          >
            <Home className="h-3 w-3" />
          </button>
          {hotTarget && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onJumpToCoord(hotTarget.q, hotTarget.r);
              }}
              className="rounded bg-rose-700/90 p-1 text-amber-200 hover:bg-rose-600"
              title={`전투 현장 (${hotTarget.q},${hotTarget.r})으로 즉시 이동`}
            >
              <Crosshair className="h-3 w-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setExpanded((v) => !v);
            }}
            className="rounded p-0.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            aria-label={expanded ? "미니맵 접기" : "미니맵 펼치기"}
          >
            {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-2">
          <canvas
            ref={canvasRef}
            width={CANVAS_SIZE}
            height={CANVAS_SIZE}
            onClick={handleCanvasClick}
            className="block h-[168px] w-[168px] cursor-crosshair rounded border border-white/15"
            title="클릭한 좌표로 2.5D 카메라 즉시 이동"
          />
          <div className="mt-1.5 flex items-center justify-between text-[9.5px] text-slate-300">
            <span className="flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-full bg-sky-400" />내 땅
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-full bg-rose-500" />적군
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-full bg-amber-400" />요충지
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
