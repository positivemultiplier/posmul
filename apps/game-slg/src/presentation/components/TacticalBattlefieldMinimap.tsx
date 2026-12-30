"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Crosshair, Home, Map as MapIcon, ZoomIn, ZoomOut } from "lucide-react";
import type { CityEntity, HexTileEntity, MarchEntity } from "@/domain/entities/game-models";
import type { TacticalStructureEntity } from "@/domain/services/battlefield-structures";
import {
  getCheonhaS1Gates,
  resolveCheonhaS1Tile,
} from "@/domain/services/cheonha-s1-world.service";
import { getGateSealStageMeta } from "@/domain/services/city-siege-policy";
import type { SoloAiRaidMarch } from "@/domain/services/solo-sparring-ai";
import { soundEngine } from "../assets/sound-engine";
import {
  describeCheonhaZoneAtCoord,
  getIsoDiamondCorners,
  projectIsoMapCoord,
  unprojectIsoMapCoord,
  type IsoProjectionViewport,
} from "../canvas/iso-minimap-projection";

interface TacticalBattlefieldMinimapProps {
  readonly mapSize?: number;
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly cities?: ReadonlyArray<CityEntity>;
  readonly myPlayerId: string | null;
  readonly myAllianceId: string | null;
  readonly homeCoord: { readonly q: number; readonly r: number };
  readonly cameraCoord: { readonly q: number; readonly r: number };
  readonly viewportBounds?: {
    readonly minQ: number;
    readonly maxQ: number;
    readonly minR: number;
    readonly maxR: number;
  } | null;
  readonly tacticalStructures: ReadonlyArray<TacticalStructureEntity>;
  readonly activeMarches: ReadonlyArray<MarchEntity>;
  readonly activeRaids: ReadonlyArray<SoloAiRaidMarch>;
  readonly latestBattleCoord: { readonly q: number; readonly r: number } | null;
  readonly onJumpToCoord: (q: number, r: number) => void;
  readonly onOpenWorldAtlas: () => void;
}

const CANVAS_SIZE = 176;
const LOCAL_SPAN = 36;
const EMPTY_CITIES: ReadonlyArray<CityEntity> = [];

/**
 * 2D 메인 월드맵과 방위·좌표가 100% 일치하는 45° 아이소메트릭 다이아몬드 전장 미니맵
 * - 《삼국지: 천하결전》 S1 10주(출생 6주·자원 3주·사예 낙양) + 9대 전략 관문 실지형 캐시
 * - 북(12시)=(0,0), 동(3시)=(119,0), 남(6시)=(119,119), 서(9시)=(0,119)
 */
export function TacticalBattlefieldMinimap({
  mapSize = 120,
  tiles,
  cities = EMPTY_CITIES,
  myPlayerId,
  myAllianceId,
  homeCoord,
  cameraCoord,
  viewportBounds = null,
  tacticalStructures,
  activeMarches,
  activeRaids,
  latestBattleCoord,
  onJumpToCoord,
  onOpenWorldAtlas,
}: TacticalBattlefieldMinimapProps) {
  const [expanded, setExpanded] = useState(true);
  const [localZoom, setLocalZoom] = useState(false);
  const [hoverCoord, setHoverCoord] = useState<{ readonly q: number; readonly r: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const terrainCacheRef = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null);
  const scrubbingRef = useRef<boolean>(false);
  const lastScrubKeyRef = useRef<string>("");

  const viewport = useMemo<IsoProjectionViewport>(() => {
    if (localZoom) {
      return {
        width: CANVAS_SIZE,
        height: CANVAS_SIZE,
        mapSize,
        centerQ: homeCoord.q,
        centerR: homeCoord.r,
        spanTiles: LOCAL_SPAN,
        paddingScale: 0.92,
      };
    }
    return {
      width: CANVAS_SIZE,
      height: CANVAS_SIZE,
      mapSize,
      paddingScale: 0.92,
    };
  }, [localZoom, mapSize, homeCoord.q, homeCoord.r]);

  useEffect(() => {
    if (!expanded) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const toPx = (q: number, r: number) => projectIsoMapCoord(q, r, viewport);
    const inCanvas = (x: number, y: number, pad = 6) =>
      x >= -pad && x <= CANVAS_SIZE + pad && y >= -pad && y <= CANVAS_SIZE + pad;

    // 1) 45° 다이아몬드 천하결전 S1 10주·9관문 실지형 오프스크린 캐시 (카메라 이동 시 재연산 0ms)
    const cacheKey = localZoom
      ? `cheonha:local:${mapSize}:${homeCoord.q},${homeCoord.r}`
      : `cheonha:full:${mapSize}`;
    if (terrainCacheRef.current?.key !== cacheKey) {
      const off = document.createElement("canvas");
      off.width = CANVAS_SIZE;
      off.height = CANVAS_SIZE;
      const octx = off.getContext("2d");
      if (octx) {
        const bgGrad = octx.createRadialGradient(
          CANVAS_SIZE * 0.5,
          CANVAS_SIZE * 0.5,
          12,
          CANVAS_SIZE * 0.5,
          CANVAS_SIZE * 0.5,
          CANVAS_SIZE * 0.72
        );
        bgGrad.addColorStop(0, "#17222b");
        bgGrad.addColorStop(1, "#0b1118");
        octx.fillStyle = bgGrad;
        octx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

        const corners = getIsoDiamondCorners(viewport);
        octx.save();
        octx.beginPath();
        octx.moveTo(corners[0].x, corners[0].y);
        octx.lineTo(corners[1].x, corners[1].y);
        octx.lineTo(corners[2].x, corners[2].y);
        octx.lineTo(corners[3].x, corners[3].y);
        octx.closePath();
        octx.clip();

        const step = 2;
        for (let py = 0; py < CANVAS_SIZE; py += step) {
          for (let px = 0; px < CANVAS_SIZE; px += step) {
            const { q, r } = unprojectIsoMapCoord(px + step * 0.5, py + step * 0.5, viewport);
            const sp = resolveCheonhaS1Tile(q, r, mapSize);
            if (sp.terrain === "MOUNTAIN") {
              octx.fillStyle = (q + r) % 2 === 0 ? "#423d35" : "#34302a";
            } else if (sp.terrain === "RIVER") {
              octx.fillStyle = "#1a5d82";
            } else if (sp.terrain === "PASS") {
              octx.fillStyle = "#c99848";
            } else if (sp.terrain === "CITY") {
              octx.fillStyle = "#8f632c";
            } else if (sp.region.tier === "SILI_CORE") {
              octx.fillStyle = sp.terrain === "FARM" ? "#9c592a" : "#834822";
            } else if (sp.region.tier === "RESOURCE") {
              octx.fillStyle = sp.terrain === "FARM" ? "#7c6838" : "#66562f";
            } else {
              octx.fillStyle = sp.terrain === "FARM" ? "#33663e" : "#254f31";
            }
            octx.fillRect(px, py, step, step);
          }
        }
        octx.restore();

        // 다이아몬드 외곽 금빛 테두리
        octx.strokeStyle = "rgba(218, 185, 118, 0.55)";
        octx.lineWidth = 1.2;
        octx.beginPath();
        octx.moveTo(corners[0].x, corners[0].y);
        octx.lineTo(corners[1].x, corners[1].y);
        octx.lineTo(corners[2].x, corners[2].y);
        octx.lineTo(corners[3].x, corners[3].y);
        octx.closePath();
        octx.stroke();

        // 방위 라벨 (메인 2D 맵과 100% 동일 방위)
        if (!localZoom) {
          octx.font = "bold 8.5px sans-serif";
          octx.textAlign = "center";
          octx.textBaseline = "middle";
          octx.fillStyle = "rgba(241, 245, 249, 0.78)";
          octx.fillText("북", CANVAS_SIZE * 0.5, 11);
          octx.fillText("남", CANVAS_SIZE * 0.5, CANVAS_SIZE - 10);
          octx.fillText("서", 11, CANVAS_SIZE * 0.5);
          octx.fillText("동", CANVAS_SIZE - 11, CANVAS_SIZE * 0.5);
        }
      }
      terrainCacheRef.current = { key: cacheKey, canvas: off };
    }

    ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    if (terrainCacheRef.current) {
      ctx.drawImage(terrainCacheRef.current.canvas, 0, 0);
    }

    // 2) 점령 타일 (내 땅 파랑 / 동맹 초록 / 적군 빨강)
    const tileDot = localZoom ? 3.8 : 2.2;
    for (const t of tiles) {
      if (!t.ownerPlayerId) continue;
      const p = toPx(t.q, t.r);
      if (!inCanvas(p.x, p.y)) continue;
      if (t.ownerPlayerId === myPlayerId) {
        ctx.fillStyle = "#38bdf8";
      } else if (myAllianceId && t.ownerAllianceId === myAllianceId) {
        ctx.fillStyle = "#34d399";
      } else {
        ctx.fillStyle = "#f43f5e";
      }
      ctx.fillRect(p.x - tileDot * 0.5, p.y - tileDot * 0.5, tileDot, tileDot);
    }

    // 3) 천하결전 9대 전략 관문 (봉인 해제 단계별 사각 마커: 4일차 파랑 / 6일차 주황 / 8일차 빨강 / 10일차 보라)
    for (const g of getCheonhaS1Gates(mapSize)) {
      const p = toPx(g.q, g.r);
      if (!inCanvas(p.x, p.y)) continue;
      const seal = getGateSealStageMeta(g.level);
      const half = seal.stage >= 3 ? (localZoom ? 3.8 : 2.9) : localZoom ? 3.2 : 2.4;
      ctx.fillStyle = seal.colorHex;
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 0.9;
      ctx.fillRect(p.x - half, p.y - half, half * 2, half * 2);
      ctx.strokeRect(p.x - half, p.y - half, half * 2, half * 2);
    }

    // 4) 천하결전 10대 주부 (사예 낙양 황금 강조 · 자원주부 에메랄드 · 출생주부 스카이)
    for (const c of cities) {
      const p = toPx(c.centerQ, c.centerR);
      if (!inCanvas(p.x, p.y)) continue;
      const isLuoyang = c.tier <= 1;
      const isResourceCap = c.tier === 2;
      const fill = isLuoyang
        ? "#fde047"
        : c.ownerPlayerId === myPlayerId
          ? "#38bdf8"
          : myAllianceId && c.ownerAllianceId === myAllianceId
            ? "#34d399"
            : isResourceCap
              ? "#6ee7b7"
              : "#93c5fd";
      const rad = isLuoyang
        ? localZoom
          ? 5.4
          : 4.4
        : isResourceCap
          ? localZoom
            ? 4.0
            : 3.1
          : localZoom
            ? 3.2
            : 2.3;
      ctx.fillStyle = fill;
      ctx.strokeStyle = isLuoyang ? "#92400e" : "#0f172a";
      ctx.lineWidth = isLuoyang ? 1.5 : 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 4) 전술 구조물 (요충지 · 화살탑 · 거마)
    for (const st of tacticalStructures) {
      const p = toPx(st.q, st.r);
      if (!inCanvas(p.x, p.y)) continue;
      ctx.fillStyle =
        st.owner === "MINE"
          ? "#38bdf8"
          : st.kind === "KEYPOINT"
            ? "#fbbf24"
            : "#fb7185";
      ctx.beginPath();
      ctx.arc(p.x, p.y, localZoom ? 2.8 : 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5) 활성 행군 경로선
    for (const m of activeMarches) {
      if (m.status !== "MARCHING") continue;
      const p1 = toPx(m.originQ, m.originR);
      const p2 = toPx(m.targetQ, m.targetR);
      ctx.strokeStyle = m.playerId === myPlayerId ? "rgba(56, 189, 248, 0.9)" : "rgba(251, 113, 133, 0.9)";
      ctx.lineWidth = m.playerId === myPlayerId ? 1.4 : 1.7;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }

    // 6) 침공 펄스 & 최근 전투 마커
    for (const r of activeRaids) {
      const p = toPx(r.targetQ, r.targetR);
      if (!inCanvas(p.x, p.y)) continue;
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, localZoom ? 7 : 5.2, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (latestBattleCoord) {
      const p = toPx(latestBattleCoord.q, latestBattleCoord.r);
      if (inCanvas(p.x, p.y)) {
        ctx.strokeStyle = "rgba(251, 191, 36, 0.92)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, localZoom ? 6 : 4.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // 7) 내 주성 마커 (2×2 중심 homeCoord + 0.5)
    const homePx = toPx(homeCoord.q + 0.5, homeCoord.r + 0.5);
    if (inCanvas(homePx.x, homePx.y)) {
      ctx.fillStyle = "#e0f2fe";
      ctx.strokeStyle = "#0284c7";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(homePx.x, homePx.y, localZoom ? 5 : 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 8) 현재 카메라 뷰포트 사각형 박스 (실제 화면 시야 크기 + 중심 좌표 실시간 동기화)
    const camPx = toPx(cameraCoord.q, cameraCoord.r);
    let boxW = localZoom ? 34 : 18;
    let boxH = localZoom ? 22 : 12;
    if (viewportBounds) {
      const corners = [
        toPx(viewportBounds.minQ, viewportBounds.minR),
        toPx(viewportBounds.maxQ, viewportBounds.minR),
        toPx(viewportBounds.maxQ, viewportBounds.maxR),
        toPx(viewportBounds.minQ, viewportBounds.maxR),
      ];
      const xs = corners.map((pt) => pt.x);
      const ys = corners.map((pt) => pt.y);
      boxW = Math.max(14, Math.min(CANVAS_SIZE * 0.7, (Math.max(...xs) - Math.min(...xs)) * 0.65));
      boxH = Math.max(10, Math.min(CANVAS_SIZE * 0.6, (Math.max(...ys) - Math.min(...ys)) * 0.65));
    }
    ctx.strokeStyle = "rgba(255, 255, 255, 0.94)";
    ctx.lineWidth = 1.4;
    ctx.strokeRect(camPx.x - boxW * 0.5, camPx.y - boxH * 0.5, boxW, boxH);
  }, [
    expanded,
    localZoom,
    viewport,
    mapSize,
    tiles,
    cities,
    myPlayerId,
    myAllianceId,
    homeCoord.q,
    homeCoord.r,
    cameraCoord.q,
    cameraCoord.r,
    viewportBounds,
    tacticalStructures,
    activeMarches,
    activeRaids,
    latestBattleCoord,
  ]);

  const resolveMinimapCoord = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = ((e.clientX - rect.left) / rect.width) * CANVAS_SIZE;
    const y = ((e.clientY - rect.top) / rect.height) * CANVAS_SIZE;
    return unprojectIsoMapCoord(x, y, viewport);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    scrubbingRef.current = true;
    const target = resolveMinimapCoord(e);
    if (!target) return;
    lastScrubKeyRef.current = `${target.q},${target.r}`;
    soundEngine.playClick();
    onJumpToCoord(target.q, target.r);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const target = resolveMinimapCoord(e);
    if (!target) return;
    if (scrubbingRef.current) {
      e.stopPropagation();
      const key = `${target.q},${target.r}`;
      if (key !== lastScrubKeyRef.current) {
        lastScrubKeyRef.current = key;
        onJumpToCoord(target.q, target.r);
      }
      return;
    }
    if (e.pointerType === "mouse") {
      setHoverCoord((prev) => (prev?.q === target.q && prev?.r === target.r ? prev : target));
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!scrubbingRef.current) return;
    e.stopPropagation();
    scrubbingRef.current = false;
    lastScrubKeyRef.current = "";
  };

  const handleCanvasPointerLeave = () => {
    if (!scrubbingRef.current) setHoverCoord(null);
  };

  const hotTarget = activeRaids[0]
    ? { q: activeRaids[0].targetQ, r: activeRaids[0].targetR }
    : latestBattleCoord;
  const displayCoord = hoverCoord ?? cameraCoord;
  const zoneInfo = useMemo(
    () => describeCheonhaZoneAtCoord(displayCoord.q, displayCoord.r, mapSize),
    [displayCoord.q, displayCoord.r, mapSize]
  );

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
            title={localZoom ? "전체 120×120 다이아몬드 지도로 전환" : "주성 주변 36×36 확대로 전환"}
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
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerCancel={handleCanvasPointerUp}
            onPointerLeave={handleCanvasPointerLeave}
            className="block h-[176px] w-[176px] touch-none cursor-crosshair rounded border border-white/20"
            title="클릭 또는 드래그로 메인 2D 맵 카메라 실시간 이동"
          />
          <div
            className={`mt-1.5 flex items-center justify-between rounded px-1.5 py-0.5 text-[9px] transition ${
              hoverCoord
                ? "bg-amber-950/75 text-amber-200 ring-1 ring-amber-400/45"
                : "bg-slate-900/85 text-amber-100/95"
            }`}
          >
            <span className="truncate font-bold">
              {hoverCoord ? "🎯" : "📍"} ({displayCoord.q},{displayCoord.r}) · {zoneInfo.regionName}({zoneInfo.tierLabel})
            </span>
            <span className="ml-1 shrink-0 text-[8.5px] text-amber-300/90">
              ◆{zoneInfo.nearestGateName}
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
