"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Crosshair, Home, Map as MapIcon, ZoomIn, ZoomOut } from "lucide-react";
import type { HexTileEntity, MarchEntity } from "@/domain/entities/game-models";
import {
  resolveProvinceZoneAtCoord,
  S1_PROVINCE_REGIONS,
  S1_STRATEGIC_GATES,
  S1_TIER_RADIUS_RATIOS,
  type TacticalStructureEntity,
} from "@/domain/services/battlefield-structures";
import type { SoloAiRaidMarch } from "@/domain/services/solo-sparring-ai";
import { soundEngine } from "../assets/sound-engine";

interface TacticalBattlefieldMinimapProps {
  readonly mapSize?: number;
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly myPlayerId: string | null;
  readonly myAllianceId: string | null;
  readonly homeCoord: { readonly q: number; readonly r: number };
  readonly cameraCoord: { readonly q: number; readonly r: number };
  readonly tacticalStructures: ReadonlyArray<TacticalStructureEntity>;
  readonly activeMarches: ReadonlyArray<MarchEntity>;
  readonly activeRaids: ReadonlyArray<SoloAiRaidMarch>;
  readonly latestBattleCoord: { readonly q: number; readonly r: number } | null;
  readonly onJumpToCoord: (q: number, r: number) => void;
  readonly onOpenWorldAtlas: () => void;
}

const CANVAS_SIZE = 176;
const LOCAL_SPAN = 36; // 주변 확대 모드 시 36x36 전장 선명 표시

/**
 * 실시간 120×120 / 주변 36×36 전장 레이더 미니맵
 * - 지형 격자·도로·낙양 기준점 + 내 영토(파랑)·적군 영토(빨강)·요충지/화살탑·실시간 행군선 + 현재 카메라 시야(흰 사각형)
 * - 미니맵 아무 곳이나 클릭하면 해당 (q, r) 좌표로 2.5D 카메라 즉시 이동
 */
export function TacticalBattlefieldMinimap({
  mapSize = 120,
  tiles,
  myPlayerId,
  myAllianceId,
  homeCoord,
  cameraCoord,
  tacticalStructures,
  activeMarches,
  activeRaids,
  latestBattleCoord,
  onJumpToCoord,
  onOpenWorldAtlas,
}: TacticalBattlefieldMinimapProps) {
  const [expanded, setExpanded] = useState(true);
  const [localZoom, setLocalZoom] = useState(false); // 기본값: S1 10주·9관문 120×120 전체 조감도 즉시 표시
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const viewMinQ = localZoom ? Math.max(0, Math.min(mapSize - LOCAL_SPAN, homeCoord.q - Math.floor(LOCAL_SPAN / 2))) : 0;
  const viewMinR = localZoom ? Math.max(0, Math.min(mapSize - LOCAL_SPAN, homeCoord.r - Math.floor(LOCAL_SPAN / 2))) : 0;
  const viewSpan = localZoom ? LOCAL_SPAN : mapSize;

  useEffect(() => {
    if (!expanded) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const scale = CANVAS_SIZE / Math.max(1, viewSpan);
    const toPx = (v: number, minV: number) => (v - minV) * scale;
    const inView = (q: number, r: number) =>
      q >= viewMinQ - 1 && q <= viewMinQ + viewSpan + 1 && r >= viewMinR - 1 && r <= viewMinR + viewSpan + 1;

    // 1) 전략 지형 배경 (깊은 올리브/녹청 대지 톤 + 간선 도로 + 강줄기)
    const bgGrad = ctx.createRadialGradient(
      CANVAS_SIZE * 0.5,
      CANVAS_SIZE * 0.5,
      10,
      CANVAS_SIZE * 0.5,
      CANVAS_SIZE * 0.5,
      CANVAS_SIZE * 0.75
    );
    bgGrad.addColorStop(0, "#1d2d22");
    bgGrad.addColorStop(1, "#0f1821");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    // 지형 격자
    ctx.strokeStyle = "rgba(189, 160, 110, 0.14)";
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

    // 대각선 간선 도로 힌트
    ctx.strokeStyle = "rgba(214, 188, 134, 0.16)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(toPx(0, viewMinQ), toPx(0, viewMinR));
    ctx.lineTo(toPx(mapSize, viewMinQ), toPx(mapSize, viewMinR));
    ctx.moveTo(toPx(mapSize, viewMinQ), toPx(0, viewMinR));
    ctx.lineTo(toPx(0, viewMinQ), toPx(mapSize, viewMinR));
    ctx.stroke();

    // 2) S1 3계층 동심원 경계선 (시작 6주 → 자원 3주 → 사예·낙양) & 중앙 낙양 기준점
    const centerPxX = toPx(mapSize / 2, viewMinQ);
    const centerPxY = toPx(mapSize / 2, viewMinR);
    ctx.save();
    ctx.setLineDash([3, 3]);
    // 자원 주 경계 (0.54R)
    ctx.strokeStyle = "rgba(52, 211, 153, 0.34)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(centerPxX, centerPxY, (mapSize / 2) * S1_TIER_RADIUS_RATIOS.RESOURCE * scale, 0, Math.PI * 2);
    ctx.stroke();
    // 사예 핵심 경계 (0.24R)
    ctx.strokeStyle = "rgba(251, 191, 36, 0.55)";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(centerPxX, centerPxY, (mapSize / 2) * S1_TIER_RADIUS_RATIOS.SILI_CORE * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 120×120 전체 보기 시 주(州) 이름 오버레이
    if (!localZoom) {
      ctx.save();
      ctx.font = "bold 8.5px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const region of S1_PROVINCE_REGIONS) {
        const rx = toPx(region.centerRatioQ * mapSize, viewMinQ);
        const ry = toPx(region.centerRatioR * mapSize, viewMinR);
        ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
        ctx.fillText(region.name, rx + 0.7, ry + 0.7);
        ctx.fillStyle = region.tier === "SILI_CORE" ? "#fde68a" : region.tier === "RESOURCE" ? "#6ee7b7" : "rgba(203, 213, 225, 0.78)";
        ctx.fillText(region.name, rx, ry);
      }
      ctx.restore();
    }

    // 전략 관문 마커 (Lv.11 시작↔자원 / Lv.16 자원↔사예 다이아몬드)
    for (const gate of S1_STRATEGIC_GATES) {
      const gq = gate.ratioQ * mapSize;
      const gr = gate.ratioR * mapSize;
      if (!inView(gq, gr)) continue;
      const gx = toPx(gq, viewMinQ);
      const gy = toPx(gr, viewMinR);
      const d = gate.level === 16 ? (localZoom ? 4.5 : 3.4) : (localZoom ? 3.5 : 2.6);
      ctx.fillStyle = gate.level === 16 ? "#f59e0b" : "#fcd34d";
      ctx.strokeStyle = "rgba(15, 23, 42, 0.9)";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(gx, gy - d);
      ctx.lineTo(gx + d, gy);
      ctx.lineTo(gx, gy + d);
      ctx.lineTo(gx - d, gy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    if (inView(mapSize / 2, mapSize / 2)) {
      ctx.fillStyle = "rgba(251, 191, 36, 0.24)";
      ctx.beginPath();
      ctx.arc(centerPxX, centerPxY, localZoom ? 8 : 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(251, 191, 36, 0.85)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // 3) 점령 타일 (아군 파랑 / 동맹 초록 / 적군 빨강)
    const tilePx = Math.max(3.5, Math.ceil(scale * 0.95));
    for (const t of tiles) {
      if (!t.ownerPlayerId || !inView(t.q, t.r)) continue;
      if (t.ownerPlayerId === myPlayerId) {
        ctx.fillStyle = "#38bdf8";
      } else if (myAllianceId && t.ownerAllianceId === myAllianceId) {
        ctx.fillStyle = "#34d399";
      } else {
        ctx.fillStyle = "#f43f5e";
      }
      const px = toPx(t.q, viewMinQ);
      const py = toPx(t.r, viewMinR);
      ctx.fillRect(px - tilePx * 0.5, py - tilePx * 0.5, tilePx, tilePx);
    }

    // 4) 전술 구조물 (요충지 · 화살탑 · 거마)
    for (const st of tacticalStructures) {
      if (!inView(st.q, st.r)) continue;
      const px = toPx(st.q, viewMinQ);
      const py = toPx(st.r, viewMinR);
      ctx.fillStyle =
        st.owner === "MINE"
          ? "#38bdf8"
          : st.kind === "KEYPOINT"
            ? "#fbbf24"
            : "#fb7185";
      ctx.beginPath();
      ctx.arc(px, py, st.kind === "KEYPOINT" ? (localZoom ? 4.5 : 3) : (localZoom ? 3.2 : 2.2), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(15, 23, 42, 0.85)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // 5) 활성 행군 & 적군 침공 경로
    for (const m of activeMarches) {
      if (m.status !== "MARCHING") continue;
      const isMine = m.playerId === myPlayerId;
      ctx.strokeStyle = isMine ? "rgba(56, 189, 248, 0.9)" : "rgba(251, 113, 133, 0.95)";
      ctx.lineWidth = isMine ? 1.5 : 2;
      ctx.beginPath();
      ctx.moveTo(toPx(m.originQ, viewMinQ), toPx(m.originR, viewMinR));
      ctx.lineTo(toPx(m.targetQ, viewMinQ), toPx(m.targetR, viewMinR));
      ctx.stroke();
    }

    // 6) 실시간 침공 목표 펄스 링
    for (const r of activeRaids) {
      if (!inView(r.targetQ, r.targetR)) continue;
      const px = toPx(r.targetQ, viewMinQ);
      const py = toPx(r.targetR, viewMinR);
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, localZoom ? 8 : 6, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 7) 최근 전투 좌표 마커
    if (latestBattleCoord && inView(latestBattleCoord.q, latestBattleCoord.r)) {
      const px = toPx(latestBattleCoord.q, viewMinQ);
      const py = toPx(latestBattleCoord.r, viewMinR);
      ctx.strokeStyle = "rgba(251, 191, 36, 0.9)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, localZoom ? 6.5 : 4.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 8) 내 주성 마커
    if (inView(homeCoord.q, homeCoord.r)) {
      const hx = toPx(homeCoord.q, viewMinQ);
      const hy = toPx(homeCoord.r, viewMinR);
      ctx.fillStyle = "#e0f2fe";
      ctx.strokeStyle = "#0284c7";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hx, hy, localZoom ? 5.5 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 9) 현재 카메라 뷰포트 사각형 박스 (내가 보고 있는 화면 범위 표시!)
    const camX = toPx(cameraCoord.q, viewMinQ);
    const camY = toPx(cameraCoord.r, viewMinR);
    const boxW = Math.max(18, Math.round(14 * scale));
    const boxH = Math.max(12, Math.round(9 * scale));
    ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
    ctx.lineWidth = 1.4;
    ctx.strokeRect(camX - boxW * 0.5, camY - boxH * 0.5, boxW, boxH);
  }, [
    expanded,
    localZoom,
    viewMinQ,
    viewMinR,
    viewSpan,
    mapSize,
    tiles,
    myPlayerId,
    myAllianceId,
    homeCoord.q,
    homeCoord.r,
    cameraCoord.q,
    cameraCoord.r,
    tacticalStructures,
    activeMarches,
    activeRaids,
    latestBattleCoord,
  ]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const q = Math.max(0, Math.min(mapSize - 1, Math.round(viewMinQ + (x / rect.width) * viewSpan)));
    const r = Math.max(0, Math.min(mapSize - 1, Math.round(viewMinR + (y / rect.height) * viewSpan)));
    soundEngine.playClick();
    onJumpToCoord(q, r);
  };

  const hotTarget = activeRaids[0]
    ? { q: activeRaids[0].targetQ, r: activeRaids[0].targetR }
    : latestBattleCoord;
  const currentZone = resolveProvinceZoneAtCoord(cameraCoord.q, cameraCoord.r, mapSize);

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className="pointer-events-auto relative z-10 w-[206px] rounded-[6px] border border-[#BDA06E]/75 bg-[#0F151F]/95 text-[11px] shadow-[0_8px_24px_rgba(0,0,0,0.82)] backdrop-blur-md"
    >
      <div className="flex items-center justify-between gap-1 border-b border-[#BDA06E]/30 px-2 py-1.5">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onOpenWorldAtlas();
          }}
          className="flex shrink-0 items-center gap-1 whitespace-nowrap font-black text-[#F0D395] hover:text-white"
          title="전체 대륙 지도 열기"
        >
          <MapIcon className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          <span>전장 미니맵</span>
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setLocalZoom((v) => !v);
            }}
            className="rounded bg-slate-800 p-1 text-amber-200 hover:bg-slate-700"
            title={localZoom ? "전체 120×120 지도로 전환" : "주성 주변 36×36 확대로 전환"}
          >
            {localZoom ? <ZoomOut className="h-3 w-3" /> : <ZoomIn className="h-3 w-3" />}
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onJumpToCoord(homeCoord.q, homeCoord.r);
            }}
            className="rounded bg-sky-900/75 p-1 text-sky-200 hover:bg-sky-700"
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
            onPointerDown={handleCanvasPointerDown}
            className="block h-[176px] w-[176px] touch-none cursor-crosshair rounded border border-white/20"
            title="클릭한 좌표로 2.5D 카메라 즉시 이동"
          />
          <div className="mt-1.5 flex items-center justify-between rounded bg-slate-900/85 px-1.5 py-0.5 text-[9px] text-amber-100/95">
            <span className="truncate font-bold">
              📍 {currentZone.region.name} · {currentZone.region.tierLabel} (Lv.1~{currentZone.region.maxResourceLevel})
            </span>
            <span className="ml-1 shrink-0 text-[8.5px] text-amber-300/90">
              ◆{currentZone.nearestGate.name}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between text-[9.5px] text-slate-300">
            <span className="flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-full bg-sky-400" />내 땅
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-full bg-rose-500" />적군
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block h-2 w-2 rotate-45 bg-amber-400" />관문
            </span>
            <span className="font-mono text-[9px] text-amber-200/90">
              {localZoom ? "36×36" : "120×120"}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
