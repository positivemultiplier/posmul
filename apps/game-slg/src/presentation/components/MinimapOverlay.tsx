"use client";

import { useEffect, useRef } from "react";
import type { CityEntity, HexTileEntity, PlayerEntity } from "@/domain/entities/game-models";
import type { ViewportTileBounds } from "../canvas/HexMapCanvas";
import { getTerritoryStyle } from "../canvas/territory-palette";

interface MinimapOverlayProps {
  readonly mapSize: number;
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly playersById: ReadonlyMap<string, PlayerEntity>;
  readonly myPlayer: PlayerEntity | null;
  readonly viewportBounds?: ViewportTileBounds | null;
  readonly onJumpToCoord: (q: number, r: number) => void;
}

const MINI_PX = 132;

/** 우측 상단 40x40 전략 천하도 미니맵 (지형·강·산맥·세력·현재 카메라 뷰포트 사각형 표시) */
export function MinimapOverlay({
  mapSize,
  tiles,
  cities,
  playersById,
  myPlayer,
  viewportBounds,
  onJumpToCoord,
}: MinimapOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const cell = MINI_PX / mapSize;
    ctx.fillStyle = "#222E22";
    ctx.fillRect(0, 0, MINI_PX, MINI_PX);

    for (const t of tiles) {
      const x = t.q * cell;
      const y = t.r * cell;
      if (t.terrain === "RIVER") {
        ctx.fillStyle = "#29789E";
      } else if (t.terrain === "MOUNTAIN") {
        ctx.fillStyle = "#5B6774";
      } else if (t.terrain === "PASS") {
        ctx.fillStyle = "#C4A35A";
      } else if (t.ownerPlayerId) {
        const owner = playersById.get(t.ownerPlayerId);
        const style = getTerritoryStyle({
          ownerPlayerId: t.ownerPlayerId,
          ownerAllianceId: t.ownerAllianceId ?? owner?.allianceId,
          ownerFactionType: owner?.factionType,
          myPlayerId: myPlayer?.id,
          myAllianceId: myPlayer?.allianceId,
        });
        ctx.fillStyle = style.minimapHex;
      } else if (t.terrain === "FOREST") {
        ctx.fillStyle = "#1E3A2A";
      } else if (t.terrain === "FARM") {
        ctx.fillStyle = "#3E4728";
      } else {
        ctx.fillStyle = "#2A3828";
      }
      ctx.fillRect(x, y, Math.ceil(cell), Math.ceil(cell));
    }

    // 5대 기부 성채 황금 다이아몬드 마커
    for (const c of cities) {
      const cx = c.centerQ * cell + cell / 2;
      const cy = c.centerR * cell + cell / 2;
      const size = c.tier === 1 ? 3.8 : 2.8;
      ctx.fillStyle = c.status === "DONATED" ? "#34D399" : "#FDE047";
      ctx.beginPath();
      ctx.moveTo(cx, cy - size);
      ctx.lineTo(cx + size, cy);
      ctx.lineTo(cx, cy + size);
      ctx.lineTo(cx - size, cy);
      ctx.closePath();
      ctx.fill();
    }

    // 내 본성 흰색 링
    if (myPlayer) {
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(myPlayer.homeQ * cell + cell / 2, myPlayer.homeR * cell + cell / 2, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // 현재 카메라 뷰포트 사각형
    if (viewportBounds) {
      const vx = Math.max(0, viewportBounds.minQ * cell);
      const vy = Math.max(0, viewportBounds.minR * cell);
      const vw = Math.max(8, Math.min(MINI_PX - vx, (viewportBounds.maxQ - viewportBounds.minQ) * cell));
      const vh = Math.max(8, Math.min(MINI_PX - vy, (viewportBounds.maxR - viewportBounds.minR) * cell));
      ctx.strokeStyle = "rgba(255, 250, 230, 0.9)";
      ctx.lineWidth = 1.2;
      ctx.strokeRect(vx, vy, vw, vh);
    }
  }, [mapSize, tiles, cities, playersById, myPlayer, viewportBounds]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width;
    const ry = (e.clientY - rect.top) / rect.height;
    const q = Math.max(0, Math.min(mapSize - 1, Math.floor(rx * mapSize)));
    const r = Math.max(0, Math.min(mapSize - 1, Math.floor(ry * mapSize)));
    onJumpToCoord(q, r);
  };

  return (
    <div className="slg-frame pointer-events-auto overflow-hidden rounded-[3px] border border-[#BDA06E]/50 p-1.5 shadow-xl">
      <div className="mb-1 flex items-center justify-between px-0.5 text-[10px] font-bold text-[#D5BC90]">
        <span>중원 천하도</span>
        <span className="font-mono text-[#F0D395]">40×40</span>
      </div>
      <canvas
        ref={canvasRef}
        width={MINI_PX}
        height={MINI_PX}
        onClick={handleClick}
        className="h-28 w-28 cursor-crosshair rounded-[2px] border border-[#BDA06E]/35 sm:h-32 sm:w-32"
        title="클릭하여 해당 좌표로 이동"
      />
      <div className="mt-1 flex items-center justify-between gap-1 px-0.5 text-[9px] font-bold text-[#CBD5E1]">
        <span className="flex items-center gap-0.5">
          <i className="inline-block h-2 w-2 rounded-[1px] bg-[#38BDF8]" />나
        </span>
        <span className="flex items-center gap-0.5">
          <i className="inline-block h-2 w-2 rounded-[1px] bg-[#22C55E]" />동맹
        </span>
        <span className="flex items-center gap-0.5">
          <i className="inline-block h-2 w-2 rounded-[1px] bg-[#EF4444]" />상대
        </span>
        <span className="flex items-center gap-0.5">
          <i className="inline-block h-2 w-2 rounded-[1px] bg-[#C084FC]" />AI
        </span>
      </div>
    </div>
  );
}
